import { sequelize } from './src/config/database';
import { DataTypes } from 'sequelize';

async function migrate() {
  try {
    const queryInterface = sequelize.getQueryInterface();
    
    // 1. Add temporary boolean column
    await queryInterface.addColumn('customers', 'act_bool', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
    
    // 2. Update data: 'yes' -> true, 'no'/null -> false
    await sequelize.query(`
      UPDATE customers 
      SET act_bool = (act = 'yes')
    `);
    
    // 3. Drop old string column
    await queryInterface.removeColumn('customers', 'act');
    
    // 4. Rename boolean column to act
    await queryInterface.renameColumn('customers', 'act_bool', 'act');
    
    console.log("Migration successful");
  } catch (err) {
    console.error("Migration error:", err);
  } finally {
    process.exit(0);
  }
}

migrate();
