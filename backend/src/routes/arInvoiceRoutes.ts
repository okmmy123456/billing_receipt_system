import { Router } from 'express';
import multer from 'multer';
import { requirePermission } from '../middleware/authMiddleware';
import {
  uploadQadInvoices,
  getArInvoices,
  getArSummary,
  deleteArInvoice,
  updateArInvoice,
  getArInvoiceAuditLogs,
  bulkDeleteArInvoices,
  deleteAllArInvoices,
  createReceiptFromInvoices,
  getStatementData,
  exportStatementExcel,
  markStatementSent,
  previewStatementBatch,
  markStatementSentBatch,
  unmarkStatementSent,
  getStatementBatches,
  getAllInvoiceIds,
  matchLcliInvoices,
  unmatchLcliInvoices,
  getAutoMatchSuggestions,
} from '../controllers/arInvoiceController';

const router = Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 30 * 1024 * 1024, // 30MB limit for large QAD files
  },
});

router.post('/upload', requirePermission('invoices'), upload.single('file'), uploadQadInvoices);
router.post('/create-receipt', requirePermission('receipts'), createReceiptFromInvoices);
router.post('/bulk-delete', requirePermission('invoices'), bulkDeleteArInvoices);
router.post('/delete-all', requirePermission('invoices'), deleteAllArInvoices);

// LC/LI Matching routes
router.post('/match-lc-li', requirePermission('invoices'), matchLcliInvoices);
router.post('/unmatch-lc-li', requirePermission('invoices'), unmatchLcliInvoices);
router.get('/auto-match-suggestions', getAutoMatchSuggestions);

// Selection & Batch Statement routes (must be placed before /:id)
router.get('/all-ids', getAllInvoiceIds);
router.get('/statement-batches', getStatementBatches);
router.get('/statement-data', getStatementData);
router.get('/statement-excel', exportStatementExcel);
router.post('/statement-mark-sent', requirePermission('statements'), markStatementSent);
router.post('/statement-preview-batch', requirePermission('statements'), previewStatementBatch);
router.post('/statement-mark-sent-batch', requirePermission('statements'), markStatementSentBatch);
router.post('/statement-unmark-sent', requirePermission('statements'), unmarkStatementSent);

router.get('/', getArInvoices);
router.get('/summary', getArSummary);
router.get('/:id/logs', getArInvoiceAuditLogs);
router.put('/:id', requirePermission('invoices'), updateArInvoice);
router.delete('/:id', requirePermission('invoices'), deleteArInvoice);

export default router;
