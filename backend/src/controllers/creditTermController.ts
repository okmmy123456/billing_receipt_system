import { Request, Response } from 'express';
import { CreditTerm } from '../models/CreditTerm';

export const initialCreditTermsList = [
  {
    code: '15EOM',
    description: '15 days after end of month',
    term_type: 'EOM' as const,
    days: 15,
    calculation_rule: 'วันสิ้นเดือนของ Invoice + 15 วัน',
  },
  {
    code: '180EOM',
    description: '180 days after end of month',
    term_type: 'EOM' as const,
    days: 180,
    calculation_rule: '180 วัน ไม่นับเดือนส่งของ จ่ายทุกสิ้นเดือน',
  },
  {
    code: '25EOM',
    description: '25 days after end of month',
    term_type: 'EOM' as const,
    days: 25,
    calculation_rule: '25 วัน ไม่นับเดือนส่งของ จ่ายทุกวันที่ 25',
  },
  {
    code: '30T/T',
    description: '30 Date from Invoice (After Inv Date)',
    term_type: 'AFTER_INV' as const,
    days: 30,
    calculation_rule: '30 วัน นับจากวันที่ใน B/L',
  },
  {
    code: '30EOM',
    description: '30 days after end of month',
    term_type: 'EOM' as const,
    days: 30,
    calculation_rule: '30 วัน ไม่นับเดือนส่งของ จ่ายทุกสิ้นเดือน',
  },
  {
    code: '30INV',
    description: '30 days after invoice date',
    term_type: 'AFTER_INV' as const,
    days: 30,
    calculation_rule: 'วันที่ Invoice + 30 วัน',
  },
  {
    code: '30E',
    description: '30d after monthend of delivery(inv) date',
    term_type: 'EOM' as const,
    days: 30,
    calculation_rule: 'วันสิ้นเดือนของ Invoice + 30 วัน',
  },
  {
    code: '45EOM',
    description: '45 days after end of month',
    term_type: 'EOM' as const,
    days: 45,
    calculation_rule: '45 วัน ไม่นับเดือนส่งของ จ่ายทุกวันที่ 15-20',
  },
  {
    code: '45INV',
    description: '45 days after invoice date',
    term_type: 'AFTER_INV' as const,
    days: 45,
    calculation_rule: 'วันที่ Invoice + 45 วัน',
  },
  {
    code: '60EOM',
    description: '60 days after end of month',
    term_type: 'EOM' as const,
    days: 60,
    calculation_rule: '60 วัน ไม่นับเดือนส่งของ จ่ายทุกสิ้นเดือน',
  },
  {
    code: '60INV',
    description: '60 days after invoice date',
    term_type: 'AFTER_INV' as const,
    days: 60,
    calculation_rule: '60 วัน นับจากวันที่ใน Invoice',
  },
  {
    code: '60E',
    description: '60d after monthend of delivery(inv) date',
    term_type: 'EOM' as const,
    days: 60,
    calculation_rule: 'วันสิ้นเดือนของ Invoice + 60 วัน',
  },
  {
    code: '90EOM',
    description: '90 days after end of month',
    term_type: 'EOM' as const,
    days: 90,
    calculation_rule: '90 วัน ไม่นับเดือนส่งของ จ่ายทุกสิ้นเดือน',
  },
  {
    code: '90INV',
    description: '90 days Invoice date',
    term_type: 'AFTER_INV' as const,
    days: 90,
    calculation_rule: 'วันที่ Invoice + 90 วัน',
  },
  {
    code: '90E',
    description: '90d after monthend of delivery(inv) date',
    term_type: 'EOM' as const,
    days: 90,
    calculation_rule: 'วันสิ้นเดือนของ Invoice + 90 วัน',
  },
  {
    code: 'CASH',
    description: 'Immediate due',
    term_type: 'IMMEDIATE' as const,
    days: 0,
    calculation_rule: 'จ่ายเงินสด (ครบกำหนดทันทีตามวันที่ออก Invoice)',
  },
  {
    code: '90LC',
    description: 'L/C at 90 Days after Sight',
    term_type: 'LC' as const,
    days: 90,
    calculation_rule: 'L/C นับ 90 วันหลังจากรับเอกสาร/เปิด L/C',
  },
  {
    code: '15LC',
    description: 'L/C at Sight',
    term_type: 'LC' as const,
    days: 15,
    calculation_rule: 'L/C at Sight (~15 วันหลังจากเปิด L/C)',
  },
  {
    code: '90TR',
    description: 'T/R  90 Days at Sight',
    term_type: 'TR' as const,
    days: 90,
    calculation_rule: 'Trust Receipt 90 วันหลังจากรับเอกสาร',
  },
  {
    code: '180TR',
    description: 'T/R 180 Days at Sight',
    term_type: 'TR' as const,
    days: 180,
    calculation_rule: 'Trust Receipt 180 วันหลังจากรับเอกสาร',
  },
  {
    code: '60TT',
    description: 'T/T at 60 Days',
    term_type: 'TT' as const,
    days: 60,
    calculation_rule: 'โอนเงิน T/T ภายใน 60 วันหลังจากออกบิล',
  },
  {
    code: '90TT',
    description: 'T/T at 90 Days',
    term_type: 'TT' as const,
    days: 90,
    calculation_rule: 'โอนเงิน T/T ภายใน 90 วันหลังจากออกบิล',
  },
  {
    code: 'TTADV',
    description: 'T/T in Advance',
    term_type: 'IMMEDIATE' as const,
    days: 0,
    calculation_rule: 'โอนเงินล่วงหน้าก่อนส่งมอบ / วันที่ออกบิล',
  },
  {
    code: '30TT',
    description: 'T/T Remittance',
    term_type: 'TT' as const,
    days: 30,
    calculation_rule: 'โอนเงิน T/T ภายใน 30 วันหลังจากออกบิล',
  },
];

