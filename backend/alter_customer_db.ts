import { sequelize } from './src/config/database';

const alterCustomerDB = async () => {
  try {
    await sequelize.authenticate();
    
    try {
      await sequelize.query('ALTER TABLE customers ADD COLUMN tax_id VARCHAR(50) NULL;');
      await sequelize.query('ALTER TABLE customers ADD COLUMN bank_name VARCHAR(100) NULL;');
      await sequelize.query('ALTER TABLE customers ADD COLUMN branch VARCHAR(100) NULL;');
      await sequelize.query('ALTER TABLE customers ADD COLUMN bank_account_no VARCHAR(50) NULL;');
      console.log('Added customer columns successfully.');
    } catch (e: any) {
      console.log('Columns might already exist', e.message);
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit();
  }
};

alterCustomerDB();
