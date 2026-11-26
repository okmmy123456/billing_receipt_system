import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/authMiddleware';
import * as xlsx from 'xlsx';
import { Receipt } from '../models/Receipt';
import { Company } from '../models/Company';
import { Customer } from '../models/Customer';
import { ActualPayment } from '../models/ActualPayment';
import { User } from '../models/User';
import { BillingNote } from '../models/BillingNote';
import { ArInvoice } from '../models/ArInvoice';
import { Op } from 'sequelize';
import { calculateExpectedDateFromCreditTerm } from './creditTermController';
import { recordLog } from './logController';

/**
 * คำนวณวันที่คาดว่าจะได้รับเงิน จากเงื่อนไขของลูกค้า (รองรับ 1 งวด และ 2 งวด)
 * รองรับการกำหนดเงื่อนไข 2 งวดเฉพาะบริษัทที่ระบุ เช่น TMC ขายให้ NISSAN แบ่งจ่าย 2 งวด แต่บริษัทอื่นขายคิดเป็นก้อนเดียว
 */
export const calculateExpectedDate = (
  baseDate: Date, 
  customer: any, 
  companyCode?: string, 
  installmentNo?: number | null,
  creditTermsCode?: string | null,
  invoiceDate?: Date | null
): Date | null => {
  const weekendRule = customer?.payment_weekend_rule || 'shift_friday';

  // 1. ตรวจสอบตาม Credit Terms Code หากมี
  // - กลุ่ม EOM: นับจากวันสิ้นเดือนของ Invoice + N วัน
  // - กลุ่ม AFTER_INV / TT / LC / TR: นับจากวันที่ Invoice + N วัน
  // - กลุ่ม CASH / IMMEDIATE: วันที่ Invoice
  // - ปัดวันหยุดเสาร์-อาทิตย์ ตามเงื่อนไขของลูกค้า (customer.payment_weekend_rule)
  const effectiveCreditTerms = creditTermsCode || customer?.credit_terms_code;
  if (effectiveCreditTerms) {
    const invDateToUse = invoiceDate || baseDate;
    const termDueDate = calculateExpectedDateFromCreditTerm(invDateToUse, effectiveCreditTerms, weekendRule);
    if (termDueDate) {
      return termDueDate;
    }
  }

  if (!customer) return null;
  const date = new Date(baseDate);
  if (isNaN(date.getTime())) return null;

  let dueDay = customer.payment_due_day;
  let offset = customer.payment_month_offset !== null && customer.payment_month_offset !== undefined ? customer.payment_month_offset : 1;

  // ตรวจสอบเงื่อนไขแบ่งจ่าย 2 งวด (bi_monthly เช่น TMC, TCI ฯลฯ)
  // หากลูกค้ากำหนด bi_monthly_company_code (เช่น 'TMC,TCI') เงื่อนไข 2 งวดจะมีผลเฉพาะเมื่อออกบิลในนามบริษัทที่ระบุ
  // ถ้าปล่อยว่างไว้ จะใช้ 2 งวดกับทุกบริษัทในเครือ
  const biCompRaw = (customer.bi_monthly_company_code || '').trim().toUpperCase();
  const biCompList = biCompRaw ? biCompRaw.split(',').map((c: string) => c.trim()).filter(Boolean) : [];
  const compUpper = (companyCode || '').trim().toUpperCase();

  const isBiMonthlyApplicable = customer.payment_terms_mode === 'bi_monthly' &&
    (biCompList.length === 0 || 
     (compUpper && (
       biCompList.includes(compUpper) ||
       (biCompList.includes('TMC') && (compUpper === 'TM' || compUpper === 'TCM' || compUpper === 'TMC')) ||
       (biCompList.includes('TRM') && (compUpper === 'TR' || compUpper === 'TRM')) ||
       (biCompList.includes('TCI') && (compUpper === 'TI' || compUpper === 'TCI'))
     )));

  if (isBiMonthlyApplicable) {
    const cutoff = customer.cutoff_day_1 || 15;
    const isFirstInstallment = installmentNo === 1 || (installmentNo == null && date.getDate() <= cutoff);
    if (isFirstInstallment) {
      // งวดที่ 1: บิลวันที่ 1-15
      dueDay = customer.payment_due_day || 15;
      offset = customer.payment_month_offset !== null && customer.payment_month_offset !== undefined ? customer.payment_month_offset : 0;
    } else {
      // งวดที่ 2: บิลวันที่ 16 เป็นต้นไป
      dueDay = customer.payment_due_day_2 || 30;
      offset = customer.payment_month_offset_2 !== null && customer.payment_month_offset_2 !== undefined ? customer.payment_month_offset_2 : 0;
    }
  } else if (customer.payment_terms_mode === 'bi_monthly') {
    // กรณีลูกค้าเป็น bi_monthly แต่ขายโดยบริษัทอื่นที่ไม่ได้ระบุ -> จ่ายเป็นก้อนเดียว (สิ้นเดือน/งวดหลัง)
    dueDay = customer.payment_due_day_2 || 30;
    offset = customer.payment_month_offset_2 !== null && customer.payment_month_offset_2 !== undefined ? customer.payment_month_offset_2 : (customer.payment_month_offset !== null && customer.payment_month_offset !== undefined ? customer.payment_month_offset : 1);
  }

  if (!dueDay) return null;

  date.setDate(1); 
  date.setMonth(date.getMonth() + offset);
  
  // หาวันสุดท้ายของเดือนนั้น
  const lastDayOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const targetDay = Math.min(dueDay, lastDayOfMonth);
  date.setDate(targetDay);
  
  // เช็ควันหยุด (เสาร์-อาทิตย์)
  const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    if (weekendRule === 'shift_friday') {
      date.setDate(date.getDate() - (dayOfWeek === 6 ? 1 : 2));
    } else if (weekendRule === 'shift_monday') {
      date.setDate(date.getDate() + (dayOfWeek === 6 ? 2 : 1));
    } else if (weekendRule === 'next_month') {
      date.setMonth(date.getMonth() + 1);
      const nextLastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      date.setDate(Math.min(dueDay, nextLastDay));
    }
  }
  
  return date;
};

/**
 * คำนวณวันที่ออกใบเสร็จ จากเงื่อนไขของลูกค้า (เช่น Isuzu Fix วันที่ 30 ถอยหลังเป็นวันศุกร์)
 */
export const calculateReceiptDate = (baseDate: Date, customer: any): Date | null => {
  if (!customer) return new Date(baseDate);
  const rule = customer.receipt_date_rule || 'billing_date';
  if (rule === 'billing_date') {
    return new Date(baseDate);
  }
  if (rule === 'today') {
    return new Date();
  }

  const date = new Date(baseDate);
  const lastDayOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

  let targetDay = lastDayOfMonth;
  if (rule === 'fixed_day') {
    const fixed = customer.receipt_fixed_day || 30;
    targetDay = Math.min(fixed, lastDayOfMonth);
  } else if (rule === 'end_of_month') {
    targetDay = lastDayOfMonth;
  }

  date.setDate(targetDay);

  // เช็ควันหยุดเสาร์-อาทิตย์
  const dayOfWeek = date.getDay();
  const weekendRule = customer.receipt_weekend_rule || 'shift_friday';
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    if (weekendRule === 'shift_friday') {
      // ถอยหลังให้เป็นวันศุกร์ ไม่ให้ข้ามเดือน
      date.setDate(date.getDate() - (dayOfWeek === 6 ? 1 : 2));
    } else if (weekendRule === 'shift_monday') {
      date.setDate(date.getDate() + (dayOfWeek === 6 ? 2 : 1));
    }
  }

  return date;
};

