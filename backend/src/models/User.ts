import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type UserRole = 'ADMIN' | 'AR' | 'FINANCE' | 'USER';

interface UserAttributes {
  id: number;
  email: string;
  tciconnect_id?: string | null;
  firstname: string;
  lastname: string;
  phone?: string | null;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  permissions: string | string[]; // JSON array or string of permissions
}

interface UserCreationAttributes extends Optional<UserAttributes, 'id' | 'tciconnect_id' | 'phone'> {}

export class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  public id!: number;
  public email!: string;
  public tciconnect_id?: string | null;
  public firstname!: string;
  public lastname!: string;
  public phone?: string | null;
  public role!: UserRole;
  public status!: 'ACTIVE' | 'INACTIVE';
  public permissions!: string | string[];
}

User.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    tciconnect_id: {
      type: DataTypes.STRING(36),
      allowNull: true,
      unique: true,
    },
    firstname: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    lastname: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    role: {
      type: DataTypes.ENUM('ADMIN', 'AR', 'FINANCE', 'USER'),
      allowNull: false,
      defaultValue: 'USER',
    },
    status: {
      type: DataTypes.ENUM('ACTIVE', 'INACTIVE'),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    permissions: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: '[]',
    },
  },
  {
    sequelize,
    tableName: 'users',
    timestamps: true,
  }
);
