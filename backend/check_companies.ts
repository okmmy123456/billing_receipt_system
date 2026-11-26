import { sequelize } from './src/config/database';

async function run() {
  const [results] = await sequelize.query('SHOW COLUMNS FROM companies');
  console.log(results);
  process.exit(0);
}

run();
