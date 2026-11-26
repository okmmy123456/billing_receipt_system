import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface CompanyAttributes {
  id: number;
  company_code: string;
  company_name: string; // EN
  company_name_th: string | null;
  address: string | null;
  address_line2: string | null;
  tax_id: string | null;
  phone: string | null;
  fax: string | null;
  logo_url: string | null;
  contact_person: string | null;
  bank_name: string | null;
  branch: string | null;
  bank_account_no: string | null;
}

interface CompanyCreationAttributes extends Optional<CompanyAttributes, 'id' | 'logo_url' | 'company_name_th' | 'address' | 'address_line2' | 'tax_id' | 'phone' | 'fax' | 'contact_person' | 'bank_name' | 'branch' | 'bank_account_no'> {}

export class Company extends Model<CompanyAttributes, CompanyCreationAttributes> implements CompanyAttributes {
  public id!: number;
  public company_code!: string;
  public company_name!: string;
  public company_name_th!: string | null;
  public address!: string | null;
  public address_line2!: string | null;
  public tax_id!: string | null;
  public phone!: string | null;
  public fax!: string | null;
  public logo_url!: string | null;
  public contact_person!: string | null;
  public bank_name!: string | null;
  public branch!: string | null;
  public bank_account_no!: string | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Company.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    company_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    company_name_th: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    address_line2: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    tax_id: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    fax: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    logo_url: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    contact_person: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)',
    },
    bank_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    branch: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    bank_account_no: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'companies',
    timestamps: true,
  }
);
