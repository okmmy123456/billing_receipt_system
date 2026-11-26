import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface BillingNoteItem {
  item_no?: number;
  invoice_id?: number;
  invoice_no: string;
  invoice_date: string;
  amount: number;       // Value (ยอดก่อนภาษี)
  vat: number;          // Vat (ภาษี 7%)
  total: number;        // Total (ยอดรวมสุทธิ)
  po_no?: string;       // PO Number
  raw_di_text?: string;
}

export interface BillingNoteAttributes {
  id: number;
  billing_no: string;          // e.g. 202608005 or 202608014
  type: 'summary' | 'itemized';// 'summary' (รวมยอด) or 'itemized' (แยกรายการ)
  company_code: string;        // e.g. TR, TI, TM, AGS, TMC, TRA, TTC
  customer_code: string;       // e.g. CL001, CL104
  customer_name: string;       // e.g. ARB (THAILAND) CO.,LTD.
  customer_address?: string | null;
  customer_tax_id?: string | null;
  billing_date: string;        // YYYY-MM-DD
  credit_term?: string | null; // e.g. '60 Days'
  period_text?: string | null; // e.g. 'สรุปยอดวางบิล invoice เดือน 8/2026'
  amount: number;              // Total Value before VAT
  vat: number;                 // Total VAT
  total: number;               // Grand Net Total
  payment_due_date?: string | null; // นัดชำระเงินวันที่
  confirm_text?: string | null;     // ข้อความ Cust.Confirm
  receipt_due_date?: string | null; // ใบเสร็จรับเงินกำหนดชำระเงินวันที่
  receipt_delivery_date?: string | null; // ขอให้นำส่ง ใบเสร็จรับเงิน ภายในวันที่...
  receipt_receiver?: string | null; // ระบุผู้รับ
  contact_person?: string | null;   // ผู้ติดต่อ/ฝ่ายบัญชี
  contact_phone?: string | null;    // เบอร์โทร
  contact_email?: string | null;    // อีเมล
  notes?: string | null;
  status: 'draft' | 'issued' | 'paid' | 'cancelled';
  customer_confirm_status?: 'unconfirmed' | 'confirmed';
  customer_confirm_date?: string | null;
  customer_confirm_remark?: string | null;
  items?: BillingNoteItem[] | null;
  invoice_ids?: number[] | null;
  created_by?: string | null;
  receipt_no?: string | null;
}

export interface BillingNoteCreationAttributes
  extends Optional<
    BillingNoteAttributes,
    | 'id'
    | 'customer_address'
    | 'customer_tax_id'
    | 'credit_term'
    | 'period_text'
    | 'payment_due_date'
    | 'confirm_text'
    | 'receipt_due_date'
    | 'receipt_delivery_date'
    | 'receipt_receiver'
    | 'contact_person'
    | 'contact_phone'
    | 'contact_email'
    | 'notes'
    | 'status'
    | 'customer_confirm_status'
    | 'customer_confirm_date'
    | 'customer_confirm_remark'
    | 'items'
    | 'invoice_ids'
    | 'created_by'
    | 'receipt_no'
  > {}

export class BillingNote
  extends Model<BillingNoteAttributes, BillingNoteCreationAttributes>
  implements BillingNoteAttributes {
  public id!: number;
  public billing_no!: string;
  public type!: 'summary' | 'itemized';
  public company_code!: string;
  public customer_code!: string;
  public customer_name!: string;
  public customer_address?: string | null;
  public customer_tax_id?: string | null;
  public billing_date!: string;
  public credit_term?: string | null;
  public period_text?: string | null;
  public amount!: number;
  public vat!: number;
  public total!: number;
  public payment_due_date?: string | null;
  public confirm_text?: string | null;
  public receipt_due_date?: string | null;
  public receipt_delivery_date?: string | null;
  public receipt_receiver?: string | null;
  public contact_person?: string | null;
  public contact_phone?: string | null;
  public contact_email?: string | null;
  public notes?: string | null;
  public status!: 'draft' | 'issued' | 'paid' | 'cancelled';
  public customer_confirm_status?: 'unconfirmed' | 'confirmed';
  public customer_confirm_date?: string | null;
  public customer_confirm_remark?: string | null;
  public items?: BillingNoteItem[] | null;
  public invoice_ids?: number[] | null;
  public created_by?: string | null;
  public receipt_no?: string | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

BillingNote.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    billing_no: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM('summary', 'itemized'),
      allowNull: false,
      defaultValue: 'itemized',
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    customer_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    customer_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    customer_address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    customer_tax_id: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    billing_date: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    credit_term: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    period_text: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    vat: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    total: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    payment_due_date: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    confirm_text: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    receipt_due_date: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    receipt_delivery_date: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    receipt_receiver: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    contact_person: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    contact_phone: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    contact_email: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('draft', 'issued', 'paid', 'cancelled'),
      defaultValue: 'issued',
    },
    customer_confirm_status: {
      type: DataTypes.STRING(30),
      defaultValue: 'unconfirmed',
    },
    customer_confirm_date: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    customer_confirm_remark: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    items: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    invoice_ids: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    receipt_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'billing_notes',
    timestamps: true,
    indexes: [
      {
        unique: true,
        name: 'uniq_billing_no_company',
        fields: ['billing_no', 'company_code'],
      },
      {
        fields: ['type'],
      },
      {
        fields: ['company_code'],
      },
      {
        fields: ['customer_code'],
      },
      {
        fields: ['billing_date'],
      },
    ],
  }
);
