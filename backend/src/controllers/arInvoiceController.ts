import { Request, Response } from 'express';
import { Op } from 'sequelize';
import xlsx from 'xlsx';
import ExcelJS from 'exceljs';
import { ArInvoice } from '../models/ArInvoice';
import { ArInvoiceAuditLog } from '../models/ArInvoiceAuditLog';
import { Receipt } from '../models/Receipt';
import { Customer } from '../models/Customer';
import { Company } from '../models/Company';
import { calculateExpectedDate, calculateReceiptDate, generateReceiptNo, resolveCreatorName } from './receiptController';

// Helper to convert Excel serial date to YYYY-MM-DD
function parseExcelDate(val: any): string {
  if (!val) return '';
  if (typeof val === 'number') {
    // Excel base date: Dec 30, 1899
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    return date.toISOString().split('T')[0];
  }
  if (val instanceof Date) {
    return val.toISOString().split('T')[0];
  }
  const s = String(val).trim();
  if (s.includes('/')) {
    // Check if M/D/YY or DD/MM/YYYY
    const parts = s.split('/');
    if (parts.length === 3) {
      let [m, d, y] = parts;
      if (y.length === 2) y = '20' + y;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  if (s.includes('.')) {
    const parts = s.split('.');
    if (parts.length === 3) {
      let [d, m, y] = parts;
      if (y.length === 2) y = '20' + y;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return s;
}

// Helper to clean DI Text (e.g. "2026/TRMEI000000013" -> "26TRMEI00000013", "2026/TMCLI000001615" -> "26TMCLI00001615")
function cleanInvoiceNo(rawDiText: string): string {
  if (!rawDiText) return '';
  let str = String(rawDiText).trim();
  // If format is like 2026/xxx, remove 20 and /
  if (/^20\d{2}\//.test(str)) {
    str = str.substring(2).replace('/', '');
  } else {
    str = str.replace('/', '');
  }
  // Trim extra leading zero(s) in the numeric suffix so total length is 15 chars (e.g. 26TMCLI000001615 -> 26TMCLI00001615)
  while (str.length > 15) {
    const next = str.replace(/^(\d{2}[A-Za-z]+)0(\d+)$/, '$1$2');
    if (next === str) break;
    str = next;
  }
  return str;
}

// Helper to extract doc_type from invoice_no (e.g. 26TRMLI... -> LI, 26TRMLC... -> LC)
function extractDocType(invoiceNo: string, daybook?: string): string {
  const upper = invoiceNo.toUpperCase();
  if (upper.includes('LC')) return 'LC';
  if (upper.includes('LI')) return 'LI';
  if (upper.includes('EC')) return 'EC';
  if (upper.includes('EI')) return 'EI';
  if (upper.includes('NC')) return 'NC';
  if (upper.includes('NI')) return 'NI';
  if (upper.includes('MC')) return 'MC';
  if (daybook) {
    const dUpper = daybook.toUpperCase();
    if (dUpper.includes('LC')) return 'LC';
    if (dUpper.includes('LI')) return 'LI';
    if (dUpper.includes('EC')) return 'EC';
    if (dUpper.includes('EI')) return 'EI';
    if (dUpper.includes('NC')) return 'NC';
    if (dUpper.includes('NI')) return 'NI';
  }
  return 'LI';
}

// Map QAD sheet codes (TR, TI, TM) to master company codes (TRM, TCI, TCM)
const QAD_TO_MASTER_COMPANY: Record<string, string> = {
  TR: 'TRM',
  TI: 'TCI',
  TM: 'TCM',
};

// Map company sheet name to standard company code
function normalizeCompanyCode(sheetName: string): string {
  const clean = sheetName.trim().replace(/_Q\s*$/i, '').trim().toUpperCase();
  return QAD_TO_MASTER_COMPANY[clean] || clean;
}

/**
 * Upload & Preview or Save QAD Excel file
 */
export const uploadQadInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'กรุณาอัปโหลดไฟล์ Excel (.xlsx, .xls)' });
      return;
    }

    const mode = req.query.mode || 'save'; // 'preview' or 'save'
    const targetCompany = (req.query.company as string) || ''; // optional filter by company

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });

    const forbiddenSheets = workbook.SheetNames.filter((name) =>
      ['TR', 'TI', 'TM'].includes(name.trim().toUpperCase())
    );
    if (forbiddenSheets.length > 0) {
      res.status(400).json({
        success: false,
        message: `ไม่สามารถนำเข้าข้อมูลได้: พบชีทที่ยกเลิกการใช้งานแล้ว (${forbiddenSheets.join(', ')}) กรุณาลบชีท TR, TI, TM ออกจากไฟล์ Excel หรือใช้รหัสบริษัทที่ถูกต้อง (เช่น TRM, TCI, TCM) ก่อนอัปโหลดใหม่`,
        forbiddenSheets,
      });
      return;
    }

    const parsedRows: any[] = [];
    const skippedRows: any[] = [];

    // Skip all _Q sheets unconditionally (only import main company sheets without _Q)
    // Known company sheets: TR, TI, TM, AGS, TMC, TRA, TTC
    for (const sheetName of workbook.SheetNames) {
      if (/_Q\s*$/i.test(sheetName.trim())) {
        continue;
      }

      const normComp = normalizeCompanyCode(sheetName);
      if (targetCompany && normComp !== normalizeCompanyCode(targetCompany)) {
        continue;
      }

      const sheet = workbook.Sheets[sheetName];
      const data: any[][] = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (data.length < 2) continue;

      const headerRow = data[0].map((h: any) => String(h).trim().toLowerCase());
      
      // Find column indices
      const idxCustCode = headerRow.findIndex(h => h.includes('customer code') || h.includes('cust code'));
      const idxCustName = headerRow.findIndex(h => h.includes('business relation') || h.includes('customer name'));
      const idxDiText = headerRow.findIndex(h => h.includes('di text') || h.includes('description') || h.includes('invoice no'));
      const idxInvDate = headerRow.findIndex(h => h.includes('inv date') || h.includes('invoice date') || h.includes('date'));
      
      // Base / Amount
      const idxCrBase = headerRow.findIndex(h => h.includes('tax base amount (cr)') || h === 'tc tax base amount (cr)');
      const idxDrBase = headerRow.findIndex(h => h.includes('tax base amount (dr)') || h === 'tc tax base amount (dr)');
      const idxAmount = headerRow.findIndex(h => h === 'amount' || h === 'base amount');

      // VAT
      const idxCrVat = headerRow.findIndex(h => h.includes('tax amount (cr)') || h === 'tc tax amount (cr)');
      const idxDrVat = headerRow.findIndex(h => h.includes('tax amount (dr)') || h === 'tc tax amount (dr)');
      const idxVat = headerRow.findIndex(h => h === 'vat' || h === 'vat amount');

      // Balance / Total
      const idxBalance = headerRow.findIndex(h => h.includes('balance') || h === 'total' || h === 'total amount');

      const idxCurr = headerRow.findIndex(h => h.includes('curr'));
      const idxRate = headerRow.findIndex(h => h.includes('exchange rate') || h.includes('rate'));
      const idxGlPeriod = headerRow.findIndex(h => h.includes('gl period'));
      const idxDaybook = headerRow.findIndex(h => h.includes('daybook'));
      const idxCreditTerms = headerRow.findIndex(h => h.includes('credit terms'));

      for (let r = 1; r < data.length; r++) {
        const row = data[r];
        const custCode = String(row[idxCustCode] || '').trim();
        const rawDi = String(row[idxDiText] || '').trim();

        // Skip blank or summary rows
        if (!custCode || !rawDi || rawDi.includes('รวม') || rawDi.includes('Total')) {
          continue;
        }

        const invNo = cleanInvoiceNo(rawDi);
        if (!invNo) continue;

        let amount = 0;
        let vat = 0;
        let total = 0;

        if (idxAmount >= 0 && row[idxAmount] !== '') {
          amount = parseFloat(String(row[idxAmount]).replace(/,/g, '')) || 0;
        } else {
          const crBase = parseFloat(String(row[idxCrBase] || 0).replace(/,/g, '')) || 0;
          const drBase = parseFloat(String(row[idxDrBase] || 0).replace(/,/g, '')) || 0;
          amount = crBase + drBase;
        }

        if (idxVat >= 0 && row[idxVat] !== '') {
          vat = parseFloat(String(row[idxVat]).replace(/,/g, '')) || 0;
        } else {
          const crVat = parseFloat(String(row[idxCrVat] || 0).replace(/,/g, '')) || 0;
          const drVat = parseFloat(String(row[idxDrVat] || 0).replace(/,/g, '')) || 0;
          vat = crVat + drVat;
        }

        if (idxBalance >= 0 && row[idxBalance] !== '') {
          total = parseFloat(String(row[idxBalance]).replace(/,/g, '')) || (amount + vat);
        } else {
          total = amount + vat;
        }

        const daybookVal = idxDaybook >= 0 ? String(row[idxDaybook] || '').trim() : '';
        const docType = extractDocType(invNo, daybookVal);
        const invDate = parseExcelDate(row[idxInvDate]);

        parsedRows.push({
          company_code: normComp,
          customer_code: custCode,
          customer_name: String(row[idxCustName] || '').trim(),
          raw_di_text: rawDi,
          invoice_no: invNo,
          doc_type: docType,
          invoice_date: invDate,
          amount: Math.round(amount * 100) / 100,
          vat: Math.round(vat * 100) / 100,
          total: Math.round(total * 100) / 100,
          currency: idxCurr >= 0 && row[idxCurr] ? String(row[idxCurr]).trim() : 'THB',
          exchange_rate: idxRate >= 0 && row[idxRate] ? parseFloat(String(row[idxRate])) || 1.0 : 1.0,
          gl_period: idxGlPeriod >= 0 && row[idxGlPeriod] ? parseInt(String(row[idxGlPeriod]), 10) || null : null,
          daybook_code: daybookVal || null,
          credit_terms_code: idxCreditTerms >= 0 && row[idxCreditTerms] ? String(row[idxCreditTerms]).trim() : null,
          status: 'imported',
          uploaded_by: (req as any).user?.email || null,
        });
      }
    }

    if (mode === 'preview') {
      res.json({
        success: true,
        totalParsed: parsedRows.length,
        preview: parsedRows.slice(0, 50),
        companies: Array.from(new Set(parsedRows.map(r => r.company_code))),
      });
      return;
    }

    // Save to Database with Re-upload Protection
    let insertedOrUpdatedCount = 0;
    let protectedCount = 0;

    if (parsedRows.length > 0) {
      // Find existing invoices for the incoming pairs of (company_code, invoice_no)
      const existingInvoices = await ArInvoice.findAll({
        where: {
          [Op.or]: parsedRows.map((r) => ({
            company_code: r.company_code,
            invoice_no: r.invoice_no,
          })),
        },
        attributes: ['id', 'company_code', 'invoice_no', 'is_manual_edited', 'status', 'receipt_no', 'billing_group_id'],
      });

      const protectedKeySet = new Set<string>();
      for (const ext of existingInvoices) {
        const isProtected =
          Boolean(ext.is_manual_edited) ||
          Boolean(ext.receipt_no) ||
          Boolean(ext.billing_group_id) ||
          ['matched_cancelled', 'grouped', 'invoiced', 'paid'].includes(ext.status);

        if (isProtected) {
          protectedKeySet.add(`${ext.company_code}___${ext.invoice_no}`);
        }
      }

      // Filter out protected rows from being overwritten
      const rowsToProcess = parsedRows.filter(
        (r) => !protectedKeySet.has(`${r.company_code}___${r.invoice_no}`)
      );
      protectedCount = parsedRows.length - rowsToProcess.length;

      if (rowsToProcess.length > 0) {
        await ArInvoice.bulkCreate(rowsToProcess, {
          updateOnDuplicate: [
            'customer_name',
            'amount',
            'vat',
            'total',
            'invoice_date',
            'doc_type',
            'currency',
            'exchange_rate',
            'gl_period',
            'daybook_code',
            'credit_terms_code',
            'uploaded_by',
          ],
        });
      }
      insertedOrUpdatedCount = rowsToProcess.length;
    }

    const message = protectedCount > 0
      ? `นำเข้าข้อมูล Invoice จาก QAD สำเร็จ (เพิ่ม/อัปเดต ${insertedOrUpdatedCount} รายการ, คงค่าเดิมที่เคยแก้ไขหรือจัดรอบบิล/ตัดคู่แล้ว ${protectedCount} รายการ)`
      : `นำเข้าข้อมูล Invoice จาก QAD เรียบร้อยแล้ว ${insertedOrUpdatedCount} รายการ`;

    res.json({
      success: true,
      message,
      importedCount: insertedOrUpdatedCount,
      protectedCount,
      companies: Array.from(new Set(parsedRows.map((r) => r.company_code))),
    });
  } catch (error: any) {
    console.error('Error in uploadQadInvoices:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการประมวลผลไฟล์ QAD: ' + error.message });
  }
};

