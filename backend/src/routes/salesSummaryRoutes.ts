import { Router } from 'express';
import {
  getSalesSummary,
  exportSalesSummaryExcel,
} from '../controllers/salesSummaryController';

const router = Router();

router.get('/', getSalesSummary);
router.get('/export', exportSalesSummaryExcel);

export default router;
