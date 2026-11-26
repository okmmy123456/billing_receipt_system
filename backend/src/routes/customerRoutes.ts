import { Router } from 'express';
import multer from 'multer';
import { getCustomers, createCustomer, updateCustomer, deleteCustomer, uploadCustomers } from '../controllers/customerController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Routes
router.get('/', getCustomers);
router.post('/', requirePermission('customers'), createCustomer);
router.put('/:id', requirePermission('customers'), updateCustomer);
router.delete('/:id', requirePermission('customers'), deleteCustomer);
router.post('/upload', requirePermission('customers'), upload.single('file'), uploadCustomers);

export default router;
