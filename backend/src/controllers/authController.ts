import { Request, Response } from 'express';
import nodemailer from 'nodemailer';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import { User } from '../models/User';
import { Otp } from '../models/Otp';
import { recordLog } from './logController';
import { AuthRequest } from '../middleware/authMiddleware';

const transporter = nodemailer.createTransport({
    host: 'mail.thairadiator.co.th',
    port: 465,
    secure: true, // true for 465, false for other ports
    auth: {
        user: 'itss@thongchai.th.com',
        pass:'ew6tf5',
    },
    tls: {
        rejectUnauthorized: false
    }
});

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey_12345';

// Function to generate 6-digit OTP
const generateOtp = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

const normalizePermissionsArray = (raw: any): string[] => {
    let val: any = raw;
    for (let i = 0; i < 3; i++) {
        if (typeof val === 'string') {
            try {
                val = JSON.parse(val || '[]');
            } catch {
                return String(val)
                    .split(',')
                    .map((s: string) => s.trim())
                    .filter(Boolean);
            }
        } else {
            break;
        }
    }
    return Array.isArray(val) ? val.map((item) => String(item)) : [];
};

export const requestOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ success: false, error: 'กรุณาระบุอีเมล' });
            return;
        }

        // Check if user exists
        const user = await User.findOne({ where: { email } });
        if (!user) {
            await recordLog(null, email, 'FAILED_REQUEST_OTP', 'Auth', null, `พยายามขอ OTP ด้วยอีเมลที่ไม่มีในระบบ: ${email}`, req.ip);
            res.status(404).json({ success: false, error: 'ไม่พบอีเมลนี้ในระบบ' });
            return;
        }

        if (user.status === 'INACTIVE') {
            await recordLog(user.id, user.email, 'FAILED_LOGIN_INACTIVE', 'Auth', String(user.id), `พยายามขอ OTP แต่บัญชีถูกระงับการใช้งาน: ${email}`, req.ip);
            res.status(403).json({ success: false, error: 'ผู้ใช้งานนี้ถูกระงับการใช้งาน' });
            return;
        }

        const otpCode = generateOtp();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        await Otp.create({
            email,
            otp_code: otpCode,
            expires_at: expiresAt,
            is_used: false
        });

        // Send email
        await transporter.sendMail({
            from: '"Billing&Receipt_System" <itss@thongchai.th.com>',
            to: email,
            subject: 'รหัส OTP สำหรับเข้าสู่ระบบ Billing&Receipt_System',
            html: `<p>รหัส OTP ของคุณคือ: <strong>${otpCode}</strong></p><p>รหัสจะหมดอายุใน 5 นาที</p>`
        });

        res.status(200).json({ success: true, message: 'ส่งรหัส OTP ไปยังอีเมลเรียบร้อยแล้ว' });
    } catch (error: any) {
        console.error('Request OTP Error:', error);
        res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการส่ง OTP' });
    }
};

