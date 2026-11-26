import { Request, Response } from 'express';
import { Customer } from '../models/Customer';
import * as xlsx from 'xlsx';

// ดึงลูกค้าทั้งหมด
export const getCustomers = async (req: Request, res: Response): Promise<void> => {
  try {
    const customers = await Customer.findAll({ order: [['customer_code', 'ASC']] });
    res.status(200).json({ success: true, data: customers });
  } catch (error) {
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการดึงข้อมูลลูกค้า' });
  }
};

// เพิ่มลูกค้าใหม่
export const createCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { 
      customer_code, customer_name, address_street1, address_street2, zip_code, city, county, 
      group_name, act, address, state_tax, tax_id, bank_name, branch, bank_account_no, 
      payment_due_day, payment_month_offset, payment_weekend_rule, credit_terms_code,
      receipt_date_rule, receipt_fixed_day, receipt_weekend_rule,
      payment_terms_mode, cutoff_day_1, payment_due_day_2, payment_month_offset_2,
      bi_monthly_company_code, billing_receiver, contact_person, shipping_address, envelope_remark,
      billing_method, receipt_layout
    } = req.body;
    
    const exists = await Customer.findOne({ where: { customer_code } });
    if (exists) {
      res.status(400).json({ success: false, error: 'รหัสลูกค้านี้มีอยู่ในระบบแล้ว' });
      return;
    }

    const customer = await Customer.create({
      customer_code, customer_name, address_street1, address_street2, zip_code, city, county, 
      group_name, act, address, state_tax, tax_id, bank_name, branch, bank_account_no, 
      payment_due_day, payment_month_offset, payment_weekend_rule, credit_terms_code,
      receipt_date_rule, receipt_fixed_day, receipt_weekend_rule,
      payment_terms_mode, cutoff_day_1, payment_due_day_2, payment_month_offset_2,
      bi_monthly_company_code, billing_receiver, contact_person, shipping_address, envelope_remark,
      billing_method: billing_method || 'billing_note_summary',
      receipt_layout: receipt_layout || 'itemized'
    });
    res.status(201).json({ success: true, data: customer, message: 'เพิ่มลูกค้าสำเร็จ' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการเพิ่มลูกค้า' });
  }
};

// อัปเดตลูกค้า
export const updateCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { 
      customer_name, address_street1, address_street2, zip_code, city, county, 
      group_name, act, address, state_tax, tax_id, bank_name, branch, bank_account_no, 
      payment_due_day, payment_month_offset, payment_weekend_rule, credit_terms_code,
      receipt_date_rule, receipt_fixed_day, receipt_weekend_rule,
      payment_terms_mode, cutoff_day_1, payment_due_day_2, payment_month_offset_2,
      bi_monthly_company_code, billing_receiver, contact_person, shipping_address, envelope_remark,
      billing_method, receipt_layout
    } = req.body;
    
    const customer = await Customer.findByPk(id);
    if (!customer) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลลูกค้า' });
      return;
    }

    await customer.update({
      customer_name, address_street1, address_street2, zip_code, city, county, 
      group_name, act, address, state_tax, tax_id, bank_name, branch, bank_account_no, 
      payment_due_day, payment_month_offset, payment_weekend_rule, credit_terms_code,
      receipt_date_rule, receipt_fixed_day, receipt_weekend_rule,
      payment_terms_mode, cutoff_day_1, payment_due_day_2, payment_month_offset_2,
      bi_monthly_company_code, billing_receiver, contact_person, shipping_address, envelope_remark,
      ...(billing_method ? { billing_method } : {}),
      ...(receipt_layout ? { receipt_layout } : {})
    });
    res.status(200).json({ success: true, data: customer, message: 'อัปเดตลูกค้าสำเร็จ' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตลูกค้า' });
  }
};

// ลบลูกค้า
export const deleteCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const customer = await Customer.findByPk(id);
    if (!customer) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลลูกค้า' });
      return;
    }
    await customer.destroy();
    res.status(200).json({ success: true, message: 'ลบลูกค้าสำเร็จ' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการลบลูกค้า' });
  }
};

