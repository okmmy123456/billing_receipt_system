import express from 'express';
import multer from 'multer';
import { processBillingDocument, processBillingBatchDocuments, getOcrStats, getOcrModels } from '../controllers/ocrController';
import { requirePermission } from '../middleware/authMiddleware';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get('/stats', getOcrStats);
router.get('/models', getOcrModels);
router.post('/billing', requirePermission('ocr'), upload.single('file'), processBillingDocument);
router.post('/billing-batch', requirePermission('ocr'), upload.array('files', 10), processBillingBatchDocuments);

export default router;
