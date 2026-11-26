import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB, sequelize } from './config/database';
import receiptRoutes from './routes/receiptRoutes';
import companyRoutes from './routes/companyRoutes';
import customerRoutes from './routes/customerRoutes';
import bankRoutes from './routes/bankRoutes';
import ocrRoutes from './routes/ocrRoutes';
import envelopeRoutes from './routes/envelopeRoutes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/public', express.static('public'));

import actualPaymentRoutes from './routes/actualPaymentRoutes';
import arInvoiceRoutes from './routes/arInvoiceRoutes';
import billingNoteRoutes from './routes/billingNoteRoutes';
import creditTermRoutes from './routes/creditTermRoutes';
import salesSummaryRoutes from './routes/salesSummaryRoutes';
import taxRateRoutes from './routes/taxRateRoutes';

// Routes
import authRoutes from './routes/authRoutes';
import { cleanupOldOtps } from './controllers/authController';
import logRoutes from './routes/logRoutes';
import { User } from './models/User';
import { Otp } from './models/Otp';
import { AuditLog } from './models/AuditLog';
import { ArInvoice } from './models/ArInvoice';
import { ArInvoiceAuditLog } from './models/ArInvoiceAuditLog';
import { CreditTerm } from './models/CreditTerm';
import { BillingNote } from './models/BillingNote';
import { TaxRate } from './models/TaxRate';
import { CompanyBankAccount } from './models/CompanyBankAccount';
import { cleanupOldLogs } from './controllers/logController';
import { autoSeedCreditTerms } from './controllers/creditTermController';
import { autoSeedTaxRates } from './controllers/taxRateController';

import { authenticateToken } from './middleware/authMiddleware';
import { logActivity } from './middleware/logMiddleware';

app.use('/api/auth', authRoutes); // Put auth routes first (so login isn't blocked)

app.use('/api/receipts', authenticateToken, logActivity as any, receiptRoutes);
app.use('/api/companies', authenticateToken, logActivity as any, companyRoutes);
app.use('/api/customers', authenticateToken, logActivity as any, customerRoutes);
app.use('/api/banks', authenticateToken, logActivity as any, bankRoutes);
app.use('/api/ocr', authenticateToken, logActivity as any, ocrRoutes);
app.use('/api/actual-payments', authenticateToken, logActivity as any, actualPaymentRoutes);
app.use('/api/ar-invoices', authenticateToken, logActivity as any, arInvoiceRoutes);
app.use('/api/billing-notes', authenticateToken, logActivity as any, billingNoteRoutes);
app.use('/api/credit-terms', authenticateToken, logActivity as any, creditTermRoutes);
app.use('/api/envelopes', authenticateToken, logActivity as any, envelopeRoutes);
app.use('/api/sales-summary', authenticateToken, logActivity as any, salesSummaryRoutes);
app.use('/api/tax-rates', authenticateToken, logActivity as any, taxRateRoutes);
app.use('/api/logs', authenticateToken, logRoutes);

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Sync DB and Start Server
const startServer = async () => {
  await connectDB();
  
  // Sync database models (creates tables if they don't exist)
  try {
    await sequelize.sync({ force: false });
    console.log('✅ Database models synced successfully.');
    await autoSeedCreditTerms();
    await autoSeedTaxRates();

    // Ensure receipts.date is VARCHAR(20) to support both YYYY-MM-DD and YYYY-MM
    try {
      await sequelize.query('ALTER TABLE receipts MODIFY COLUMN date VARCHAR(20) NOT NULL;');
      const { Sequelize: Seq } = require('sequelize');
      const prodDb = new Seq('billing_receipt_system', process.env.DB_USER || 'non', process.env.DB_PASS || 'a0859210577', {
        host: process.env.DB_HOST || 'localhost',
        dialect: 'mysql',
        logging: false
      });
      await prodDb.query('ALTER TABLE receipts MODIFY COLUMN date VARCHAR(20) NOT NULL;').catch(() => {});
    } catch (e) {}

    // Ensure billing_notes has receipt_no column
    try {
      await sequelize.query('ALTER TABLE billing_notes ADD COLUMN receipt_no VARCHAR(50) NULL;');
    } catch (e) {}

    // Ensure ar_invoices has is_manual_edited column
    try {
      await sequelize.query('ALTER TABLE ar_invoices ADD COLUMN is_manual_edited BOOLEAN DEFAULT FALSE;');
    } catch (e) {}

    // Ensure customers has needs_envelope and address_street3 columns
    try {
      await sequelize.query('ALTER TABLE customers ADD COLUMN needs_envelope BOOLEAN NOT NULL DEFAULT TRUE;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE customers ADD COLUMN address_street3 TEXT NULL;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE customers ADD COLUMN customer_branch VARCHAR(50) NULL;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE customers ADD COLUMN credit_terms_code VARCHAR(50) NULL;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE companies ADD COLUMN bank_name VARCHAR(255) NULL;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE companies ADD COLUMN branch VARCHAR(255) NULL;');
    } catch (e) {}
    try {
      await sequelize.query('ALTER TABLE companies ADD COLUMN bank_account_no VARCHAR(100) NULL;');
    } catch (e) {}

    try {
      await sequelize.query("ALTER TABLE users MODIFY COLUMN role ENUM('ADMIN','AR','FINANCE','USER') NOT NULL DEFAULT 'USER';");
    } catch (e) {}

    // Ensure performance indexes on ar_invoices & receipts (idempotent)
    const arInvoiceIndexes = [
      'CREATE INDEX idx_ar_inv_date_id ON ar_invoices (invoice_date, id);',
      'CREATE INDEX idx_ar_status_date_id ON ar_invoices (status, invoice_date, id);',
      'CREATE INDEX idx_ar_comp_status_date ON ar_invoices (company_code, status, invoice_date);',
      'CREATE INDEX idx_ar_cust_date ON ar_invoices (customer_code, invoice_date);',
      'CREATE INDEX idx_ar_doc_type_status ON ar_invoices (doc_type, status);',
      'CREATE INDEX idx_ar_invoice_no ON ar_invoices (invoice_no);',
      'CREATE INDEX idx_receipts_invoice_no ON receipts (invoice_no, receipt_no);',
      'CREATE INDEX idx_receipts_receipt_no ON receipts (receipt_no);',
      'CREATE INDEX idx_receipts_date ON receipts (date);',
      'CREATE INDEX idx_receipts_comp_cust ON receipts (company_code, customer_code);',
    ];
    for (const idxSql of arInvoiceIndexes) {
      try {
        await sequelize.query(idxSql);
      } catch (e) {}
    }

    // Seed admin user
    const adminEmail = 'jakraphan.t@thongchaiindustries.co.th';
    const adminExists = await User.findOne({ where: { email: adminEmail } });
    if (!adminExists) {
        await User.create({
            email: adminEmail,
            firstname: 'จักรพันธ์',
            lastname: 'ไตรมณี',
            role: 'ADMIN',
            status: 'ACTIVE',
            permissions: ['receipts'] as any
        });
        console.log(`✅ Admin user ${adminEmail} seeded.`);
    }
    
    app.listen(PORT as number, '0.0.0.0', () => {
      console.log(`🚀 Server is running on http://0.0.0.0:${PORT}`);
      
      // Run cleanup immediately, then every 24 hours
      cleanupOldLogs(60);
      cleanupOldOtps(1);
      setInterval(() => {
        cleanupOldLogs(60);
        cleanupOldOtps(1);
      }, 24 * 60 * 60 * 1000); // 24 hours
    });
  } catch (error) {
    console.error('❌ Error syncing database models:', error);
  }
};

startServer();