/**
 * Seed initial credit terms into database if empty
 */
export async function autoSeedCreditTerms(): Promise<void> {
  try {
    const count = await CreditTerm.count();
    if (count === 0) {
      await CreditTerm.bulkCreate(initialCreditTermsList);
      console.log(`✅ Seeded ${initialCreditTermsList.length} Credit Terms successfully.`);
    }
  } catch (error: any) {
    console.error('Error auto-seeding Credit Terms:', error.message);
  }
}

/**
 * GET /api/credit-terms
 */
export const getCreditTerms = async (req: Request, res: Response): Promise<void> => {
  try {
    const terms = await CreditTerm.findAll({
      order: [
        ['term_type', 'ASC'],
        ['days', 'ASC'],
        ['code', 'ASC'],
      ],
    });
    res.json({
      success: true,
      total: terms.length,
      data: terms,
    });
  } catch (error: any) {
    console.error('Error fetching credit terms:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงข้อมูล Credit Terms: ' + error.message });
  }
};

/**
 * GET /api/credit-terms/:code
 */
export const getCreditTermByCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code } = req.params;
    const term = await CreditTerm.findOne({
      where: { code: code.trim().toUpperCase() },
    });
    if (!term) {
      res.status(404).json({ success: false, message: `ไม่พบข้อมูล Credit Term รหัส "${code}"` });
      return;
    }
    res.json({ success: true, data: term });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาด: ' + error.message });
  }
};

/**
 * POST /api/credit-terms
 */
export const createCreditTerm = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, description, term_type, days, calculation_rule } = req.body;
    if (!code || !description) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ Code และ Description' });
      return;
    }

    const existing = await CreditTerm.findOne({ where: { code: code.trim().toUpperCase() } });
    if (existing) {
      res.status(400).json({ success: false, message: `รหัส Credit Term "${code}" มีอยู่ในระบบแล้ว` });
      return;
    }

    const term = await CreditTerm.create({
      code: code.trim().toUpperCase(),
      description: description.trim(),
      term_type: term_type || 'EOM',
      days: parseInt(days, 10) || 0,
      calculation_rule: calculation_rule ? calculation_rule.trim() : null,
      is_active: true,
    });

    res.status(201).json({ success: true, message: 'สร้าง Credit Term สำเร็จ', data: term });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสร้าง Credit Term: ' + error.message });
  }
};

