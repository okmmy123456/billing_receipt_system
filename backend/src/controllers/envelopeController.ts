import { Request, Response } from 'express';
import { EnvelopeAddress } from '../models/EnvelopeAddress';
import { sequelize } from '../config/database';
import { Op } from 'sequelize';

export const getEnvelopeAddresses = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customer_code, customer_name, search, exact } = req.query;
    let addresses: any[] = [];

    if (customer_code) {
      const codeStr = String(customer_code).trim().toUpperCase();
      // ค้นหาเฉพาะรหัสตรงเป๊ะ หรือรหัสย่อย เช่น "CLI04 1"
      addresses = await EnvelopeAddress.findAll({
        where: {
          [Op.or]: [
            { customer_code: codeStr },
            { customer_code: { [Op.like]: `${codeStr} %` } }
          ]
        },
        order: [['is_default', 'DESC'], ['item_no', 'ASC'], ['id', 'ASC']]
      });

      // หากไม่พบด้วยรหัสตรงเป๊ะ และมี customer_name ส่งมา (และไม่ได้ระบุ exact=true) ให้ค้นหาจากชื่อลูกค้าเป็น Fallback
      if (addresses.length === 0 && customer_name && exact !== 'true') {
        addresses = await EnvelopeAddress.findAll({
          where: { customer_name: { [Op.like]: `%${customer_name}%` } },
          order: [['is_default', 'DESC'], ['item_no', 'ASC'], ['id', 'ASC']]
        });
      }
    } else if (customer_name) {
      addresses = await EnvelopeAddress.findAll({
        where: { customer_name: { [Op.like]: `%${customer_name}%` } },
        order: [['is_default', 'DESC'], ['item_no', 'ASC'], ['id', 'ASC']]
      });
    } else if (search) {
      addresses = await EnvelopeAddress.findAll({
        where: {
          [Op.or]: [
            { customer_code: { [Op.like]: `%${search}%` } },
            { customer_name: { [Op.like]: `%${search}%` } },
            { contact_person: { [Op.like]: `%${search}%` } }
          ]
        },
        order: [['is_default', 'DESC'], ['item_no', 'ASC'], ['id', 'ASC']]
      });
    } else {
      addresses = await EnvelopeAddress.findAll({
        order: [['is_default', 'DESC'], ['item_no', 'ASC'], ['id', 'ASC']]
      });
    }

    res.status(200).json({ success: true, count: addresses.length, data: addresses });
  } catch (error: any) {
    console.error('Error fetching envelope addresses:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการดึงข้อมูลที่อยู่ซองจดหมาย' });
  }
};

export const createEnvelopeAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customer_code, customer_name, address_line1, address_line2, contact_person, doc_type, extra_note, is_default } = req.body;
    
    if (!customer_name) {
      res.status(400).json({ success: false, error: 'กรุณาระบุชื่อผู้รับบนซองจดหมาย / บริษัท / ธนาคาร' });
      return;
    }

    const cleanCode = (customer_code || '').trim().toUpperCase();
    if (is_default && cleanCode) {
      const baseCode = cleanCode.split(/\s+/)[0];
      await EnvelopeAddress.update(
        { is_default: false },
        {
          where: {
            [Op.or]: [
              { customer_code: baseCode },
              { customer_code: { [Op.like]: `${baseCode} %` } }
            ]
          }
        }
      );
    }

    const created = await EnvelopeAddress.create({
      customer_code: cleanCode,
      customer_name,
      address_line1: address_line1 || null,
      address_line2: address_line2 || null,
      contact_person: contact_person || null,
      doc_type: doc_type || null,
      extra_note: extra_note || null,
      is_default: !!is_default
    });

    res.status(201).json({ success: true, data: created });
  } catch (error: any) {
    console.error('Error creating envelope address:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการสร้างที่อยู่ซองจดหมาย' });
  }
};

