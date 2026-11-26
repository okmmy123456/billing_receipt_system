import { Request, Response } from 'express';
import ExcelJS from 'exceljs';
import { sequelize } from '../config/database';
import { QueryTypes } from 'sequelize';

type PeriodType = 'all' | 'weekly' | 'monthly' | 'yearly';

interface CustomerSalesRow {
  customer_code: string;
  customer_name: string;
  company_codes: string;
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
}

interface CompanySalesRow {
  company_code: string;
  company_name: string;
  customer_count: number;
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
}

// เงื่อนไขตรวจว่า Invoice ใบนี้เก็บเงินแล้วหรือยัง (status = 'paid' หรือมีใบเสร็จที่บันทึก actual_payments แล้ว)
const PAID_INVOICE_EXPR = `(ai.status = 'paid' OR EXISTS (
  SELECT 1 FROM receipts r
  INNER JOIN actual_payments ap ON ap.receipt_no = r.receipt_no AND (ap.company_code = '' OR ap.company_code = r.company_code)
  WHERE r.invoice_no = ai.invoice_no
))`;

// สร้างเงื่อนไข SQL WHERE แบบ Sargable (ใช้ Index โดยตรง ไม่ครอบฟังก์ชันบนคอลัมน์)
const buildSalesWhereClause = (query: any) => {
  const periodType = String(query.period_type || 'monthly').toLowerCase() as PeriodType;
  const periodYear = query.period_year && query.period_year !== 'ALL' ? Number(query.period_year) : null;
  const periodMonth = query.period_month && query.period_month !== 'ALL' ? Number(query.period_month) : null;
  const periodWeek = query.period_week && query.period_week !== 'ALL' ? Number(query.period_week) : null;
  const companyCode = query.company_code && query.company_code !== 'ALL' ? String(query.company_code).trim().toUpperCase() : null;
  const customerCode = query.customer_code && query.customer_code !== 'ALL' ? String(query.customer_code).trim().toUpperCase() : null;
  const search = query.search ? String(query.search).trim() : null;

  const conditions: string[] = ["ai.status != 'matched_cancelled'"];
  const replacements: Record<string, any> = {};

  if (periodType !== 'all' && periodYear && Number.isInteger(periodYear)) {
    if ((periodType === 'monthly' || periodType === 'weekly') && periodMonth && Number.isInteger(periodMonth)) {
      const mm = String(periodMonth).padStart(2, '0');
      if (periodType === 'weekly' && periodWeek && Number.isInteger(periodWeek)) {
        const startDay = String((periodWeek - 1) * 7 + 1).padStart(2, '0');
        const endDay = String(periodWeek === 5 ? 31 : periodWeek * 7).padStart(2, '0');
        conditions.push('ai.invoice_date BETWEEN :startDate AND :endDate');
        replacements.startDate = `${periodYear}-${mm}-${startDay}`;
        replacements.endDate = `${periodYear}-${mm}-${endDay}`;
      } else {
        conditions.push('ai.invoice_date BETWEEN :startDate AND :endDate');
        replacements.startDate = `${periodYear}-${mm}-01`;
        replacements.endDate = `${periodYear}-${mm}-31`;
      }
    } else {
      conditions.push('ai.invoice_date BETWEEN :startDate AND :endDate');
      replacements.startDate = `${periodYear}-01-01`;
      replacements.endDate = `${periodYear}-12-31`;
    }
  } else if (periodType !== 'all' && (periodType === 'monthly' || periodType === 'weekly') && periodMonth && Number.isInteger(periodMonth)) {
    const mm = String(periodMonth).padStart(2, '0');
    conditions.push('SUBSTRING(ai.invoice_date, 6, 2) = :periodMonthStr');
    replacements.periodMonthStr = mm;
  }

  if (companyCode) {
    conditions.push('ai.company_code = :companyCode');
    replacements.companyCode = companyCode;
  }

  if (customerCode) {
    conditions.push('ai.customer_code = :customerCode');
    replacements.customerCode = customerCode;
  }

  if (search) {
    conditions.push('(ai.customer_code LIKE :search OR ai.customer_name LIKE :search)');
    replacements.search = `%${search}%`;
  }

  return {
    whereSql: conditions.join(' AND '),
    replacements,
    meta: { periodType, periodYear, periodMonth, periodWeek, companyCode, customerCode },
  };
};