/**
 * Get paginated list of AR Invoices with filters
 */
export const getArInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;

    const {
      company,
      customer,
      doc_type,
      status,
      pipeline_status,
      date_from,
      date_to,
      search,
      invoice_no,
      sort_by,
      sort_order,
    } = req.query;

    const where: any = {};

    // Invoice list is visible to every user regardless of who uploaded the QAD file

    if (company) where.company_code = company;
    if (customer) {
      where[Op.or] = [
        { customer_code: { [Op.like]: `%${customer}%` } },
        { customer_name: { [Op.like]: `%${customer}%` } },
      ];
    }
    if (invoice_no) where.invoice_no = { [Op.like]: `%${invoice_no}%` };
    if (doc_type) where.doc_type = doc_type;

    if (date_from && date_to) {
      where.invoice_date = { [Op.between]: [date_from, date_to] };
    } else if (date_from) {
      where.invoice_date = { [Op.gte]: date_from };
    } else if (date_to) {
      where.invoice_date = { [Op.lte]: date_to };
    }

    if (search) {
      where[Op.or] = [
        { invoice_no: { [Op.like]: `%${search}%` } },
        { customer_name: { [Op.like]: `%${search}%` } },
        { customer_code: { [Op.like]: `%${search}%` } },
        { raw_di_text: { [Op.like]: `%${search}%` } },
      ];
    }

    // Base where without status or pipeline filter to compute global pipeline counts
    const baseWhere = { ...where };

    // Apply pipeline_status filter
    if (pipeline_status === 'matched') {
      where[Op.or] = [
        { status: 'matched_cancelled' },
        { billing_group_id: { [Op.like]: 'MATCH-%' } },
      ];
    } else if (pipeline_status === 'pending') {
      where.status = 'imported';
      where[Op.and] = [
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
          ],
        },
      ];
    } else if (pipeline_status === 'billing_note') {
      where.status = { [Op.in]: ['grouped', 'invoiced'] };
      where[Op.and] = [
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'STATEMENT-%' } },
          ],
        },
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
          ],
        },
      ];
    } else if (pipeline_status === 'statement') {
      where[Op.or] = [
        { billing_group_id: { [Op.like]: 'STATEMENT-%' } },
        {
          [Op.and]: [
            { status: 'grouped' },
            {
              [Op.or]: [
                { billing_group_id: null },
                { billing_group_id: { [Op.notLike]: 'BN-%' } },
              ],
            },
            {
              [Op.or]: [
                { billing_group_id: null },
                { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
              ],
            },
          ],
        },
      ];
    } else if (pipeline_status === 'processed') {
      where.status = { [Op.in]: ['grouped', 'invoiced'] };
      where[Op.and] = [{ status: { [Op.ne]: 'matched_cancelled' } }];
    } else if (status) {
      where.status = status;
    }

    const validSortCols = [
      'company_code',
      'invoice_no',
      'doc_type',
      'customer_code',
      'customer_name',
      'invoice_date',
      'amount',
      'vat',
      'total',
      'status',
    ];
    const sortBy = typeof sort_by === 'string' && validSortCols.includes(sort_by) ? sort_by : 'invoice_date';
    const sortDir = String(sort_order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const order: any = [[sortBy, sortDir], ['id', 'DESC']];
    const includeStats = String(req.query.include_stats ?? 'true') !== 'false';

    const listPromise = ArInvoice.findAndCountAll({
      where,
      limit,
      offset,
      order,
    });

    const statsPromise = includeStats
      ? ArInvoice.findAll({
          where,
          attributes: [
            [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('amount')), 'totalAmount'],
            [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('vat')), 'totalVat'],
            [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('total')), 'totalNet'],
          ],
          raw: true,
        })
      : Promise.resolve(null);

    const pStatsPromise = includeStats
      ? ArInvoice.findAll({
          where: baseWhere,
          attributes: [
            [ArInvoice.sequelize!.fn('COUNT', ArInvoice.sequelize!.col('id')), 'total_count'],
            [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('total')), 'total_amount'],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status = 'matched_cancelled' OR billing_group_id LIKE 'MATCH-%' THEN 1 ELSE 0 END)"
              ),
              'matched_count',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status = 'matched_cancelled' OR billing_group_id LIKE 'MATCH-%' THEN total ELSE 0 END)"
              ),
              'matched_amount',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status = 'imported' AND (billing_group_id IS NULL OR billing_group_id NOT LIKE 'MATCH-%') THEN 1 ELSE 0 END)"
              ),
              'pending_count',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status = 'imported' AND (billing_group_id IS NULL OR billing_group_id NOT LIKE 'MATCH-%') THEN total ELSE 0 END)"
              ),
              'pending_amount',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN (status IN ('grouped', 'invoiced') OR (billing_group_id IS NOT NULL AND billing_group_id != '')) AND (billing_group_id NOT LIKE 'STATEMENT-%' AND billing_group_id NOT LIKE 'MATCH-%' OR billing_group_id IS NULL) THEN 1 ELSE 0 END)"
              ),
              'billing_note_count',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN (status IN ('grouped', 'invoiced') OR (billing_group_id IS NOT NULL AND billing_group_id != '')) AND (billing_group_id NOT LIKE 'STATEMENT-%' AND billing_group_id NOT LIKE 'MATCH-%' OR billing_group_id IS NULL) THEN total ELSE 0 END)"
              ),
              'billing_note_amount',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN billing_group_id LIKE 'STATEMENT-%' OR (status = 'grouped' AND billing_group_id NOT LIKE 'BN-%' AND billing_group_id NOT LIKE 'MATCH-%') THEN 1 ELSE 0 END)"
              ),
              'statement_count',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN billing_group_id LIKE 'STATEMENT-%' OR (status = 'grouped' AND billing_group_id NOT LIKE 'BN-%' AND billing_group_id NOT LIKE 'MATCH-%') THEN total ELSE 0 END)"
              ),
              'statement_amount',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status IN ('grouped', 'invoiced') AND status != 'matched_cancelled' THEN 1 ELSE 0 END)"
              ),
              'processed_count',
            ],
            [
              ArInvoice.sequelize!.literal(
                "SUM(CASE WHEN status IN ('grouped', 'invoiced') AND status != 'matched_cancelled' THEN total ELSE 0 END)"
              ),
              'processed_amount',
            ],
          ],
          raw: true,
        })
      : Promise.resolve(null);

    const [{ count, rows }, stats, pStats] = await Promise.all([
      listPromise,
      statsPromise,
      pStatsPromise,
    ]);

    const statSummary = stats ? (stats[0] || { totalAmount: 0, totalVat: 0, totalNet: 0 }) : null;
    const pipelineData = pStats ? (pStats[0] || ({} as any)) : null;

    res.json({
      success: true,
      data: rows,
      total: count,
      page,
      totalPages: Math.ceil(count / limit),
      ...(statSummary
        ? {
            stats: {
              totalAmount: parseFloat((statSummary as any).totalAmount) || 0,
              totalVat: parseFloat((statSummary as any).totalVat) || 0,
              totalNet: parseFloat((statSummary as any).totalNet) || 0,
            },
          }
        : {}),
      ...(pipelineData
        ? {
            pipelineStats: {
              totalCount: parseInt((pipelineData as any).total_count) || 0,
              totalAmount: parseFloat((pipelineData as any).total_amount) || 0,
              matchedCount: parseInt((pipelineData as any).matched_count) || 0,
              matchedAmount: parseFloat((pipelineData as any).matched_amount) || 0,
              pendingCount: parseInt((pipelineData as any).pending_count) || 0,
              pendingAmount: parseFloat((pipelineData as any).pending_amount) || 0,
              billingNoteCount: parseInt((pipelineData as any).billing_note_count) || 0,
              billingNoteAmount: parseFloat((pipelineData as any).billing_note_amount) || 0,
              statementCount: parseInt((pipelineData as any).statement_count) || 0,
              statementAmount: parseFloat((pipelineData as any).statement_amount) || 0,
              processedCount: parseInt((pipelineData as any).processed_count) || 0,
              processedAmount: parseFloat((pipelineData as any).processed_amount) || 0,
            },
          }
        : {}),
    });
  } catch (error: any) {
    console.error('Error in getArInvoices:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงรายการ Invoice: ' + error.message });
  }
};

/**
 * Summary Stats by Company and Doc Type
 */