/**
 * สร้างเลขที่ใบเสร็จ Auto-Generate แยก Run ตามบริษัทและปี (ไม่ใส่รหัสบริษัทนำหน้า)
 * รูปแบบ: YYYYXXXX (เช่น TRM: 20260001, 20260002 ... / AGS: 20260001, 20260002 ...)
 */
export const generateReceiptNo = async (
  targetDate?: Date | string | null,
  reservedCountersByKey?: Map<string, number>,
  companyCode?: string | null
): Promise<string> => {
  const refDate = targetDate ? new Date(targetDate) : new Date();
  const year = !isNaN(refDate.getTime()) ? refDate.getFullYear() : new Date().getFullYear();
  const cleanCompany = String(companyCode || '').trim().toUpperCase();
  const yearPrefix = String(year);
  const counterKey = `${cleanCompany || 'GLOBAL'}-${year}`;

  let nextCounter: number;

  if (reservedCountersByKey && reservedCountersByKey.has(counterKey)) {
    nextCounter = reservedCountersByKey.get(counterKey)! + 1;
    reservedCountersByKey.set(counterKey, nextCounter);
  } else {
    const whereClause: any = {
      receipt_no: {
        [Op.like]: `${yearPrefix}%`,
      },
    };
    if (cleanCompany) {
      whereClause.company_code = cleanCompany;
    }

    const existingReceipts = await Receipt.findAll({
      attributes: ['receipt_no'],
      where: whereClause,
      group: ['receipt_no'],
      raw: true,
    });

    let maxSeq = 0;
    const seqRegex = new RegExp(`^${yearPrefix}(\\d{4,})$`);
    for (const row of existingReceipts as Array<{ receipt_no: string }>) {
      const match = String(row.receipt_no || '').trim().match(seqRegex);
      if (match) {
        const seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    }

    nextCounter = maxSeq + 1;
    if (reservedCountersByKey) {
      reservedCountersByKey.set(counterKey, nextCounter);
    }
  }

  return `${yearPrefix}${String(nextCounter).padStart(4, '0')}`;
};

/**
 * แปลง Excel serial date → JS Date
 * Excel serial date: จำนวนวันนับจาก 1900-01-01
 */
const excelSerialToDate = (serial: number): Date => {
  // Excel serial date epoch: 1900-01-01 = serial 1
  // แต่ Excel มี bug คือนับวันที่ 29 Feb 1900 ที่ไม่มีจริง → ลด 1 สำหรับ serial > 59
  const utcDays = Math.floor(serial - 25569);
  return new Date(utcDays * 86400 * 1000);
};

/**
 * อ่านข้อมูลจากทุก Sheet ใน Excel
 * โครงสร้างจริงของไฟล์:
 *   Row 0: ชื่อบริษัท (เช่น "THAI RADIATOR MANUFACTURING CO.,LTD.")
 *   Row 1: ชื่อ register (เช่น "REGISTER OF INVOICE AUG 2026")
 *   Row 2: Header → Item | Code | Customer Name | No.Invoice | Date | Total | PO.No.
 *   Row 3+: ข้อมูลจริง
 *   แถวสรุปยอด: Item=null แต่มี Total → ข้าม
 *   แถวว่าง: ข้าม
 */
const parseExcelFile = (buffer: Buffer) => {
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const allRows: Array<{
    company_name: string;
    company_code: string;
    customer_code: string;
    customer_name: string;
    invoice_no: string;
    date: Date;
    total: number;
    po_no: string;
  }> = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet['!ref']) continue;

    // อ่าน raw data เป็น array of arrays
    const rawData: any[][] = xlsx.utils.sheet_to_json(sheet, { header: 1 });

    if (rawData.length < 3) continue; // ต้องมีอย่างน้อย 3 แถว (ชื่อบริษัท, register, header)

    // Row 0: ชื่อบริษัท
    const companyName = String(rawData[0]?.[0] || sheetName).trim();
    // Sheet name = รหัสย่อบริษัท
    const companyCode = sheetName.trim();

    // Row 2: Header → หา index ของแต่ละคอลัมน์
    const headerRow = rawData[2] || [];
    const headerMap: Record<string, number> = {};
    headerRow.forEach((cell: any, idx: number) => {
      if (cell) {
        const key = String(cell).trim().toLowerCase().replace(/[\s.]+/g, '_');
        headerMap[key] = idx;
      }
    });

    // หา column index
    const itemIdx = headerMap['item'] ?? 0;
    const codeIdx = headerMap['code'] ?? 1;
    const customerNameIdx = headerMap['customer_name'] ?? 2;
    const invoiceIdx = headerMap['no_invoice'] ?? headerMap['noinvoice'] ?? headerMap['invoice'] ?? 3;
    const dateIdx = headerMap['date'] ?? 4;
    const totalIdx = headerMap['total'] ?? 5;
    const poIdx = headerMap['po_no_'] ?? headerMap['po_no'] ?? headerMap['pono'] ?? 6;

    // Row 3+: ข้อมูลจริง
    for (let i = 3; i < rawData.length; i++) {
      const row = rawData[i];
      if (!row || row.length === 0) continue; // แถวว่าง

      const item = row[itemIdx];
      const customerCode = row[codeIdx];
      const invoiceNo = row[invoiceIdx];

      // ข้ามแถวสรุปยอด (Item เป็น null/undefined แต่ Total มีค่า)
      if (item == null || item === '') continue;
      // ข้ามแถวที่ไม่มี invoice
      if (!invoiceNo) continue;

      // แปลงวันที่
      let parsedDate = new Date();
      const rawDate = row[dateIdx];
      if (typeof rawDate === 'number') {
        parsedDate = excelSerialToDate(rawDate);
      } else if (typeof rawDate === 'string') {
        const d = new Date(rawDate);
        if (!isNaN(d.getTime())) parsedDate = d;
      }

      allRows.push({
        company_name: companyName,
        company_code: companyCode,
        customer_code: String(customerCode || ''),
        customer_name: String(row[customerNameIdx] || ''),
        invoice_no: String(invoiceNo),
        date: parsedDate || new Date(),
        total: parseFloat(String(row[totalIdx] || 0)) || 0,
        po_no: String(row[poIdx] || ''),
      });
    }
  }

  return allRows;
};

/**
 * ดึงชื่อ-นามสกุลจริงของผู้ใช้งานจาก Token หรือจากฐานข้อมูล User
 */
export const resolveCreatorName = async (req: Request): Promise<string | null> => {
  const authUser = (req as AuthRequest).user;
  if (!authUser) return null;

  // 1. ถ้ามี firstname ใน JWT payload แล้ว
  if (authUser.firstname) {
    const fullName = `${authUser.firstname} ${authUser.lastname || ''}`.trim();
    if (fullName) return fullName;
  }

  // 2. ถ้าไม่มีใน payload ให้ดึงจากฐานข้อมูล User
  try {
    const user = authUser.id
      ? await User.findByPk(authUser.id)
      : (authUser.email ? await User.findOne({ where: { email: authUser.email } }) : null);

    if (user && user.firstname) {
      const fullName = `${user.firstname} ${user.lastname || ''}`.trim();
      if (fullName) return fullName;
    }
  } catch (err) {
    console.error('Error resolving creator name:', err);
  }

  return authUser.email || null;
};

/**
 * ดึง Map การจับคู่ email/id ของผู้ใช้เข้ากับชื่อ-นามสกุลจริง
 */
