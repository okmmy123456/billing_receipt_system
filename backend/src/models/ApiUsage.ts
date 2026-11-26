import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface ApiUsageAttributes {
  id: number;
  model_name: string;
  status: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ApiUsageCreationAttributes extends Optional<ApiUsageAttributes, 'id'> {}

export class ApiUsage extends Model<ApiUsageAttributes, ApiUsageCreationAttributes> implements ApiUsageAttributes {
  public id!: number;
  public model_name!: string;
  public status!: string;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ApiUsage.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    model_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'api_usages',
    timestamps: true,
  }
);
