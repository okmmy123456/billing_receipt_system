import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface ArInvoiceAuditLogAttributes {
  id: number;
  invoice_id: number;
  invoice_no: string;
  company_code: string;
  action: string; // 'EDIT', 'MATCH', 'UNMATCH', 'RE_UPLOAD_PRESERVED'
  changed_fields?: string | null; // JSON string of { [field]: { old: any, new: any } }
  notes?: string | null;
  changed_by?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ArInvoiceAuditLogCreationAttributes
  extends Optional<
    ArInvoiceAuditLogAttributes,
    'id' | 'changed_fields' | 'notes' | 'changed_by' | 'createdAt' | 'updatedAt'
  > {}

export class ArInvoiceAuditLog
  extends Model<ArInvoiceAuditLogAttributes, ArInvoiceAuditLogCreationAttributes>
  implements ArInvoiceAuditLogAttributes {
  public id!: number;
  public invoice_id!: number;
  public invoice_no!: string;
  public company_code!: string;
  public action!: string;
  public changed_fields?: string | null;
  public notes?: string | null;
  public changed_by?: string | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ArInvoiceAuditLog.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    invoice_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    invoice_no: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(50),
      defaultValue: 'EDIT',
    },
    changed_fields: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    notes: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    changed_by: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'ar_invoice_audit_logs',
    timestamps: true,
    indexes: [
      { fields: ['invoice_id'] },
      { fields: ['invoice_no'] },
      { fields: ['company_code'] },
      { fields: ['createdAt'] },
    ],
  }
);