const getUserFullNameMap = async (): Promise<Map<string, string>> => {
  const userMap = new Map<string, string>();
  try {
    const users = await User.findAll({ attributes: ['id', 'email', 'firstname', 'lastname'] });
    for (const u of users) {
      const fullName = `${u.firstname || ''} ${u.lastname || ''}`.trim();
      if (fullName) {
        if (u.email) userMap.set(u.email.toLowerCase(), fullName);
        userMap.set(String(u.id), fullName);
      }
    }
  } catch (err) {
    console.error('Error fetching users for name map:', err);
  }
  return userMap;
};

const formatReceiptCreator = (nameOrEmail: string | null, userMap: Map<string, string>): string | null => {
  if (!nameOrEmail) return null;
  const lower = nameOrEmail.trim().toLowerCase();
  if (userMap.has(lower)) {
    return userMap.get(lower)!;
  }
  return nameOrEmail;
};

/**
 * POST /api/receipts/upload
 * รับไฟล์ Excel แล้วอ่านข้อมูลจากทุก Sheet บันทึกลงฐานข้อมูล
 */
export const uploadExcel = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'ไม่พบไฟล์ที่อัปโหลด กรุณาเลือกไฟล์ Excel' });
      return;
    }

    const rows = parseExcelFile(req.file.buffer);

    if (rows.length === 0) {
      res.status(400).json({ success: false, error: 'ไม่พบข้อมูล Invoice ในไฟล์ Excel (ตรวจสอบว่าไฟล์มีโครงสร้างถูกต้อง)' });
      return;
    }

    // จัดกลุ่มตาม customer_code และ company_code
    const receiptsToInsert = [];
    const uniqueCompanies = new Map<string, string>();
    const uniqueCustomers = new Map<string, string>();

    const creatorName = await resolveCreatorName(req);
    const reservedCounters = new Map<string, number>();
    let currentCustomerCode = rows[0]?.customer_code;
    let currentCompanyCode = rows[0]?.company_code;
    let currentReceiptNo = await generateReceiptNo(new Date(), reservedCounters, currentCompanyCode);

    for (const row of rows) {
      if (row.customer_code !== currentCustomerCode || row.company_code !== currentCompanyCode) {
        currentCustomerCode = row.customer_code;
        currentCompanyCode = row.company_code;
        currentReceiptNo = await generateReceiptNo(new Date(), reservedCounters, currentCompanyCode);
      }
      
      receiptsToInsert.push({
        ...row,
        receipt_no: currentReceiptNo,
        created_by: creatorName
      });

      // เก็บรายชื่อบริษัทที่ไม่ซ้ำ
      if (!uniqueCompanies.has(row.company_code)) {
        uniqueCompanies.set(row.company_code, row.company_name);
      }

      // เก็บรายชื่อลูกค้าที่ไม่ซ้ำ
      if (!uniqueCustomers.has(row.customer_code)) {
        uniqueCustomers.set(row.customer_code, row.customer_name);
      }
    }

    // บันทึกหรืออัปเดตข้อมูลลงตาราง Company
    for (const [code, name] of uniqueCompanies) {
      await Company.findOrCreate({
        where: { company_code: code },
        defaults: { 
          company_code: code, 
          company_name: name 
        }
      });
    }

    // บันทึกหรืออัปเดตข้อมูลลงตาราง Customer
    for (const [code, name] of uniqueCustomers) {
      await Customer.findOrCreate({
        where: { customer_code: code },
        defaults: {
          customer_code: code,
          customer_name: name
        }
      });
    }

    // บันทึกลงฐานข้อมูลใบเสร็จ
    const createdReceipts = await Receipt.bulkCreate(receiptsToInsert);

    // สรุปจำนวนต่อ Sheet/Company
    const summary: Record<string, number> = {};
    for (const r of receiptsToInsert) {
      summary[r.company_code] = (summary[r.company_code] || 0) + 1;
    }
    const uniqueReceiptsCount = new Set(createdReceipts.map(r => r.receipt_no)).size;

    res.status(200).json({
      success: true,
      message: `สร้างบิลใบเสร็จสำเร็จจำนวน ${uniqueReceiptsCount} บิล (รวม ${createdReceipts.length} รายการ Invoice)`,
      count: uniqueReceiptsCount,
      summary,
      data: createdReceipts,
    });
  } catch (error) {
    console.error('Error processing excel file:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
  }
};

/**
 * PATCH /api/receipts/:receipt_no/toggle-close
 * Supports 3-step workflow status: 'pending' | 'acknowledged' | 'closed'
 * (also backwards-compatible with { is_closed: boolean })
 */
export const toggleReceiptClosed = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_no } = req.params;
    const { is_closed, status, company_code: bodyComp } = req.body as {
      is_closed?: boolean;
      status?: 'pending' | 'acknowledged' | 'closed';
      company_code?: string;
    };
    const compCode = String(bodyComp || req.query.company_code || '').trim().toUpperCase();
    const rcptWhere: any = { receipt_no };
    if (compCode) rcptWhere.company_code = compCode;

    const receipts = await Receipt.findAll({ where: rcptWhere });
    
    if (!receipts || receipts.length === 0) {
      res.status(404).json({ success: false, error: 'ไม่พบใบเสร็จนี้' });
      return;
    }

    const targetStatus: 'pending' | 'acknowledged' | 'closed' =
      status === 'pending' || status === 'acknowledged' || status === 'closed'
        ? status
        : (is_closed ? 'closed' : 'pending');

    const updatePayload: any = {};
    let updatedCreator: string | null = receipts[0].created_by || null;
    let nextClosed = false;
    let message = '';

    if (targetStatus === 'pending') {
      nextClosed = false;
      updatePayload.is_closed = false;
      updatePayload.created_by = null;
      updatedCreator = null;
      message = 'เปลี่ยนสถานะเป็นรอการเงินตรวจสอบ (ลบชื่อผู้รับผิดชอบออกแล้ว)';
    } else if (targetStatus === 'acknowledged') {
      nextClosed = false;
      updatePayload.is_closed = false;
      const financeCreator = await resolveCreatorName(req);
      if (financeCreator) {
        updatePayload.created_by = financeCreator;
        updatedCreator = financeCreator;
      }
      message = 'การเงินรับทราบและรับจัดทำเรียบร้อยแล้ว';
    } else {
      nextClosed = true;
      updatePayload.is_closed = true;
      const financeCreator = await resolveCreatorName(req);
      if (financeCreator) {
        updatePayload.created_by = financeCreator;
        updatedCreator = financeCreator;
      }
      message = 'เปลี่ยนสถานะเป็นส่งลูกค้าเรียบร้อยแล้ว';
    }

    await Receipt.update(
      updatePayload,
      { where: rcptWhere }
    );

    const userMap = await getUserFullNameMap();
    const formattedCreator = formatReceiptCreator(updatedCreator, userMap);

    res.status(200).json({
      success: true,
      message,
      data: {
        receipt_no,
        status: targetStatus,
        is_closed: nextClosed,
        created_by: formattedCreator,
      },
    });
  } catch (error) {
    console.error('Error toggling receipt status:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตสถานะ' });
  }
};

/**
 * GET /api/receipts/:receipt_no
 * ดึงรายละเอียดใบเสร็จพร้อมรายการทั้งหมด
 */
