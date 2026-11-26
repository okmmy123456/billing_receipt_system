import { sequelize } from './src/config/database';
import { DataTypes } from 'sequelize';

async function migrate() {
  try {
    const queryInterface = sequelize.getQueryInterface();
    
    // Add address_street2 to customers table
    await queryInterface.addColumn('customers', 'address_street2', {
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