// ดึงสรุปยอดขายจาก ar_invoices แยกตามลูกค้าและตามบริษัท
export const getSalesSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { whereSql, replacements } = buildSalesWhereClause(req.query);

    // 1. สรุปยอดขายตามลูกค้า (Code, Customer Name, Sum of Value, Sum of Vat, Sum of Total + เก็บเงินแล้ว / ค้างรับ)
    const byCustomerRaw = await sequelize.query<CustomerSalesRow>(
      `
      SELECT
        UPPER(TRIM(ai.customer_code)) AS customer_code,
        MAX(ai.customer_name) AS customer_name,
        GROUP_CONCAT(DISTINCT UPPER(TRIM(ai.company_code)) ORDER BY ai.company_code SEPARATOR ',') AS company_codes,
        COUNT(*) AS invoice_count,
        ROUND(COALESCE(SUM(ai.amount), 0), 2) AS sum_value,
        ROUND(COALESCE(SUM(ai.vat), 0), 2) AS sum_vat,
        ROUND(COALESCE(SUM(ai.total), 0), 2) AS sum_total,
        ROUND(COALESCE(SUM(CASE WHEN ${PAID_INVOICE_EXPR} THEN ai.total ELSE 0 END), 0), 2) AS collected_amount
      FROM ar_invoices ai
      WHERE ${whereSql}
      GROUP BY UPPER(TRIM(ai.customer_code))
      ORDER BY sum_total DESC, customer_code ASC
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const byCustomer = byCustomerRaw.map((r) => {
      const sumTotal = Number(r.sum_total || 0);
      const collected = Number(r.collected_amount || 0);
      return {
        customer_code: r.customer_code,
        customer_name: r.customer_name,
        companies: r.company_codes ? r.company_codes.split(',').filter(Boolean) : [],
        invoice_count: Number(r.invoice_count || 0),
        sum_value: Number(r.sum_value || 0),
        sum_vat: Number(r.sum_vat || 0),
        sum_total: sumTotal,
        collected_amount: collected,
        outstanding_amount: Number((sumTotal - collected).toFixed(2)),
      };
    });

    // 2. สรุปยอดขายตามบริษัท
    const byCompanyRaw = await sequelize.query<CompanySalesRow>(
      `
      SELECT
        UPPER(TRIM(ai.company_code)) AS company_code,
        COALESCE(MAX(c.company_name_th), MAX(c.company_name), UPPER(TRIM(ai.company_code))) AS company_name,
        COUNT(DISTINCT UPPER(TRIM(ai.customer_code))) AS customer_count,
        COUNT(*) AS invoice_count,
        ROUND(COALESCE(SUM(ai.amount), 0), 2) AS sum_value,
        ROUND(COALESCE(SUM(ai.vat), 0), 2) AS sum_vat,
        ROUND(COALESCE(SUM(ai.total), 0), 2) AS sum_total,
        ROUND(COALESCE(SUM(CASE WHEN ${PAID_INVOICE_EXPR} THEN ai.total ELSE 0 END), 0), 2) AS collected_amount
      FROM ar_invoices ai
      LEFT JOIN companies c ON UPPER(TRIM(c.company_code)) = UPPER(TRIM(ai.company_code))
      WHERE ${whereSql}
      GROUP BY UPPER(TRIM(ai.company_code))
      ORDER BY sum_total DESC, company_code ASC
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const byCompany = byCompanyRaw.map((r) => {
      const sumTotal = Number(r.sum_total || 0);
      const collected = Number(r.collected_amount || 0);
      return {
        company_code: r.company_code,
        company_name: r.company_name,
        customer_count: Number(r.customer_count || 0),
        invoice_count: Number(r.invoice_count || 0),
        sum_value: Number(r.sum_value || 0),
        sum_vat: Number(r.sum_vat || 0),
        sum_total: sumTotal,
        collected_amount: collected,
        outstanding_amount: Number((sumTotal - collected).toFixed(2)),
      };
    });

    // 3. ตัวเลือก Dropdown ที่มีข้อมูลจริงใน ar_invoices (ใช้ covering index ของ invoice_date)
    const yearsRaw = await sequelize.query<{ yr: number }>(
      `
      SELECT DISTINCT CAST(LEFT(invoice_date, 4) AS UNSIGNED) AS yr
      FROM ar_invoices
      WHERE invoice_date >= '2000-01-01'
      ORDER BY yr DESC
      `,
      { type: QueryTypes.SELECT }
    );

    const companiesRaw = await sequelize.query<{ company_code: string; company_name: string }>(
      `
      SELECT
        UPPER(TRIM(ai.company_code)) AS company_code,
        COALESCE(MAX(c.company_name_th), MAX(c.company_name), UPPER(TRIM(ai.company_code))) AS company_name
      FROM ar_invoices ai
      LEFT JOIN companies c ON UPPER(TRIM(c.company_code)) = UPPER(TRIM(ai.company_code))
      WHERE ai.status != 'matched_cancelled'
      GROUP BY UPPER(TRIM(ai.company_code))
      ORDER BY company_code ASC
      `,
      { type: QueryTypes.SELECT }
    );

    const custFilterWhere = req.query.company_code && req.query.company_code !== 'ALL'
      ? "ai.status != 'matched_cancelled' AND UPPER(ai.company_code) = :compCode"
      : "ai.status != 'matched_cancelled'";
    const customersRaw = await sequelize.query<{ customer_code: string; customer_name: string }>(
      `
      SELECT
        UPPER(TRIM(ai.customer_code)) AS customer_code,
        MAX(ai.customer_name) AS customer_name
      FROM ar_invoices ai
      WHERE ${custFilterWhere}
      GROUP BY UPPER(TRIM(ai.customer_code))
      ORDER BY customer_code ASC
      `,
      {
        replacements: { compCode: String(req.query.company_code || '').trim().toUpperCase() },
        type: QueryTypes.SELECT,
      }
    );

    // 4. ข้อมูลกราฟเปรียบเทียบรายเดือน (12 เดือนของปีที่เลือก เทียบกับปีก่อนหน้า) และรายปี
    const availableYearsList = yearsRaw
      .map((r) => Number(r.yr))
      .filter((y) => Number.isInteger(y) && y > 2000);
    const selectedYearForChart =
      req.query.period_year && req.query.period_year !== 'ALL' && Number.isInteger(Number(req.query.period_year))
        ? Number(req.query.period_year)
        : availableYearsList[0] || new Date().getFullYear();
    const prevYearForChart = selectedYearForChart - 1;

    const trendConditions: string[] = ["ai.status != 'matched_cancelled'"];
    const trendReplacements: Record<string, any> = {
      trendStart: `${prevYearForChart}-01-01`,
      trendEnd: `${selectedYearForChart}-12-31`,
    };
    if (req.query.company_code && req.query.company_code !== 'ALL') {
      trendConditions.push('ai.company_code = :trendCompany');
      trendReplacements.trendCompany = String(req.query.company_code).trim().toUpperCase();
    }
    if (req.query.customer_code && req.query.customer_code !== 'ALL') {
      trendConditions.push('ai.customer_code = :trendCustomer');
      trendReplacements.trendCustomer = String(req.query.customer_code).trim().toUpperCase();
    }
    const trendWhereSql = trendConditions.join(' AND ');

    const monthlyRaw = await sequelize.query<{
      yr: number;
      mo: number;
      invoice_count: number;
      sum_value: number;
      sum_vat: number;
      sum_total: number;
      collected_amount: number;
    }>(
      `
      SELECT
        CAST(LEFT(ai.invoice_date, 4) AS UNSIGNED) AS yr,
        CAST(SUBSTRING(ai.invoice_date, 6, 2) AS UNSIGNED) AS mo,
        COUNT(*) AS invoice_count,
        ROUND(COALESCE(SUM(ai.amount), 0), 2) AS sum_value,
        ROUND(COALESCE(SUM(ai.vat), 0), 2) AS sum_vat,
        ROUND(COALESCE(SUM(ai.total), 0), 2) AS sum_total,
        ROUND(COALESCE(SUM(CASE WHEN ${PAID_INVOICE_EXPR} THEN ai.total ELSE 0 END), 0), 2) AS collected_amount
      FROM ar_invoices ai
      WHERE ${trendWhereSql}
        AND ai.invoice_date BETWEEN :trendStart AND :trendEnd
      GROUP BY yr, mo
      ORDER BY yr ASC, mo ASC
      `,
      { replacements: trendReplacements, type: QueryTypes.SELECT }
    );

    const currMonthMap = new Map<number, (typeof monthlyRaw)[number]>();
    const prevMonthMap = new Map<number, (typeof monthlyRaw)[number]>();
    monthlyRaw.forEach((r) => {
      if (Number(r.yr) === selectedYearForChart) currMonthMap.set(Number(r.mo), r);
      else if (Number(r.yr) === prevYearForChart) prevMonthMap.set(Number(r.mo), r);
    });

    const monthlyTrend = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const cur = currMonthMap.get(m);
      const prev = prevMonthMap.get(m);
      const sumTotal = Number(cur?.sum_total || 0);
      const collected = Number(cur?.collected_amount || 0);
      return {
        month: m,
        invoice_count: Number(cur?.invoice_count || 0),
        sum_value: Number(cur?.sum_value || 0),
        sum_vat: Number(cur?.sum_vat || 0),
        sum_total: sumTotal,
        collected_amount: collected,
        outstanding_amount: Number((sumTotal - collected).toFixed(2)),
        prev_year_total: Number(prev?.sum_total || 0),
      };
    });

    const yearlyRaw = await sequelize.query<{
      yr: number;
      invoice_count: number;
      sum_value: number;
      sum_vat: number;
      sum_total: number;
      collected_amount: number;
    }>(
      `
      SELECT
        YEAR(STR_TO_DATE(ai.invoice_date, "%Y-%m-%d")) AS yr,
        COUNT(*) AS invoice_count,
        ROUND(COALESCE(SUM(ai.amount), 0), 2) AS sum_value,
        ROUND(COALESCE(SUM(ai.vat), 0), 2) AS sum_vat,
        ROUND(COALESCE(SUM(ai.total), 0), 2) AS sum_total,
        ROUND(COALESCE(SUM(CASE WHEN ${PAID_INVOICE_EXPR} THEN ai.total ELSE 0 END), 0), 2) AS collected_amount
      FROM ar_invoices ai
      WHERE ${trendWhereSql}
        AND ai.invoice_date IS NOT NULL AND ai.invoice_date != ''
      GROUP BY yr
      HAVING yr IS NOT NULL AND yr > 2000
      ORDER BY yr ASC
      `,
      { replacements: trendReplacements, type: QueryTypes.SELECT }
    );

    const yearlyTrend = yearlyRaw.map((r) => {
      const sumTotal = Number(r.sum_total || 0);
      const collected = Number(r.collected_amount || 0);
      return {
        year: Number(r.yr),
        invoice_count: Number(r.invoice_count || 0),
        sum_value: Number(r.sum_value || 0),
        sum_vat: Number(r.sum_vat || 0),
        sum_total: sumTotal,
        collected_amount: collected,
        outstanding_amount: Number((sumTotal - collected).toFixed(2)),
      };
    });

    res.status(200).json({
      success: true,
      by_customer: byCustomer,
      by_company: byCompany,
      trends: {
        chart_year: selectedYearForChart,
        prev_year: prevYearForChart,
        monthly: monthlyTrend,
        yearly: yearlyTrend,
      },
      options: {
        years: availableYearsList,
        companies: companiesRaw,
        customers: customersRaw,
      },
    });
  } catch (error: any) {
    console.error('Error fetching sales summary:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการดึงข้อมูลสรุปยอดขาย',
    });
  }
};