export const getReceiptByNo = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_no } = req.params;
    const compCode = String(req.query.company_code || '').trim().toUpperCase();
    const rcptWhere: any = { receipt_no };
    if (compCode) rcptWhere.company_code = compCode;

    const items = await Receipt.findAll({
      where: rcptWhere,
      order: [['id', 'ASC']]
    });

    if (!items || items.length === 0) {
      res.status(404).json({ success: false, error: 'ไม่พบใบเสร็จนี้' });
      return;
    }

    const userMap = await getUserFullNameMap();

    // Check if linked to Billing Note or Statement
    let linkedBillingNo: string | null = null;
    let linkedBillingId: number | null = null;
    let linkedStatementInfo: any = null;

    try {
      const bn = await BillingNote.findOne({
        where: { receipt_no },
        attributes: ['id', 'billing_no', 'type'],
      });
      if (bn) {
        linkedBillingNo = bn.billing_no;
        linkedBillingId = bn.id;
      } else {
        const inv = await ArInvoice.findOne({
          where: { receipt_no },
          attributes: ['id', 'invoice_no', 'billing_group_id', 'customer_code', 'invoice_date'],
        });
        if (inv) {
          const bgId = inv.billing_group_id || '';
          let month = '';
          if (inv.invoice_date) {
            month = String(inv.invoice_date).substring(0, 7);
          }
          linkedStatementInfo = {
            statement_group_id: bgId || `STMT-${inv.customer_code}-${month.replace('-', '')}`,
            statement_month: month,
            statement_customer_code: inv.customer_code,
          };
        }
      }
    } catch (e) {
      console.error('Error fetching source for receipt:', e);
    }

    const formattedItems = items.map((item) => {
      const json = item.toJSON();
      return {
        ...json,
        created_by: formatReceiptCreator(json.created_by, userMap),
        billing_no: linkedBillingNo,
        billing_note_id: linkedBillingId,
        statement_group_id: linkedStatementInfo?.statement_group_id,
        statement_month: linkedStatementInfo?.statement_month,
        statement_customer_code: linkedStatementInfo?.statement_customer_code,
      };
    });

    res.status(200).json({ success: true, data: formattedItems });
  } catch (error) {
    console.error('Error fetching receipt:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการดึงข้อมูล' });
  }
};

/**
 * POST /api/receipts
 * สร้างใบเสร็จใหม่แบบ manual
 */
export const createReceipt = async (req: Request, res: Response): Promise<void> => {
  try {
    const { company_code, company_name, customer_code, customer_name, items, payment_method, bank_name, branch, bank_account_no, cheque_no, cheque_date, receipt_date, expected_date: bodyExpectedDate, billing_note_id, billing_no } = req.body;
    
    if (!items || items.length === 0) {
      res.status(400).json({ success: false, error: 'ต้องมีรายการ Invoice อย่างน้อย 1 รายการ' });
      return;
    }

    const receiptNo = await generateReceiptNo(receipt_date || new Date(), undefined, company_code);
    
    // ดึงเงื่อนไขลูกค้า
    const customer = await Customer.findOne({ where: { customer_code } });
    const rDate = receipt_date ? new Date(receipt_date) : (customer ? calculateReceiptDate(new Date(items[0].date), customer)! : new Date(items[0].date));
    let expected_date = bodyExpectedDate ? new Date(bodyExpectedDate) : null;
    
    if (!expected_date) {
      expected_date = customer ? calculateExpectedDate(rDate, customer, company_code) : null;
    }
    
    const creatorName = await resolveCreatorName(req);

    const receiptsToInsert = items.map((item: any) => ({
      company_name,
      company_code,
      customer_code,
      customer_name,
      invoice_no: item.invoice_no,
      date: typeof item.date === 'string' ? item.date.split('T')[0] : (item.date instanceof Date ? item.date.toISOString().split('T')[0] : String(item.date)),
      total: Number(item.total),
      po_no: item.po_no || '',
      receipt_no: receiptNo,
      payment_method: payment_method || null,
      bank_name: bank_name || null,
      branch: branch || null,
      bank_account_no: bank_account_no || null,
      cheque_no: cheque_no || null,
      cheque_date: cheque_date ? new Date(cheque_date) : null,
      receipt_date: receipt_date ? new Date(receipt_date) : null,
      expected_date: expected_date,
      created_by: creatorName
    }));

    const created = await Receipt.bulkCreate(receiptsToInsert);

    // If generated from a billing note, link receipt_no to the billing note
    if (billing_note_id || billing_no) {
      const bnWhere: any = {};
      if (billing_note_id) bnWhere.id = billing_note_id;
      else if (billing_no) bnWhere.billing_no = billing_no;

      await BillingNote.update(
        {
          receipt_no: receiptNo,
          status: 'paid',
        },
        { where: bnWhere }
      );
    }

    res.status(201).json({ success: true, message: 'สร้างใบเสร็จสำเร็จ', receipt_no: receiptNo, data: created });
  } catch (error) {
    console.error('Error creating receipt:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการสร้างใบเสร็จ' });
  }
};

/**
 * PUT /api/receipts/:receipt_no
 * อัปเดตใบเสร็จ
 */
export const updateReceipt = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_no } = req.params;
    const { company_code, company_name, customer_code, customer_name, items, payment_method, bank_name, branch, bank_account_no, cheque_no, cheque_date, receipt_date, expected_date: bodyExpectedDate } = req.body;

    if (!items || items.length === 0) {
      res.status(400).json({ success: false, error: 'ต้องมีรายการ Invoice อย่างน้อย 1 รายการ' });
      return;
    }

    // ดึง existing เพื่อดู expected_date เดิม (ถ้ามี) และอัปเดต created_by เป็นผู้แก้ไขปัจจุบัน (ฝ่ายการเงิน)
    const targetComp = String(req.query.company_code || company_code || '').trim().toUpperCase();
    const rcptWhere: any = { receipt_no };
    if (targetComp) rcptWhere.company_code = targetComp;

    const existing = await Receipt.findOne({ where: rcptWhere });
    const creatorName = (await resolveCreatorName(req)) || existing?.created_by || null;
    
    // เรียงลำดับความสำคัญ: req.body > existing > auto-calculate
    let existingExpectedDate = null;
    if (bodyExpectedDate !== undefined) {
      existingExpectedDate = bodyExpectedDate ? new Date(bodyExpectedDate) : null;
    } else if (existing?.expected_date) {
      existingExpectedDate = existing.expected_date;
    } else {
      const customer = await Customer.findOne({ where: { customer_code } });
      const rDate = receipt_date ? new Date(receipt_date) : (customer ? calculateReceiptDate(new Date(items[0].date), customer)! : new Date(items[0].date));
      existingExpectedDate = customer ? calculateExpectedDate(rDate, customer, company_code) : null;
    }

    // ลบรายการเดิมเฉพาะบริษัทและเลขที่ใบเสร็จนี้ทิ้ง แล้ว insert ใหม่
    await Receipt.destroy({ where: rcptWhere });

    const receiptsToInsert = items.map((item: any) => ({
      company_name,
      company_code,
      customer_code,
      customer_name,
      invoice_no: item.invoice_no,
      date: typeof item.date === 'string' ? item.date.split('T')[0] : (item.date instanceof Date ? item.date.toISOString().split('T')[0] : String(item.date)),
      total: Number(item.total),
      po_no: item.po_no || '',
      receipt_no,
      payment_method: payment_method || null,
      bank_name: bank_name || null,
      branch: branch || null,
      bank_account_no: bank_account_no || null,
      cheque_no: cheque_no || null,
      cheque_date: cheque_date ? new Date(cheque_date) : null,
      receipt_date: receipt_date ? new Date(receipt_date) : null,
      expected_date: existingExpectedDate,
      created_by: creatorName,
    }));

    const created = await Receipt.bulkCreate(receiptsToInsert);
    res.status(200).json({ success: true, message: 'อัปเดตใบเสร็จสำเร็จ', data: created });
  } catch (error) {
    console.error('Error updating receipt:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตใบเสร็จ' });
  }
};

/**
 * อัตโนมัติ: สร้างใบเสร็จรับเงินเมื่อใบวางบิลได้รับการ Confirm
 */
