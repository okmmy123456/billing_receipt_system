const mysql = require("mysql2/promise");

async function addCols() {
  for (const db of ["billing_receipt_system_demo", "billing_receipt_system"]) {
    try {
      const conn = await mysql.createConnection({
        host: "172.10.3.106",
        user: "non",
        password: "a0859210577",
        database: db,
      });
      const [cols] = await conn.query("DESCRIBE billing_notes");
      const names = cols.map((c) => c.Field);
      if (!names.includes("customer_confirm_status")) {
        await conn.query(
          "ALTER TABLE billing_notes ADD COLUMN customer_confirm_status VARCHAR(30) DEFAULT 'unconfirmed' AFTER status"
        );
        console.log(db, "added customer_confirm_status");
      }
      if (!names.includes("customer_confirm_date")) {
        await conn.query(
          "ALTER TABLE billing_notes ADD COLUMN customer_confirm_date VARCHAR(50) NULL AFTER customer_confirm_status"
        );
        console.log(db, "added customer_confirm_date");
      }
      if (!names.includes("customer_confirm_remark")) {
        await conn.query(
          "ALTER TABLE billing_notes ADD COLUMN customer_confirm_remark TEXT NULL AFTER customer_confirm_date"
        );
        console.log(db, "added customer_confirm_remark");
      }
      console.log(db, "migration done successfully");
      await conn.end();
    } catch (e) {
      console.log(db, "error:", e.message);
    }
  }
}

addCols();
