import { Router } from 'express';
import {
  getTaxRates,
  createTaxRate,
  updateTaxRate,
  deleteTaxRate,
} from '../controllers/taxRateController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();

router.get('/', getTaxRates);
router.post('/', requirePermission('payments'), createTaxRate);
router.put('/:id', requirePermission('payments'), updateTaxRate);
router.delete('/:id', requirePermission('payments'), deleteTaxRate);

export default router;
