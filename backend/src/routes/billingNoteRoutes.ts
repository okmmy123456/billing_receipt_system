import { Router } from 'express';
import { requirePermission, requireRoles } from '../middleware/authMiddleware';
import {
  getInvoicesForBilling,
  createBillingNote,
  previewBatchBillingNotes,
  createBatchBillingNotesFromInvoices,
  getBillingNotes,
  getBillingNoteById,
  deleteBillingNote,
  updateBillingNote,
  updateConfirmStatus,
  getConfirmedForReceipt,
} from '../controllers/billingNoteController';

const router = Router();

// สิทธิ์ดู/พิมพ์ใบวางบิล เปิดให้ผู้ใช้ที่ได้รับอนุญาต (รวมถึง Role FINANCE แบบ Read-only)
router.get('/invoices-for-billing', getInvoicesForBilling);
router.get('/confirmed-for-receipt', getConfirmedForReceipt);
router.get('/', getBillingNotes);
router.get('/:id', getBillingNoteById);

// สิทธิ์สร้าง / แก้ไข / ยืนยัน / ลบ ใบวางบิล เฉพาะ ADMIN และ AR เท่านั้น
router.post('/preview-batch', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), previewBatchBillingNotes);
router.post('/batch-from-invoices', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), createBatchBillingNotesFromInvoices);
router.post('/', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), createBillingNote);
router.put('/:id', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), updateBillingNote);
router.put('/:id/confirm-status', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), updateConfirmStatus);
router.delete('/:id', requireRoles('ADMIN', 'AR'), requirePermission('billing_notes'), deleteBillingNote);

export default router;
