import { Router } from 'express';
import { upsertActualPayment } from '../controllers/actualPaymentController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();

router.post('/:receipt_no', requirePermission('payments'), upsertActualPayment);

export default router;