export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, otp } = req.body;
        
        if (!email || !otp) {
            res.status(400).json({ success: false, error: 'กรุณาระบุอีเมลและรหัส OTP' });
            return;
        }

        const user = await User.findOne({ where: { email } });
        if (!user || user.status === 'INACTIVE') {
            await recordLog(
                user ? user.id : null, 
                email, 
                'FAILED_LOGIN', 
                'Auth', 
                user ? String(user.id) : null, 
                `ยืนยัน OTP ไม่สำเร็จ: ผู้ใช้ไม่มีในระบบหรือถูกระงับ (${email})`, 
                req.ip
            );
            res.status(403).json({ success: false, error: 'ผู้ใช้งานไม่ถูกต้องหรือถูกระงับ' });
            return;
        }

        const validOtp = await Otp.findOne({
            where: {
                email,
                otp_code: otp,
                is_used: false
            },
            order: [['createdAt', 'DESC']]
        });

        if (!validOtp) {
            await recordLog(
                user.id, 
                user.email, 
                'FAILED_LOGIN_INVALID_OTP', 
                'Auth', 
                String(user.id), 
                `กรอกรหัส OTP ไม่ถูกต้องสำหรับอีเมล: ${email}`, 
                req.ip
            );
            res.status(400).json({ success: false, error: 'รหัส OTP ไม่ถูกต้อง' });
            return;
        }

        if (new Date() > validOtp.expires_at) {
            await recordLog(
                user.id, 
                user.email, 
                'FAILED_LOGIN_EXPIRED_OTP', 
                'Auth', 
                String(user.id), 
                `รหัส OTP หมดอายุสำหรับอีเมล: ${email}`, 
                req.ip
            );
            res.status(400).json({ success: false, error: 'รหัส OTP หมดอายุแล้ว' });
            return;
        }

        // Mark as used
        validOtp.is_used = true;
        await validOtp.save();

        // Generate JWT with full user profile including firstname, lastname, and phone
        const token = jwt.sign(
            { 
                id: user.id, 
                email: user.email, 
                firstname: user.firstname || '', 
                lastname: user.lastname || '', 
                phone: user.phone || '',
                role: user.role, 
                permissions: user.permissions 
            },
            JWT_SECRET,
            { expiresIn: '12h' }
        );

        await recordLog(user.id, user.email, 'LOGIN', 'User', String(user.id), 'User logged in successfully', req.ip);

        res.status(200).json({
            success: true,
            token,
            user: {
                id: user.id,
                email: user.email,
                firstname: user.firstname || '',
                lastname: user.lastname || '',
                phone: user.phone || '',
                role: user.role,
                permissions: normalizePermissionsArray(user.permissions)
            }
        });
    } catch (error: any) {
        console.error('Verify OTP Error:', error);
        res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการยืนยัน OTP' });
    }
};

// --- TciConnect OAuth 2.0 SSO ---
export const getTciConnectConfig = async (req: Request, res: Response): Promise<void> => {
    try {
        const authorizeUrl = process.env.TCICONNECT_AUTHORIZE_URL || 'http://172.10.3.106:5009/api/oauth/authorize';
        const clientId = process.env.TCICONNECT_CLIENT_ID || 'app_finance_01';
        const redirectUri = process.env.TCICONNECT_REDIRECT_URI || 'http://172.10.3.106:5016/auth/callback';

        res.status(200).json({
            success: true,
            authorize_url: authorizeUrl,
            client_id: clientId,
            redirect_uri: redirectUri
        });
    } catch (error: any) {
        res.status(500).json({ success: false, error: 'Cannot get TciConnect config' });
    }
};