export const getArSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    // Summary covers all invoices regardless of who uploaded them
    const where: any = {};

    const byCompany = await ArInvoice.findAll({
      where,
      attributes: [
        'company_code',
        [ArInvoice.sequelize!.fn('COUNT', ArInvoice.sequelize!.col('id')), 'count'],
        [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('total')), 'sumTotal'],
      ],
      group: ['company_code'],
      raw: true,
    });

    const byDocType = await ArInvoice.findAll({
      where,
      attributes: [
        'doc_type',
        [ArInvoice.sequelize!.fn('COUNT', ArInvoice.sequelize!.col('id')), 'count'],
        [ArInvoice.sequelize!.fn('SUM', ArInvoice.sequelize!.col('total')), 'sumTotal'],
      ],
      group: ['doc_type'],
      raw: true,
    });

    res.json({
      success: true,
      byCompany,
      byDocType,
    });
  } catch (error: any) {
    console.error('Error in getArSummary:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Update single AR Invoice (เลขที่ invoice, วันที่, ยอดเงิน, vat, total, รหัสลูกค้า/ชื่อลูกค้า, ฯลฯ)
 */
export const updateArInvoice = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user = (req as any).user;

    const invoice = await ArInvoice.findByPk(id);
    if (!invoice) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Invoice ที่ต้องการแก้ไข' });
      return;
    }

    if (user && user.role !== 'ADMIN' && invoice.uploaded_by && invoice.uploaded_by !== user.email) {
      res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์แก้ไข Invoice นี้' });
      return;
    }

    // ห้ามแก้ไขหาก Invoice กำลังถูกจับคู่ (LC/LI หรือ EC/EI)
    if (
      invoice.status === 'matched_cancelled' ||
      (invoice.billing_group_id && invoice.billing_group_id.startsWith('MATCH-'))
    ) {
      res.status(400).json({
        success: false,
        message: 'ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากอยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI) กรุณากดยกเลิกการตัดคู่ก่อนทำการแก้ไข',
      });
      return;
    }

    // ห้ามแก้ไขหาก Invoice ถูกนำไปออกใบเสร็จรับเงินแล้ว
    if (invoice.receipt_no || invoice.status === 'invoiced' || invoice.status === 'paid') {
      res.status(400).json({
        success: false,
        message: `ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากถูกนำไปออกบิลแล้ว (เลขที่ใบเสร็จ: ${invoice.receipt_no || '-'}) หากต้องการแก้ไข กรุณายกเลิกใบเสร็จก่อน`,
      });
      return;
    }

    const {
      invoice_no,
      invoice_date,
      amount,
      vat,
      total,
      customer_code,
      customer_name,
      company_code,
      doc_type,
      currency,
      credit_terms_code,
      edit_notes,
    } = req.body;

    const changedFields: Record<string, { old: any; new: any }> = {};

    const checkChange = (field: string, oldVal: any, newVal: any) => {
      const sOld = oldVal === null || oldVal === undefined ? '' : String(oldVal);
      const sNew = newVal === null || newVal === undefined ? '' : String(newVal);
      if (sOld !== sNew) {
        changedFields[field] = { old: oldVal, new: newVal };
      }
    };

    if (invoice_no !== undefined) {
      const val = String(invoice_no).trim();
      checkChange('invoice_no', invoice.invoice_no, val);
      invoice.invoice_no = val;
    }
    if (invoice_date !== undefined) {
      const val = String(invoice_date).trim();
      checkChange('invoice_date', invoice.invoice_date, val);
      invoice.invoice_date = val;
    }
    if (amount !== undefined) {
      const val = Math.round(parseFloat(amount || 0) * 100) / 100;
      checkChange('amount', invoice.amount, val);
      invoice.amount = val;
    }
    if (vat !== undefined) {
      const val = Math.round(parseFloat(vat || 0) * 100) / 100;
      checkChange('vat', invoice.vat, val);
      invoice.vat = val;
    }
    if (total !== undefined) {
      const val = Math.round(parseFloat(total || 0) * 100) / 100;
      checkChange('total', invoice.total, val);
      invoice.total = val;
    } else if (amount !== undefined || vat !== undefined) {
      const val = Math.round(((invoice.amount || 0) + (invoice.vat || 0)) * 100) / 100;
      checkChange('total', invoice.total, val);
      invoice.total = val;
    }
    if (customer_code !== undefined) {
      const val = String(customer_code).trim();
      checkChange('customer_code', invoice.customer_code, val);
      invoice.customer_code = val;
    }
    if (customer_name !== undefined) {
      const val = String(customer_name).trim();
      checkChange('customer_name', invoice.customer_name, val);
      invoice.customer_name = val;
    }
    if (company_code !== undefined) {
      const val = String(company_code).trim();
      checkChange('company_code', invoice.company_code, val);
      invoice.company_code = val;
    }
    if (doc_type !== undefined) {
      const val = String(doc_type).trim();
      checkChange('doc_type', invoice.doc_type, val);
      invoice.doc_type = val;
    }
    if (currency !== undefined) {
      const val = String(currency).trim();
      checkChange('currency', invoice.currency, val);
      invoice.currency = val;
    }
    if (credit_terms_code !== undefined) {
      const val = credit_terms_code ? String(credit_terms_code).trim() : null;
      checkChange('credit_terms_code', invoice.credit_terms_code, val);
      invoice.credit_terms_code = val;
    }

    if (Object.keys(changedFields).length > 0) {
      invoice.is_manual_edited = true;
      await invoice.save();

      // Record Audit Log
      await ArInvoiceAuditLog.create({
        invoice_id: invoice.id,
        invoice_no: invoice.invoice_no,
        company_code: invoice.company_code,
        action: 'EDIT',
        changed_fields: JSON.stringify(changedFields),
        notes: edit_notes ? String(edit_notes).trim() : 'แก้ไขข้อมูลผ่านหน้าจัดการ Invoice QAD',
        changed_by: user?.email || 'SYSTEM',
      });
    }

    res.json({
      success: true,
      message: 'บันทึกการแก้ไข Invoice เรียบร้อยแล้ว',
      data: invoice,
      changedFields,
    });
  } catch (error: any) {
    console.error('Error updating AR Invoice:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการแก้ไข Invoice: ' + error.message });
  }
};

/**
 * Get audit logs for a single AR Invoice
 */
export const getArInvoiceAuditLogs = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const logs = await ArInvoiceAuditLog.findAll({
      where: { invoice_id: id },
      order: [['createdAt', 'DESC']],
    });

    res.json({
      success: true,
      logs,
    });
  } catch (error: any) {
    console.error('Error in getArInvoiceAuditLogs:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงประวัติการแก้ไข: ' + error.message });
  }
};

/**
 * Delete single Invoice
 */
