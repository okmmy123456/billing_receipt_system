const mysql = require('mysql2/promise');
async function run() {
  const dbs = ['billing_receipt_system', 'billing_receipt_system_demo'];
  for (const db of dbs) {
    const conn = await mysql.createConnection({ host: '172.10.3.106', user: 'non', password: 'a0859210577', database: db });
    try {
      await conn.query('CREATE TABLE IF NOT EXISTS actual_payments ( id INT AUTO_INCREMENT PRIMARY KEY, receipt_no VARCHAR(50) NOT NULL UNIQUE, actual_amount DECIMAL(15,2) DEFAULT 0, wht_amount DECIMAL(15,2) DEFAULT 0, bank_fee DECIMAL(15,2) DEFAULT 0, tax_amount DECIMAL(15,2) DEFAULT 0, other_deductions DECIMAL(15,2) DEFAULT 0, remark TEXT, payment_date DATE, createdAt DATETIME DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP );');
      console.log('Created in', db);
    } catch(e) {
      console.error(e);
    }
    await conn.end();
  }
}
run();