export const createReceiptFromBillingNote = async (
  billingNote: BillingNote,
  creatorName?: string | null
): Promise<string> => {
  // หากมี receipt_no อยู่แล้วและพบข้อมูลในตาราง ให้ส่งเลขเดิมกลับ
  if (billingNote.receipt_no) {
    const existing = await Receipt.findOne({
      where: {
        receipt_no: billingNote.receipt_no,
        company_code: billingNote.company_code,
      },
    });
    if (existing) {
      return billingNote.receipt_no;
    }
  }

  // 1. สร้างเลขที่ใบเสร็จแยกตามบริษัท (เช่น TCI20260001, TRM20260001)
  const receiptNo = await generateReceiptNo(billingNote.billing_date || new Date(), undefined, billingNote.company_code);

  // 2. ดึงข้อมูลบริษัทและลูกค้า
  const [customer, company] = await Promise.all([
    Customer.findOne({ where: { customer_code: billingNote.customer_code } }),
    Company.findOne({
      where: {
        [Op.or]: [
          { company_code: billingNote.company_code },
          { company_code: { [Op.like]: `${billingNote.company_code}%` } },
        ],
      },
    }),
  ]);

  const companyName = company?.company_name || billingNote.company_code;

  // 3. ข้อมูลการเงิน/ธนาคารจาก Company Master
  const paymentMethod = company?.bank_name || company?.bank_account_no ? 'transfer' : 'transfer';
  const bankName = company?.bank_name || null;
  const branch = company?.branch || null;
  const bankAccountNo = company?.bank_account_no || null;

  // 4. วันที่ออกบิล และวันที่คาดว่าจะได้รับเงิน
  const baseDate = billingNote.billing_date ? new Date(billingNote.billing_date) : new Date();
  const rDate = customer ? calculateReceiptDate(baseDate, customer) || baseDate : baseDate;
  const expectedDate = customer ? calculateExpectedDate(rDate, customer, billingNote.company_code) : null;

  // 5. เตรียมรายการ Invoices
  let rawItems: any[] = [];
  if (Array.isArray(billingNote.items) && billingNote.items.length > 0) {
    rawItems = billingNote.items;
  } else if (typeof (billingNote.items as any) === 'string') {
    try {
      rawItems = JSON.parse(billingNote.items as any);
    } catch {
      rawItems = [];
    }
  }

  if (rawItems.length === 0 && billingNote.invoice_ids) {
    let ids: number[] = [];
    if (Array.isArray(billingNote.invoice_ids)) {
      ids = billingNote.invoice_ids;
    } else if (typeof (billingNote.invoice_ids as any) === 'string') {
      try {
        ids = JSON.parse(billingNote.invoice_ids as any);
      } catch {
        ids = [];
      }
    }
    if (ids.length > 0) {
      const invs = await ArInvoice.findAll({
        where: { id: { [Op.in]: ids } },
        order: [
          ['invoice_date', 'ASC'],
          ['invoice_no', 'ASC'],
        ],
      });
      rawItems = invs.map((inv) => ({
        invoice_no: inv.invoice_no,
        invoice_date: inv.invoice_date,
        total: Number(inv.total || 0),
        po_no: (inv as any).po_no || '',
      }));
    }
  }

  // หาก creatorName เป็น null แปลว่า AR สร้างมารอไว้ (รอฝ่ายการเงินมารับจัดทำ/ส่งลูกค้า)
  const effectiveCreator = creatorName !== undefined ? creatorName : null;
  let receiptsToInsert: any[] = [];

  if (rawItems.length > 0) {
    receiptsToInsert = rawItems.map((item: any) => ({
      company_name: companyName,
      company_code: billingNote.company_code,
      customer_code: billingNote.customer_code,
      customer_name: billingNote.customer_name,
      invoice_no: item.invoice_no || billingNote.billing_no,
      date: item.invoice_date ? String(item.invoice_date).split('T')[0] : (billingNote.billing_date ? String(billingNote.billing_date).split('T')[0] : new Date().toISOString().split('T')[0]),
      total: Number(item.total || 0),
      po_no: item.po_no || '',
      receipt_no: receiptNo,
      payment_method: paymentMethod,
      bank_name: bankName,
      branch: branch,
      bank_account_no: bankAccountNo,
      cheque_no: null,
      cheque_date: null,
      receipt_date: rDate,
      expected_date: expectedDate,
      created_by: effectiveCreator,
    }));
  } else {
    receiptsToInsert = [
      {
        company_name: companyName,
        company_code: billingNote.company_code,
        customer_code: billingNote.customer_code,
        customer_name: billingNote.customer_name,
        invoice_no: billingNote.billing_no,
        date: billingNote.billing_date ? String(billingNote.billing_date).split('T')[0] : new Date().toISOString().split('T')[0],
        total: Number(billingNote.total || 0),
        po_no: billingNote.period_text || '',
        receipt_no: receiptNo,
        payment_method: paymentMethod,
        bank_name: bankName,
        branch: branch,
        bank_account_no: bankAccountNo,
        cheque_no: null,
        cheque_date: null,
        receipt_date: rDate,
        expected_date: expectedDate,
        created_by: effectiveCreator,
      },
    ];
  }

  // 6. บันทึกลงตาราง receipts
  await Receipt.bulkCreate(receiptsToInsert);

  // 7. อัปเดตผูกเลขที่ใบเสร็จลงใน billing_notes
  await billingNote.update({
    receipt_no: receiptNo,
    status: 'paid',
  });

  return receiptNo;
};

/**
 * ลบใบเสร็จที่เคยสร้างอัตโนมัติจากใบวางบิล (กรณีลูกค้ายกเลิก confirm)
 */
export const removeReceiptForBillingNote = async (billingNote: BillingNote): Promise<void> => {
  if (billingNote.receipt_no) {
    await Receipt.destroy({ where: { receipt_no: billingNote.receipt_no } });
    await billingNote.update({
      receipt_no: null,
      status: 'issued',
    });
  }
};

/**
 * POST /api/receipts/from-billing-note/:id
 * ฝ่ายการเงินกดออกใบเสร็จรับเงินจากใบวางบิลที่ AR/ลูกค้ายืนยันแล้ว
 */
export const issueReceiptFromBillingNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const idParam = String(req.params.id || '').trim();
    const isNum = !isNaN(Number(idParam)) && idParam !== '';
    const billingNote = await BillingNote.findOne({
      where: isNum ? { [Op.or]: [{ id: Number(idParam) }, { billing_no: idParam }] } : { billing_no: idParam },
    });

    if (!billingNote) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลใบวางบิล' });
      return;
    }

    if (billingNote.customer_confirm_status !== 'confirmed') {
      res.status(400).json({ success: false, error: 'ใบวางบิลนี้ยังไม่ได้รับการยืนยัน (Confirm) จาก AR/ลูกค้า' });
      return;
    }

    const financeCreatorName = (await resolveCreatorName(req)) || 'ฝ่ายการเงิน';
    const receiptNo = await createReceiptFromBillingNote(billingNote, financeCreatorName);

    const authUser = (req as AuthRequest).user;
    await recordLog(
      authUser?.id || null,
      authUser?.email || null,
      'CREATE_RECEIPT_FROM_BILLING_NOTE',
      'Receipt',
      receiptNo,
      `ฝ่ายการเงิน (${financeCreatorName}) ออกใบเสร็จเลขที่ ${receiptNo} จากใบวางบิล ${billingNote.billing_no}`,
      req.ip
    );

    res.status(201).json({
      success: true,
      receipt_no: receiptNo,
      message: `ออกใบเสร็จรับเงินเลขที่ ${receiptNo} เรียบร้อยแล้ว`,
    });
  } catch (error: any) {
    console.error('Error issuing receipt from billing note:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการออกใบเสร็จรับเงิน' });
  }
};

