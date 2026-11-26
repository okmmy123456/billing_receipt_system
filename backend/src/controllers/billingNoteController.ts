import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { BillingNote, BillingNoteItem } from '../models/BillingNote';
import { ArInvoice } from '../models/ArInvoice';
import { Company } from '../models/Company';
import { Customer } from '../models/Customer';
import { User } from '../models/User';
import { createReceiptFromBillingNote, removeReceiptForBillingNote } from './receiptController';
import { recordLog } from './logController';

/**
 * Auto-generate next running billing number
 * Format: YYYYMMXXX e.g. 202608001
 */
// QAD sheet codes (TR, TI, TM) differ from company master codes (TRM, TCI, TCM)
const QAD_TO_COMPANY_CODE: Record<string, string> = { TR: 'TRM', TI: 'TCI', TM: 'TCM' };

async function findCompanyByCode(code: string) {
  const raw = String(code || '').trim().toUpperCase();
  const mapped = QAD_TO_COMPANY_CODE[raw] || raw;
  const exact = await Company.findOne({ where: { company_code: { [Op.in]: [mapped, raw] } } });
  if (exact) return exact;
  return Company.findOne({ where: { company_code: { [Op.like]: `${mapped}%` } } });
}

async function generateNextBillingNo(dateStr?: string, companyCode?: string): Promise<string> {
  const d = dateStr ? new Date(dateStr) : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const prefix = `${year}${month}`;

  // Find latest billing_no starting with this prefix (scoped per company if provided)
  const whereClause: any = {
    billing_no: {
      [Op.like]: `${prefix}%`,
    },
  };
  if (companyCode) {
    whereClause.company_code = companyCode;
  }

  const latest = await BillingNote.findOne({
    where: whereClause,
    order: [['billing_no', 'DESC']],
  });

  if (!latest || !latest.billing_no) {
    return `${prefix}001`;
  }

  const suffix = latest.billing_no.substring(prefix.length);
  const num = parseInt(suffix, 10);
  if (isNaN(num)) {
    return `${prefix}001`;
  }

  return `${prefix}${String(num + 1).padStart(3, '0')}`;
}

/**
 * Query invoices for billing and calculate summary totals
 */
export const getInvoicesForBilling = async (req: Request, res: Response): Promise<void> => {
  try {
    const { company_code, customer_code, month, date_from, date_to, invoice_ids } = req.query;

    if (!customer_code) {
      res.status(400).json({ success: false, message: 'กรุณาระบุรหัสลูกค้า (customer_code)' });
      return;
    }

    const where: any = {
      customer_code,
      status: {
        [Op.ne]: 'matched_cancelled',
      },
      [Op.and]: [
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
          ],
        },
      ],
    };

    // Invoice pool is visible to every user regardless of who uploaded the QAD file
    if (company_code && company_code !== 'ALL') {
      where.company_code = company_code;
    }

    // Filter by specific invoice IDs if supplied
    if (invoice_ids) {
      const ids = Array.isArray(invoice_ids)
        ? invoice_ids
        : String(invoice_ids)
            .split(',')
            .map((s) => parseInt(s.trim(), 10))
            .filter((n) => !isNaN(n));
      if (ids.length > 0) {
        where.id = { [Op.in]: ids };
      }
    } else {
      // When generating by month/dates, only fetch unbilled invoices
      where.status = 'imported';
      where.billing_group_id = null;

      if (month) {
        // month e.g. '2026-08'
        where.invoice_date = { [Op.like]: `${month}%` };
      } else if (date_from && date_to) {
        where.invoice_date = { [Op.between]: [date_from, date_to] };
      } else if (date_from) {
        where.invoice_date = { [Op.gte]: date_from };
      } else if (date_to) {
        where.invoice_date = { [Op.lte]: date_to };
      }
    }

    const invoices = await ArInvoice.findAll({
      where,
      order: [
        ['invoice_date', 'ASC'],
        ['invoice_no', 'ASC'],
      ],
    });

    // Calculate sum stats
    let totalAmount = 0;
    let totalVat = 0;
    let totalNet = 0;

    for (const inv of invoices) {
      totalAmount += Number(inv.amount || 0);
      totalVat += Number(inv.vat || 0);
      totalNet += Number(inv.total || 0);
    }

    // Round to 2 decimal places
    totalAmount = Math.round(totalAmount * 100) / 100;
    totalVat = Math.round(totalVat * 100) / 100;
    totalNet = Math.round(totalNet * 100) / 100;

    // Get customer details
    const customer = await Customer.findOne({
      where: { customer_code: String(customer_code) },
    });

    // Get company details if company_code is provided
    let company = null;
    if (company_code && company_code !== 'ALL') {
      company = await findCompanyByCode(String(company_code));
    }

    // Next suggested billing number
    const refDate = (invoices.length > 0 ? invoices[0].invoice_date : null) || (month ? `${month}-01` : null);
    const nextBillingNo = await generateNextBillingNo(refDate || undefined);

    res.json({
      success: true,
      invoices,
      count: invoices.length,
      stats: {
        totalAmount,
        totalVat,
        totalNet,
      },
      customer,
      company,
      nextBillingNo,
    });
  } catch (error: any) {
    console.error('Error in getInvoicesForBilling:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงข้อมูลใบวางบิล: ' + error.message });
  }
};

