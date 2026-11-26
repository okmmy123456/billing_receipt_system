import { Request, Response } from 'express';
import { Company } from '../models/Company';
import { CompanyBankAccount } from '../models/CompanyBankAccount';

const parseBankAccountsInput = (raw: any): Array<{ bank_name: string; branch: string | null; bank_account_no: string; is_default: boolean }> | null => {
  if (raw === undefined || raw === null) return null;
  let arr = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      arr = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr)) return null;
  const cleaned = arr
    .map((item: any) => ({
      bank_name: String(item?.bank_name || '').trim(),
      branch: item?.branch ? String(item.branch).trim() : null,
      bank_account_no: String(item?.bank_account_no || '').trim(),
      is_default: Boolean(item?.is_default),
    }))
    .filter((item) => item.bank_name || item.bank_account_no);

  if (cleaned.length > 0 && !cleaned.some((c) => c.is_default)) {
    cleaned[0].is_default = true;
  }
  return cleaned;
};

// ดึงข้อมูลบริษัททั้งหมด พร้อมรายการบัญชีธนาคารทุกบัญชีของแต่ละบริษัท
export const getCompanies = async (req: Request, res: Response): Promise<void> => {
  try {
    const [companies, allAccounts] = await Promise.all([
      Company.findAll({ order: [['company_code', 'ASC']] }),
      CompanyBankAccount.findAll({
        order: [['is_default', 'DESC'], ['id', 'ASC']],
      }),
    ]);

    const accMap = new Map<string, any[]>();
    for (const acc of allAccounts) {
      const code = String(acc.company_code || '').trim().toUpperCase();
      if (!accMap.has(code)) accMap.set(code, []);
      accMap.get(code)!.push(acc.toJSON());
    }

    const enriched = companies.map((c) => {
      const json: any = c.toJSON();
      const code = String(json.company_code || '').trim().toUpperCase();
      json.bank_accounts = accMap.get(code) || [];
      return json;
    });

    res.status(200).json({ success: true, data: enriched });
  } catch (error) {
    console.error('Error fetching companies:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการดึงข้อมูลบริษัท' });
  }
};

// เพิ่มบริษัทใหม่
export const createCompany = async (req: Request, res: Response): Promise<void> => {
  try {
    const { company_code, company_name, company_name_th, address, address_line2, tax_id, phone, fax, bank_name, branch, bank_account_no, bank_accounts } = req.body;
    let logo_url = null;
    if (req.file) {
      logo_url = `/public/logos/${req.file.filename}`;
    }
    
    const exists = await Company.findOne({ where: { company_code } });
    if (exists) {
      res.status(400).json({ success: false, error: 'รหัสบริษัทนี้มีอยู่ในระบบแล้ว' });
      return;
    }

    const parsedAccounts = parseBankAccountsInput(bank_accounts);
    const primaryAcc = parsedAccounts && parsedAccounts.length > 0
      ? (parsedAccounts.find((a) => a.is_default) || parsedAccounts[0])
      : null;

    const company = await Company.create({ 
      company_code, 
      company_name,
      company_name_th,
      address,
      address_line2,
      tax_id,
      phone,
      fax,
      bank_name: primaryAcc ? primaryAcc.bank_name : (bank_name || null),
      branch: primaryAcc ? primaryAcc.branch : (branch || null),
      bank_account_no: primaryAcc ? primaryAcc.bank_account_no : (bank_account_no || null),
      logo_url 
    });

    if (parsedAccounts && parsedAccounts.length > 0) {
      await CompanyBankAccount.bulkCreate(
        parsedAccounts.map((a) => ({
          company_code: company.company_code,
          bank_name: a.bank_name,
          branch: a.branch,
          bank_account_no: a.bank_account_no,
          is_default: a.is_default,
        }))
      );
    }

    res.status(201).json({ success: true, data: company, message: 'เพิ่มบริษัทสำเร็จ' });
  } catch (error) {
    console.error('Error creating company:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการเพิ่มบริษัท' });
  }
};

// อัปเดตบริษัท
export const updateCompany = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { company_name, company_name_th, address, address_line2, tax_id, phone, fax, bank_name, branch, bank_account_no, bank_accounts } = req.body;
    
    const company = await Company.findByPk(id);
    if (!company) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลบริษัท' });
      return;
    }

    let logo_url = company.logo_url;
    if (req.file) {
      logo_url = `/public/logos/${req.file.filename}`;
    }

    const parsedAccounts = parseBankAccountsInput(bank_accounts);
    let nextBankName = bank_name !== undefined ? (bank_name || null) : company.bank_name;
    let nextBranch = branch !== undefined ? (branch || null) : company.branch;
    let nextAccNo = bank_account_no !== undefined ? (bank_account_no || null) : company.bank_account_no;

    if (parsedAccounts !== null) {
      await CompanyBankAccount.destroy({ where: { company_code: company.company_code } });
      if (parsedAccounts.length > 0) {
        await CompanyBankAccount.bulkCreate(
          parsedAccounts.map((a) => ({
            company_code: company.company_code,
            bank_name: a.bank_name,
            branch: a.branch,
            bank_account_no: a.bank_account_no,
            is_default: a.is_default,
          }))
        );
        const primaryAcc = parsedAccounts.find((a) => a.is_default) || parsedAccounts[0];
        nextBankName = primaryAcc.bank_name || null;
        nextBranch = primaryAcc.branch || null;
        nextAccNo = primaryAcc.bank_account_no || null;
      } else {
        nextBankName = null;
        nextBranch = null;
        nextAccNo = null;
      }
    }

    await company.update({ 
      company_name, 
      company_name_th,
      address,
      address_line2,
      tax_id,
      phone,
      fax,
      bank_name: nextBankName,
      branch: nextBranch,
      bank_account_no: nextAccNo,
      logo_url 
    });
    res.status(200).json({ success: true, data: company, message: 'อัปเดตบริษัทสำเร็จ' });
  } catch (error) {
    console.error('Error updating company:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตบริษัท' });
  }
};

// ลบบริษัท
export const deleteCompany = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const company = await Company.findByPk(id);
    if (!company) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลบริษัท' });
      return;
    }
    await company.destroy();
    res.status(200).json({ success: true, message: 'ลบบริษัทสำเร็จ' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการลบบริษัท' });
  }
};
