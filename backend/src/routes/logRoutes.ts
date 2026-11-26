import express from 'express';
import { getLogs, createClientLog } from '../controllers/logController';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = express.Router();

router.get('/', authenticateToken, requireAdmin, getLogs);
router.post('/record', authenticateToken, createClientLog);

export default router;