/**
 * Create a new Billing Note (Summary or Itemized)
 */
export const createBillingNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      billing_no,
      type,
      company_code,
      customer_code,
      customer_name,
      customer_address,
      customer_tax_id,
      billing_date,
      credit_term,
      period_text,
      amount,
      vat,
      total,
      payment_due_date,
      confirm_text,
      receipt_due_date,
      receipt_delivery_date,
      receipt_receiver,
      contact_person,
      contact_phone,
      contact_email,
      notes,
      items,
      invoice_ids,
    } = req.body;

    if (!company_code || !customer_code || !customer_name) {
      res.status(400).json({ success: false, message: 'กรุณากรอกข้อมูลบริษัท และลูกค้า ให้ครบถ้วน' });
      return;
    }

    const finalBillingNo = billing_no || (await generateNextBillingNo(billing_date, company_code));

    // Check duplicate billing_no within the same company
    const existing = await BillingNote.findOne({ where: { billing_no: finalBillingNo, company_code } });
    if (existing) {
      res.status(400).json({ success: false, message: `เลขที่ใบวางบิล "${finalBillingNo}" ของบริษัท "${company_code}" มีอยู่ในระบบแล้ว` });
      return;
    }

    const billingNote = await BillingNote.create({
      billing_no: finalBillingNo,
      type: type === 'summary' ? 'summary' : 'itemized',
      company_code,
      customer_code,
      customer_name,
      customer_address: customer_address || null,
      customer_tax_id: customer_tax_id || null,
      billing_date: billing_date || new Date().toISOString().split('T')[0],
      credit_term: credit_term || null,
      period_text: period_text || null,
      amount: Number(amount) || 0,
      vat: Number(vat) || 0,
      total: Number(total) || 0,
      payment_due_date: payment_due_date || null,
      confirm_text: confirm_text || null,
      receipt_due_date: receipt_due_date || null,
      receipt_delivery_date: receipt_delivery_date || null,
      receipt_receiver: receipt_receiver || null,
      contact_person: contact_person || null,
      contact_phone: contact_phone || null,
      contact_email: contact_email || null,
      notes: notes || null,
      status: 'issued',
      items: items || null,
      invoice_ids: invoice_ids || null,
      created_by: (req as any).user?.email || null,
    });

    // If invoice_ids were provided, link them in ar_invoices
    if (Array.isArray(invoice_ids) && invoice_ids.length > 0) {
      await ArInvoice.update(
        {
          billing_group_id: finalBillingNo,
          status: 'grouped',
        },
        {
          where: {
            id: { [Op.in]: invoice_ids },
          },
        }
      );
    }

    if (billingNote.customer_confirm_status === 'confirmed') {
      try {
        await createReceiptFromBillingNote(billingNote, null);
      } catch (receiptErr) {
        console.error('Error auto-creating receipt on createBillingNote:', receiptErr);
      }
    }

    res.json({
      success: true,
      message: `สร้างใบวางบิลเลขที่ ${finalBillingNo} เรียบร้อยแล้ว`,
      data: billingNote,
    });
  } catch (error: any) {
    console.error('Error in createBillingNote:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสร้างใบวางบิล: ' + error.message });
  }
};

/**
 * List Billing Notes with search and filters
 */
