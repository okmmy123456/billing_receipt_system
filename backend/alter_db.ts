import { sequelize } from './src/config/database';
import { Bank } from './src/models/Bank';

const alterDb = async () => {
  try {
    await sequelize.authenticate();
    
    try {
      await sequelize.query('ALTER TABLE receipts ADD COLUMN payment_method VARCHAR(20) NULL;');
      await sequelize.query('ALTER TABLE receipts ADD COLUMN bank_name VARCHAR(100) NULL;');
      await sequelize.query('ALTER TABLE receipts ADD COLUMN branch VARCHAR(100) NULL;');
      await sequelize.query('ALTER TABLE receipts ADD COLUMN cheque_no VARCHAR(50) NULL;');
      await sequelize.query('ALTER TABLE receipts ADD COLUMN cheque_date DATE NULL;');
      console.log('Added payment columns successfully.');
    } catch (e: any) {
      console.log('Columns might already exist', e.message);
    }
    
    // Create banks table
    await Bank.sync({ force: true });
    console.log('Created banks table');
    
    const thBanks = [
      { bank_code: 'BBL', bank_name: 'ธนาคารกรุงเทพ' },
      { bank_code: 'KBANK', bank_name: 'ธนาคารกสิกรไทย' },
      { bank_code: 'KTB', bank_name: 'ธนาคารกรุงไทย' },
      { bank_code: 'SCB', bank_name: 'ธนาคารไทยพาณิชย์' },
      { bank_code: 'TTB', bank_name: 'ธนาคารทหารไทยธนชาต' },
      { bank_code: 'BAY', bank_name: 'ธนาคารกรุงศรีอยุธยา' },
      { bank_code: 'GSB', bank_name: 'ธนาคารออมสิน' },
      { bank_code: 'UOB', bank_name: 'ธนาคารยูโอบี' },
      { bank_code: 'CIMBT', bank_name: 'ธนาคารซีไอเอ็มบี ไทย' },
      { bank_code: 'TISCO', bank_name: 'ธนาคารทิสโก้' },
      { bank_code: 'KKP', bank_name: 'ธนาคารเกียรตินาคินภัทร' }
    ];
    
    await Bank.bulkCreate(thBanks);
    console.log('Seeded banks successfully.');

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit();
  }
};

alterDb();
