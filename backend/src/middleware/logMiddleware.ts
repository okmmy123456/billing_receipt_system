import { Response, NextFunction } from 'express';
import { AuthRequest } from './authMiddleware';
import { recordLog } from '../controllers/logController';

export const logActivity = (req: AuthRequest, res: Response, next: NextFunction) => {
    // Only log non-GET requests (mutations)
    if (req.method === 'GET') {
        return next();
    }

    // Intercept res.json or res.send to log after the request completes successfully
    const originalJson = res.json;
    res.json = function (body: any) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
            const user = req.user;
            let action = 'ACTION';
            if (req.method === 'POST') action = 'CREATE';
            if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE';
            if (req.method === 'DELETE') action = 'DELETE';

            // Identify entity from URL
            const urlParts = req.baseUrl.split('/');
            const entityType = urlParts[urlParts.length - 1].toUpperCase();

            // Additional logic for specific routes (like /upload)
            if (req.path.includes('/upload')) {
                action = 'UPLOAD';
            }
            if (req.path.includes('/collection-upload')) {
                action = 'UPLOAD_COLLECTION';
            }
            
            // Try to extract entity ID from params or response body
            let entityId: string | null = (req.params?.id || req.params?.receipt_no || null) as string | null;
            if (!entityId && body?.data?.id) {
                entityId = String(body.data.id);
            }

            const details = `${action} performed on ${entityType} ${entityId ? `(ID: ${entityId})` : ''}`;

            recordLog(
                user?.id || null, 
                user?.email || null, 
                `${action}_${entityType}`, 
                entityType, 
                entityId, 
                details, 
                req.ip
            ).catch(console.error);
        }
        return originalJson.call(this, body);
    };

    next();
};