export const deleteArInvoice = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user = (req as any).user;
    
    const invoice = await ArInvoice.findByPk(id);
    if (!invoice) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Invoice ที่ต้องการลบ' });
      return;
    }

    if (user && user.role !== 'ADMIN' && invoice.uploaded_by && invoice.uploaded_by !== user.email) {
      res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์ลบรายการนี้' });
      return;
    }

    // ห้ามลบหากอยู่ในสถานะ matched_cancelled หรือจับคู่ LC/LI, EC/EI แล้ว
    if (invoice.status === 'matched_cancelled' || invoice.billing_group_id?.startsWith('MATCH-')) {
      res.status(400).json({
        success: false,
        message: `ไม่สามารถลบ Invoice "${invoice.invoice_no}" ได้ เนื่องจากอยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI) กรุณากดยกเลิกการตัดคู่ก่อน จึงจะสามารถลบได้`,
      });
      return;
    }

    // ห้ามลบหากถูกนำไปออกบิลหรือชำระเงินแล้ว
    if (invoice.receipt_no || invoice.status === 'invoiced' || invoice.status === 'paid') {
      res.status(400).json({
        success: false,
        message: `ไม่สามารถลบ Invoice "${invoice.invoice_no}" ได้ เนื่องจากถูกนำไปออกบิลหรือชำระเงินแล้ว (เลขที่ใบเสร็จ: ${invoice.receipt_no || '-'})`,
      });
      return;
    }

    await invoice.destroy();
    res.json({ success: true, message: 'ลบ Invoice เรียบร้อยแล้ว' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Bulk delete invoices by IDs
 */
export const bulkDeleteArInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาระบุรายการที่ต้องการลบ' });
      return;
    }
    const user = (req as any).user;

    const invoices = await ArInvoice.findAll({
      where: {
        id: { [Op.in]: ids },
      },
    });

    if (user && user.role !== 'ADMIN') {
      const unauthorized = invoices.filter((i) => i.uploaded_by && i.uploaded_by !== user.email);
      if (unauthorized.length > 0) {
        res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์ลบ Invoice ของผู้ใช้อื่น' });
        return;
      }
    }

    // ตรวจสอบ Invoice ที่อยู่ในสถานะจับคู่แล้ว (LC/LI หรือ EC/EI)
    const matched = invoices.filter((i) => i.status === 'matched_cancelled' || i.billing_group_id?.startsWith('MATCH-'));
    if (matched.length > 0) {
      res.status(400).json({
        success: false,
        message: `มี Invoice ที่อยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI) ไม่สามารถลบได้ (${matched.map((i) => i.invoice_no).join(', ')}) กรุณายกเลิกการตัดคู่ก่อนทำการลบ`,
      });
      return;
    }

    // ตรวจสอบ Invoice ที่ออกบิลหรือชำระเงินแล้ว
    const locked = invoices.filter((i) => i.receipt_no || i.status === 'invoiced' || i.status === 'paid');
    if (locked.length > 0) {
      res.status(400).json({
        success: false,
        message: `มี Invoice ที่ออกบิลหรือชำระเงินแล้ว ไม่สามารถลบได้ (${locked.map((i) => i.invoice_no).join(', ')}) กรุณายกเลิกใบเสร็จก่อนทำการลบ`,
      });
      return;
    }

    const count = await ArInvoice.destroy({
      where: {
        id: { [Op.in]: ids },
      },
    });
    res.json({ success: true, message: `ลบ Invoice เรียบร้อยแล้ว ${count} รายการ`, deletedCount: count });
  } catch (error: any) {
    console.error('Error in bulkDeleteArInvoices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Delete all AR Invoices (with optional company filter)
 */
export const deleteAllArInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const { company_code } = req.body || {};
    const user = (req as any).user;
    const where: any = {};
    if (company_code && company_code !== 'ALL') {
      where.company_code = company_code;
    }
    if (user && user.role !== 'ADMIN') {
      where.uploaded_by = user.email;
    }

    // ตรวจสอบว่ามีรายการที่จับคู่แล้วหรือไม่
    const matchedCount = await ArInvoice.count({
      where: {
        ...where,
        [Op.or]: [
          { status: 'matched_cancelled' },
          { billing_group_id: { [Op.like]: 'MATCH-%' } },
        ],
      },
    });

    if (matchedCount > 0) {
      res.status(400).json({
        success: false,
        message: `มี Invoice ที่อยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI) จำนวน ${matchedCount} รายการ ไม่สามารถลบได้ กรุณายกเลิกการตัดคู่ก่อนทำการลบทั้งหมด`,
      });
      return;
    }

    // ตรวจสอบว่ามีรายการที่ออกบิลหรือชำระเงินแล้วหรือไม่
    const lockedCount = await ArInvoice.count({
      where: {
        ...where,
        [Op.or]: [
          { status: { [Op.in]: ['invoiced', 'paid'] } },
          { receipt_no: { [Op.ne]: null } },
        ],
      },
    });

    if (lockedCount > 0) {
      res.status(400).json({
        success: false,
        message: `มี Invoice ที่ถูกนำไปออกบิลหรือชำระเงินแล้ว จำนวน ${lockedCount} รายการ ไม่สามารถลบได้ กรุณายกเลิกใบเสร็จก่อนทำการลบทั้งหมด`,
      });
      return;
    }

    const count = await ArInvoice.destroy({
      where,
    });
    res.json({
      success: true,
      message: where.company_code
        ? `ลบข้อมูล Invoice ของบริษัท ${where.company_code} เรียบร้อยแล้ว (${count} รายการ)`
        : `ลบข้อมูล Invoice เรียบร้อยแล้ว (${count} รายการ)`,
      deletedCount: count,
    });
  } catch (error: any) {
    console.error('Error in deleteAllArInvoices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// Statement of Month & Company Mapping Helpers
// =========================================================================

const STATEMENT_COMPANY_MAP: Record<string, { code: string; name: string }> = {
  TR: { code: 'TRM', name: 'THAI  RADIATOR  MANUFACTURING  CO.,LTD.' },
  TRM: { code: 'TRM', name: 'THAI  RADIATOR  MANUFACTURING  CO.,LTD.' },
  TI: { code: 'TCI', name: 'THONGCHAI  INDUSTRIES  CO.,LTD.' },
  TCI: { code: 'TCI', name: 'THONGCHAI  INDUSTRIES  CO.,LTD.' },
  TRA: { code: 'TRA', name: 'TR ASIA  CO.,LTD.' },
  TMC: { code: 'TMC', name: 'THONGCHAI  MITOYO  CO.,LTD.' },
  TCM: { code: 'TMC', name: 'THONGCHAI  MITOYO  CO.,LTD.' },
  TM: { code: 'TMC', name: 'THONGCHAI  MITOYO  CO.,LTD.' },
  AGS: { code: 'AGS', name: 'AGS AUTO PARTS CO.,LTD.' },
  TTC: { code: 'TTC', name: 'TR TECHNICAL CENTER CO., LTD.' },
};

/**
 * Extract 3-letter company code directly from invoice number
 * (e.g. 26TRMLI000005548 -> TRM, 26TCILI00015774 -> TCI, 26TMCLI... -> TMC)
 */
function extractCompanyFromInvoiceNo(invoiceNo: string, fallbackCompany?: string): string {
  if (!invoiceNo) {
    const fb = (fallbackCompany || '').toUpperCase();
    return STATEMENT_COMPANY_MAP[fb]?.code || fb;
  }
  const clean = String(invoiceNo).trim();
  const match = clean.match(/^\d{2}([A-Za-z]{3,4})/);
  if (match) {
    const rawPrefix = match[1].toUpperCase();
    if (rawPrefix.startsWith('TRM')) return 'TRM';
    if (rawPrefix.startsWith('TCI')) return 'TCI';
    if (rawPrefix.startsWith('TRA')) return 'TRA';
    if (rawPrefix.startsWith('TMC') || rawPrefix.startsWith('TCM')) return 'TMC';
    if (rawPrefix.startsWith('AGS')) return 'AGS';
    if (rawPrefix.startsWith('TTC')) return 'TTC';
    return rawPrefix;
  }
  const fb = (fallbackCompany || '').toUpperCase();
  return STATEMENT_COMPANY_MAP[fb]?.code || fb;
}

/**
 * Create Receipt(s) from selected AR Invoices
 * รองรับการแยกบริษัท และแยกลูกค้าที่จ่าย 2 งวด (bi_monthly เช่น TMC) เป็น 2 ใบเสร็จอัตโนมัติ
 */
export const createReceiptFromInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      invoice_ids,
      payment_method,
      bank_name,
      branch,
      bank_account_no,
      cheque_no,
      cheque_date,
      receipt_date,
      expected_date,
      statement_month,
      statement_customer_code,
      billing_group_id,
      source,
    } = req.body;

    if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาเลือก Invoice อย่างน้อย 1 รายการ' });
      return;
    }

    const invoices = await ArInvoice.findAll({
      where: { id: invoice_ids },
      order: [
        ['invoice_date', 'ASC'],
        ['invoice_no', 'ASC'],
      ],
    });

    if (invoices.length === 0) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Invoice ที่เลือก' });
      return;
    }

    // Fetch customer info for payment terms & bi-monthly rules
    const customerCodes = Array.from(new Set(invoices.map((i) => i.customer_code).filter(Boolean)));
    const [customers, allCompanies] = await Promise.all([
      Customer.findAll({ where: { customer_code: customerCodes } }),
      Company.findAll(),
    ]);
    const customerMap = new Map(customers.map((c) => [c.customer_code, c]));
    const companyRecordMap = new Map(allCompanies.map((c) => [c.company_code.toUpperCase(), c]));

    const companyMap: Record<string, { code: string; name: string }> = {
      TR: { code: 'TRM', name: 'THAI RADIATOR MFG. CO.,LTD. (HEAD OFFICE)' },
      TRM: { code: 'TRM', name: 'THAI RADIATOR MFG. CO.,LTD. (HEAD OFFICE)' },
      TI: { code: 'TCI', name: 'THONGCHAIINDUSTRIES CO .,LTD (HEAD OFFICE)' },
      TCI: { code: 'TCI', name: 'THONGCHAIINDUSTRIES CO .,LTD (HEAD OFFICE)' },
      TM: { code: 'TCM', name: 'THONGCHAI MANUFACTURING CO., LTD.' },
      TCM: { code: 'TCM', name: 'THONGCHAI MANUFACTURING CO., LTD.' },
      AGS: { code: 'AGS', name: 'AGS AUTO PARTS CO.,LTD.' },
      TMC: { code: 'TMC', name: 'THONGCHAI MITOYO CO., LTD.' },
      TRA: { code: 'TRA', name: 'TR ASIA CO.,LTD.' },
      TTC: { code: 'TTC', name: 'TR TECHNICAL CENTER CO., LTD.' },
    };

    // Group invoices by detected_company + customer_code (+ installment if bi-monthly)
    const groups = new Map<string, {
      companyCode: string;
      customerCode: string;
      installmentNo: number | null;
      invoices: typeof invoices;
    }>();

    for (const inv of invoices) {
      const detectedComp = extractCompanyFromInvoiceNo(inv.invoice_no, inv.company_code);
      const cust = customerMap.get(inv.customer_code);

      let installmentNo: number | null = null;
      let groupKey = `${detectedComp}___${inv.customer_code}`;

      if (cust && cust.payment_terms_mode === 'bi_monthly') {
        const biCompRaw = (cust.bi_monthly_company_code || '').trim().toUpperCase();
        const biCompList = biCompRaw ? biCompRaw.split(',').map((c: string) => c.trim()).filter(Boolean) : [];
        const compUpper = detectedComp.toUpperCase();
        const isCompanyBiMonthly = biCompList.length === 0 ||
          biCompList.includes(compUpper) ||
          (biCompList.includes('TMC') && (compUpper === 'TM' || compUpper === 'TCM' || compUpper === 'TMC')) ||
          (biCompList.includes('TRM') && (compUpper === 'TR' || compUpper === 'TRM')) ||
          (biCompList.includes('TCI') && (compUpper === 'TI' || compUpper === 'TCI'));

        if (isCompanyBiMonthly) {
          const cutoff = cust.cutoff_day_1 || 15;
          const day = parseInt((inv.invoice_date || '').split('-')[2] || '1', 10);
          installmentNo = day <= cutoff ? 1 : 2;
          groupKey = `${detectedComp}___${inv.customer_code}___INST_${installmentNo}`;
        }
      }

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          companyCode: detectedComp,
          customerCode: inv.customer_code,
          installmentNo,
          invoices: [],
        });
      }
      groups.get(groupKey)!.invoices.push(inv);
    }

    // Receipt No generator (YYYYXXXX e.g. 20260001)
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}${mm}${dd}`;
    const reservedCounters = new Map<string, number>();

    const createdReceipts: any[] = [];
    // AR สร้างใบเสร็จมารอไว้ก่อน (created_by = null จนกว่าฝ่ายการเงินจะกดรับจัดทำ/พิมพ์ส่งลูกค้า)
    const creatorName: string | null = null;

    for (const [key, groupData] of groups.entries()) {
      const receiptNo = await generateReceiptNo(receipt_date || now, reservedCounters, groupData.companyCode);
      const groupInvoices = groupData.invoices;
      const first = groupInvoices[0];
      const compInfo = companyMap[groupData.companyCode.toUpperCase()] || {
        code: groupData.companyCode,
        name: groupData.companyCode,
      };
      const cust = customerMap.get(first.customer_code);

      const baseInvoiceDate = first.invoice_date ? new Date(first.invoice_date) : now;

      // 1. Receipt Date
      let finalReceiptDate: Date = now;
      if (receipt_date) {
        finalReceiptDate = new Date(receipt_date);
      } else if (cust) {
        finalReceiptDate = calculateReceiptDate(baseInvoiceDate, cust) || now;
      }

      // 2. Expected Date: คำนวณตาม Credit Terms (EOM นับจากวันสิ้นเดือนของ Invoice, ปัดเสาร์-อาทิตย์ตามเงื่อนไขลูกค้า) หรือ Customer rule
      let finalExpectedDate: Date | null = null;
      if (expected_date && !groupData.installmentNo) {
        finalExpectedDate = new Date(expected_date);
      } else if (cust || first.credit_terms_code) {
        finalExpectedDate = calculateExpectedDate(
          finalReceiptDate,
          cust,
          compInfo.code,
          groupData.installmentNo,
          first.credit_terms_code,
          baseInvoiceDate
        );
      }

      const compRecord = companyRecordMap.get(compInfo.code.toUpperCase());

      const receiptsToInsert = groupInvoices.map((inv) => ({
        company_name: compInfo.name,
        company_code: compInfo.code,
        customer_code: inv.customer_code,
        customer_name: inv.customer_name,
        invoice_no: inv.invoice_no,
        date: inv.invoice_date || dateStr,
        total: Number(inv.total),
        receipt_no: receiptNo,
        po_no: '',
        payment_method: payment_method || 'transfer',
        bank_name: bank_name || compRecord?.bank_name || null,
        branch: branch || compRecord?.branch || null,
        bank_account_no: bank_account_no || compRecord?.bank_account_no || null,
        cheque_no: cheque_no || null,
        cheque_date: cheque_date ? new Date(cheque_date) : null,
        receipt_date: finalReceiptDate,
        expected_date: finalExpectedDate,
        is_closed: false,
        created_by: creatorName,
      }));

      await Receipt.bulkCreate(receiptsToInsert);

      // Update ArInvoice status and link receipt_no
      const groupIds = groupInvoices.map((i) => i.id);
      const updateData: any = { status: 'invoiced', receipt_no: receiptNo };
      
      const computedBillingGroupId = billing_group_id || (source === 'statement' || statement_month
        ? `STMT-${first.customer_code}-${(statement_month || (first.invoice_date ? String(first.invoice_date).substring(0, 7) : '')).replace('-', '')}`
        : null);

      if (computedBillingGroupId) {
        updateData.billing_group_id = computedBillingGroupId;
      }

      await ArInvoice.update(
        updateData,
        { where: { id: groupIds } }
      );

      const groupTotal = groupInvoices.reduce((sum, i) => sum + Number(i.total), 0);
      const installmentLabel = groupData.installmentNo === 1 
        ? ' (งวดที่ 1: 1-15)' 
        : groupData.installmentNo === 2 
        ? ' (งวดที่ 2: 16-สิ้นเดือน)' 
        : '';

      createdReceipts.push({
        receipt_no: receiptNo,
        company_code: compInfo.code,
        company_name: `${compInfo.name}${installmentLabel}`,
        customer_code: first.customer_code,
        customer_name: first.customer_name,
        installment: groupData.installmentNo,
        items_count: groupInvoices.length,
        total: Math.round(groupTotal * 100) / 100,
        expected_date: finalExpectedDate ? finalExpectedDate.toISOString().split('T')[0] : null,
      });
    }

    res.json({
      success: true,
      message: `สร้างใบเสร็จรับเงินสำเร็จ ${createdReceipts.length} ฉบับ`,
      receipts: createdReceipts,
    });
  } catch (error: any) {
    console.error('Error in createReceiptFromInvoices:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสร้างใบเสร็จ: ' + error.message });
  }
};

function formatStatementDate(dateStr: string): string {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean;
}

function formatMonthHeader(monthStr: string): string {
  if (!monthStr) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = monthStr.split('-');
  if (parts.length >= 2) {
    const y = parts[0];
    const m = parseInt(parts[1], 10);
    const mName = months[m - 1] || parts[1];
    return `${mName}.${y}`;
  }
  return monthStr;
}

/**
 * Helper to build statement sheets data
 */
async function buildStatementStructure(customerCode: string, month: string, targetCompany?: string) {
  // 1. Fetch Customer
  let customer = await Customer.findOne({ where: { customer_code: customerCode } });
  if (!customer) {
    customer = await Customer.findOne({
      where: { customer_name: { [Op.like]: `%${customerCode}%` } },
    });
  }

  const custName = customer?.customer_name || customerCode;

  // 2. Date Range
  const [yearStr, monthStr] = month.split('-');
  const y = parseInt(yearStr, 10);
  const m = parseInt(monthStr, 10);
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDayNum = new Date(y, m, 0).getDate();
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;
  const monthHeader = formatMonthHeader(month);

  // 3. Query Invoices
  const whereClause: any = {
    invoice_date: {
      [Op.between]: [startDate, endDate],
    },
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

  if (customer) {
    whereClause.customer_code = customer.customer_code;
  } else {
    whereClause[Op.or] = [
      { customer_code: customerCode },
      { customer_name: { [Op.like]: `%${customerCode}%` } },
    ];
  }

  // Support filtering by company derived from invoice_no or company_code
  if (targetCompany) {
    const normTarget = targetCompany.toUpperCase();
    if (normTarget === 'TRM' || normTarget === 'TR') {
      whereClause[Op.or] = [
        { company_code: ['TR', 'TRM'] },
        { invoice_no: { [Op.like]: '__TRM%' } },
      ];
    } else if (normTarget === 'TCI' || normTarget === 'TI') {
      whereClause[Op.or] = [
        { company_code: ['TI', 'TCI'] },
        { invoice_no: { [Op.like]: '__TCI%' } },
      ];
    } else if (normTarget === 'TMC' || normTarget === 'TCM' || normTarget === 'TM') {
      whereClause[Op.or] = [
        { company_code: ['TMC', 'TCM', 'TM'] },
        { invoice_no: { [Op.like]: '__TMC%' } },
        { invoice_no: { [Op.like]: '__TCM%' } },
      ];
    } else if (normTarget === 'TRA') {
      whereClause[Op.or] = [
        { company_code: 'TRA' },
        { invoice_no: { [Op.like]: '__TRA%' } },
      ];
    } else {
      whereClause[Op.or] = [
        { company_code: targetCompany },
        { invoice_no: { [Op.like]: `__${targetCompany}%` } },
      ];
    }
  }

  const invoices = await ArInvoice.findAll({
    where: whereClause,
    order: [
      ['company_code', 'ASC'],
      ['invoice_date', 'ASC'],
      ['invoice_no', 'ASC'],
    ],
  });

  // 4. Fetch DB Companies for official names
  const dbCompanies = await Company.findAll();
  const companyMap: Record<string, { code: string; name: string }> = { ...STATEMENT_COMPANY_MAP };
  for (const c of dbCompanies) {
    const code = c.company_code.toUpperCase();
    if (!companyMap[code]) {
      companyMap[code] = {
        code,
        name: c.company_name || c.company_name_th || code,
      };
    }
  }

  // 5. Group by Company derived directly from invoice_no
  const companyGroups = new Map<string, typeof invoices>();
  for (const inv of invoices) {
    const compKey = extractCompanyFromInvoiceNo(inv.invoice_no, inv.company_code);
    if (!companyGroups.has(compKey)) {
      companyGroups.set(compKey, []);
    }
    companyGroups.get(compKey)!.push(inv);
  }

  const sheets: any[] = [];
  let totalInvoiceCount = 0;
  let overallTotalAmount = 0;

  // Check 2-installments customer setting
  const isCustomerBiMonthly = customer?.payment_terms_mode === 'bi_monthly';
  const cutoffDay1 = customer?.cutoff_day_1 || 15;
  const biCompRaw = (customer?.bi_monthly_company_code || '').trim().toUpperCase();
  const biCompList = biCompRaw ? biCompRaw.split(',').map((c: string) => c.trim()).filter(Boolean) : [];

  for (const [compCode, compInvoices] of companyGroups.entries()) {
    const compProfile = companyMap[compCode] || {
      code: compCode,
      name: compCode,
    };
    const displayCode = compProfile.code;
    const companyFullName = compProfile.name;

    // Check if this company should be split into 2 installments
    const isCompanyBiMonthly =
      isCustomerBiMonthly &&
      (biCompList.length === 0 ||
        biCompList.includes(compCode) ||
        biCompList.includes(displayCode) ||
        (biCompList.includes('TMC') && (compCode === 'TM' || compCode === 'TCM' || compCode === 'TMC')) ||
        (biCompList.includes('TRM') && (compCode === 'TR' || compCode === 'TRM')) ||
        (biCompList.includes('TCI') && (compCode === 'TI' || compCode === 'TCI')));

    if (isCompanyBiMonthly) {
      // Split into 2 installments
      const inst1Invoices: typeof invoices = [];
      const inst2Invoices: typeof invoices = [];

      for (const inv of compInvoices) {
        const day = parseInt(inv.invoice_date.split('-')[2] || '1', 10);
        if (day <= cutoffDay1) {
          inst1Invoices.push(inv);
        } else {
          inst2Invoices.push(inv);
        }
      }

      // Calculate sums
      const calcSheet = (items: typeof invoices) => {
        const totalBase = items.reduce((s, i) => s + Number(i.amount || 0), 0);
        const totalVat = items.reduce((s, i) => s + Number(i.vat || 0), 0);
        const totalAmount = items.reduce((s, i) => s + Number(i.total || 0), 0);
        return {
          totalBase: Math.round(totalBase * 100) / 100,
          totalVat: Math.round(totalVat * 100) / 100,
          totalAmount: Math.round(totalAmount * 100) / 100,
          items: items.map((inv, idx) => ({
            id: inv.id,
            item_no: idx + 1,
            code: displayCode,
            invoice_no: inv.invoice_no,
            invoice_date: formatStatementDate(inv.invoice_date),
            formattedDate: formatStatementDate(inv.invoice_date),
            raw_date: inv.invoice_date,
            amount: Math.round(Number(inv.amount || 0) * 100) / 100,
            vat: Math.round(Number(inv.vat || 0) * 100) / 100,
            total: Math.round(Number(inv.total || 0) * 100) / 100,
          })),
        };
      };

      const sheet1Data = calcSheet(inst1Invoices);
      const sheet2Data = calcSheet(inst2Invoices);

      const grandTotalBase = Math.round((sheet1Data.totalBase + sheet2Data.totalBase) * 100) / 100;
      const grandTotalVat = Math.round((sheet1Data.totalVat + sheet2Data.totalVat) * 100) / 100;
      const grandTotalAmount = Math.round((sheet1Data.totalAmount + sheet2Data.totalAmount) * 100) / 100;

      // Sheet 1 (งวดที่ 1: 1-15)
      sheets.push({
        sheetName: `${displayCode} 1-${cutoffDay1}`,
        companyCode: displayCode,
        rawCompanyCode: compCode,
        companyName: companyFullName,
        monthHeader,
        periodText: `01.${String(m).padStart(2, '0')}.${y} - ${String(cutoffDay1).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`,
        isInstallment: true,
        installmentNo: 1,
        items: sheet1Data.items,
        totalBase: sheet1Data.totalBase,
        totalVat: sheet1Data.totalVat,
        totalAmount: sheet1Data.totalAmount,
        totalSum: sheet1Data.totalAmount,
      });

      // Sheet 2 (งวดที่ 2: 16-สิ้นเดือน)
      sheets.push({
        sheetName: `${displayCode} ${cutoffDay1 + 1}-${lastDayNum}`,
        companyCode: displayCode,
        rawCompanyCode: compCode,
        companyName: companyFullName,
        monthHeader,
        periodText: `${String(cutoffDay1 + 1).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y} - ${String(lastDayNum).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`,
        isInstallment: true,
        installmentNo: 2,
        items: sheet2Data.items,
        totalBase: sheet2Data.totalBase,
        totalVat: sheet2Data.totalVat,
        totalAmount: sheet2Data.totalAmount,
        totalSum: sheet2Data.totalAmount,
        grandTotalBase,
        grandTotalVat,
        grandTotalAmount,
      });

      totalInvoiceCount += compInvoices.length;
      overallTotalAmount += grandTotalAmount;
    } else {
      // Single installment sheet
      const totalBase = compInvoices.reduce((s, i) => s + Number(i.amount || 0), 0);
      const totalVat = compInvoices.reduce((s, i) => s + Number(i.vat || 0), 0);
      const totalAmount = compInvoices.reduce((s, i) => s + Number(i.total || 0), 0);

      sheets.push({
        sheetName: displayCode,
        companyCode: displayCode,
        rawCompanyCode: compCode,
        companyName: companyFullName,
        monthHeader,
        periodText: monthHeader,
        isInstallment: false,
        installmentNo: 1,
        items: compInvoices.map((inv, idx) => ({
          id: inv.id,
          item_no: idx + 1,
          code: displayCode,
          invoice_no: inv.invoice_no,
          invoice_date: formatStatementDate(inv.invoice_date),
          formattedDate: formatStatementDate(inv.invoice_date),
          raw_date: inv.invoice_date,
          amount: Math.round(Number(inv.amount || 0) * 100) / 100,
          vat: Math.round(Number(inv.vat || 0) * 100) / 100,
          total: Math.round(Number(inv.total || 0) * 100) / 100,
        })),
        totalBase: Math.round(totalBase * 100) / 100,
        totalVat: Math.round(totalVat * 100) / 100,
        totalAmount: Math.round(totalAmount * 100) / 100,
        totalSum: Math.round(totalAmount * 100) / 100,
      });

      totalInvoiceCount += compInvoices.length;
      overallTotalAmount += totalAmount;
    }
  }

  return {
    customer: {
      customer_code: customer?.customer_code || customerCode,
      customer_name: custName,
      tax_id: customer?.tax_id || '',
      payment_terms_mode: customer?.payment_terms_mode || 'single',
      cutoff_day_1: customer?.cutoff_day_1 || 15,
      bi_monthly_company_code: customer?.bi_monthly_company_code || null,
    },
    month,
    monthHeader,
    sheets,
    totalInvoiceCount,
    overallTotalAmount: Math.round(overallTotalAmount * 100) / 100,
  };
}

/**
 * GET /api/ar-invoices/statement-data
 * Returns JSON of structured sheets for preview
 */
export const getStatementData = async (req: Request, res: Response): Promise<void> => {
  try {
    const customerCode = String(req.query.customer_code || req.query.customer || '').trim();
    const month = String(req.query.month || '').trim(); // YYYY-MM
    const company = (req.query.company_code || req.query.company) ? String(req.query.company_code || req.query.company).trim() : undefined;

    if (!customerCode || !month) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ customer_code และ month (YYYY-MM)' });
      return;
    }

    const data = await buildStatementStructure(customerCode, month, company);
    res.json({ success: true, ...data });
  } catch (error: any) {
    console.error('Error in getStatementData:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงข้อมูล Statement: ' + error.message });
  }
};

/**
 * GET /api/ar-invoices/statement-excel
 * Generates and downloads the multi-sheet Statement of Month Excel file (Styled with ExcelJS)
 */
export const exportStatementExcel = async (req: Request, res: Response): Promise<void> => {
  try {
    const customerCode = String(req.query.customer_code || req.query.customer || '').trim();
    const month = String(req.query.month || '').trim(); // YYYY-MM
    const company = (req.query.company_code || req.query.company) ? String(req.query.company_code || req.query.company).trim() : undefined;

    if (!customerCode || !month) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ customer_code และ month (YYYY-MM)' });
      return;
    }

    const data = await buildStatementStructure(customerCode, month, company);

    if (data.sheets.length === 0) {
      res.status(404).json({ success: false, message: 'ไม่พบรายการ Invoice ในช่วงเดือนและลูกค้าที่เลือก' });
      return;
    }

    // Build Excel Workbook using ExcelJS for styling
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Billing&Receipt_System';
    wb.created = new Date();

    for (const sheetInfo of data.sheets) {
      let tabColor = 'FF1B365D'; // Dark Navy default
      const upperSheet = sheetInfo.sheetName.toUpperCase();
      if (upperSheet.includes('TRM') || upperSheet.includes('TR')) {
        tabColor = 'FF1B365D';
      } else if (upperSheet.includes('TCI') || upperSheet.includes('TI')) {
        tabColor = 'FF1E40AF';
      } else if (upperSheet.includes('TMC')) {
        tabColor = 'FF0D9488';
      } else if (upperSheet.includes('TRA')) {
        tabColor = 'FF4338CA';
      }

      const ws = wb.addWorksheet(sheetInfo.sheetName, {
        properties: { tabColor: { argb: tabColor } },
        views: [{ showGridLines: true }],
      });

      // Row 1: Statement of Month (Centered in Column D, Arial, Bold, Underline, Dark Blue)
      ws.getCell('D1').value = 'Statement of Month';
      ws.getCell('D1').font = {
        name: 'Arial',
        size: 14,
        bold: true,
        underline: true,
        color: { argb: 'FF002060' }, // Dark Navy Blue
      };
      ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };

      // Row 2: Aug.2026 (Centered in Column D, Arial, Bold, Red)
      ws.getCell('D2').value = sheetInfo.monthHeader;
      ws.getCell('D2').font = {
        name: 'Arial',
        size: 11,
        bold: true,
        color: { argb: 'FFFF0000' }, // Red
      };
      ws.getCell('D2').alignment = { horizontal: 'center', vertical: 'middle' };

      // Row 4: From : Company Name (Arial, Bold)
      ws.getCell('A4').value = 'From :';
      ws.getCell('A4').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
      ws.getCell('B4').value = sheetInfo.companyName;
      ws.getCell('B4').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };

      // Row 6: Customer : Customer Name (Arial, Bold)
      ws.getCell('A6').value = 'Customer :';
      ws.getCell('A6').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
      ws.getCell('B6').value = data.customer.customer_name;
      ws.getCell('B6').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };

      // Row 8: Table Header
      const headerRow = ws.getRow(8);
      headerRow.height = 26;

      const headers = [
        'ITEM',
        'Code',
        'Invoice No.',
        'Invoice Date',
        'Base Amount',
        'VAT Amount',
        'Total Amount',
        'WHT Amount',
        'Net Payment',
      ];

      headers.forEach((h, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDCE6F1' }, // Light Sky Blue as shown in user screenshot
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: idx === 0 || idx === 1 || idx === 3 ? 'center' : (idx >= 4 ? 'right' : 'left'),
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
      });

      // Data Rows (Starting at row 9)
      let curRow = 9;
      sheetInfo.items.forEach((it: any) => {
        const row = ws.getRow(curRow);
        row.height = 20;

        const baseAmt = Number(it.amount || 0);
        const vatAmt = Number(it.vat || 0);
        const totalAmt = Number(it.total || 0);
        const whtAmt = 0;
        const netAmt = totalAmt - whtAmt;

        const rowData = [
          { val: it.item_no, align: 'center', fmt: undefined },
          { val: it.code, align: 'center', fmt: undefined },
          { val: it.invoice_no, align: 'left', fmt: undefined },
          { val: it.invoice_date, align: 'center', fmt: undefined }, // DD/MM/YYYY
          { val: baseAmt, align: 'right', fmt: '#,##0.00' },
          { val: vatAmt, align: 'right', fmt: '#,##0.00' },
          { val: totalAmt, align: 'right', fmt: '#,##0.00' },
          { val: whtAmt, align: 'right', fmt: '#,##0.00' },
          { val: netAmt, align: 'right', fmt: '#,##0.00' },
        ];

        rowData.forEach((c, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = c.val;
          cell.font = { name: 'Arial', size: 10, color: { argb: 'FF000000' } };
          if (c.fmt) cell.numFmt = c.fmt;
          cell.alignment = { vertical: 'middle', horizontal: c.align as any };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'thin', color: { argb: 'FF000000' } },
            left: { style: 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FF000000' } },
          };
        });

        curRow++;
      });

      // Total Row
      const totalRow = ws.getRow(curRow);
      totalRow.height = 24;
      totalRow.getCell(2).value = 'TOTAL';
      totalRow.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
      totalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };

      const totalBase = Number(sheetInfo.totalBase || 0);
      const totalVat = Number(sheetInfo.totalVat || 0);
      const totalAmount = Number(sheetInfo.totalAmount || 0);

      const totalVals: Record<number, number> = {
        5: totalBase,
        6: totalVat,
        7: totalAmount,
        8: 0,
        9: totalAmount,
      };

      for (let c = 1; c <= 9; c++) {
        const cell = totalRow.getCell(c);
        if (totalVals[c] !== undefined) {
          cell.value = totalVals[c];
          cell.numFmt = '#,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        }
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDCE6F1' }, // Light Blue matching user screenshot
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'double', color: { argb: 'FF000000' } }, // Double bottom underline
          left: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
      }

      // If Installment 2, add Grand Total section
      if (sheetInfo.isInstallment && sheetInfo.installmentNo === 2 && sheetInfo.grandTotalAmount) {
        curRow += 3;
        const grandTotalRow = ws.getRow(curRow);
        grandTotalRow.height = 26;

        grandTotalRow.getCell(4).value = 'Grand Total';
        grandTotalRow.getCell(4).font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF000000' } };
        grandTotalRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };

        const gBase = Number(sheetInfo.grandTotalBase || 0);
        const gVat = Number(sheetInfo.grandTotalVat || 0);
        const gAmt = Number(sheetInfo.grandTotalAmount || 0);

        const grandVals: Record<number, number> = {
          5: gBase,
          6: gVat,
          7: gAmt,
          8: 0,
          9: gAmt,
        };

        for (let c = 1; c <= 9; c++) {
          const cell = grandTotalRow.getCell(c);
          if (grandVals[c] !== undefined) {
            cell.value = grandVals[c];
            cell.numFmt = '#,##0.00';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          }
          cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF000000' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFDCE6F1' }, // Light Blue
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'double', color: { argb: 'FF000000' } },
            left: { style: 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FF000000' } },
          };
        }
      }

      // Explicit column widths matching standard invoice layout
      ws.columns = [
        { width: 8 },  // ITEM
        { width: 10 }, // Code
        { width: 24 }, // Invoice No.
        { width: 16 }, // Invoice Date (DD/MM/YYYY)
        { width: 18 }, // Base Amount
        { width: 15 }, // VAT Amount
        { width: 18 }, // Total Amount
        { width: 15 }, // WHT Amount
        { width: 18 }, // Net Payment
      ];
    }

    const buffer = await wb.xlsx.writeBuffer();
    const nodeBuf = Buffer.from(buffer);

    const safeCust = (data.customer.customer_code || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeMonth = month.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Statement_of_Month_${safeCust}_${safeMonth}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', nodeBuf.length);
    res.end(nodeBuf);
  } catch (error: any) {
    console.error('Error in exportStatementExcel:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสร้างไฟล์ Excel: ' + error.message });
  }
};

/**
 * POST /api/ar-invoices/statement-mark-sent
 * Update status of invoices in a statement to 'grouped'
 */
export const markStatementSent = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids, billing_group_id } = req.body;
    if (!invoice_ids || !Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ invoice_ids' });
      return;
    }

    await ArInvoice.update(
      {
        status: 'grouped',
        billing_group_id: billing_group_id || null,
      },
      {
        where: { id: invoice_ids },
      }
    );

    res.json({
      success: true,
      message: `อัปเดตสถานะส่ง Statement สำเร็จ (${invoice_ids.length} รายการ)`,
    });
  } catch (error: any) {
    console.error('Error in markStatementSent:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการอัปเดตสถานะ: ' + error.message });
  }
};

/**
 * POST /api/ar-invoices/statement-preview-batch
 * Group selected AR invoices across all pages by (customer_code, month) for batch Statement preview
 */
export const previewStatementBatch = async (req: Request, res: Response): Promise<void> => {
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
      attributes: ['id', 'company_code', 'customer_code', 'customer_name', 'invoice_date', 'total'],
      order: [
        ['customer_code', 'ASC'],
        ['invoice_date', 'ASC'],
      ],
      raw: true,
    });

    const custCodes = Array.from(new Set(invoices.map((i: any) => i.customer_code).filter(Boolean)));
    const customers = custCodes.length > 0
      ? await Customer.findAll({
          where: { customer_code: { [Op.in]: custCodes } },
          attributes: ['customer_code', 'customer_name'],
          raw: true,
        })
      : [];
    const custMap = new Map<string, string>();
    for (const c of customers as any[]) {
      custMap.set(String(c.customer_code).trim().toUpperCase(), c.customer_name);
    }

    const groupMap = new Map<
      string,
      {
        key: string;
        customer_code: string;
        customer_name: string;
        month: string;
        companies: Set<string>;
        count: number;
        total: number;
        billing_group_id: string;
      }
    >();

    for (const inv of invoices as any[]) {
      const month = String(inv.invoice_date || '').slice(0, 7) || 'unknown';
      const custCode = inv.customer_code || '';
      const key = `${custCode}__${month}`;
      if (!groupMap.has(key)) {
        const mappedName = custMap.get(String(custCode).trim().toUpperCase());
        groupMap.set(key, {
          key,
          customer_code: custCode,
          customer_name: mappedName || inv.customer_name || custCode,
          month,
          companies: new Set<string>(),
          count: 0,
          total: 0,
          billing_group_id: `STMT-${custCode}-${month.replace('-', '')}`,
        });
      }
      const g = groupMap.get(key)!;
      if (inv.company_code) g.companies.add(inv.company_code);
      g.count += 1;
      g.total += Number(inv.total || 0);
    }

    const groups = Array.from(groupMap.values()).map((g) => ({
      key: g.key,
      customer_code: g.customer_code,
      customer_name: g.customer_name,
      month: g.month,
      companies: Array.from(g.companies).sort(),
      count: g.count,
      total: Math.round(g.total * 100) / 100,
      billing_group_id: g.billing_group_id,
    }));

    res.json({
      success: true,
      groups,
      total_invoices: invoices.length,
    });
  } catch (error: any) {
    console.error('Error in previewStatementBatch:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสรุปกลุ่ม Statement: ' + error.message });
  }
};

/**
 * POST /api/ar-invoices/statement-mark-sent-batch
 * Mark selected invoices as Statement Sent ('grouped' with STMT-<CUST>-<YYYYMM>) in batches
 */
export const markStatementSentBatch = async (req: Request, res: Response): Promise<void> => {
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
      attributes: ['id', 'company_code', 'customer_code', 'customer_name', 'invoice_date', 'total'],
      raw: true,
    });

    if (invoices.length === 0) {
      res.status(400).json({ success: false, message: 'ไม่พบรายการ Invoice ที่สามารถส่ง Statement ได้' });
      return;
    }

    const groupMap = new Map<
      string,
      {
        customer_code: string;
        customer_name: string;
        month: string;
        companies: Set<string>;
        ids: number[];
        total: number;
        billing_group_id: string;
      }
    >();

    for (const inv of invoices as any[]) {
      const month = String(inv.invoice_date || '').slice(0, 7) || 'unknown';
      const custCode = inv.customer_code || '';
      const key = `${custCode}__${month}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          customer_code: custCode,
          customer_name: inv.customer_name || custCode,
          month,
          companies: new Set<string>(),
          ids: [],
          total: 0,
          billing_group_id: `STMT-${custCode}-${month.replace('-', '')}`,
        });
      }
      const g = groupMap.get(key)!;
      if (inv.company_code) g.companies.add(inv.company_code);
      g.ids.push(inv.id);
      g.total += Number(inv.total || 0);
    }

    const statements: any[] = [];
    for (const g of groupMap.values()) {
      await ArInvoice.update(
        {
          status: 'grouped',
          billing_group_id: g.billing_group_id,
        },
        {
          where: { id: { [Op.in]: g.ids } },
        }
      );

      statements.push({
        billing_group_id: g.billing_group_id,
        customer_code: g.customer_code,
        customer_name: g.customer_name,
        month: g.month,
        companies: Array.from(g.companies).sort(),
        invoice_count: g.ids.length,
        total: Math.round(g.total * 100) / 100,
      });
    }

    res.json({
      success: true,
      count: statements.length,
      statements,
      message: `ส่ง Statement พร้อมกันสำเร็จ ${statements.length} ชุด (รวม ${invoices.length} รายการ)`,
    });
  } catch (error: any) {
    console.error('Error in markStatementSentBatch:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการส่ง Statement แบบชุด: ' + error.message });
  }
};