export const tciconnectCallback = async (req: Request, res: Response): Promise<void> => {
    try {
        const { code, redirect_uri } = req.body;

        if (!code) {
            res.status(400).json({ success: false, error: 'กรุณาระบุ authorization code จาก TciConnect' });
            return;
        }

        const tokenUrl = process.env.TCICONNECT_TOKEN_URL || 'http://172.10.3.106:5009/api/oauth/token';
        const clientId = process.env.TCICONNECT_CLIENT_ID || 'app_finance_01';
        const clientSecret = process.env.TCICONNECT_CLIENT_SECRET || 'secret_finance_key_5006';
        const redirectUri = redirect_uri || process.env.TCICONNECT_REDIRECT_URI || 'http://172.10.3.106:5016/auth/callback';

        console.log(`[TciConnect SSO] Exchanging code: ${code.slice(0, 10)}... with redirect_uri: ${redirectUri}`);

        // Exchange code for user data at TciConnect
        let tokenResponse;
        try {
            tokenResponse = await axios.post(tokenUrl, {
                grant_type: 'authorization_code',
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri
            });
        } catch (tokenErr: any) {
            console.error('TciConnect token exchange error:', tokenErr.response?.data || tokenErr.message);
            res.status(400).json({
                success: false,
                error: tokenErr.response?.data?.error_description || tokenErr.response?.data?.message || 'การแลกเปลี่ยนสิทธิ์กับ TciConnect ล้มเหลว'
            });
            return;
        }

        const tcData = tokenResponse.data || {};
        const tcUser = tcData.user || {};
        const tciConnectId = String(tcUser.id || tcData.sub || '').trim();
        const email = String(tcUser.email || '').trim().toLowerCase();

        if (!tciConnectId && !email) {
            res.status(400).json({ success: false, error: 'ไม่พบข้อมูลระบุตัวตนผู้ใช้จาก TciConnect' });
            return;
        }

        const firstName = tcUser.firstName || tcUser.name?.split(' ')[0] || '';
        const lastName = tcUser.lastName || tcUser.name?.split(' ').slice(1).join(' ') || '';
        const phone = tcUser.mobile_phone || tcUser.phone || tcUser.desk_phone || '';

        // 1. Check if user exists by tciconnect_id
        let user = tciConnectId ? await User.findOne({ where: { tciconnect_id: tciConnectId } }) : null;

        if (!user && email) {
            // 2. If not found by tciconnect_id, check if email matches existing user
            user = await User.findOne({ where: { email } });
            if (user) {
                // Link account
                user.tciconnect_id = tciConnectId;
                if (!user.firstname && firstName) user.firstname = firstName;
                if (!user.lastname && lastName) user.lastname = lastName;
                if (!user.phone && phone) user.phone = phone;
                await user.save();
                await recordLog(user.id, user.email, 'UPDATE', 'User', String(user.id), `ผูกบัญชี TciConnect SSO (tciconnect_id: ${tciConnectId})`, req.ip);
            }
        }

        if (!user) {
            // 3. ผู้ใช้ใหม่จาก TciConnect SSO ต้องรอ Admin อนุมัติและกำหนดสิทธิ์ก่อนเข้าใช้งาน
            user = await User.create({
                email,
                tciconnect_id: tciConnectId,
                firstname: firstName || 'User',
                lastname: lastName || '',
                phone: phone || '',
                role: 'USER',
                status: 'INACTIVE',
                permissions: [] as any
            });
            await recordLog(
                user.id,
                user.email,
                'CREATE',
                'User',
                String(user.id),
                `ลงทะเบียนผู้ใช้ใหม่จาก TciConnect SSO (สถานะรออนุมัติโดย Admin, tciconnect_id: ${tciConnectId})`,
                req.ip
            );
            res.status(403).json({
                success: false,
                code: 'PENDING_APPROVAL',
                error: 'ลงทะเบียนบัญชีเรียบร้อยแล้ว กรุณารอผู้ดูแลระบบ (Admin) อนุมัติและกำหนดสิทธิ์ก่อนเข้าใช้งาน'
            });
            return;
        }

        if (user.status === 'INACTIVE') {
            await recordLog(user.id, user.email, 'FAILED_LOGIN_INACTIVE', 'Auth', String(user.id), `พยายามล็อกอินผ่าน TciConnect แต่บัญชีถูกระงับหรือรออนุมัติ: ${email}`, req.ip);
            res.status(403).json({
                success: false,
                code: 'ACCOUNT_INACTIVE',
                error: 'บัญชีผู้ใช้งานนี้ยังรอการอนุมัติหรือถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ (Admin)'
            });
            return;
        }

        // Generate JWT
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                firstname: user.firstname || '',
                lastname: user.lastname || '',
                phone: user.phone || '',
                role: user.role,
                permissions: user.permissions
            },
            JWT_SECRET,
            { expiresIn: '12h' }
        );

        await recordLog(user.id, user.email, 'LOGIN', 'User', String(user.id), 'เข้าสู่ระบบสำเร็จผ่าน TciConnect OAuth 2.0 SSO', req.ip);

        res.status(200).json({
            success: true,
            token,
            user: {
                id: user.id,
                email: user.email,
                firstname: user.firstname || '',
                lastname: user.lastname || '',
                phone: user.phone || '',
                role: user.role,
                permissions: normalizePermissionsArray(user.permissions),
                tciconnect_id: user.tciconnect_id
            }
        });
    } catch (error: any) {
        console.error('TciConnect callback error:', error);
        res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับ TciConnect' });
    }
};

// --- User Management (Admin only) ---
export const getUsers = async (req: Request, res: Response): Promise<void> => {
    try {
        const users = await User.findAll({
            order: [['id', 'ASC']]
        });
        const normalized = users.map(u => {
            const plain = u.toJSON() as any;
            plain.permissions = normalizePermissionsArray(plain.permissions);
            return plain;
        });
        res.status(200).json({ success: true, data: normalized });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error fetching users' });
    }
};