/**
 * PUT /api/credit-terms/:id
 */
export const updateCreditTerm = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const term = await CreditTerm.findByPk(id);
    if (!term) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Credit Term' });
      return;
    }

    const { code, description, term_type, days, calculation_rule, is_active } = req.body;
    if (code !== undefined) term.code = code.trim().toUpperCase();
    if (description !== undefined) term.description = description.trim();
    if (term_type !== undefined) term.term_type = term_type;
    if (days !== undefined) term.days = parseInt(days, 10) || 0;
    if (calculation_rule !== undefined) term.calculation_rule = calculation_rule ? calculation_rule.trim() : null;
    if (is_active !== undefined) term.is_active = Boolean(is_active);

    await term.save();
    res.json({ success: true, message: 'อัปเดต Credit Term เรียบร้อยแล้ว', data: term });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการอัปเดต: ' + error.message });
  }
};

/**
 * DELETE /api/credit-terms/:id
 */
export const deleteCreditTerm = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const term = await CreditTerm.findByPk(id);
    if (!term) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Credit Term ที่ต้องการลบ' });
      return;
    }

    const termCode = term.code;
    await term.destroy();

    res.json({
      success: true,
      message: `ลบ Credit Term รหัส "${termCode}" เรียบร้อยแล้ว`,
    });
  } catch (error: any) {
    console.error('Error deleting Credit Term:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการลบ Credit Term: ' + error.message });
  }
};