// ลำดับบริษัทสำหรับแถว Grand Total ในไฟล์ Export Excel
const COMPANY_EXPORT_ORDER = ['TRM', 'TCI', 'TCM', 'AGS', 'TMC', 'TRA', 'TTC'];

// Export Excel ยอดขายตามรูปแบบไฟล์ตัวอย่าง (Row 1: SALE MM/YYYY, Row 2: 5 หัวข้อ, แยกชุดตามบริษัท + Grand Total <ชื่อย่อ>)
export const exportSalesSummaryExcel = async (req: Request, res: Response): Promise<void> => {
  try {
    const { whereSql, replacements, meta } = buildSalesWhereClause(req.query);

    const rows = await sequelize.query<{
      company_code: string;
      customer_code: string;
      customer_name: string;
      sum_value: number;
      sum_vat: number;
      sum_total: number;
    }>(
      `
      SELECT
        UPPER(TRIM(ai.company_code)) AS company_code,
        UPPER(TRIM(ai.customer_code)) AS customer_code,
        MAX(ai.customer_name) AS customer_name,
        ROUND(COALESCE(SUM(ai.amount), 0), 2) AS sum_value,
        ROUND(COALESCE(SUM(ai.vat), 0), 2) AS sum_vat,
        ROUND(COALESCE(SUM(ai.total), 0), 2) AS sum_total
      FROM ar_invoices ai
      WHERE ${whereSql}
      GROUP BY UPPER(TRIM(ai.company_code)), UPPER(TRIM(ai.customer_code))
      ORDER BY company_code ASC, customer_code ASC
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    // จัดกลุ่มตามบริษัทและเรียงลำดับตามแบบฟอร์มมาตรฐาน
    const groupedByCompany = new Map<string, typeof rows>();
    rows.forEach((r) => {
      const comp = r.company_code || 'OTHER';
      if (!groupedByCompany.has(comp)) groupedByCompany.set(comp, []);
      groupedByCompany.get(comp)!.push(r);
    });

    const sortedCompanyCodes = Array.from(groupedByCompany.keys()).sort((a, b) => {
      const idxA = COMPANY_EXPORT_ORDER.indexOf(a);
      const idxB = COMPANY_EXPORT_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    // สร้างหัวข้อแถวที่ 1 เช่น "SALE 08/2026"
    let titleLabel = 'SALE ALL';
    if (meta.periodType === 'yearly' && meta.periodYear) {
      titleLabel = `SALE ${meta.periodYear}`;
    } else if (meta.periodType === 'monthly') {
      const mm = meta.periodMonth ? String(meta.periodMonth).padStart(2, '0') : 'ALL';
      titleLabel = `SALE ${mm}/${meta.periodYear || 'ALL'}`;
    } else if (meta.periodType === 'weekly') {
      const mm = meta.periodMonth ? String(meta.periodMonth).padStart(2, '0') : 'ALL';
      const ww = meta.periodWeek ? ` W${meta.periodWeek}` : '';
      titleLabel = `SALE ${mm}/${meta.periodYear || 'ALL'}${ww}`;
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sales Summary');

    // กำหนดความกว้างคอลัมน์เฉพาะ 5 คอลัมน์
    sheet.columns = [
      { key: 'code', width: 18 },
      { key: 'customer_name', width: 48 },
      { key: 'sum_value', width: 18 },
      { key: 'sum_vat', width: 16 },
      { key: 'sum_total', width: 18 },
    ];

    // แถวที่ 1: SALE MM/YYYY
    const titleRow = sheet.addRow([titleLabel, '', '', '', '']);
    titleRow.font = { bold: true, size: 12 };
    titleRow.height = 22;

    // แถวที่ 2: 5 หัวข้อตาราง
    const headerRow = sheet.addRow([
      'Code',
      'Customer Name',
      'Sum of Value',
      'Sum of Vat',
      'Sum of Total',
    ]);
    headerRow.font = { bold: true, size: 11 };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 24;

    // วนเขียนข้อมูลแยกทีละบริษัท + แถว Grand Total <ชื่อย่อ> + เว้น 2 บรรทัด
    sortedCompanyCodes.forEach((compCode, compIdx) => {
      const compRows = groupedByCompany.get(compCode) || [];
      let compValue = 0;
      let compVat = 0;
      let compTotal = 0;

      compRows.forEach((r) => {
        const val = Number(r.sum_value || 0);
        const vat = Number(r.sum_vat || 0);
        const tot = Number(r.sum_total || 0);
        compValue += val;
        compVat += vat;
        compTotal += tot;

        const row = sheet.addRow({
          code: r.customer_code,
          customer_name: r.customer_name,
          sum_value: val,
          sum_vat: vat,
          sum_total: tot,
        });
        row.getCell('sum_value').numFmt = '#,##0.00';
        row.getCell('sum_vat').numFmt = '#,##0.00';
        row.getCell('sum_total').numFmt = '#,##0.00';
      });

      const totalRow = sheet.addRow({
        code: `Grand Total ${compCode}`,
        customer_name: '',
        sum_value: Number(compValue.toFixed(2)),
        sum_vat: Number(compVat.toFixed(2)),
        sum_total: Number(compTotal.toFixed(2)),
      });
      totalRow.font = { bold: true };
      totalRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' },
      };
      totalRow.getCell('sum_value').numFmt = '#,##0.00';
      totalRow.getCell('sum_vat').numFmt = '#,##0.00';
      totalRow.getCell('sum_total').numFmt = '#,##0.00';

      // เว้น 2 บรรทัดก่อนขึ้นบริษัทถัดไป (ตามไฟล์ตัวอย่าง)
      if (compIdx < sortedCompanyCodes.length - 1) {
        sheet.addRow([]);
        sheet.addRow([]);
      }
    });

    const compPart = meta.companyCode || 'ALL';
    const custPart = meta.customerCode ? `_${meta.customerCode}` : '';
    let periodPart = 'ALL';
    if (meta.periodType === 'yearly' && meta.periodYear) {
      periodPart = `Y${meta.periodYear}`;
    } else if (meta.periodType === 'monthly') {
      const mStr = meta.periodMonth ? String(meta.periodMonth).padStart(2, '0') : 'ALL';
      periodPart = `${meta.periodYear || 'ALL'}-${mStr}`;
    } else if (meta.periodType === 'weekly') {
      const mStr = meta.periodMonth ? String(meta.periodMonth).padStart(2, '0') : 'ALL';
      const wStr = meta.periodWeek ? `W${meta.periodWeek}` : 'WALL';
      periodPart = `${meta.periodYear || 'ALL'}-${mStr}-${wStr}`;
    }

    const fileName = `Sales_${compPart}${custPart}_${periodPart}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    console.error('Error exporting sales summary Excel:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการส่งออกไฟล์ Excel ยอดขาย',
    });
  }
};
