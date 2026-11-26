import { Router } from 'express';
import {
  getCreditTerms,
  getCreditTermByCode,
  createCreditTerm,
  updateCreditTerm,
  deleteCreditTerm,
  previewCreditTermCalculation,
} from '../controllers/creditTermController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();

router.get('/', getCreditTerms);
router.post('/preview-calculation', previewCreditTermCalculation);
router.get('/:code', getCreditTermByCode);
router.post('/', requirePermission('credit_terms'), createCreditTerm);
router.put('/:id', requirePermission('credit_terms'), updateCreditTerm);
router.delete('/:id', requirePermission('credit_terms'), deleteCreditTerm);

export default router;