export const createUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, firstname, lastname, phone, role, status, permissions } = req.body;
        const newUser = await User.create({
            email,
            firstname: firstname || '',
            lastname: lastname || '',
            phone: phone || '',
            role: role || 'USER',
            status: status || 'ACTIVE',
            permissions: normalizePermissionsArray(permissions)
        });

        const authReq = req as AuthRequest;
        await recordLog(authReq.user?.id || null, authReq.user?.email || null, 'CREATE_USER', 'User', String(newUser.id), `Created user ${email}`, req.ip);

        res.status(201).json({ success: true, data: newUser });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const updateUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const id = req.params.id as string;
        const { firstname, lastname, phone, role, status, permissions } = req.body;
        
        const user = await User.findByPk(id);
        if (!user) {
            res.status(404).json({ success: false, error: 'ไม่พบผู้ใช้' });
            return;
        }

        if (firstname !== undefined) user.firstname = firstname;
        if (lastname !== undefined) user.lastname = lastname;
        if (phone !== undefined) user.phone = phone;
        if (role) user.role = role;
        if (status) user.status = status;
        if (permissions !== undefined) user.permissions = normalizePermissionsArray(permissions);

        await user.save();
        
        const authReq = req as AuthRequest;
        await recordLog(authReq.user?.id || null, authReq.user?.email || null, 'UPDATE_USER', 'User', String(user.id), `Updated user ${user.email}`, req.ip);

        res.status(200).json({ success: true, data: user });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

// --- Self Profile Management (Any authenticated user) ---
export const getProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        const authReq = req as AuthRequest;
        if (!authReq.user?.id) {
            res.status(401).json({ success: false, error: 'Unauthorized' });
            return;
        }
        const user = await User.findByPk(authReq.user.id);
        if (!user) {
            res.status(404).json({ success: false, error: 'ไม่พบข้อมูลผู้ใช้' });
            return;
        }
        res.status(200).json({
            success: true,
            data: {
                id: user.id,
                email: user.email,
                firstname: user.firstname || '',
                lastname: user.lastname || '',
                phone: user.phone || '',
                role: user.role,
                status: user.status,
                permissions: normalizePermissionsArray(user.permissions)
            }
        });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const updateProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        const authReq = req as AuthRequest;
        if (!authReq.user?.id) {
            res.status(401).json({ success: false, error: 'Unauthorized' });
            return;
        }
        const user = await User.findByPk(authReq.user.id);
        if (!user) {
            res.status(404).json({ success: false, error: 'ไม่พบข้อมูลผู้ใช้' });
            return;
        }

        const { firstname, lastname, phone } = req.body;
        if (firstname !== undefined) user.firstname = String(firstname).trim();
        if (lastname !== undefined) user.lastname = String(lastname).trim();
        if (phone !== undefined) user.phone = String(phone).trim();

        await user.save();

        await recordLog(
            user.id, 
            user.email, 
            'UPDATE_PROFILE', 
            'User', 
            String(user.id), 
            `User updated personal profile (name: ${user.firstname} ${user.lastname}, phone: ${user.phone})`, 
            req.ip
        );

        // Generate refreshed JWT with updated user info
        const newToken = jwt.sign(
            { 
                id: user.id, 
                email: user.email, 
                firstname: user.firstname || '', 
                lastname: user.lastname || '', 
                phone: user.phone || '',
                role: user.role, 
                permissions: user.permissions 
            },
            JWT_SECRET,
            { expiresIn: '12h' }
        );

        res.status(200).json({
            success: true,
            message: 'บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว',
            token: newToken,
            data: {
                id: user.id,
                email: user.email,
                firstname: user.firstname || '',
                lastname: user.lastname || '',
                phone: user.phone || '',
                role: user.role,
                status: user.status,
                permissions: normalizePermissionsArray(user.permissions)
            }
        });
    } catch (error: any) {
        console.error('Update Profile Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
};

import { Op } from 'sequelize';

export const cleanupOldOtps = async (days: number = 1) => {
    try {
        const thresholdDate = new Date();
        thresholdDate.setDate(thresholdDate.getDate() - days);

        const deletedCount = await Otp.destroy({
            where: {
                createdAt: {
                    [Op.lt]: thresholdDate
                }
            }
        });
        
        if (deletedCount > 0) {
            console.log(`🧹 Cleaned up ${deletedCount} expired OTP records older than ${days} days.`);
        }
    } catch (error) {
        console.error('Failed to cleanup old OTPs:', error);
    }
};