export function parseDateParts(dateStr: string | Date): { year: number; month: number; day: number } {
  if (dateStr instanceof Date) {
    return { year: dateStr.getFullYear(), month: dateStr.getMonth(), day: dateStr.getDate() };
  }
  const clean = String(dateStr).split('T')[0].trim();
  const parts = clean.split('-');
  if (parts.length === 3) {
    return {
      year: parseInt(parts[0], 10),
      month: parseInt(parts[1], 10) - 1, // 0-indexed
      day: parseInt(parts[2], 10),
    };
  }
  const d = new Date(dateStr);
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

export function formatDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeEomDueDate(year: number, month: number, days: number): { dueDate: Date; explanation: string } {
  const wholeMonths = Math.floor(days / 30);
  const remDays = days % 30;
  if (remDays === 0 && wholeMonths >= 1) {
    // ไม่นับเดือนส่งของ + N เดือนเต็ม -> สิ้นเดือนของเดือนเป้าหมาย
    const dueDate = new Date(year, month + wholeMonths + 1, 0);
    return {
      dueDate,
      explanation: `ไม่นับเดือนส่งของ + ${days} วัน (${wholeMonths} เดือน) = สิ้นเดือน (${formatDateLocal(dueDate)})`,
    };
  }
  // มีเศษวัน (เช่น 25EOM = วันที่ 25 เดือนถัดไป, 45EOM = วันที่ 15 ของเดือนถัดไป + 1 เดือน)
  const dueDate = new Date(year, month + 1 + wholeMonths, remDays);
  return {
    dueDate,
    explanation: `ไม่นับเดือนส่งของ + ${days} วัน = วันที่ ${formatDateLocal(dueDate)}`,
  };
}

/**
 * POST /api/credit-terms/preview-calculation
 * คำนวณวันคาดว่าจะได้รับเงินล่วงหน้าเพื่อทดสอบสูตร
 */
export const previewCreditTermCalculation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_date, term_code, weekend_rule = 'shift_friday' } = req.body;
    if (!invoice_date || !term_code) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ invoice_date และ term_code' });
      return;
    }

    const term = await CreditTerm.findOne({
      where: { code: term_code.trim().toUpperCase() },
    });

    if (!term) {
      res.status(404).json({ success: false, message: `ไม่พบข้อมูล Credit Term รหัส "${term_code}"` });
      return;
    }

    const parts = parseDateParts(invoice_date);
    if (isNaN(parts.year)) {
      res.status(400).json({ success: false, message: 'รูปแบบ invoice_date ไม่ถูกต้อง' });
      return;
    }

    let dueDate: Date;
    let explanation = '';

    if (term.term_type === 'IMMEDIATE') {
      dueDate = new Date(parts.year, parts.month, parts.day);
      explanation = 'จ่ายเงินสด / ชำระทันทีตามวันที่ออก Invoice';
    } else if (term.term_type === 'EOM') {
      const eomResult = computeEomDueDate(parts.year, parts.month, term.days);
      dueDate = eomResult.dueDate;
      explanation = eomResult.explanation;
    } else {
      dueDate = new Date(parts.year, parts.month, parts.day + term.days);
      explanation = `วันที่ออก Invoice (${formatDateLocal(new Date(parts.year, parts.month, parts.day))}) + ${term.days} วัน`;
    }

    // Weekend shift
    const rawDueStr = formatDateLocal(dueDate);
    const dayOfWeek = dueDate.getDay(); // 0 = Sun, 6 = Sat
    let shifted = false;
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      shifted = true;
      if (weekend_rule === 'shift_friday') {
        dueDate.setDate(dueDate.getDate() - (dayOfWeek === 6 ? 1 : 2));
      } else if (weekend_rule === 'shift_monday') {
        dueDate.setDate(dueDate.getDate() + (dayOfWeek === 6 ? 2 : 1));
      }
    }

    res.json({
      success: true,
      data: {
        invoice_date,
        term_code: term.code,
        term_description: term.description,
        term_type: term.term_type,
        days: term.days,
        raw_due_date: rawDueStr,
        final_due_date: formatDateLocal(dueDate),
        weekend_shifted: shifted,
        explanation,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการทดสอบคำนวณ: ' + error.message });
  }
};

/**
 * คำนวณวันครบกำหนดจาก Credit Term Code
 * 1. EOM: นับจากวันสิ้นเดือนของ Invoice + N วัน
 * 2. AFTER_INV, TT, LC, TR: นับจากวันที่ออก Invoice + N วัน
 * 3. IMMEDIATE, CASH, TTADV: วันที่ออก Invoice
 * 4. ปัดวันหยุดเสาร์-อาทิตย์ ตาม weekendRule ของลูกค้า (shift_friday, shift_monday, next_month, none)
 */
export function calculateExpectedDateFromCreditTerm(
  invoiceDate: Date | string,
  creditTermsCode: string,
  weekendRule: string = 'shift_friday'
): Date | null {
  if (!invoiceDate || !creditTermsCode) return null;
  const parts = parseDateParts(invoiceDate);
  if (isNaN(parts.year)) return null;

  const codeUpper = creditTermsCode.trim().toUpperCase();
  const term = initialCreditTermsList.find((t) => t.code.toUpperCase() === codeUpper);
  if (!term) return null;

  let dueDate: Date;

  if (term.term_type === 'IMMEDIATE') {
    dueDate = new Date(parts.year, parts.month, parts.day);
  } else if (term.term_type === 'EOM') {
    dueDate = computeEomDueDate(parts.year, parts.month, term.days).dueDate;
  } else {
    // AFTER_INV, TT, LC, TR (นับจากวันที่ออก Invoice + term.days วัน)
    dueDate = new Date(parts.year, parts.month, parts.day + term.days);
  }

  // ปัดวันหยุดเสาร์-อาทิตย์ ตามเงื่อนไขของลูกค้า
  const dayOfWeek = dueDate.getDay(); // 0 = Sunday, 6 = Saturday
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    if (weekendRule === 'shift_friday') {
      dueDate.setDate(dueDate.getDate() - (dayOfWeek === 6 ? 1 : 2));
    } else if (weekendRule === 'shift_monday') {
      dueDate.setDate(dueDate.getDate() + (dayOfWeek === 6 ? 2 : 1));
    } else if (weekendRule === 'next_month') {
      dueDate.setMonth(dueDate.getMonth() + 1);
      const nextLastDay = new Date(dueDate.getFullYear(), dueDate.getMonth() + 1, 0).getDate();
      dueDate.setDate(Math.min(dueDate.getDate(), nextLastDay));
    }
  }

  return dueDate;
}
