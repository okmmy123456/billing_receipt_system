import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface ArInvoiceAttributes {
  id: number;
  company_code: string;       // e.g. TR, TI, TM, AGS, TMC, TRA, TTC
  customer_code: string;      // e.g. CET03, CLI04, CLT13
  customer_name: string;      // Business Relation Name
  raw_di_text: string;        // e.g. 2026/TRMEI000000013
  invoice_no: string;         // Cleaned e.g. 26TRMEI00000013
  doc_type: string;           // LI (Local Inv), LC (Credit/Return), EI (Export Inv), EC (Export Credit), NI, etc.
  invoice_date: string;       // YYYY-MM-DD
  amount: number;             // Base amount (CR_base + DR_base)
  vat: number;                // Vat amount (CR_vat + DR_vat)
  total: number;              // Net total
  currency: string;           // THB, JPY, USD, etc.
  exchange_rate: number;      // default 1.0000
  gl_period?: number | null;
  daybook_code?: string | null;
  credit_terms_code?: string | null;
  status: 'imported' | 'matched_cancelled' | 'grouped' | 'invoiced' | 'paid';
  billing_group_id?: string | null; // e.g. TMC-CLI04-2608-1
  receipt_no?: string | null;       // linked receipt_no if billed
  uploaded_by?: string | null;      // user email who uploaded
  is_manual_edited?: boolean;       // true if modified manually by user
}

export interface ArInvoiceCreationAttributes
  extends Optional<
    ArInvoiceAttributes,
    | 'id'
    | 'doc_type'
    | 'amount'
    | 'vat'
    | 'total'
    | 'currency'
    | 'exchange_rate'
    | 'gl_period'
    | 'daybook_code'
    | 'credit_terms_code'
    | 'status'
    | 'billing_group_id'
    | 'receipt_no'
    | 'uploaded_by'
    | 'is_manual_edited'
  > {}

export class ArInvoice
  extends Model<ArInvoiceAttributes, ArInvoiceCreationAttributes>
  implements ArInvoiceAttributes {
  public id!: number;
  public company_code!: string;
  public customer_code!: string;
  public customer_name!: string;
  public raw_di_text!: string;
  public invoice_no!: string;
  public doc_type!: string;
  public invoice_date!: string;
  public amount!: number;
  public vat!: number;
  public total!: number;
  public currency!: string;
  public exchange_rate!: number;
  public gl_period?: number | null;
  public daybook_code?: string | null;
  public credit_terms_code?: string | null;
  public status!: 'imported' | 'matched_cancelled' | 'grouped' | 'invoiced' | 'paid';
  public billing_group_id?: string | null;
  public receipt_no?: string | null;
  public uploaded_by?: string | null;
  public is_manual_edited?: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ArInvoice.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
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
    raw_di_text: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    invoice_no: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    doc_type: {
      type: DataTypes.STRING(10),
      defaultValue: 'LI',
    },
    invoice_date: {
      type: DataTypes.STRING(20),
      allowNull: false,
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
    currency: {
      type: DataTypes.STRING(10),
      defaultValue: 'THB',
    },
    exchange_rate: {
      type: DataTypes.DECIMAL(12, 4),
      defaultValue: 1.0,
    },
    gl_period: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    daybook_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    credit_terms_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('imported', 'matched_cancelled', 'grouped', 'invoiced', 'paid'),
      defaultValue: 'imported',
    },
    billing_group_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    receipt_no: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    uploaded_by: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    is_manual_edited: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'ar_invoices',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['company_code', 'invoice_no'],
      },
      {
        fields: ['customer_code'],
      },
      {
        fields: ['status'],
      },
      {
        fields: ['billing_group_id'],
      },
      {
        name: 'idx_ar_inv_date_id',
        fields: ['invoice_date', 'id'],
      },
      {
        name: 'idx_ar_status_date_id',
        fields: ['status', 'invoice_date', 'id'],
      },
      {
        name: 'idx_ar_comp_status_date',
        fields: ['company_code', 'status', 'invoice_date'],
      },
      {
        name: 'idx_ar_cust_date',
        fields: ['customer_code', 'invoice_date'],
      },
      {
        name: 'idx_ar_doc_type_status',
        fields: ['doc_type', 'status'],
      },
    ],
  }
);
