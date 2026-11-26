import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey_12345';

// สิทธิ์มาตรฐานประจำแต่ละ Role
export const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  AR: [
    'billing',
    'invoices',
    'statements',
    'billing_notes',
    'ocr',
    'master',
    'customers',
    'companies',
    'credit_terms',
    'banks',
  ],
  FINANCE: [
    'receipts_menu',
    'receipts',
    'upload',
    'cashflow_menu',
    'cashflow',
    'collection',
    'payments',
    'master',
    'customers',
    'companies',
    'credit_terms',
    'banks',
  ],
};

const normalizePermissions = (raw: unknown): string[] => {
  let val: any = raw;
  for (let i = 0; i < 3; i++) {
    if (typeof val === 'string') {
      try {
        val = JSON.parse(val || '[]');
      } catch {
        return [];
      }
    } else {
      break;
    }
  }
  return Array.isArray(val) ? val.map((p) => String(p)) : [];
};

export interface AuthRequest extends Request {
  user?: any;
}

// ตรวจสอบ JWT และเช็คสถานะ ACTIVE + Role/Permissions ล่าสุดจากฐานข้อมูลทุกคำขอ (ระงับสิทธิ์ได้ทันที)
export const authenticateToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || (req.query?.token as string);

  if (!token) {
    res.status(401).json({ success: false, code: 'NO_TOKEN', error: 'Access denied. No token provided.' });
    return;
  }

  try {
    const decoded: any = jwt.verify(token, JWT_SECRET);
    const dbUser = decoded?.id
      ? await User.findByPk(decoded.id, {
          attributes: ['id', 'email', 'firstname', 'lastname', 'phone', 'role', 'status', 'permissions'],
        })
      : null;

    if (!dbUser) {
      res.status(401).json({ success: false, code: 'USER_NOT_FOUND', error: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ' });
      return;
    }

    if (dbUser.status !== 'ACTIVE') {
      res.status(401).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        error: 'บัญชีผู้ใช้งานถูกระงับหรือยังรอผู้ดูแลระบบอนุมัติ',
      });
      return;
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      firstname: dbUser.firstname,
      lastname: dbUser.lastname,
      phone: dbUser.phone || '',
      role: dbUser.role,
      status: dbUser.status,
      permissions: normalizePermissions(dbUser.permissions),
    };
    next();
  } catch (error) {
    res.status(401).json({ success: false, code: 'INVALID_TOKEN', error: 'Invalid or expired token.' });
  }
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403).json({ success: false, code: 'FORBIDDEN_ADMIN', error: 'Access denied. Admin only.' });
    return;
  }
  next();
};

// ตรวจสอบ Role ที่อนุญาตให้แก้ไข/สร้าง/ลบข้อมูล (ADMIN ผ่านได้เสมอ)
export const requireRoles = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: 'Access denied.' });
      return;
    }

    if (req.user.role === 'ADMIN' || allowedRoles.includes(req.user.role)) {
      next();
      return;
    }

    res.status(403).json({
      success: false,
      code: 'FORBIDDEN_ROLE',
      error: 'สิทธิ์ของคุณเป็นแบบดูอย่างเดียว (Read-only) ไม่สามารถสร้าง แก้ไข หรือลบข้อมูลในส่วนนี้ได้',
    });
  };
};

export const requirePermission = (permission: string) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: 'Access denied.' });
      return;
    }

    if (req.user.role === 'ADMIN') {
      next();
      return;
    }

    // รวมสิทธิ์ประจำ Role (AR / FINANCE) กับสิทธิ์เพิ่มเติมที่กำหนดให้รายบุคคล
    const rolePerms = ROLE_DEFAULT_PERMISSIONS[req.user.role] || [];
    const customPerms = normalizePermissions(req.user.permissions);
    const userPermissions = Array.from(new Set([...rolePerms, ...customPerms]));

    // Direct permission match
    if (userPermissions.includes(permission)) {
      next();
      return;
    }

    // Category hierarchies
    const billingSubs = ['invoices', 'statements', 'billing_notes', 'ocr'];
    if ((permission === 'billing' || billingSubs.includes(permission)) && userPermissions.includes('billing')) {
      next();
      return;
    }
    if (permission === 'statements' && userPermissions.includes('invoices')) {
      next();
      return;
    }

    const receiptSubs = ['receipts', 'upload'];
    if (
      (permission === 'receipts' || permission === 'receipts_menu' || receiptSubs.includes(permission)) &&
      (userPermissions.includes('receipts_menu') || userPermissions.includes('receipts'))
    ) {
      next();
      return;
    }

    const cashflowSubs = ['cashflow', 'collection', 'payments'];
    if (
      (permission === 'cashflow' || permission === 'cashflow_menu' || cashflowSubs.includes(permission)) &&
      (userPermissions.includes('cashflow_menu') || userPermissions.includes('cashflow'))
    ) {
      next();
      return;
    }

    const masterSubs = ['customers', 'companies', 'credit_terms', 'banks'];
    if ((permission === 'master' || masterSubs.includes(permission)) && userPermissions.includes('master')) {
      next();
      return;
    }

    res.status(403).json({
      success: false,
      code: 'FORBIDDEN_PERMISSION',
      error: `คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้ (${permission})`,
    });
  };
};