/**
 * GET /api/receipts
 * ดึงข้อมูลใบเสร็จทั้งหมด
 */
export const getReceipts = async (req: Request, res: Response): Promise<void> => {
  try {
    const { date, month, year } = req.query;
    const { Op } = require('sequelize');

    // Auto-sync: หากมีใบวางบิลที่ AR/ลูกค้า Confirm แล้วแต่ยังไม่มีใบเสร็จ ให้สร้างใบเสร็จมารอไว้ (created_by = null, is_closed = false)
    try {
      const unreceiptedConfirmed = await BillingNote.findAll({
        where: {
          customer_confirm_status: 'confirmed',
          [Op.or]: [{ receipt_no: null }, { receipt_no: '' }],
        },
      });
      for (const note of unreceiptedConfirmed) {
        await createReceiptFromBillingNote(note, null);
      }
    } catch (syncErr) {
      console.error('Error auto-syncing confirmed billing notes to receipts:', syncErr);
    }

    const whereClause: any = {};
    
    if (date) {
      // date = 'YYYY-MM-DD'
      const start = new Date(`${date}T00:00:00.000Z`);
      const end = new Date(`${date}T23:59:59.999Z`);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (month) {
      // month = 'YYYY-MM'
      const [y, m] = (month as string).split('-');
      const start = new Date(Number(y), Number(m) - 1, 1);
      const end = new Date(Number(y), Number(m), 0, 23, 59, 59, 999);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (year) {
      // year = 'YYYY'
      const start = new Date(Number(year), 0, 1);
      const end = new Date(Number(year), 11, 31, 23, 59, 59, 999);
      whereClause.createdAt = { [Op.between]: [start, end] };
    }

    const receipts = await Receipt.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
    });

    const userMap = await getUserFullNameMap();

    // ดึง ActualPayment แยกตาม (company_code, receipt_no) เพื่อไม่ให้เลขที่ใบเสร็จซ้ำข้ามบริษัทชนกัน
    const allReceiptNos = Array.from(new Set(receipts.map((r) => r.receipt_no).filter(Boolean)));
    const apByCompReceipt = new Map<string, any>();
    const apByReceiptFallback = new Map<string, any>();
    if (allReceiptNos.length > 0) {
      const apRows = await ActualPayment.findAll({
        where: { receipt_no: { [Op.in]: allReceiptNos } },
      });
      for (const ap of apRows) {
        const plain = ap.toJSON();
        const comp = String(plain.company_code || '').trim().toUpperCase();
        if (comp) {
          apByCompReceipt.set(`${comp}::${plain.receipt_no}`, plain);
        } else {
          apByReceiptFallback.set(plain.receipt_no, plain);
        }
      }
    }

    // ดึงยอดก่อน VAT และ VAT จริงจาก ar_invoices เพื่อใช้คำนวณสูตรรับเงินจริงให้แม่นยำ
    const allInvoiceNos = Array.from(
      new Set(receipts.map((r) => String(r.invoice_no || '').trim()).filter(Boolean))
    );
    const arAmountMap = new Map<string, { amount: number; vat: number; total: number }>();
    if (allInvoiceNos.length > 0) {
      try {
        const arRows = await ArInvoice.findAll({
          where: { invoice_no: { [Op.in]: allInvoiceNos } },
          attributes: ['invoice_no', 'amount', 'vat', 'total'],
        });
        for (const ar of arRows) {
          arAmountMap.set(String(ar.invoice_no).trim(), {
            amount: Number(ar.amount || 0),
            vat: Number(ar.vat || 0),
            total: Number(ar.total || 0),
          });
        }
      } catch (arErr) {
        console.error('Error loading ar_invoices amounts for receipts:', arErr);
      }
    }

    const groupedMap = new Map<string, any>();
    for (const r of receipts) {
      const compCode = String(r.company_code || '').trim().toUpperCase();
      const groupKey = `${compCode}::${r.receipt_no}`;
      const invKey = String(r.invoice_no || '').trim();
      const matchedAr = arAmountMap.get(invKey);
      const rTotal = Number(r.total || 0);
      const rSub = matchedAr ? matchedAr.amount : Math.round(((rTotal / 1.07) + Number.EPSILON) * 100) / 100;
      const rVat = matchedAr ? matchedAr.vat : Math.round(((rTotal - rSub) + Number.EPSILON) * 100) / 100;

      if (!groupedMap.has(groupKey)) {
        const matchedAp = apByCompReceipt.get(groupKey) || apByReceiptFallback.get(r.receipt_no) || null;
        groupedMap.set(groupKey, {
          ...r.toJSON(),
          actualPayment: matchedAp,
          created_by: formatReceiptCreator(r.created_by, userMap),
          invoice_count: 1,
          total: rTotal,
          subtotal_before_vat: rSub,
          vat_amount: rVat,
        });
      } else {
        const existing = groupedMap.get(groupKey);
        existing.invoice_count += 1;
        existing.total = Math.round(((existing.total + rTotal) + Number.EPSILON) * 100) / 100;
        existing.subtotal_before_vat = Math.round(((existing.subtotal_before_vat + rSub) + Number.EPSILON) * 100) / 100;
        existing.vat_amount = Math.round(((existing.vat_amount + rVat) + Number.EPSILON) * 100) / 100;
        if (existing.invoice_count <= 2) {
           existing.invoice_no += `, ${r.invoice_no}`;
        } else {
           existing.invoice_no = existing.invoice_no.split(' ...')[0] + ` ... (+${existing.invoice_count - 2} ใบ)`;
        }
      }
    }

    // Attach linked Billing Note reference if any (scoped by company_code + receipt_no)
    const receiptNos = Array.from(new Set(Array.from(groupedMap.values()).map((r) => r.receipt_no)));
    if (receiptNos.length > 0) {
      try {
        const billingNotes = await BillingNote.findAll({
          where: { receipt_no: { [Op.in]: receiptNos } },
          attributes: ['id', 'billing_no', 'company_code', 'receipt_no', 'type', 'created_by', 'contact_person'],
        });
        const bnMap = new Map<string, any>();
        for (const bn of billingNotes) {
          if (bn.receipt_no) {
            const bnKey = `${String(bn.company_code || '').trim().toUpperCase()}::${bn.receipt_no}`;
            bnMap.set(bnKey, {
              id: bn.id,
              billing_no: bn.billing_no,
              type: bn.type,
              prepared_by: formatReceiptCreator(bn.created_by ?? null, userMap) || bn.contact_person || null,
            });
          }
        }
        for (const r of groupedMap.values()) {
          const rKey = `${String(r.company_code || '').trim().toUpperCase()}::${r.receipt_no}`;
          const linkedBn = bnMap.get(rKey);
          if (linkedBn) {
            r.billing_note_id = linkedBn.id;
            r.billing_no = linkedBn.billing_no;
            r.billing_type = linkedBn.type;
            r.prepared_by = linkedBn.prepared_by;
          }
        }
      } catch (bnErr) {
        console.error('Error attaching billing notes to receipts:', bnErr);
      }

      // Attach linked Statement Invoice reference if any
      try {
        const arInvoices = await ArInvoice.findAll({
          where: { receipt_no: { [Op.in]: receiptNos } },
          attributes: ['id', 'invoice_no', 'receipt_no', 'billing_group_id', 'customer_code', 'customer_name', 'invoice_date'],
        });

        // Also identify statement customers
        const stmtCusts = await Customer.findAll({
          where: {
            [Op.or]: [
              { billing_method: { [Op.like]: '%statement%' } },
              { billing_method: { [Op.like]: '%both%' } },
              { customer_code: { [Op.like]: 'CLI%' } },
            ],
          },
          attributes: ['customer_code'],
        });
        const stmtCustSet = new Set(stmtCusts.map((c) => c.customer_code));

        const stmtMap = new Map<string, any>();
        for (const inv of arInvoices) {
          if (!inv.receipt_no) continue;
          const bgId = inv.billing_group_id || '';
          const isExplicitStmt = bgId.startsWith('STMT-') || bgId.startsWith('STATEMENT-');
          const isCustomerStmt = stmtCustSet.has(inv.customer_code);

          if (isExplicitStmt || isCustomerStmt) {
            let month = '';
            if (inv.invoice_date) {
              const dStr = String(inv.invoice_date).split('T')[0];
              const parts = dStr.split('-');
              if (parts.length >= 2) {
                month = `${parts[0]}-${parts[1]}`;
              }
            } else if (bgId.includes('-')) {
              const parts = bgId.split('-');
              if (parts.length >= 3 && parts[2].length === 6) {
                month = `${parts[2].substring(0, 4)}-${parts[2].substring(4, 6)}`;
              }
            }

            if (!stmtMap.has(inv.receipt_no)) {
              stmtMap.set(inv.receipt_no, {
                statement_group_id: isExplicitStmt ? bgId : `STMT-${inv.customer_code}-${month.replace('-', '')}`,
                statement_month: month,
                statement_customer_code: inv.customer_code,
                statement_customer_name: inv.customer_name,
              });
            }
          }
        }

        for (const r of groupedMap.values()) {
          // If already linked to a billing note, keep as billing note
          if (r.billing_no) continue;

          const linkedStmt = stmtMap.get(r.receipt_no);
          if (linkedStmt) {
            r.statement_group_id = linkedStmt.statement_group_id;
            r.statement_month = linkedStmt.statement_month;
            r.statement_customer_code = linkedStmt.statement_customer_code;
          }
        }
      } catch (stmtErr) {
        console.error('Error attaching statement info to receipts:', stmtErr);
      }
    }
    
    const groupedReceipts = Array.from(groupedMap.values());
    res.status(200).json({ success: true, data: groupedReceipts });
  } catch (error) {
    console.error('Error fetching receipts:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการดึงข้อมูลใบเสร็จ' });
  }
};