/**
 * POST /api/ar-invoices/statement-unmark-sent
 * Revert status of invoices in a statement back to 'imported'
 */
export const unmarkStatementSent = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids } = req.body;
    if (!invoice_ids || !Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      res.status(400).json({ success: false, message: 'กรุณาระบุ invoice_ids' });
      return;
    }

    await ArInvoice.update(
      {
        status: 'imported',
        billing_group_id: null,
      },
      {
        where: { id: invoice_ids },
      }
    );

    res.json({
      success: true,
      message: `ยกเลิกสถานะส่งลูกค้าแล้ว (${invoice_ids.length} รายการ)`,
    });
  } catch (error: any) {
    console.error('Error in unmarkStatementSent:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการยกเลิกสถานะ: ' + error.message });
  }
};

/**
 * GET /api/ar-invoices/all-ids
 * Returns all invoice IDs matching current filters (used for selecting all matching across all pages)
 */
export const getAllInvoiceIds = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      company,
      customer,
      doc_type,
      status,
      pipeline_status,
      date_from,
      date_to,
      search,
      invoice_no,
      sort_by,
      sort_order,
      page_from,
      page_to,
      limit,
    } = req.query;

    const where: any = {};

    if (company) where.company_code = company;
    if (customer) {
      where[Op.or] = [
        { customer_code: { [Op.like]: `%${customer}%` } },
        { customer_name: { [Op.like]: `%${customer}%` } },
      ];
    }
    if (invoice_no) where.invoice_no = { [Op.like]: `%${invoice_no}%` };
    if (doc_type) where.doc_type = doc_type;

    if (pipeline_status === 'matched') {
      where[Op.or] = [
        { status: 'matched_cancelled' },
        { billing_group_id: { [Op.like]: 'MATCH-%' } },
      ];
    } else if (pipeline_status === 'pending') {
      where.status = 'imported';
      where[Op.and] = [
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
          ],
        },
      ];
    } else if (pipeline_status === 'billing_note') {
      where.status = { [Op.in]: ['grouped', 'invoiced'] };
      where[Op.and] = [
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'STATEMENT-%' } },
          ],
        },
        {
          [Op.or]: [
            { billing_group_id: null },
            { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
          ],
        },
      ];
    } else if (pipeline_status === 'statement') {
      where[Op.or] = [
        { billing_group_id: { [Op.like]: 'STATEMENT-%' } },
        {
          [Op.and]: [
            { status: 'grouped' },
            {
              [Op.or]: [
                { billing_group_id: null },
                { billing_group_id: { [Op.notLike]: 'BN-%' } },
              ],
            },
            {
              [Op.or]: [
                { billing_group_id: null },
                { billing_group_id: { [Op.notLike]: 'MATCH-%' } },
              ],
            },
          ],
        },
      ];
    } else if (pipeline_status === 'processed') {
      where.status = { [Op.in]: ['grouped', 'invoiced'] };
      where[Op.and] = [{ status: { [Op.ne]: 'matched_cancelled' } }];
    } else if (status) {
      where.status = status;
    }

    if (date_from && date_to) {
      where.invoice_date = { [Op.between]: [date_from, date_to] };
    } else if (date_from) {
      where.invoice_date = { [Op.gte]: date_from };
    } else if (date_to) {
      where.invoice_date = { [Op.lte]: date_to };
    }

    if (search) {
      where[Op.or] = [
        { invoice_no: { [Op.like]: `%${search}%` } },
        { customer_name: { [Op.like]: `%${search}%` } },
        { customer_code: { [Op.like]: `%${search}%` } },
        { raw_di_text: { [Op.like]: `%${search}%` } },
      ];
    }

    const validSortCols = [
      'company_code',
      'invoice_no',
      'doc_type',
      'customer_code',
      'customer_name',
      'invoice_date',
      'amount',
      'vat',
      'total',
      'status',
    ];
    const sortBy = typeof sort_by === 'string' && validSortCols.includes(sort_by) ? sort_by : 'invoice_date';
    const sortDir = String(sort_order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    const order: any = [[sortBy, sortDir], ['id', 'DESC']];

    const findOptions: any = {
      where,
      attributes: ['id', 'status'],
      order,
      raw: true,
    };

    if (page_from !== undefined || page_to !== undefined) {
      const pFrom = Math.max(1, parseInt(String(page_from || 1), 10) || 1);
      const pTo = Math.max(pFrom, parseInt(String(page_to || pFrom), 10) || pFrom);
      const pageLimit = Math.max(1, parseInt(String(limit || 50), 10) || 50);
      findOptions.offset = (pFrom - 1) * pageLimit;
      findOptions.limit = (pTo - pFrom + 1) * pageLimit;
    }

    const rows = await ArInvoice.findAll(findOptions);

    res.json({
      success: true,
      ids: rows.map((r: any) => r.id),
      matched_ids: rows.filter((r: any) => r.status === 'matched_cancelled').map((r: any) => r.id),
      total: rows.length,
    });
  } catch (error: any) {
    console.error('Error in getAllInvoiceIds:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงรายการ IDs: ' + error.message });
  }
};

