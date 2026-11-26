import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface EnvelopeAddressAttributes {
  id: number;
  item_no: number | null;
  customer_code: string;
  customer_name: string;
  address_line1: string | null;
  address_line2: string | null;
  contact_person: string | null;
  doc_type: string | null;
  extra_note: string | null;
  is_default: boolean;
}

interface EnvelopeAddressCreationAttributes
  extends Optional<EnvelopeAddressAttributes, 'id' | 'item_no' | 'address_line1' | 'address_line2' | 'contact_person' | 'doc_type' | 'extra_note' | 'is_default'> {}

export class EnvelopeAddress
  extends Model<EnvelopeAddressAttributes, EnvelopeAddressCreationAttributes>
  implements EnvelopeAddressAttributes {
  public id!: number;
  public item_no!: number | null;
  public customer_code!: string;
  public customer_name!: string;
  public address_line1!: string | null;
  public address_line2!: string | null;
  public contact_person!: string | null;
  public doc_type!: string | null;
  public extra_note!: string | null;
  public is_default!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

EnvelopeAddress.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    item_no: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    customer_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: '',
    },
    customer_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    address_line1: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    address_line2: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    contact_person: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    doc_type: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    extra_note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_default: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'envelope_addresses',
    timestamps: true,
    indexes: [
      { fields: ['customer_code'] },
      { fields: ['customer_name'] },
    ],
  }
);
