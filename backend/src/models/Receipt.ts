import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface ReceiptAttributes {
  id: number;
  company_name: string;      // ชื่อบริษัท (จาก Sheet row 0 เช่น "THAI RADIATOR MANUFACTURING CO.,LTD.")
  company_code: string;      // รหัสย่อบริษัท (จาก Sheet name เช่น "TR")
  customer_code: string;     // รหัสลูกค้า (เช่น "CLO01")
  customer_name: string;     // ชื่อลูกค้า (เช่น "ARB (THAILAND) CO.,LTD.")
  invoice_no: string;        // เลข Invoice (เช่น "26TRMLI00005691")
  date: string | Date;       // วันที่ หรือ เดือน/ปี (เช่น "2026-09-15" หรือ "2026-09")
  total: number;             // ยอดรวม
  receipt_no: string;        // เลขที่ใบเสร็จ (Auto Generate)
  po_no: string;             // เลข PO (ถ้ามี)
  payment_method: string | null; // cash, cheque, transfer
  bank_name: string | null;  // ธนาคาร
  branch: string | null;     // สาขา
  bank_account_no: string | null; // เลขที่บัญชี
  cheque_no: string | null;  // เลขที่เช็ค
  cheque_date: Date | null;  // ลงวันที่ (เช็ค/โอน)
  is_closed: boolean;        // ปิดจ็อบแล้วหรือยัง
  receipt_date: Date | null; // วันที่ออกบิลใบเสร็จ
  expected_date: Date | null; // วันที่คาดว่าจะได้รับเงิน
  created_by: string | null;  // ผู้จัดทำ
}

interface ReceiptCreationAttributes extends Optional<ReceiptAttributes, 'id' | 'po_no' | 'payment_method' | 'bank_name' | 'branch' | 'bank_account_no' | 'cheque_no' | 'cheque_date' | 'is_closed' | 'receipt_date' | 'expected_date' | 'created_by'> {}

export class Receipt extends Model<ReceiptAttributes, ReceiptCreationAttributes> implements ReceiptAttributes {
  public id!: number;
  public company_name!: string;
  public company_code!: string;
  public customer_code!: string;
  public customer_name!: string;
  public invoice_no!: string;
  public date!: string | Date;
  public total!: number;
  public receipt_no!: string;
  public po_no!: string;
  public payment_method!: string | null;
  public bank_name!: string | null;
  public branch!: string | null;
  public bank_account_no!: string | null;
  public cheque_no!: string | null;
  public cheque_date!: Date | null;
  public is_closed!: boolean;
  public receipt_date!: Date | null;
  public expected_date!: Date | null;
  public created_by!: string | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Receipt.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    customer_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    customer_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    invoice_no: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    date: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    total: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    receipt_no: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    po_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: '',
    },
    payment_method: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    bank_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    branch: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    bank_account_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    cheque_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    cheque_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    is_closed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    receipt_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    expected_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'receipts',
    timestamps: true,
  }
);

import { ActualPayment } from './ActualPayment';
Receipt.hasOne(ActualPayment, { foreignKey: 'receipt_no', sourceKey: 'receipt_no', as: 'actualPayment', constraints: false });
ActualPayment.belongsTo(Receipt, { foreignKey: 'receipt_no', targetKey: 'receipt_no', constraints: false });