/**
 * GET /api/ar-invoices/statement-batches
 * Returns grouped batches of invoices by (month, customer_code) with company breakdown, totals, and statuses
 */
export const getStatementBatches = async (req: Request, res: Response): Promise<void> => {
  try {
    const { month, customer, company, status, page = '1', limit = '20' } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit as string, 10) || 20);

    const conditions: string[] = [
      "(i.doc_type NOT IN ('LC', 'EC', 'NC') OR i.doc_type IS NULL)",
      "i.status != 'matched_cancelled'",
      "(i.billing_group_id IS NULL OR i.billing_group_id NOT LIKE 'MATCH-%')",
      "(c.billing_method LIKE '%statement%' OR c.billing_method LIKE '%both%' OR i.billing_group_id LIKE 'STATEMENT-%' OR i.billing_group_id LIKE 'STMT-%')",
    ];
    const replacements: any = {};

    if (month) {
      conditions.push("SUBSTRING(i.invoice_date, 1, 7) = :month");
      replacements.month = month;
    }

    if (customer) {
      conditions.push("(i.customer_code LIKE :customer OR i.customer_name LIKE :customer)");
      replacements.customer = `%${customer}%`;
    }

    if (status) {
      conditions.push("i.status = :status");
      replacements.status = status;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Distinct months in system for statement customers
    const [availableMonthsRows] = await ArInvoice.sequelize!.query(`
      SELECT DISTINCT SUBSTRING(i.invoice_date, 1, 7) as m
      FROM ar_invoices i
      LEFT JOIN customers c ON i.customer_code = c.customer_code
      WHERE i.invoice_date IS NOT NULL AND i.invoice_date != ''
        AND (c.billing_method LIKE '%statement%' OR c.billing_method LIKE '%both%' OR i.billing_group_id LIKE 'STATEMENT-%' OR i.billing_group_id LIKE 'STMT-%')
      ORDER BY m DESC
    `);
    const availableMonths = (availableMonthsRows as any[]).map((r) => r.m).filter(Boolean);

    // Grouped data by month, customer, detected company
    const [groupedRows] = await ArInvoice.sequelize!.query(`
      SELECT 
        SUBSTRING(i.invoice_date, 1, 7) as month,
        i.customer_code,
        i.customer_name,
        CASE
          WHEN i.invoice_no LIKE '__TRM%' OR i.company_code IN ('TR', 'TRM') THEN 'TRM'
          WHEN i.invoice_no LIKE '__TCI%' OR i.company_code IN ('TI', 'TCI') THEN 'TCI'
          WHEN i.invoice_no LIKE '__TMC%' OR i.invoice_no LIKE '__TCM%' OR i.company_code IN ('TMC', 'TCM', 'TM') THEN 'TMC'
          WHEN i.invoice_no LIKE '__TRA%' OR i.company_code = 'TRA' THEN 'TRA'
          ELSE i.company_code
        END as detected_company,
        COUNT(*) as invoice_count,
        SUM(i.total) as total_amount,
        SUM(CASE WHEN i.status = 'invoiced' THEN 1 ELSE 0 END) as invoiced_count,
        SUM(CASE WHEN i.status = 'grouped' THEN 1 ELSE 0 END) as sent_count,
        SUM(CASE WHEN i.status = 'imported' THEN 1 ELSE 0 END) as imported_count
      FROM ar_invoices i
      LEFT JOIN customers c ON i.customer_code = c.customer_code
      ${whereStr}
      GROUP BY SUBSTRING(i.invoice_date, 1, 7), i.customer_code, i.customer_name, detected_company
      ORDER BY month DESC, total_amount DESC
    `, { replacements });

    const batchMap = new Map<string, any>();

    for (const row of groupedRows as any[]) {
      if (company && row.detected_company !== company) {
        continue;
      }

      const key = `${row.month}___${row.customer_code}`;
      if (!batchMap.has(key)) {
        batchMap.set(key, {
          key,
          month: row.month,
          customer_code: row.customer_code,
          customer_name: row.customer_name,
          total_invoices: 0,
          total_amount: 0,
          invoiced_count: 0,
          sent_count: 0,
          imported_count: 0,
          companies: [],
        });
      }

      const batch = batchMap.get(key);
      const invCount = Number(row.invoice_count) || 0;
      const amt = parseFloat(row.total_amount) || 0;

      batch.total_invoices += invCount;
      batch.total_amount += amt;
      batch.invoiced_count += Number(row.invoiced_count) || 0;
      batch.sent_count += Number(row.sent_count) || 0;
      batch.imported_count += Number(row.imported_count) || 0;

      batch.companies.push({
        company: row.detected_company,
        count: invCount,
        total: Math.round(amt * 100) / 100,
      });
    }

    const allBatches = Array.from(batchMap.values()).map((b) => {
      b.total_amount = Math.round(b.total_amount * 100) / 100;
      if (b.invoiced_count === b.total_invoices && b.total_invoices > 0) {
        b.status = 'invoiced';
      } else if (b.sent_count > 0) {
        b.status = 'statement_sent';
      } else {
        b.status = 'imported';
      }
      return b;
    });

    const summary = {
      total_batches: allBatches.length,
      total_invoices: allBatches.reduce((s, b) => s + b.total_invoices, 0),
      total_amount: Math.round(allBatches.reduce((s, b) => s + b.total_amount, 0) * 100) / 100,
      invoiced_batches: allBatches.filter((b) => b.status === 'invoiced').length,
      sent_batches: allBatches.filter((b) => b.status === 'statement_sent').length,
      pending_batches: allBatches.filter((b) => b.status === 'imported').length,
    };

    const totalBatches = allBatches.length;
    const totalPages = Math.ceil(totalBatches / limitNum) || 1;
    const offset = (pageNum - 1) * limitNum;
    const paginatedBatches = allBatches.slice(offset, offset + limitNum);

    res.json({
      success: true,
      batches: paginatedBatches,
      summary,
      available_months: availableMonths,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalPages,
        totalBatches,
      },
    });
  } catch (error: any) {
    console.error('Error in getStatementBatches:', error);
    res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงรายการ Statement: ' + error.message });
  }
};

