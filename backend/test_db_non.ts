import { Sequelize } from 'sequelize';

const sequelize = new Sequelize('billing_receipt_system_demo', 'non', 'a0859210577', {
  host: '172.10.3.106',
  port: 3306,
  dialect: 'mysql',
  logging: false,
});

async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('Connection has been established successfully with user "non".');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
  } finally {
    await sequelize.close();
  }
}

testConnection();
