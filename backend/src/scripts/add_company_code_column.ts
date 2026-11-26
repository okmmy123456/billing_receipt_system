import { sequelize } from '../config/database';

async function migrate() {
  try {
    await sequelize.query(`
      ALTER TABLE customers 
      ADD COLUMN bi_monthly_company_code VARCHAR(20) NULL DEFAULT NULL AFTER payment_month_offset_2;
    `);
    console.log('Successfully added bi_monthly_company_code to current DB');
  } catch (e: any) {
    console.log('Current DB column notice:', e.message);
  }

  try {
    await sequelize.query(`
      ALTER TABLE billing_receipt_system.customers 
      ADD COLUMN bi_monthly_company_code VARCHAR(20) NULL DEFAULT NULL AFTER payment_month_offset_2;
    `);
    console.log('Successfully added bi_monthly_company_code to billing_receipt_system DB');
  } catch (e: any) {
    console.log('billing_receipt_system DB column notice:', e.message);
  }

  // Update NISSAN customers to have bi_monthly with TMC!
  try {
    const [results] = await sequelize.query(`
      UPDATE customers 
      SET 
        payment_terms_mode = 'bi_monthly',
        bi_monthly_company_code = 'TMC',
        cutoff_day_1 = 15,
        payment_due_day = 15,
        payment_month_offset = 0,
        payment_due_day_2 = 30,
        payment_month_offset_2 = 0
      WHERE customer_name LIKE '%NISSAN%' OR customer_code LIKE '%NIS%';
    `);
    console.log('Updated NISSAN customers in current DB to 2-installment under TMC:', results);
  } catch (e: any) {
    console.log('Update NISSAN error:', e.message);
  }

  try {
    const [results] = await sequelize.query(`
      UPDATE billing_receipt_system.customers 
      SET 
        payment_terms_mode = 'bi_monthly',
        bi_monthly_company_code = 'TMC',
        cutoff_day_1 = 15,
        payment_due_day = 15,
        payment_month_offset = 0,
        payment_due_day_2 = 30,
        payment_month_offset_2 = 0
      WHERE customer_name LIKE '%NISSAN%' OR customer_code LIKE '%NIS%';
    `);
    console.log('Updated NISSAN customers in billing_receipt_system DB to 2-installment under TMC:', results);
  } catch (e: any) {
    console.log('Update NISSAN error billing_receipt_system:', e.message);
  }

  process.exit(0);
}

migrate();