/**
 * POST /api/ar-invoices/match-lc-li
 * Match selected LC/LI or EC/EI invoices and update status to 'matched_cancelled'
 */
export const matchLcliInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids, force = false } = req.body;

    if (!Array.isArray(invoice_ids) || invoice_ids.length < 2) {
      res.status(400).json({
        success: false,
        message: 'กรุณาเลือก Invoice อย่างน้อย 2 รายการเพื่อตัดคู่ (LI/LC หรือ EI/EC)',
      });
      return;
    }

    const invoices = await ArInvoice.findAll({
      where: {
        id: invoice_ids,
      },
    });

    if (invoices.length !== invoice_ids.length) {
      res.status(404).json({
        success: false,
        message: 'ไม่พบข้อมูล Invoice บางรายการในระบบ',
      });
      return;
    }

    // Verify none are already invoiced/paid
    const locked = invoices.filter((i) => i.status === 'invoiced' || i.status === 'paid');
    if (locked.length > 0) {
      res.status(400).json({
        success: false,
        message: `มี Invoice ที่ออกบิลหรือชำระเงินแล้ว ไม่สามารถตัดคู่ได้ (${locked.map((i) => i.invoice_no).join(', ')})`,
      });
      return;
    }

    // Detect currencies
    const currencies = Array.from(new Set(invoices.map((i) => i.currency || 'THB')));
    const currencyStr = currencies.length === 1 ? currencies[0] : currencies.join(', ');

    // Calculate net total
    const netTotal = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
    const isNetZero = Math.abs(netTotal) < 0.05;

    if (!isNetZero && !force) {
      res.status(400).json({
        success: false,
        requiresConfirmation: true,
        netTotal: Math.round(netTotal * 100) / 100,
        currency: currencyStr,
        message: `ยอดรวมของการตัดคู่ไม่เท่ากับ 0 (ยอดสุทธิ: ${netTotal.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyStr}) คุณต้องการยืนยันตัดคู่หรือไม่?`,
      });
      return;
    }

    const hasExport = invoices.some((i) => i.doc_type === 'EC' || i.doc_type === 'EI');
    const hasIntercompany = invoices.some((i) => i.doc_type === 'NC' || i.doc_type === 'NI');
    const matchPrefix = hasExport ? 'MATCH-EC-EI' : (hasIntercompany ? 'MATCH-NC-NI' : 'MATCH-LC-LI');
    const matchLabel = hasExport ? 'EC/EI' : (hasIntercompany ? 'NC/NI' : 'LC/LI');
    const matchGroupId = `${matchPrefix}-${Date.now()}`;

    await ArInvoice.update(
      {
        status: 'matched_cancelled',
        billing_group_id: matchGroupId,
      },
      {
        where: {
          id: invoice_ids,
        },
      }
    );

    res.json({
      success: true,
      message: `ตัดคู่ ${matchLabel} สำเร็จเรียบร้อยแล้ว ${invoices.length} รายการ (ยอดสุทธิ: ${netTotal.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyStr})`,
      matchedCount: invoices.length,
      netTotal: Math.round(netTotal * 100) / 100,
      currency: currencyStr,
      matchGroupId,
    });
  } catch (error: any) {
    console.error('Error in matchLcliInvoices:', error);
    res.status(500).json({
      success: false,
      message: 'เกิดข้อผิดพลาดในการตัดคู่: ' + error.message,
    });
  }
};