/**
 * DELETE /api/receipts/:id
 * ลบใบเสร็จ
 */
export const deleteReceipt = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const receipt = await Receipt.findByPk(id);

    if (!receipt) {
      res.status(404).json({ success: false, error: 'ไม่พบใบเสร็จที่ต้องการลบ' });
      return;
    }

    const receiptNo = receipt.receipt_no;
    const user = (req as AuthRequest).user;
    const reason = (req.body?.reason || req.query?.reason || 'ไม่ได้ระบุเหตุผล') as string;

    // ลบทุกบรรทัด (Invoice) ที่อยู่ในใบเสร็จเดียวกัน
    await Receipt.destroy({ where: { receipt_no: receiptNo } });

    // ปลดล็อกใบวางบิลที่ผูกกับใบเสร็จนี้ ให้กลับมาอยู่ในสถานะรอออกใบเสร็จ
    await BillingNote.update(
      { receipt_no: null, status: 'issued' },
      { where: { receipt_no: receiptNo } }
    );

    // ปลดล็อก AR Invoices ที่ผูกกับใบเสร็จนี้
    await ArInvoice.update(
      { receipt_no: null, status: 'imported' },
      { where: { receipt_no: receiptNo } }
    );

    // บันทึก Audit Log การยกเลิก/ลบใบเสร็จพร้อมเหตุผล
    await recordLog(
      user?.id || null,
      user?.email || null,
      'VOID_RECEIPT',
      'Receipt',
      receiptNo,
      `ยกเลิก/ลบใบเสร็จเลขที่ ${receiptNo} (เหตุผล: ${reason})`,
      req.ip
    );

    res.status(200).json({ success: true, message: 'ลบใบเสร็จสำเร็จ' });
  } catch (error) {
    console.error('Error deleting receipt:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการลบใบเสร็จ' });
  }
};

/**
 * GET /api/receipts/:receipt_no/export
 * ดาวน์โหลดใบเสร็จรูปแบบ Excel
 */
