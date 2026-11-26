import { Request, Response } from 'express';
import { TaxRate, TaxRateCategory, TaxCalcBase } from '../models/TaxRate';

const DEFAULT_TAX_RATES: Array<{
  category: TaxRateCategory;
  label: string;
  rate: number;
  calc_base: TaxCalcBase;
  description: string;
  sort_order: number;
}> = [
  // อัตราหัก ณ ที่จ่าย (WHT) — คิดจากยอดก่อน VAT ตามหลักบัญชีไทย
  { category: 'wht', label: '1%', rate: 1, calc_base: 'before_vat', description: 'ค่าขนส่ง', sort_order: 1 },
  { category: 'wht', label: '2%', rate: 2, calc_base: 'before_vat', description: 'ค่าโฆษณา', sort_order: 2 },
  { category: 'wht', label: '3%', rate: 3, calc_base: 'before_vat', description: 'ค่าบริการ / จ้างทำของ', sort_order: 3 },
  { category: 'wht', label: '5%', rate: 5, calc_base: 'before_vat', description: 'ค่าเช่า / รางวัล', sort_order: 4 },
  { category: 'wht', label: '15%', rate: 15, calc_base: 'before_vat', description: 'ค่าสิทธิ / ดอกเบี้ย', sort_order: 5 },
  // อัตราภาษีมูลค่าเพิ่ม (VAT / Tax) — คิดจากยอดก่อน VAT
  { category: 'tax', label: '7%', rate: 7, calc_base: 'before_vat', description: 'ภาษีมูลค่าเพิ่ม 7%', sort_order: 1 },
  { category: 'tax', label: '10%', rate: 10, calc_base: 'before_vat', description: 'ภาษีมูลค่าเพิ่ม 10%', sort_order: 2 },
];

// เติมข้อมูลตั้งต้นอัตโนมัติหากตาราง tax_rates ยังว่างอยู่
export const autoSeedTaxRates = async (): Promise<void> => {
  try {
    const count = await TaxRate.count();
    if (count === 0) {
      await TaxRate.bulkCreate(
        DEFAULT_TAX_RATES.map((item) => ({ ...item, is_active: true }))
      );
      console.log(`✅ Auto-seeded ${DEFAULT_TAX_RATES.length} default tax rates.`);
    }
  } catch (error) {
    console.error('❌ Error auto-seeding tax rates:', error);
  }
};

// ดึงรายการอัตราภาษีและหัก ณ ที่จ่ายทั้งหมด
export const getTaxRates = async (req: Request, res: Response): Promise<void> => {
  try {
    const { category, active_only } = req.query;
    const where: any = {};

    if (category === 'wht' || category === 'tax') {
      where.category = category;
    }
    if (active_only === 'true') {
      where.is_active = true;
    }

    const items = await TaxRate.findAll({
      where,
      order: [
        ['category', 'ASC'],
        ['sort_order', 'ASC'],
        ['rate', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    res.status(200).json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error('Error fetching tax rates:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการดึงข้อมูลอัตราภาษี',
    });
  }
};

// เพิ่มอัตราภาษี / หัก ณ ที่จ่ายใหม่
export const createTaxRate = async (req: Request, res: Response): Promise<void> => {
  try {
    const { category, label, rate, calc_base, description, is_active, sort_order } = req.body;

    if (category !== 'wht' && category !== 'tax') {
      res.status(400).json({ success: false, error: 'กรุณาเลือกหมวดหมู่ (wht หรือ tax)' });
      return;
    }

    const numericRate = Number(rate);
    if (!Number.isFinite(numericRate) || numericRate <= 0 || numericRate > 100) {
      res.status(400).json({ success: false, error: 'กรุณาระบุอัตราเปอร์เซ็นต์ระหว่าง 0.01 ถึง 100' });
      return;
    }

    const cleanLabel = String(label || `${numericRate}%`).trim();
    const cleanBase: TaxCalcBase = calc_base === 'before_vat' ? 'before_vat' : 'total';

    const created = await TaxRate.create({
      category,
      label: cleanLabel,
      rate: numericRate,
      calc_base: cleanBase,
      description: description ? String(description).trim() : null,
      is_active: is_active !== undefined ? Boolean(is_active) : true,
      sort_order: Number.isFinite(Number(sort_order)) ? Number(sort_order) : 0,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error: any) {
    console.error('Error creating tax rate:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการเพิ่มอัตราภาษี',
    });
  }
};

// แก้ไขอัตราภาษี / หัก ณ ที่จ่าย
export const updateTaxRate = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const item = await TaxRate.findByPk(id);
    if (!item) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลอัตราภาษีนี้' });
      return;
    }

    const { category, label, rate, calc_base, description, is_active, sort_order } = req.body;

    if (category !== undefined && category !== 'wht' && category !== 'tax') {
      res.status(400).json({ success: false, error: 'หมวดหมู่ไม่ถูกต้อง (wht หรือ tax)' });
      return;
    }

    let nextRate = item.rate;
    if (rate !== undefined) {
      const numericRate = Number(rate);
      if (!Number.isFinite(numericRate) || numericRate <= 0 || numericRate > 100) {
        res.status(400).json({ success: false, error: 'อัตราเปอร์เซ็นต์ต้องอยู่ระหว่าง 0.01 ถึง 100' });
        return;
      }
      nextRate = numericRate;
    }

    await item.update({
      category: category !== undefined ? category : item.category,
      label: label !== undefined ? String(label).trim() : item.label,
      rate: nextRate,
      calc_base: calc_base !== undefined ? (calc_base === 'before_vat' ? 'before_vat' : 'total') : item.calc_base,
      description: description !== undefined ? (description ? String(description).trim() : null) : item.description,
      is_active: is_active !== undefined ? Boolean(is_active) : item.is_active,
      sort_order: sort_order !== undefined && Number.isFinite(Number(sort_order)) ? Number(sort_order) : item.sort_order,
    });

    res.status(200).json({ success: true, data: item });
  } catch (error: any) {
    console.error('Error updating tax rate:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการแก้ไขอัตราภาษี',
    });
  }
};

// ลบอัตราภาษี / หัก ณ ที่จ่าย
export const deleteTaxRate = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const item = await TaxRate.findByPk(id);
    if (!item) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลอัตราภาษีนี้' });
      return;
    }

    await item.destroy();
    res.status(200).json({ success: true, message: 'ลบอัตราภาษีเรียบร้อยแล้ว' });
  } catch (error: any) {
    console.error('Error deleting tax rate:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'เกิดข้อผิดพลาดในการลบอัตราภาษี',
    });
  }
};
