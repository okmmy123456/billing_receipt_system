import { Router } from 'express';
import { getBanks, createBank, updateBank, deleteBank } from '../controllers/bankController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();

router.get('/', getBanks);
router.post('/', requirePermission('banks'), createBank);
router.put('/:id', requirePermission('banks'), updateBank);
router.delete('/:id', requirePermission('banks'), deleteBank);

export default router;