export const exportReceipt = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_no } = req.params;
    const compCode = String(req.query.company_code || '').trim().toUpperCase();
    const rcptWhere: any = { receipt_no };
    if (compCode) rcptWhere.company_code = compCode;
    const items = await Receipt.findAll({ where: rcptWhere });
    
    if (!items || items.length === 0) {
      res.status(404).json({ success: false, error: 'ไม่พบใบเสร็จ' });
      return;
    }

    const firstItem = items[0];
    const company = await Company.findOne({ where: { company_code: firstItem.company_code } });
    const customer = await Customer.findOne({ where: { customer_code: firstItem.customer_code } });

    // สร้าง Excel
    const workbook = xlsx.utils.book_new();
    
    const wsData: any[][] = [];
    
    // Header
    wsData.push(["", "", company?.company_name_th || "", "", "", "", "", "", ""]);
    wsData.push(["", "", company?.company_name || "", "", "ใบเสร็จรับเงิน", "", "เลขที่", "", ""]);
    wsData.push(["", "", company?.address || "", "", "RECEIPT", "", receipt_no, "", ""]);
    wsData.push([]);
    wsData.push(["", "", `Tel : ${company?.phone || '-'}   Fax : ${company?.fax || '-'}`, "", "วันที่ DATE", "", firstItem.date, "", ""]);
    wsData.push(["", "", `เลขประจำตัวผู้เสียภาษีอากร  ${company?.tax_id || '-'}`, "", "", "", "", "", ""]);
    wsData.push(["TO"]);
    wsData.push([customer?.customer_name || ""]);
    
    const customerAddress1 = customer?.address_street1 || "";
    const customerAddress2 = `${customer?.city || ''} ${customer?.state_tax || ''} ${customer?.zip_code || ''}`.trim();
    
    wsData.push([customerAddress1, "", "", "", "ชำระโดย", "เงินสด", "เช็ค", "โอนเข้าบัญชี", ""]);
    wsData.push([customerAddress2, "", "", "", "ธนาคาร", "", "สาขา", "", ""]);
    wsData.push([`${customer?.customer_code || ''} เลขประจำตัวผู้เสียภาษีอากร ${customer?.tax_id || '-'}`, "", "", "", "เลขที่เช็ค", "", "ลงวันที่", "", ""]);
    wsData.push([]);
    
    // Table Header
    wsData.push(["ลำดับ", "", "รายละเอียดใบส่งของ (DETAILS OF INVOICE)", "", "", "", "จำนวนเงิน", "", ""]);
    wsData.push(["ITEM", "", "NO.เลขที่", "", "วัน / เดือน / ปี", "", "AMOUNT", "", ""]);
    
    // Table Data
    let total = 0;
    items.forEach((item, index) => {
      wsData.push([
        index + 1, 
        "", 
        item.invoice_no, 
        "", 
        item.date, 
        "", 
        Number(item.total).toFixed(2), 
        "", 
        ""
      ]);
      total += Number(item.total);
    });
    
    let totalText = "";
    try {
      const { ThaiBaht } = require('thai-baht-text');
      totalText = ThaiBaht(total);
    } catch(e) {
      // fallback if require fails
      totalText = `(${total.toFixed(2)})`;
    }

    // Footer
    wsData.push([]);
    wsData.push(["", "BAHT", `( ${totalText} )`, "", "TOTAL", "", total.toFixed(2), "", "(  )"]);
    wsData.push([]);
    wsData.push(["", "ในกรณีชำระเงินด้วยเช็คหรือโอนเงินเข้าบัญชี ใบเสร็จรับเงิน ฉบับนี้จะสมบรูณ์ต่อเมื่อบริษัทฯ", "", "", "", "", "", "", ""]);
    wsData.push(["", "ได้รับการชำระเงินตามเช็คหรือโอนเงินเข้าบัญชีเรียบร้อยแล้ว และใบเสร็จรับเงินนี้ต้องมีลายเซ็น", "", "", "", "", "", "", ""]);
    wsData.push(["", "ของเจ้าหน้าที่ผู้ได้รับแต่งตั้ง หรือพนักงานรักษาเงิน หรือพนักงานเก็บเงินของบริษัทฯ จึงถูกต้อง", "", "", "", "----------------------------------------------", "", "", ""]);
    wsData.push(["", "", "", "", "", "ผู้รับเงิน", "", "", ""]);

    const worksheet = xlsx.utils.aoa_to_sheet(wsData);
    xlsx.utils.book_append_sheet(workbook, worksheet, "Receipt");
    
    const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    
    // บันทึก Audit Log การส่งออกใบเสร็จรับเงิน
    const user = (req as AuthRequest).user;
    await recordLog(
      user?.id || null,
      user?.email || null,
      'EXPORT_RECEIPT',
      'Receipt',
      receipt_no,
      `ส่งออกไฟล์ใบเสร็จรับเงินเลขที่ ${receipt_no} รูปแบบ Excel`,
      req.ip
    );

    res.setHeader('Content-Disposition', `attachment; filename="Receipt_${receipt_no}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
    
  } catch (error) {
    console.error('Error exporting receipt:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการสร้างไฟล์ใบเสร็จ' });
  }
};

/**
 * POST /api/receipts/collection-upload
 * อัปโหลดไฟล์ Excel แผนเก็บเงิน เพื่ออัปเดต expected_date
 */
export const uploadCollectionPlan = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'กรุณาอัปโหลดไฟล์ Excel' });
      return;
    }

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    // อ่านเป็น json โดยแปลง header เป็นตัวพิมพ์เล็กและไม่มีช่องว่าง เพื่อให้อ่านง่าย
    const rawData = xlsx.utils.sheet_to_json(sheet, { defval: '' });

    let updatedCount = 0;
    let notFoundCount = 0;

    // หาคอลัมน์ invoice_no และ expected_date แบบยืดหยุ่น
    for (const row of rawData as Record<string, any>[]) {
      // พยายามหา key ที่ใกล้เคียง 'invoice'
      const invoiceKey = Object.keys(row).find(k => k.toLowerCase().includes('invoice') || k.includes('เลขที่'));
      // พยายามหา key ที่สื่อถึงวันที่ (expected date, วันที่คาดว่า, วันที่)
      const dateKey = Object.keys(row).find(k => k.toLowerCase().includes('date') || k.includes('วัน'));

      if (invoiceKey && dateKey) {
        const invoiceNo = String(row[invoiceKey]).trim();
        const dateVal = row[dateKey];
        
        let expectedDate: Date | null = null;
        if (dateVal) {
          // วันที่จาก excel อาจเป็น number (serial date) หรือ string
          if (typeof dateVal === 'number') {
            expectedDate = new Date(Math.round((dateVal - 25569) * 86400 * 1000));
          } else {
            let dateStr = String(dateVal).trim();
            // จัดการกรณี DD/MM/YYYY
            const parts = dateStr.split('/');
            if (parts.length === 3 && parts[2].length === 4) {
              const p0 = parseInt(parts[0], 10);
              const p1 = parseInt(parts[1], 10);
              if (p0 > 12) {
                dateStr = `${parts[2]}-${parts[1]}-${parts[0]}`; // DD/MM/YYYY
              } else if (p1 > 12) {
                dateStr = `${parts[2]}-${parts[0]}-${parts[1]}`; // MM/DD/YYYY
              } else {
                dateStr = `${parts[2]}-${parts[1]}-${parts[0]}`; // Assume DD/MM/YYYY
              }
            }
            expectedDate = new Date(dateStr);
          }
        }

        if (invoiceNo && expectedDate && !isNaN(expectedDate.getTime())) {
          // อัปเดตตาราง Receipt ที่มี invoice_no หรือ receipt_no ตรงกัน
          const [affectedRows] = await Receipt.update(
            { expected_date: expectedDate },
            { 
              where: { 
                [Op.or]: [
                  { invoice_no: invoiceNo },
                  { receipt_no: invoiceNo }
                ]
              } 
            }
          );

          if (affectedRows > 0) {
            updatedCount += affectedRows;
          } else {
            notFoundCount++;
          }
        }
      }
    }

    res.status(200).json({ 
      success: true, 
      message: `นำเข้าแผนเก็บเงินสำเร็จ: อัปเดต ${updatedCount} รายการ, ไม่พบในระบบ ${notFoundCount} รายการ`
    });

  } catch (error) {
    console.error('Error uploading collection plan:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการนำเข้าไฟล์แผนเก็บเงิน' });
  }
};

/**
 * PATCH /api/receipts/:receipt_no/expected-date
 * อัปเดต expected_date ของใบเสร็จ
 */
export const updateReceiptExpectedDate = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_no } = req.params;
    const { expected_date, company_code: bodyComp } = req.body;
    const compCode = String(bodyComp || req.query.company_code || '').trim().toUpperCase();
    const rcptWhere: any = { receipt_no };
    if (compCode) rcptWhere.company_code = compCode;

    let parsedDate: Date | null = null;
    if (expected_date) {
      parsedDate = new Date(expected_date);
      if (isNaN(parsedDate.getTime())) {
        res.status(400).json({ success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' });
        return;
      }
    }

    const [affectedCount] = await Receipt.update(
      { expected_date: parsedDate },
      { where: rcptWhere }
    );

    if (affectedCount === 0) {
      res.status(404).json({ success: false, error: 'ไม่พบใบเสร็จนี้' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'อัปเดตวันที่คาดว่าจะได้รับเงินสำเร็จ',
      data: { receipt_no, expected_date: parsedDate }
    });
  } catch (error) {
    console.error('Error updating receipt expected date:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตวันที่คาดว่าจะได้รับเงิน' });
  }
};

/**
 * POST /api/receipts/batch-expected-date
 * อัปเดต expected_date หลายใบเสร็จพร้อมกัน
 */
export const batchUpdateExpectedDate = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_nos, expected_date } = req.body;

    if (!Array.isArray(receipt_nos) || receipt_nos.length === 0) {
      res.status(400).json({ success: false, error: 'กรุณาระบุเลขที่ใบเสร็จอย่างน้อย 1 รายการ' });
      return;
    }

    let parsedDate: Date | null = null;
    if (expected_date) {
      parsedDate = new Date(expected_date);
      if (isNaN(parsedDate.getTime())) {
        res.status(400).json({ success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' });
        return;
      }
    }

    const [affectedCount] = await Receipt.update(
      { expected_date: parsedDate },
      { where: { receipt_no: { [Op.in]: receipt_nos } } }
    );

    res.status(200).json({
      success: true,
      message: `อัปเดตวันที่สำเร็จทั้งหมด ${affectedCount} รายการ (${receipt_nos.length} ใบเสร็จ)`,
      data: { count: affectedCount, expected_date: parsedDate }
    });
  } catch (error) {
    console.error('Error batch updating expected date:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตวันที่แบบกลุ่ม' });
  }
};