/**
 * POST /api/ar-invoices/unmatch-lc-li
 * Revert matched_cancelled invoices back to 'imported'
 */
export const unmatchLcliInvoices = async (req: Request, res: Response): Promise<void> => {
  try {
    const { invoice_ids, unmatch_all = false, company_code } = req.body;

    const where: any = {
      status: 'matched_cancelled',
    };

    if (unmatch_all) {
      if (company_code && company_code !== 'ALL') {
        where.company_code = company_code;
      }
    } else {
      if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
        res.status(400).json({
          success: false,
          message: 'กรุณาเลือกรายการที่ต้องการยกเลิกการตัดคู่',
        });
        return;
      }
      where.id = invoice_ids;
    }

    const [updatedCount] = await ArInvoice.update(
      {
        status: 'imported',
        billing_group_id: null,
      },
      { where }
    );

    res.json({
      success: true,
      message: `ยกเลิกการตัดคู่เรียบร้อยแล้ว ${updatedCount} รายการ`,
      updatedCount,
    });
  } catch (error: any) {
    console.error('Error in unmatchLcliInvoices:', error);
    res.status(500).json({
      success: false,
      message: 'เกิดข้อผิดพลาดในการยกเลิกการตัดคู่: ' + error.message,
    });
  }
};

/**
 * GET /api/ar-invoices/auto-match-suggestions
 * Detect potential LC/LI and EC/EI pairs of the same customer with opposite totals
 */
export const getAutoMatchSuggestions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customer_code, company } = req.query;

    const where: any = {
      status: 'imported',
    };
    if (customer_code) where.customer_code = customer_code;
    if (company) where.company_code = company;

    const invoices = await ArInvoice.findAll({
      where,
      order: [['invoice_date', 'DESC']],
    });

    const byCustomer: Record<string, ArInvoice[]> = {};
    for (const inv of invoices) {
      if (!byCustomer[inv.customer_code]) {
        byCustomer[inv.customer_code] = [];
      }
      byCustomer[inv.customer_code].push(inv);
    }

    const suggestions: any[] = [];
    const usedIds = new Set<number>();

    for (const [custCode, list] of Object.entries(byCustomer)) {
      // Credit notes (ใบลดหนี้): LC (ในประเทศ), EC (ส่งออก), NC (ระหว่างบริษัท/ตัด NI) หรือยอดรวมติดลบ
      const creditNotes = list.filter((i) => i.doc_type === 'LC' || i.doc_type === 'EC' || i.doc_type === 'NC' || Number(i.total) < 0);
      // Invoices (บิลขาย): LI (ในประเทศ), EI (ส่งออก), NI หรือยอดรวมเป็นบวก
      const normalInvoices = list.filter((i) => i.doc_type !== 'LC' && i.doc_type !== 'EC' && i.doc_type !== 'NC' && Number(i.total) > 0);

      for (const credit of creditNotes) {
        if (usedIds.has(credit.id)) continue;

        const creditAbs = Math.abs(Number(credit.total));
        const isEC = credit.doc_type === 'EC' || credit.invoice_no.toUpperCase().includes('EC');
        const isNC = credit.doc_type === 'NC' || credit.invoice_no.toUpperCase().includes('NC');

        // All matching normal invoices of this customer with same amount & currency
        const allCustomerMatching = normalInvoices.filter((inv) => {
          if (credit.currency && inv.currency && credit.currency !== inv.currency) return false;
          return Math.abs(Number(inv.total) - creditAbs) < 0.05;
        });

        const matchingByType = allCustomerMatching.filter((inv) => {
          if (isEC) {
            return inv.doc_type === 'EI' || inv.invoice_no.toUpperCase().includes('EI');
          } else if (isNC) {
            return inv.doc_type === 'NI' || inv.invoice_no.toUpperCase().includes('NI');
          } else {
            return inv.doc_type === 'LI' || inv.invoice_no.toUpperCase().includes('LI');
          }
        });
        const fullCandidatePool = matchingByType.length > 0 ? matchingByType : allCustomerMatching;

        // Unused candidates for auto-assignment
        const candidates = fullCandidatePool.filter((inv) => !usedIds.has(inv.id));
        if (candidates.length === 0) continue;

        const activeCandidates = [...candidates];

        // Smart Tie-breaker when multiple LI invoices have the exact same amount:
        // 1. Same company_code prioritized
        // 2. Closest invoice_date to the Credit Note date
        // 3. Same invoice_date exact match
        activeCandidates.sort((a, b) => {
          // Rule 1: Same company code first
          const aSameComp = a.company_code === credit.company_code ? 0 : 1;
          const bSameComp = b.company_code === credit.company_code ? 0 : 1;
          if (aSameComp !== bSameComp) return aSameComp - bSameComp;

          // Rule 2: Date proximity (closest to credit note date)
          const creditTime = credit.invoice_date ? new Date(credit.invoice_date).getTime() : 0;
          const aTime = a.invoice_date ? new Date(a.invoice_date).getTime() : 0;
          const bTime = b.invoice_date ? new Date(b.invoice_date).getTime() : 0;
          const aDiff = Math.abs(aTime - creditTime);
          const bDiff = Math.abs(bTime - creditTime);
          if (aDiff !== bDiff) return aDiff - bDiff;

          // Rule 3: Latest ID first
          return b.id - a.id;
        });

        const matchedInv = activeCandidates[0];

        if (matchedInv) {
          usedIds.add(credit.id);
          usedIds.add(matchedInv.id);

          const isExportPair = isEC || credit.doc_type === 'EC' || matchedInv.doc_type === 'EI';
          const isNcNiPair = isNC || credit.doc_type === 'NC' || matchedInv.doc_type === 'NI';
          const pairType = isExportPair ? 'EC/EI' : (isNcNiPair ? 'NC/NI' : 'LC/LI');
          const currency = matchedInv.currency || credit.currency || 'THB';

          suggestions.push({
            id: `pair_${matchedInv.id}_${credit.id}`,
            pair_type: pairType,
            customer_code: custCode,
            customer_name: matchedInv.customer_name,
            company_code: matchedInv.company_code,
            currency,
            li_invoice: {
              id: matchedInv.id,
              invoice_no: matchedInv.invoice_no,
              doc_type: matchedInv.doc_type || (isExportPair ? 'EI' : (isNcNiPair ? 'NI' : 'LI')),
              invoice_date: matchedInv.invoice_date,
              total: matchedInv.total,
              currency: matchedInv.currency,
              company_code: matchedInv.company_code,
            },
            lc_invoice: {
              id: credit.id,
              invoice_no: credit.invoice_no,
              doc_type: credit.doc_type || (isExportPair ? 'EC' : (isNcNiPair ? 'NC' : 'LC')),
              invoice_date: credit.invoice_date,
              total: credit.total,
              currency: credit.currency,
              company_code: credit.company_code,
            },
            candidate_invoices: fullCandidatePool.map((c) => ({
              id: c.id,
              invoice_no: c.invoice_no,
              doc_type: c.doc_type || (isExportPair ? 'EI' : (isNcNiPair ? 'NI' : 'LI')),
              invoice_date: c.invoice_date,
              total: c.total,
              currency: c.currency,
              company_code: c.company_code,
            })),
            net_total: Math.round((Number(matchedInv.total) + Number(credit.total)) * 100) / 100,
          });
        }
      }
    }

    res.json({
      success: true,
      totalSuggestions: suggestions.length,
      suggestions,
    });
  } catch (error: any) {
    console.error('Error in getAutoMatchSuggestions:', error);
    res.status(500).json({
      success: false,
      message: 'เกิดข้อผิดพลาดในการค้นหาคู่แนะนำ: ' + error.message,
    });
  }
};




