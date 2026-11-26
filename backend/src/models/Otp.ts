import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface OtpAttributes {
  id: number;
  email: string;
  otp_code: string;
  expires_at: Date;
  is_used: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface OtpCreationAttributes extends Optional<OtpAttributes, 'id'> {}

export class Otp extends Model<OtpAttributes, OtpCreationAttributes> implements OtpAttributes {
  public id!: number;
  public email!: string;
  public otp_code!: string;
  public expires_at!: Date;
  public is_used!: boolean;
}

Otp.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    otp_code: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    is_used: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'otps',
    timestamps: true,
  }
);
