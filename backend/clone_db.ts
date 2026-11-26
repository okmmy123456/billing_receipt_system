import { Sequelize } from 'sequelize';

const run = async () => {
  // Connect to the MySQL server (no specific database)
  const sequelize = new Sequelize('', 'non', 'a0859210577', {
    host: '172.10.3.106',
    dialect: 'mysql',
    logging: false,
  });

  try {
    await sequelize.query('CREATE DATABASE IF NOT EXISTS billing_receipt_system_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
    console.log('Database billing_receipt_system_demo created.');
    
    // Connect to the old DB
    const oldDb = new Sequelize('billing_receipt_system', 'non', 'a0859210577', {
      host: '172.10.3.106',
      dialect: 'mysql',
      logging: false,
    });
    
    // Connect to the new DB
    const newDb = new Sequelize('billing_receipt_system_demo', 'non', 'a0859210577', {
      host: '172.10.3.106',
      dialect: 'mysql',
      logging: false,
    });
    
    const [tables] = await oldDb.query('SHOW TABLES');
    
    for (const row of tables as any[]) {
      const tableName = Object.values(row)[0] as string;
      console.log(`Copying table ${tableName}...`);
      
      const [createTableResult] = await oldDb.query(`SHOW CREATE TABLE ${tableName}`);
      let createTableSql = (createTableResult as any[])[0]['Create Table'];
      
      // Execute create table in new DB
      await newDb.query(createTableSql);
      
      // Copy data
      await newDb.query(`INSERT INTO billing_receipt_system_demo.${tableName} SELECT * FROM billing_receipt_system.${tableName}`);
      console.log(`Copied data for ${tableName}.`);
    }
    
    console.log('All tables and data copied successfully.');
    
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
};

run();
