import { sequelize } from './src/config/database';
sequelize.getQueryInterface().showAllTables().then(console.log).finally(() => process.exit());
