import express from 'express';
import { 
    requestOtp, 
    verifyOtp, 
    getTciConnectConfig, 
    tciconnectCallback, 
    getUsers, 
    createUser, 
    updateUser, 
    getProfile, 
    updateProfile 
} from '../controllers/authController';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = express.Router();

// Public auth routes
router.post('/request-otp', requestOtp);
router.post('/verify-otp', verifyOtp);
router.get('/tciconnect/config', getTciConnectConfig);
router.post('/tciconnect/callback', tciconnectCallback);

// User profile routes (Self profile)
router.get('/profile', authenticateToken, getProfile);
router.put('/profile', authenticateToken, updateProfile);

// Admin user management routes
router.get('/users', authenticateToken, requireAdmin, getUsers);
router.post('/users', authenticateToken, requireAdmin, createUser);
router.put('/users/:id', authenticateToken, requireAdmin, updateUser);

export default router;
