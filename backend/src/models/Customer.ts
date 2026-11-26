import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface CustomerAttributes {
  id: number;
  customer_code: string;
  customer_name: string;
  address_street1: string | null;
  address_street2: string | null;
  address_street3: string | null;
  zip_code: string | null;
  city: string | null;
  county: string | null;
  group_name: string | null;
  act: boolean;
  address: string | null;
  state_tax: string | null;
  tax_id: string | null;
  customer_branch: string | null;
  bank_name: string | null;
  branch: string | null;
  bank_account_no: string | null;
  payment_due_day: number | null; // วันที่จ่ายเงิน (1-31) (สำหรับงวดที่ 1 หรืองวดเดียว)
  payment_month_offset: number | null; // 0=เดือนปัจจุบัน, 1=เดือนหน้า, 2=อีกสองเดือน
  payment_weekend_rule: string | null; // 'shift_friday', 'shift_monday', 'next_month', 'none'
  credit_terms_code?: string | null; // รหัส Credit Term เช่น 30EOM, 60EOM, CASH
  // เงื่อนไขวันที่ออกใบเสร็จ
  receipt_date_rule: string | null; // 'billing_date', 'today', 'fixed_day', 'end_of_month'
  receipt_fixed_day: number | null; // วันที่กำหนดออกใบเสร็จ เช่น 30
  receipt_weekend_rule: string | null; // 'shift_friday', 'shift_monday', 'exact'
  // เงื่อนไขการแบ่งจ่าย 2 งวด
  payment_terms_mode: string | null; // 'single', 'bi_monthly'
  cutoff_day_1: number | null; // วันตัดรอบบิลงวดที่ 1 เช่น 15 (บิลวันที่ 1-15 เป็นงวด 1, วันที่ 16 เป็นงวด 2)
  payment_due_day_2: number | null; // วันที่จ่ายเงินงวดที่ 2 เช่น 30 หรือ 31
  payment_month_offset_2: number | null; // รอบเดือนงวดที่ 2 เช่น 0 หรือ 1
  bi_monthly_company_code: string | null; // บังคับใช้ 2 งวดเฉพาะเมื่อออกบิลในนามบริษัทนี้ เช่น 'TMC' (ถ้า null = ทุกบริษัท)
  // ข้อมูลสำหรับพิมพ์ซองจดหมาย และวางบิล
  shipping_address: string | null;
  contact_person: string | null;
  billing_receiver: string | null; // ผู้รับใบวางบิล / ใบเสร็จ
  envelope_remark: string | null;
  // รูปแบบการวางบิล/แจ้งหนี้ (รองรับหลายตัวเลือก คั่นด้วย comma เช่น "statement,billing_note_summary")
  billing_method?: string | null;
  // รูปแบบการพิมพ์ใบเสร็จ (itemized = แยกรายการ, summary = รวมยอด)
  receipt_layout?: 'itemized' | 'summary' | null;
  // รับซองจดหมายหรือไม่ (true = รับซอง, false = ไม่รับซอง -> พิมพ์เฉพาะใบเสร็จ)
  needs_envelope?: boolean;
}

interface CustomerCreationAttributes extends Optional<CustomerAttributes, 'id' | 'address_street1' | 'address_street2' | 'address_street3' | 'zip_code' | 'city' | 'county' | 'group_name' | 'act' | 'address' | 'state_tax' | 'tax_id' | 'customer_branch' | 'bank_name' | 'branch' | 'bank_account_no' | 'payment_due_day' | 'payment_month_offset' | 'payment_weekend_rule' | 'credit_terms_code' | 'receipt_date_rule' | 'receipt_fixed_day' | 'receipt_weekend_rule' | 'payment_terms_mode' | 'cutoff_day_1' | 'payment_due_day_2' | 'payment_month_offset_2' | 'bi_monthly_company_code' | 'shipping_address' | 'contact_person' | 'billing_receiver' | 'envelope_remark' | 'billing_method' | 'receipt_layout' | 'needs_envelope'> {}

export class Customer extends Model<CustomerAttributes, CustomerCreationAttributes> implements CustomerAttributes {
  public id!: number;
  public customer_code!: string;
  public customer_name!: string;
  public address_street1!: string | null;
  public address_street2!: string | null;
  public address_street3!: string | null;
  public zip_code!: string | null;
  public city!: string | null;
  public county!: string | null;
  public group_name!: string | null;
  public act!: boolean;
  public address!: string | null;
  public state_tax!: string | null;
  public tax_id!: string | null;
  public customer_branch!: string | null;
  public bank_name!: string | null;
  public branch!: string | null;
  public bank_account_no!: string | null;
  public payment_due_day!: number | null;
  public payment_month_offset!: number | null;
  public payment_weekend_rule!: string | null;
  public receipt_date_rule!: string | null;
  public receipt_fixed_day!: number | null;
  public receipt_weekend_rule!: string | null;
  public payment_terms_mode!: string | null;
  public cutoff_day_1!: number | null;
  public payment_due_day_2!: number | null;
  public payment_month_offset_2!: number | null;
  public bi_monthly_company_code!: string | null;
  public shipping_address!: string | null;
  public contact_person!: string | null;
  public billing_receiver!: string | null;
  public envelope_remark!: string | null;
  public billing_method!: string;
  public receipt_layout!: 'itemized' | 'summary';
  public needs_envelope!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Customer.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    customer_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    customer_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    address_street1: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    address_street2: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    address_street3: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    zip_code: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    county: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    group_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    act: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    state_tax: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    tax_id: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    customer_branch: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    bank_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    branch: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    bank_account_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    payment_due_day: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    payment_month_offset: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 1,
    },
    payment_weekend_rule: {
      type: DataTypes.STRING(20),
      allowNull: true,
      defaultValue: 'shift_friday',
    },
    credit_terms_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    receipt_date_rule: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'today',
    },
    receipt_fixed_day: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 30,
    },
    receipt_weekend_rule: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'shift_friday',
    },
    payment_terms_mode: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'single',
    },
    cutoff_day_1: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 15,
    },
    payment_due_day_2: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 30,
    },
    payment_month_offset_2: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 1,
    },
    bi_monthly_company_code: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
    },
    shipping_address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    contact_person: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    billing_receiver: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    envelope_remark: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    billing_method: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'billing_note_summary',
    },
    receipt_layout: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'itemized',
    },
    needs_envelope: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    }
  },
  {
    sequelize,
    tableName: 'customers',
    timestamps: true,
  }
);
