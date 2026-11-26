import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface CompanyBankAccountAttributes {
  id: number;
  company_code: string;
  bank_name: string;
  branch: string | null;
  bank_account_no: string;
  is_default: boolean;
}

interface CompanyBankAccountCreationAttributes
  extends Optional<CompanyBankAccountAttributes, 'id' | 'branch' | 'is_default'> {}

// ตารางเก็บบัญชีธนาคารของบริษัท (1 บริษัทสามารถมีหลายบัญชีได้)
export class CompanyBankAccount
  extends Model<CompanyBankAccountAttributes, CompanyBankAccountCreationAttributes>
  implements CompanyBankAccountAttributes
{
  public id!: number;
  public company_code!: string;
  public bank_name!: string;
  public branch!: string | null;
  public bank_account_no!: string;
  public is_default!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CompanyBankAccount.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    bank_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    branch: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    bank_account_no: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    is_default: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'company_bank_accounts',
    timestamps: true,
    indexes: [
      { fields: ['company_code', 'is_default'] },
    ],
  }
);