export const updateEnvelopeAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { customer_code, customer_name, address_line1, address_line2, contact_person, doc_type, extra_note, is_default } = req.body;

    const item = await EnvelopeAddress.findByPk(String(id));
    if (!item) {
      res.status(404).json({ success: false, error: 'ไม่พบที่อยู่ซองจดหมายนี้' });
      return;
    }

    const targetCode = customer_code !== undefined ? String(customer_code).trim().toUpperCase() : item.customer_code;
    if (is_default && targetCode) {
      const baseCode = targetCode.split(/\s+/)[0];
      await EnvelopeAddress.update(
        { is_default: false },
        {
          where: {
            [Op.or]: [
              { customer_code: baseCode },
              { customer_code: { [Op.like]: `${baseCode} %` } }
            ]
          }
        }
      );
    }

    await item.update({
      customer_code: targetCode,
      customer_name: customer_name !== undefined ? customer_name : item.customer_name,
      address_line1: address_line1 !== undefined ? address_line1 : item.address_line1,
      address_line2: address_line2 !== undefined ? address_line2 : item.address_line2,
      contact_person: contact_person !== undefined ? contact_person : item.contact_person,
      doc_type: doc_type !== undefined ? doc_type : item.doc_type,
      extra_note: extra_note !== undefined ? extra_note : item.extra_note,
      is_default: is_default !== undefined ? !!is_default : item.is_default
    });

    res.status(200).json({ success: true, data: item });
  } catch (error: any) {
    console.error('Error updating envelope address:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการอัปเดตที่อยู่ซองจดหมาย' });
  }
};

export const deleteEnvelopeAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const item = await EnvelopeAddress.findByPk(String(id));
    if (!item) {
      res.status(404).json({ success: false, error: 'ไม่พบที่อยู่ซองจดหมายนี้' });
      return;
    }

    await item.destroy();
    res.status(200).json({ success: true, message: 'ลบที่อยู่ซองจดหมายเรียบร้อยแล้ว' });
  } catch (error: any) {
    console.error('Error deleting envelope address:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการลบที่อยู่ซองจดหมาย' });
  }
};

// บันทึก/อัปเดตที่อยู่หน้าซองทั้งหมดของลูกค้า 1 รายพร้อมกันในครั้งเดียว (เพิ่ม/แก้ไข/ลบ/ตั้งค่าหลัก)
export const syncCustomerEnvelopes = async (req: Request, res: Response): Promise<void> => {
  const transaction = await sequelize.transaction();
  try {
    const rawCode = String(req.params.customer_code || '').trim().toUpperCase();
    if (!rawCode) {
      await transaction.rollback();
      res.status(400).json({ success: false, error: 'กรุณาระบุรหัสลูกค้า' });
      return;
    }

    const baseCode = rawCode.split(/\s+/)[0];
    const incoming = Array.isArray(req.body?.envelopes) ? req.body.envelopes : [];

    const cleaned = incoming
      .map((item: any) => {
        const itemCode = String(item?.customer_code || baseCode).trim().toUpperCase();
        const validCode = itemCode === baseCode || itemCode.startsWith(`${baseCode} `) ? itemCode : baseCode;
        return {
          customer_code: validCode,
          customer_name: String(item?.customer_name || '').trim(),
          address_line1: item?.address_line1 ? String(item.address_line1).trim() : null,
          address_line2: item?.address_line2 ? String(item.address_line2).trim() : null,
          contact_person: item?.contact_person ? String(item.contact_person).trim() : null,
          doc_type: item?.doc_type ? String(item.doc_type).trim() : null,
          extra_note: item?.extra_note ? String(item.extra_note).trim() : null,
          is_default: Boolean(item?.is_default),
        };
      })
      .filter((item: any) => item.customer_name !== '');

    // ให้มีที่อยู่หลัก (is_default) เพียง 1 รายการเสมอ
    if (cleaned.length > 0) {
      let foundDefault = false;
      for (const row of cleaned) {
        if (row.is_default && !foundDefault) {
          foundDefault = true;
        } else {
          row.is_default = false;
        }
      }
      if (!foundDefault) {
        cleaned[0].is_default = true;
      }
    }

    await EnvelopeAddress.destroy({
      where: {
        [Op.or]: [
          { customer_code: baseCode },
          { customer_code: { [Op.like]: `${baseCode} %` } },
        ],
      },
      transaction,
    });

    const created = cleaned.length > 0
      ? await EnvelopeAddress.bulkCreate(cleaned, { transaction })
      : [];

    await transaction.commit();
    res.status(200).json({ success: true, count: created.length, data: created });
  } catch (error: any) {
    await transaction.rollback();
    console.error('Error syncing customer envelopes:', error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการบันทึกที่อยู่หน้าซอง' });
  }
};
