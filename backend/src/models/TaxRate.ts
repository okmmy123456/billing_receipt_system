import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type TaxRateCategory = 'wht' | 'tax';
export type TaxCalcBase = 'total' | 'before_vat';

export interface TaxRateAttributes {
  id: number;
  category: TaxRateCategory;
  label: string;
  rate: number;
  calc_base: TaxCalcBase;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

interface TaxRateCreationAttributes
  extends Optional<TaxRateAttributes, 'id' | 'calc_base' | 'description' | 'is_active' | 'sort_order'> {}

// ตาราง Master Data สำหรับอัตราหัก ณ ที่จ่าย (WHT) และอัตราภาษี (Tax / VAT)
export class TaxRate
  extends Model<TaxRateAttributes, TaxRateCreationAttributes>
  implements TaxRateAttributes
{
  public id!: number;
  public category!: TaxRateCategory;
  public label!: string;
  public rate!: number;
  public calc_base!: TaxCalcBase;
  public description!: string | null;
  public is_active!: boolean;
  public sort_order!: number;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

TaxRate.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    category: {
      type: DataTypes.ENUM('wht', 'tax'),
      allowNull: false,
      defaultValue: 'wht',
    },
    label: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    rate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
    },
    calc_base: {
      type: DataTypes.ENUM('total', 'before_vat'),
      allowNull: false,
      defaultValue: 'total',
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    sort_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'tax_rates',
    timestamps: true,
    indexes: [
      { fields: ['category', 'is_active', 'sort_order'] },
    ],
  }
);
