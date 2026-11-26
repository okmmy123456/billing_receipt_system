import express from 'express';
import {
  getEnvelopeAddresses,
  createEnvelopeAddress,
  updateEnvelopeAddress,
  deleteEnvelopeAddress,
  syncCustomerEnvelopes
} from '../controllers/envelopeController';
import { requirePermission } from '../middleware/authMiddleware';

const router = express.Router();

router.get('/', getEnvelopeAddresses);
router.post('/', requirePermission('customers'), createEnvelopeAddress);
router.put('/sync/:customer_code', requirePermission('customers'), syncCustomerEnvelopes);
router.put('/:id', requirePermission('customers'), updateEnvelopeAddress);
router.delete('/:id', requirePermission('customers'), deleteEnvelopeAddress);

export default router;
