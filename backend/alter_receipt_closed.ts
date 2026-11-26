import { sequelize } from './src/config/database';

const alterReceiptDB = async () => {
  try {
    await sequelize.authenticate();
    
    try {
      await sequelize.query('ALTER TABLE receipts ADD COLUMN is_closed BOOLEAN DEFAULT FALSE;');
      console.log('Added is_closed column successfully.');
    } catch (e: any) {
      console.log('Column might already exist', e.message);
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit();
  }
};

alterReceiptDB();
