import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface CreditTermAttributes {
  id: number;
  code: string;               // e.g. 15EOM, 60EOM, 30INV
  description: string;        // e.g. 15 days after end of month
  term_type: 'EOM' | 'AFTER_INV' | 'IMMEDIATE' | 'LC' | 'TR' | 'TT' | 'OTHER';
  days: number;               // 0, 15, 25, 30, 45, 60, 90, 180
  calculation_rule?: string | null; // คำอธิบายสูตรคำนวณวันครบกำหนด
  is_active: boolean;         // default true
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreditTermCreationAttributes
  extends Optional<
    CreditTermAttributes,
    'id' | 'calculation_rule' | 'is_active' | 'createdAt' | 'updatedAt'
  > {}

export class CreditTerm
  extends Model<CreditTermAttributes, CreditTermCreationAttributes>
  implements CreditTermAttributes {
  public id!: number;
  public code!: string;
  public description!: string;
  public term_type!: 'EOM' | 'AFTER_INV' | 'IMMEDIATE' | 'LC' | 'TR' | 'TT' | 'OTHER';
  public days!: number;
  public calculation_rule?: string | null;
  public is_active!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CreditTerm.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    term_type: {
      type: DataTypes.STRING(50),
      defaultValue: 'EOM',
    },
    days: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    calculation_rule: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    sequelize,
    tableName: 'credit_terms',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['code'],
      },
      {
        fields: ['term_type'],
      },
    ],
  }
);
