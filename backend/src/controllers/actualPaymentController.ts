import { Request, Response } from 'express';
import { ActualPayment } from '../models/ActualPayment';
import { Receipt } from '../models/Receipt';

export const upsertActualPayment = async (req: Request, res: Response): Promise<void> => {
  try {
    const receipt_no = String(req.params.receipt_no || '').trim();
    const {
      company_code: bodyCompanyCode,
      actual_amount,
      wht_amount,
      bank_fee,
      tax_amount,
      other_deductions,
      remark,
      payment_date,
    } = req.body;

    let company_code = String(bodyCompanyCode || req.query.company_code || '').trim().toUpperCase();
    if (!company_code) {
      const firstReceipt = await Receipt.findOne({ where: { receipt_no }, attributes: ['company_code'] });
      company_code = String(firstReceipt?.company_code || '').trim().toUpperCase();
    }

    let payment = await ActualPayment.findOne({ where: { company_code, receipt_no } });
    if (payment) {
      await payment.update({
        actual_amount: Number(actual_amount || 0),
        wht_amount: Number(wht_amount || 0),
        bank_fee: Number(bank_fee || 0),
        tax_amount: Number(tax_amount || 0),
        other_deductions: Number(other_deductions || 0),
        remark: remark || null,
        payment_date: payment_date ? new Date(payment_date) : null,
      });
    } else {
      payment = await ActualPayment.create({
        company_code,
        receipt_no,
        actual_amount: Number(actual_amount || 0),
        wht_amount: Number(wht_amount || 0),
        bank_fee: Number(bank_fee || 0),
        tax_amount: Number(tax_amount || 0),
        other_deductions: Number(other_deductions || 0),
        remark: remark || null,
        payment_date: payment_date ? new Date(payment_date) : null,
      });
    }

    res.status(200).json({ success: true, message: 'บันทึกยอดรับเงินสำเร็จ', data: payment });
  } catch (error) {
    console.error('Error upserting actual payment:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการบันทึกยอดรับเงิน' });
  }
};
