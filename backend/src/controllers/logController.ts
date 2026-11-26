import { Request, Response } from 'express';
import { AuditLog } from '../models/AuditLog';
import { Op } from 'sequelize';

export const getLogs = async (req: Request, res: Response): Promise<void> => {
    try {
        const { limit = '200', offset = '0', search, action } = req.query;
        const whereClause: any = {};
        
        if (action) {
            whereClause.action = { [Op.like]: `%${action}%` };
        }
        if (search) {
            whereClause[Op.or] = [
                { userEmail: { [Op.like]: `%${search}%` } },
                { details: { [Op.like]: `%${search}%` } },
                { entityId: { [Op.like]: `%${search}%` } },
                { action: { [Op.like]: `%${search}%` } },
            ];
        }

        const logs = await AuditLog.findAndCountAll({
            where: whereClause,
            order: [['createdAt', 'DESC']],
            limit: parseInt(limit as string, 10),
            offset: parseInt(offset as string, 10),
        });

        res.status(200).json({ success: true, data: logs.rows, total: logs.count });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

// API endpoint for recording client events (e.g., Print, Export)
export const createClientLog = async (req: Request, res: Response): Promise<void> => {
    try {
        const authReq = req as any;
        const { action, entityType, entityId, details } = req.body;

        if (!action || !entityType) {
            res.status(400).json({ success: false, error: 'action and entityType are required' });
            return;
        }

        await recordLog(
            authReq.user?.id || null,
            authReq.user?.email || null,
            action,
            entityType,
            entityId || null,
            details || null,
            req.ip
        );

        res.status(201).json({ success: true, message: 'Log recorded successfully' });
    } catch (error: any) {
        console.error('Error creating client log:', error);
        res.status(500).json({ success: false, error: error.message });
    }
};

// Utility function to be used by other controllers to record logs
export const recordLog = async (
    userId: number | null, 
    userEmail: string | null, 
    action: string, 
    entityType: string, 
    entityId: string | null = null, 
    details: string | null = null, 
    ipAddress: string | null = null
) => {
    try {
        await AuditLog.create({
            userId,
            userEmail,
            action,
            entityType,
            entityId,
            details,
            ipAddress
        });
    } catch (error) {
        console.error('Failed to create audit log:', error);
    }
};

export const cleanupOldLogs = async (days: number = 60) => {
    try {
        const thresholdDate = new Date();
        thresholdDate.setDate(thresholdDate.getDate() - days);

        const deletedCount = await AuditLog.destroy({
            where: {
                createdAt: {
                    [Op.lt]: thresholdDate
                }
            }
        });
        
        if (deletedCount > 0) {
            console.log(`🧹 Cleaned up ${deletedCount} old audit logs older than ${days} days.`);
        }
    } catch (error) {
        console.error('Failed to cleanup old logs:', error);
    }
};