export const getBillingNotes = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 20);
    const offset = (page - 1) * limit;

    const { type, company_code, customer_code, search, date_from, date_to, customer_confirm_status } = req.query;

    const where: any = {};

    // ADMIN, AR และ FINANCE ดูใบวางบิลทั้งหมดได้ ส่วน USER ทั่วไปเห็นเฉพาะที่ตนเองจัดทำ
    const user = (req as any).user;
    if (user && !['ADMIN', 'AR', 'FINANCE'].includes(user.role)) {
      where.created_by = user.email;
    }

    if (type && (type === 'summary' || type === 'itemized')) {
      where.type = type;
    }
    if (customer_confirm_status && (customer_confirm_status === 'confirmed' || customer_confirm_status === 'unconfirmed')) {
      where.customer_confirm_status = customer_confirm_status;
    }
    if (company_code && company_code !== 'ALL') {
      where.company_code = company_code;
    }
    if (customer_code) {
      where.customer_code = customer_code;
    }
    if (date_from && date_to) {
      where.billing_date = { [Op.between]: [date_from, date_to] };
    } else if (date_from) {
      where.billing_date = { [Op.gte]: date_from };
    } else if (date_to) {
      where.billing_date = { [Op.lte]: date_to };
    }
    if (search) {
      where[Op.or] = [
        { billing_no: { [Op.like]: `%${search}%` } },
        { customer_name: { [Op.like]: `%${search}%` } },
        { customer_code: { [Op.like]: `%${search}%` } },
        { period_text: { [Op.like]: `%${search}%` } },
        { created_by: { [Op.like]: `%${search}%` } },
        { contact_person: { [Op.like]: `%${search}%` } },
      ];
    }

    const { count, rows } = await BillingNote.findAndCountAll({
      where,
      limit,
      offset,
      order: [
        ['billing_date', 'DESC'],
        ['billing_no', 'DESC'],
      ],
    });

    // แมปอีเมลผู้จัดทำ (created_by) เป็นชื่อ-นามสกุลจริงจากตาราง users
    const users = await User.findAll({ attributes: ['email', 'firstname', 'lastname'] });
    const userMap = new Map<string, string>();
    for (const u of users) {
      const fullName = `${u.firstname || ''} ${u.lastname || ''}`.trim();
      if (u.email && fullName) {
        userMap.set(u.email.trim().toLowerCase(), fullName);
      }
    }

    const enrichedRows = rows.map((row) => {
      const json: any = row.toJSON();
      const emailKey = String(json.created_by || '').trim().toLowerCase();
      json.prepared_by =
        (emailKey && userMap.get(emailKey)) ||
        (json.contact_person ? String(json.contact_person).trim() : null) ||
        (json.created_by ? String(json.created_by).trim() : null);
      return json;
    });

    res.json({
      success: true,
      data: enrichedRows,
      total: count,
      page,
      totalPages: Math.ceil(count / limit),
    });
  } catch (error: any) {
    console.error('Error in getBillingNotes:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get single Billing Note by ID or billing_no
 */
export const getBillingNoteById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const isNum = !isNaN(Number(id));

    const billingNote = await BillingNote.findOne({
      where: isNum ? { [Op.or]: [{ id }, { billing_no: id }] } : { billing_no: id },
    });

    if (!billingNote) {
      res.status(404).json({ success: false, message: 'ไม่พบข้อมูลใบวางบิล' });
      return;
    }

    const rawNote: any = billingNote.toJSON();
    if (typeof rawNote.items === 'string') {
      try {
        rawNote.items = JSON.parse(rawNote.items);
      } catch (e) {
        rawNote.items = [];
      }
    }
    if (typeof rawNote.invoice_ids === 'string') {
      try {
        rawNote.invoice_ids = JSON.parse(rawNote.invoice_ids);
      } catch (e) {
        rawNote.invoice_ids = [];
      }
    }

    // Fallback: If rawNote.items is empty but rawNote.invoice_ids has IDs, query ArInvoice directly
    if (
      (!rawNote.items || rawNote.items.length === 0) &&
      Array.isArray(rawNote.invoice_ids) &&
      rawNote.invoice_ids.length > 0
    ) {
      const invs = await ArInvoice.findAll({
        where: { id: { [Op.in]: rawNote.invoice_ids } },
        order: [
          ['invoice_date', 'ASC'],
          ['invoice_no', 'ASC'],
        ],
      });
      rawNote.items = invs.map((inv, idx) => ({
        item_no: idx + 1,
        invoice_id: inv.id,
        invoice_no: inv.invoice_no,
        invoice_date: inv.invoice_date,
        amount: Number(inv.amount || 0),
        vat: Number(inv.vat || 0),
        total: Number(inv.total || 0),
        po_no: (inv as any).po_no || '',
      }));
    }

    // Also fetch associated company and customer info
    const [company, customer] = await Promise.all([
      findCompanyByCode(billingNote.company_code),
      Customer.findOne({
        where: { customer_code: billingNote.customer_code },
      }),
    ]);

    res.json({
      success: true,
      data: rawNote,
      company,
      customer,
    });
  } catch (error: any) {
    console.error('Error in getBillingNoteById:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Delete Billing Note
 */
export const deleteBillingNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user = (req as any).user;
    const billingNote = await BillingNote.findByPk(String(id));
    if (!billingNote) {
      res.status(404).json({ success: false, message: 'ไม่พบใบวางบิลที่ต้องการลบ' });
      return;
    }

    if (user && user.role !== 'ADMIN' && billingNote.created_by && billingNote.created_by !== user.email) {
      res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์ลบใบวางบิลของผู้ใช้อื่น' });
      return;
    }

    // Reset linked ar_invoices if any
    if (billingNote.billing_no) {
      await ArInvoice.update(
        {
          billing_group_id: null,
          status: 'imported',
        },
        {
          where: {
            billing_group_id: billingNote.billing_no,
          },
        }
      );
    }

    // ลบใบเสร็จที่เคยผูกไว้ถ้ามี
    if (billingNote.receipt_no) {
      try {
        await removeReceiptForBillingNote(billingNote);
      } catch (rErr) {
        console.error('Error removing receipt on deleteBillingNote:', rErr);
      }
    }

    await billingNote.destroy();

    // บันทึก Audit Log การยกเลิก/ลบใบวางบิลพร้อมเหตุผล
    const billingNo = billingNote.billing_no || String(billingNote.id);
    const reason = (req.body?.reason || req.query?.reason || 'ไม่ได้ระบุเหตุผล') as string;
    await recordLog(
      user?.id || null,
      user?.email || null,
      'VOID_BILLING_NOTE',
      'BillingNote',
      billingNo,
      `ยกเลิก/ลบใบวางบิลเลขที่ ${billingNo} (เหตุผล: ${reason})`,
      req.ip
    );

    res.json({ success: true, message: 'ลบใบวางบิลเรียบร้อยแล้ว' });
  } catch (error: any) {
    console.error('Error in deleteBillingNote:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Update Billing Note (including amounts, invoice items, confirmation status, and notes)
 */
export const updateBillingNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user = (req as any).user;
    const isNum = !isNaN(Number(id));

    const billingNote = await BillingNote.findOne({
      where: isNum ? { [Op.or]: [{ id }, { billing_no: id }] } : { billing_no: id },
    });

    if (!billingNote) {
      res.status(404).json({ success: false, message: 'ไม่พบใบวางบิลที่ต้องการแก้ไข' });
      return;
    }

    if (user && user.role !== 'ADMIN' && billingNote.created_by && billingNote.created_by !== user.email) {
      res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์แก้ไขใบวางบิลของผู้ใช้อื่น' });
      return;
    }

    const {
      amount,
      vat,
      total,
      billing_date,
      credit_term,
      period_text,
      payment_due_date,
      confirm_text,
      receipt_due_date,
      receipt_delivery_date,
      receipt_receiver,
      contact_person,
      contact_phone,
      contact_email,
      notes,
      status,
      receipt_no,
      customer_confirm_status,
      customer_confirm_date,
      customer_confirm_remark,
      items,
    } = req.body;

    const updateData: any = {};

    if (amount !== undefined) updateData.amount = Number(amount) || 0;
    if (vat !== undefined) updateData.vat = Number(vat) || 0;
    if (total !== undefined) updateData.total = Number(total) || 0;
    if (billing_date !== undefined) updateData.billing_date = billing_date;
    if (credit_term !== undefined) updateData.credit_term = credit_term;
    if (period_text !== undefined) updateData.period_text = period_text;
    if (payment_due_date !== undefined) updateData.payment_due_date = payment_due_date;
    if (confirm_text !== undefined) updateData.confirm_text = confirm_text;
    if (receipt_due_date !== undefined) updateData.receipt_due_date = receipt_due_date;
    if (receipt_delivery_date !== undefined) updateData.receipt_delivery_date = receipt_delivery_date;
    if (receipt_receiver !== undefined) updateData.receipt_receiver = receipt_receiver;
    if (contact_person !== undefined) updateData.contact_person = contact_person;
    if (contact_phone !== undefined) updateData.contact_phone = contact_phone;
    if (contact_email !== undefined) updateData.contact_email = contact_email;
    if (notes !== undefined) updateData.notes = notes;
    if (status !== undefined) updateData.status = status;
    if (receipt_no !== undefined) updateData.receipt_no = receipt_no;

    if (customer_confirm_status !== undefined) {
      updateData.customer_confirm_status = customer_confirm_status;
      if (customer_confirm_status === 'confirmed') {
        if (customer_confirm_date) {
          updateData.customer_confirm_date = customer_confirm_date;
        } else {
          const now = new Date();
          const pad = (n: number) => String(n).padStart(2, '0');
          updateData.customer_confirm_date = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
        }
      } else {
        updateData.customer_confirm_date = null;
      }
    }
    if (customer_confirm_remark !== undefined) {
      updateData.customer_confirm_remark = customer_confirm_remark;
    }

    if (items !== undefined) {
      updateData.items = items;

      // If items were edited, and each item has invoice_id, sync changes to ar_invoices if applicable
      if (Array.isArray(items)) {
        for (const item of items) {
          if (item.invoice_id) {
            const invUpdate: any = {};
            if (item.invoice_no) invUpdate.invoice_no = item.invoice_no;
            if (item.amount !== undefined) invUpdate.amount = Number(item.amount) || 0;
            if (item.vat !== undefined) invUpdate.vat = Number(item.vat) || 0;
            if (item.total !== undefined) invUpdate.total = Number(item.total) || 0;
            if (item.po_no !== undefined) invUpdate.po_no = item.po_no;

            if (Object.keys(invUpdate).length > 0) {
              await ArInvoice.update(invUpdate, {
                where: { id: item.invoice_id },
              });
            }
          }
        }
      }
    }

    await billingNote.update(updateData);

    if (billingNote.customer_confirm_status === 'confirmed' && !billingNote.receipt_no) {
      try {
        await createReceiptFromBillingNote(billingNote, null);
      } catch (receiptErr) {
        console.error('Error auto-creating receipt on updateBillingNote:', receiptErr);
      }
    } else if (billingNote.customer_confirm_status === 'unconfirmed' && billingNote.receipt_no) {
      try {
        await removeReceiptForBillingNote(billingNote);
      } catch (receiptErr) {
        console.error('Error removing receipt on updateBillingNote:', receiptErr);
      }
    }

    res.json({
      success: true,
      message: 'บันทึกการแก้ไขใบวางบิลเรียบร้อยแล้ว',
      data: billingNote,
    });
  } catch (error: any) {
    console.error('Error in updateBillingNote:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการแก้ไขใบวางบิล: ' + error.message });
  }
};

/**
 * Quick toggle or update customer confirmation status
 */
export const updateConfirmStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user = (req as any).user;
    const { status, remark } = req.body;
    const isNum = !isNaN(Number(id));

    const billingNote = await BillingNote.findOne({
      where: isNum ? { [Op.or]: [{ id }, { billing_no: id }] } : { billing_no: id },
    });

    if (!billingNote) {
      res.status(404).json({ success: false, message: 'ไม่พบใบวางบิล' });
      return;
    }

    if (user && user.role !== 'ADMIN' && billingNote.created_by && billingNote.created_by !== user.email) {
      res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์เปลี่ยนสถานะใบวางบิลของผู้ใช้อื่น' });
      return;
    }

    const newStatus = status === 'confirmed' ? 'confirmed' : 'unconfirmed';
    
    // Format confirm date (e.g. DD/MM/YYYY)
    let confirmDate: string | null = null;

    if (newStatus === 'confirmed') {
      if (req.body.confirm_date) {
        confirmDate = req.body.confirm_date;
      } else {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        confirmDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
      }
    } else {
      confirmDate = null;
    }

    await billingNote.update({
      customer_confirm_status: newStatus,
      customer_confirm_date: confirmDate,
      customer_confirm_remark: remark !== undefined ? remark : billingNote.customer_confirm_remark,
    });

    let generatedReceiptNo: string | null = null;
    if (newStatus === 'confirmed') {
      try {
        generatedReceiptNo = await createReceiptFromBillingNote(billingNote, null);
      } catch (receiptErr) {
        console.error('Error auto-creating receipt on updateConfirmStatus:', receiptErr);
      }
    } else {
      try {
        await removeReceiptForBillingNote(billingNote);
      } catch (receiptErr) {
        console.error('Error removing receipt on updateConfirmStatus:', receiptErr);
      }
    }

    res.json({
      success: true,
      message: newStatus === 'confirmed'
        ? `บันทึกสถานะ: ลูกค้ายืนยัน (Confirm) แล้ว พร้อมสร้างใบเสร็จรับเงิน ${generatedReceiptNo || ''} (รอฝ่ายการเงินตรวจสอบ/ส่งลูกค้า)`
        : 'บันทึกสถานะ: ลูกค้ายังไม่ยืนยัน (ยกเลิกใบเสร็จรับเงินแล้ว)',
      data: billingNote,
      receipt_no: generatedReceiptNo,
    });
  } catch (error: any) {
    console.error('Error in updateConfirmStatus:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get Confirmed Billing Notes for Receipt Generation
 * Used in Receipts page to show bills ready to issue receipts
 */
export const getConfirmedForReceipt = async (req: Request, res: Response): Promise<void> => {
  try {
    const { receipt_status, search, company_code, customer_code } = req.query;

    const where: any = {
      customer_confirm_status: 'confirmed',
    };

    if (receipt_status === 'pending') {
      where[Op.or] = [{ receipt_no: null }, { receipt_no: '' }];
    } else if (receipt_status === 'issued') {
      where.receipt_no = { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] };
    }

    if (company_code && company_code !== 'ALL') {
      where.company_code = company_code;
    }
    if (customer_code) {
      where.customer_code = customer_code;
    }
    if (search) {
      where[Op.or] = [
        { billing_no: { [Op.like]: `%${search}%` } },
        { customer_name: { [Op.like]: `%${search}%` } },
        { customer_code: { [Op.like]: `%${search}%` } },
        { receipt_no: { [Op.like]: `%${search}%` } },
        { period_text: { [Op.like]: `%${search}%` } },
      ];
    }

    const notes = await BillingNote.findAll({
      where,
      order: [
        ['customer_confirm_date', 'DESC'],
        ['billing_date', 'DESC'],
        ['billing_no', 'DESC'],
      ],
    });

    // Counts for summary
    const allConfirmed = await BillingNote.count({
      where: { customer_confirm_status: 'confirmed' },
    });
    const pendingReceipt = await BillingNote.count({
      where: {
        customer_confirm_status: 'confirmed',
        [Op.or]: [{ receipt_no: null }, { receipt_no: '' }],
      },
    });
    const issuedReceipt = allConfirmed - pendingReceipt;

    // Parse items if JSON string
    const parsedNotes = await Promise.all(
      notes.map(async (n) => {
        const row: any = n.toJSON();
        if (typeof row.items === 'string') {
          try {
            row.items = JSON.parse(row.items);
          } catch {
            row.items = [];
          }
        }
        if (typeof row.invoice_ids === 'string') {
          try {
            row.invoice_ids = JSON.parse(row.invoice_ids);
          } catch {
            row.invoice_ids = [];
          }
        }

        // If items is empty but invoice_ids exists, fetch invoices
        if ((!row.items || row.items.length === 0) && Array.isArray(row.invoice_ids) && row.invoice_ids.length > 0) {
          const invs = await ArInvoice.findAll({
            where: { id: { [Op.in]: row.invoice_ids } },
            order: [
              ['invoice_date', 'ASC'],
              ['invoice_no', 'ASC'],
            ],
          });
          row.items = invs.map((inv, idx) => ({
            item_no: idx + 1,
            invoice_id: inv.id,
            invoice_no: inv.invoice_no,
            invoice_date: inv.invoice_date,
            amount: Number(inv.amount || 0),
            vat: Number(inv.vat || 0),
            total: Number(inv.total || 0),
            po_no: (inv as any).po_no || '',
          }));
        }

        return row;
      })
    );

    res.json({
      success: true,
      data: parsedNotes,
      counts: {
        total_confirmed: allConfirmed,
        pending_receipt: pendingReceipt,
        issued_receipt: issuedReceipt,
      },
    });
  } catch (error: any) {
    console.error('Error in getConfirmedForReceipt:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/billing-notes/preview-batch
 * Group selected AR invoices across all pages by (company_code, customer_code) for batch modal preview
 */
export const previewBatchBillingNotes = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids } = req.body as { invoice_ids?: number[] };
    if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาเลือก Invoice อย่างน้อย 1 รายการ' });
      return;
    }

    const invoices = await ArInvoice.findAll({
      where: {
        id: { [Op.in]: invoice_ids },
        status: { [Op.ne]: 'matched_cancelled' },
      },
      attributes: ['id', 'company_code', 'customer_code', 'customer_name', 'total'],
      order: [
        ['company_code', 'ASC'],
        ['customer_code', 'ASC'],
      ],
      raw: true,
    });

    const custCodes = Array.from(new Set(invoices.map((i: any) => i.customer_code).filter(Boolean)));
    const customers = custCodes.length > 0
      ? await Customer.findAll({
          where: { customer_code: { [Op.in]: custCodes } },
          attributes: ['customer_code', 'customer_name', 'billing_method'],
          raw: true,
        })
      : [];
    const custMap = new Map<string, any>();
    for (const c of customers as any[]) {
      custMap.set(String(c.customer_code).trim().toUpperCase(), c);
    }

    const groupMap = new Map<
      string,
      {
        key: string;
        company_code: string;
        customer_code: string;
        customer_name: string;
        count: number;
        total: number;
        default_type: 'itemized' | 'summary';
      }
    >();

    for (const inv of invoices as any[]) {
      const key = `${inv.company_code}__${inv.customer_code}`;
      if (!groupMap.has(key)) {
        const cust = custMap.get(String(inv.customer_code || '').trim().toUpperCase());
        const method = String(cust?.billing_method || '');
        const defaultType: 'itemized' | 'summary' =
          method.includes('billing_note_summary') && !method.includes('billing_note_itemized')
            ? 'summary'
            : 'itemized';
        groupMap.set(key, {
          key,
          company_code: inv.company_code,
          customer_code: inv.customer_code,
          customer_name: cust?.customer_name || inv.customer_name || inv.customer_code,
          count: 0,
          total: 0,
          default_type: defaultType,
        });
      }
      const g = groupMap.get(key)!;
      g.count += 1;
      g.total += Number(inv.total || 0);
    }

    const groups = Array.from(groupMap.values()).map((g) => ({
      ...g,
      total: Math.round(g.total * 100) / 100,
    }));

    res.json({
      success: true,
      groups,
      total_invoices: invoices.length,
    });
  } catch (error: any) {
    console.error('Error in previewBatchBillingNotes:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสรุปกลุ่มใบวางบิล: ' + error.message });
  }
};

