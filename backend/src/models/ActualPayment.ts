import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface ActualPaymentAttributes {
  id: number;
  company_code: string;
  receipt_no: string;
  actual_amount: number;
  wht_amount: number;
  bank_fee: number;
  tax_amount: number;
  other_deductions: number;
  remark: string | null;
  payment_date: Date | null;
}

interface ActualPaymentCreationAttributes
  extends Optional<
    ActualPaymentAttributes,
    'id' | 'company_code' | 'actual_amount' | 'wht_amount' | 'bank_fee' | 'tax_amount' | 'other_deductions' | 'remark' | 'payment_date'
  > {}

export class ActualPayment
  extends Model<ActualPaymentAttributes, ActualPaymentCreationAttributes>
  implements ActualPaymentAttributes
{
  public id!: number;
  public company_code!: string;
  public receipt_no!: string;
  public actual_amount!: number;
  public wht_amount!: number;
  public bank_fee!: number;
  public tax_amount!: number;
  public other_deductions!: number;
  public remark!: string | null;
  public payment_date!: Date | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ActualPayment.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: '',
    },
    receipt_no: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    actual_amount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    wht_amount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    bank_fee: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    tax_amount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    other_deductions: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
    },
    remark: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    payment_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'actual_payments',
    timestamps: true,
    indexes: [
      { unique: true, name: 'uniq_ap_company_receipt', fields: ['company_code', 'receipt_no'] },
    ],
  }
);
