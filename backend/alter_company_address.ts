import { sequelize } from './src/config/database';
import { DataTypes } from 'sequelize';

async function migrate() {
  try {
    const queryInterface = sequelize.getQueryInterface();
    
    // Add address_line2 to companies table
    await queryInterface.addColumn('companies', 'address_line2', {
      type: DataTypes.TEXT,
      allowNull: true,
    });
    console.log("Migration successful");
  } catch (err) {
    console.error("Migration error:", err);
  } finally {
    process.exit(0);
  }
}

migrate();