/**
 * POST /api/billing-notes/batch-from-invoices
 * Group selected AR invoices by (company_code, customer_code) and create one BillingNote per group
 */
export const createBatchBillingNotesFromInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids, type = 'itemized', billing_date, group_types } = req.body as {
      invoice_ids?: number[];
      type?: 'itemized' | 'summary';
      billing_date?: string;
      group_types?: Record<string, 'itemized' | 'summary'>;
    };

    if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาเลือก Invoice อย่างน้อย 1 รายการ' });
      return;
    }

    const invoices = await ArInvoice.findAll({
      where: {
        id: { [Op.in]: invoice_ids },
        status: { [Op.ne]: 'matched_cancelled' },
      },
      order: [
        ['company_code', 'ASC'],
        ['customer_code', 'ASC'],
        ['invoice_date', 'ASC'],
        ['invoice_no', 'ASC'],
      ],
    });

    if (invoices.length === 0) {
      res.status(400).json({ success: false, message: 'ไม่พบรายการ Invoice ที่สามารถนำมาออกใบวางบิลได้' });
      return;
    }

    // Group by company_code + customer_code
    const groupMap = new Map<string, ArInvoice[]>();
    for (const inv of invoices) {
      const key = `${inv.company_code}__${inv.customer_code}`;
      if (!groupMap.has(key)) groupMap.set(key, []);
      groupMap.get(key)!.push(inv);
    }

    const finalBillingDate = billing_date || new Date().toISOString().split('T')[0];
    const finalType: 'itemized' | 'summary' = type === 'summary' ? 'summary' : 'itemized';
    const createdBy = (req as any).user?.email || null;
    const createdNotes: any[] = [];

    for (const [groupKey, groupInvoices] of groupMap.entries()) {
      const firstInv = groupInvoices[0];
      const companyCode = firstInv.company_code;
      const customerCode = firstInv.customer_code;

      const customer = await Customer.findOne({ where: { customer_code: customerCode } });
      const custBillingMethod = String(customer?.billing_method || '');
      const autoDetectedType: 'itemized' | 'summary' =
        custBillingMethod.includes('billing_note_summary') && !custBillingMethod.includes('billing_note_itemized')
          ? 'summary'
          : custBillingMethod.includes('billing_note_itemized')
            ? 'itemized'
            : finalType;
      const requestedGroupType = group_types?.[groupKey];
      const groupType: 'itemized' | 'summary' =
        requestedGroupType === 'summary' || requestedGroupType === 'itemized'
          ? requestedGroupType
          : autoDetectedType;
      const custName = customer?.customer_name || firstInv.customer_name || customerCode;
      const custAddress =
        customer?.address ||
        [customer?.address_street1, customer?.address_street2, customer?.city, customer?.county, customer?.zip_code]
          .filter(Boolean)
          .join(' ') ||
        null;

      let totalAmount = 0;
      let totalVat = 0;
      let totalNet = 0;
      const items: BillingNoteItem[] = groupInvoices.map((inv, idx) => {
        const amt = Number(inv.amount || 0);
        const v = Number(inv.vat || 0);
        const tot = Number(inv.total || 0);
        totalAmount += amt;
        totalVat += v;
        totalNet += tot;
        return {
          item_no: idx + 1,
          invoice_id: inv.id,
          invoice_no: inv.invoice_no,
          invoice_date: inv.invoice_date,
          amount: Math.round(amt * 100) / 100,
          vat: Math.round(v * 100) / 100,
          total: Math.round(tot * 100) / 100,
          po_no: (inv as any).po_no || '',
        };
      });

      totalAmount = Math.round(totalAmount * 100) / 100;
      totalVat = Math.round(totalVat * 100) / 100;
      totalNet = Math.round(totalNet * 100) / 100;

      const finalBillingNo = await generateNextBillingNo(finalBillingDate, companyCode);
      const groupIds = groupInvoices.map((i) => i.id);

      const bn = await BillingNote.create({
        billing_no: finalBillingNo,
        type: groupType,
        company_code: companyCode,
        customer_code: customerCode,
        customer_name: custName,
        customer_address: custAddress,
        customer_tax_id: customer?.tax_id || null,
        billing_date: finalBillingDate,
        credit_term: (customer as any)?.credit_term || null,
        period_text: null,
        amount: totalAmount,
        vat: totalVat,
        total: totalNet,
        payment_due_date: null,
        confirm_text: null,
        receipt_due_date: null,
        receipt_delivery_date: null,
        receipt_receiver: null,
        contact_person: customer?.contact_person || null,
        contact_phone: (customer as any)?.phone || null,
        contact_email: (customer as any)?.email || null,
        notes: null,
        status: 'issued',
        items,
        invoice_ids: groupIds,
        created_by: createdBy,
      });

      await ArInvoice.update(
        {
          billing_group_id: finalBillingNo,
          status: 'grouped',
        },
        {
          where: { id: { [Op.in]: groupIds } },
        }
      );

      await recordLog(
        (req as any).user?.id || null,
        createdBy,
        'CREATE_BILLING_NOTE',
        'BillingNote',
        finalBillingNo,
        `สร้างใบวางบิลแบบชุด ${finalBillingNo} (${companyCode} - ${customerCode}) จำนวน ${groupIds.length} ใบ`,
        req.ip
      );

      createdNotes.push({
        id: bn.id,
        billing_no: finalBillingNo,
        type: groupType,
        company_code: companyCode,
        customer_code: customerCode,
        customer_name: custName,
        invoice_count: groupIds.length,
        total: totalNet,
      });
    }

    res.status(201).json({
      success: true,
      count: createdNotes.length,
      billingNotes: createdNotes,
      message: `สร้างใบวางบิลพร้อมกันสำเร็จ ${createdNotes.length} ใบ`,
    });
  } catch (error: any) {
    console.error('Error in createBatchBillingNotesFromInvoices:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสร้างใบวางบิลแบบชุด: ' + error.message });
  }
};


