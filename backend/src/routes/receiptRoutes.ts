import { Router } from 'express';
import multer from 'multer';
import { requirePermission } from '../middleware/authMiddleware';
import { uploadExcel, getReceipts, deleteReceipt, exportReceipt, getReceiptByNo, createReceipt, updateReceipt, toggleReceiptClosed, uploadCollectionPlan, updateReceiptExpectedDate, batchUpdateExpectedDate, issueReceiptFromBillingNote } from '../controllers/receiptController';

const router = Router();

// Configure multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// Routes
router.post('/upload', requirePermission('upload'), upload.single('file'), uploadExcel);
router.post('/collection-upload', requirePermission('collection'), upload.single('file'), uploadCollectionPlan);
router.post('/batch-expected-date', requirePermission('collection'), batchUpdateExpectedDate);
router.post('/from-billing-note/:id', requirePermission('receipts'), issueReceiptFromBillingNote);
router.get('/', getReceipts);
router.post('/', requirePermission('receipts'), createReceipt);
router.get('/:receipt_no', getReceiptByNo);
router.put('/:receipt_no', requirePermission('receipts'), updateReceipt);
router.patch('/:receipt_no/toggle-close', requirePermission('receipts'), toggleReceiptClosed);
router.patch('/:receipt_no/expected-date', requirePermission('collection'), updateReceiptExpectedDate);
router.get('/:receipt_no/export', exportReceipt);
router.delete('/:id', requirePermission('receipts'), deleteReceipt);

export default router;