// อัปโหลดไฟล์ Excel เพื่ออัปเดตหรือเพิ่มลูกค้า
export const uploadCustomers = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'ไม่พบไฟล์ Excel' });
      return;
    }

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    
    // แปลงข้อมูลเป็น JSON
    const rawData: any[] = xlsx.utils.sheet_to_json(sheet);
    let updatedCount = 0;
    let createdCount = 0;

    for (const rawRow of rawData) {
      // แปลงคีย์ทั้งหมดให้เป็นตัวพิมพ์เล็กและตัดช่องว่างออก เพื่อป้องกันปัญหาหัวตารางมี space
      const row: Record<string, any> = {};
      for (const key of Object.keys(rawRow)) {
        const normalizedKey = key.trim().toLowerCase().replace(/[\s_]+/g, '');
        row[normalizedKey] = rawRow[key];
      }

      const customer_code = String(row['customercode'] || row['code'] || '').trim();
      const customer_name = String(row['customername'] || row['name'] || '').trim();
      
      if (!customer_code) {
        console.log('Skipped row (no customer code):', rawRow);
        continue;
      }

      console.log(`Processing customer: ${customer_code} - ${customer_name}`);

      const parseNullableInt = (val: any): number | null => {
        if (val === undefined || val === null || String(val).trim() === '') return null;
        const n = parseInt(String(val).trim(), 10);
        return isNaN(n) ? null : n;
      };

      const parseBillingMethod = (val: any): string | undefined => {
        if (val === undefined || val === null) return undefined;
        const s = String(val).trim();
        if (!s) return undefined;
        const parts: string[] = [];
        const lower = s.toLowerCase();
        if (lower.includes('statement')) parts.push('statement');
        if (lower.includes('billing_note_summary') || s.includes('วางบิลรวมยอด') || s.includes('รวมยอด')) {
          parts.push('billing_note_summary');
        }
        if (lower.includes('billing_note_itemized') || s.includes('วางบิลแยกรายการ') || s.includes('แยกรายการ')) {
          parts.push('billing_note_itemized');
        }
        return parts.length > 0 ? Array.from(new Set(parts)).join(',') : s;
      };

      const customerData: any = {
        customer_name: customer_name || customer_code,
        address_street1: String(row['addressstreet1'] || row['address1'] || ''),
        address_street2: String(row['addressstreet2'] || row['address2'] || ''),
        address_street3: String(row['addressstreet3'] || row['address3'] || ''),
        zip_code: String(row['zipcode'] || row['zip'] || ''),
        city: String(row['city'] || ''),
        county: String(row['country'] || row['county'] || ''), 
        group_name: String(row['groupname'] || ''),
        act: String(row['act'] || '').toLowerCase() === 'yes' || String(row['act'] || '').toLowerCase() === 'true',
        address: String(row['address'] || ''),
        state_tax: String(row['statetax'] || ''),
        tax_id: String(row['taxid'] || ''),
        bank_name: String(row['bankname'] || row['bank'] || ''),
        branch: String(row['branch'] || ''),
        bank_account_no: String(row['bankaccountno'] || row['accountno'] || '')
      };

      const rawBranch = String(row['customerbranch'] || row['miscellaneoustax2'] || row['สาขาของลูกค้า'] || '').trim();
      if (rawBranch !== '' || 'customerbranch' in row || 'miscellaneoustax2' in row) {
        customerData.customer_branch = rawBranch && !/^x+$/i.test(rawBranch) ? rawBranch : null;
      }
      if ('billingreceiver' in row) customerData.billing_receiver = String(row['billingreceiver'] || '').trim() || null;
      if ('contactperson' in row) customerData.contact_person = String(row['contactperson'] || '').trim() || null;
      if ('billingmethod' in row) {
        const parsedMethod = parseBillingMethod(row['billingmethod']);
        if (parsedMethod) customerData.billing_method = parsedMethod;
      }
      if ('receiptlayout' in row) {
        const rl = String(row['receiptlayout'] || '').trim().toLowerCase();
        if (rl) {
          customerData.receipt_layout = (rl.includes('summary') || rl.includes('รวมยอด')) ? 'summary' : 'itemized';
        }
      }
      if ('paymenttermsmode' in row) {
        const ptm = String(row['paymenttermsmode'] || '').trim().toLowerCase();
        if (ptm) {
          customerData.payment_terms_mode = (ptm.includes('bi') || ptm.includes('2')) ? 'bi_monthly' : 'single';
        }
      }
      if ('paymentdueday' in row) customerData.payment_due_day = parseNullableInt(row['paymentdueday']);
      if ('paymentmonthoffset' in row) customerData.payment_month_offset = parseNullableInt(row['paymentmonthoffset']);
      if ('paymentweekendrule' in row) customerData.payment_weekend_rule = String(row['paymentweekendrule'] || '').trim() || null;
      if ('cutoffday1' in row) customerData.cutoff_day_1 = parseNullableInt(row['cutoffday1']);
      if ('paymentdueday2' in row) customerData.payment_due_day_2 = parseNullableInt(row['paymentdueday2']);
      if ('paymentmonthoffset2' in row) customerData.payment_month_offset_2 = parseNullableInt(row['paymentmonthoffset2']);
      if ('bimonthlycompanycode' in row) customerData.bi_monthly_company_code = String(row['bimonthlycompanycode'] || '').trim() || null;
      if ('receiptdaterule' in row) customerData.receipt_date_rule = String(row['receiptdaterule'] || '').trim() || null;
      if ('receiptfixedday' in row) customerData.receipt_fixed_day = parseNullableInt(row['receiptfixedday']);
      if ('receiptweekendrule' in row) customerData.receipt_weekend_rule = String(row['receiptweekendrule'] || '').trim() || null;
      if ('shippingaddress' in row) customerData.shipping_address = String(row['shippingaddress'] || '').trim() || null;
      if ('enveloperemark' in row) customerData.envelope_remark = String(row['enveloperemark'] || '').trim() || null;
      if ('needsenvelope' in row) {
        const ne = String(row['needsenvelope'] || '').trim().toLowerCase();
        if (ne !== '') {
          customerData.needs_envelope = !(ne === 'no' || ne === 'false' || ne === '0' || ne.includes('ไม่รับ'));
        }
      }

      // หาว่ามีลูกค้าคนนี้แล้วหรือยัง (Upsert)
      const [customer, created] = await Customer.findOrCreate({
        where: { customer_code },
        defaults: { customer_code, ...customerData }
      });

      if (!created) {
        // ถ้ามีอยู่แล้วให้อัปเดต
        await customer.update(customerData);
        updatedCount++;
      } else {
        createdCount++;
      }
    }

    res.status(200).json({ 
      success: true, 
      message: `นำเข้าข้อมูลสำเร็จ: เพิ่มใหม่ ${createdCount} รายการ, อัปเดต ${updatedCount} รายการ`
    });

  } catch (error) {
    console.error('Error uploading customers:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการนำเข้าข้อมูลลูกค้า' });
  }
};
