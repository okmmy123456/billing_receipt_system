import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Bank } from '../models/Bank';

export const getBanks = async (req: Request, res: Response): Promise<void> => {
  try {
    const banks = await Bank.findAll({
      order: [['bank_name', 'ASC']],
    });
    res.status(200).json({ success: true, data: banks });
  } catch (error) {
    console.error('Error fetching banks:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch banks' });
  }
};

export const createBank = async (req: Request, res: Response): Promise<void> => {
  try {
    const bank_code = String(req.body.bank_code || '').trim().toUpperCase();
    const bank_name = String(req.body.bank_name || '').trim();

    if (!bank_code || !bank_name) {
      res.status(400).json({ success: false, error: 'กรุณากรอกรหัสธนาคารและชื่อธนาคาร' });
      return;
    }

    const exists = await Bank.findOne({ where: { bank_code } });
    if (exists) {
      res.status(400).json({ success: false, error: 'รหัสธนาคารนี้มีอยู่ในระบบแล้ว' });
      return;
    }

    const bank = await Bank.create({ bank_code, bank_name });
    res.status(201).json({ success: true, data: bank, message: 'เพิ่มธนาคารสำเร็จ' });
  } catch (error) {
    console.error('Error creating bank:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการเพิ่มธนาคาร' });
  }
};

export const updateBank = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const bank_code = String(req.body.bank_code || '').trim().toUpperCase();
    const bank_name = String(req.body.bank_name || '').trim();

    if (!bank_code || !bank_name) {
      res.status(400).json({ success: false, error: 'กรุณากรอกรหัสธนาคารและชื่อธนาคาร' });
      return;
    }

    const bank = await Bank.findByPk(id);
    if (!bank) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลธนาคาร' });
      return;
    }

    const duplicate = await Bank.findOne({
      where: {
        bank_code,
        id: { [Op.ne]: bank.id },
      },
    });
    if (duplicate) {
      res.status(400).json({ success: false, error: 'รหัสธนาคารนี้มีอยู่ในระบบแล้ว' });
      return;
    }

    await bank.update({ bank_code, bank_name });
    res.status(200).json({ success: true, data: bank, message: 'อัปเดตธนาคารสำเร็จ' });
  } catch (error) {
    console.error('Error updating bank:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการอัปเดตธนาคาร' });
  }
};

export const deleteBank = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const bank = await Bank.findByPk(id);
    if (!bank) {
      res.status(404).json({ success: false, error: 'ไม่พบข้อมูลธนาคาร' });
      return;
    }

    await bank.destroy();
    res.status(200).json({ success: true, message: 'ลบธนาคารสำเร็จ' });
  } catch (error) {
    console.error('Error deleting bank:', error);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการลบธนาคาร' });
  }
};
