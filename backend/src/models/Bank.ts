import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface BankAttributes {
  id: number;
  bank_code: string;
  bank_name: string;
}

interface BankCreationAttributes extends Optional<BankAttributes, 'id'> {}

export class Bank extends Model<BankAttributes, BankCreationAttributes> implements BankAttributes {
  public id!: number;
  public bank_code!: string;
  public bank_name!: string;
}

Bank.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    bank_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    bank_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'banks',
    timestamps: false,
  }
);
