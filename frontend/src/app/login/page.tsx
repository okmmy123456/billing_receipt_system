"use client";

import { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { ShieldCheck, Mail, ArrowRight, KeyRound, Loader2, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://172.10.3.106:5006';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState(1); // 1: Email, 2: OTP
  const [loading, setLoading] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [error, setError] = useState('');

  const router = useRouter();
  const { login } = useAuth();

  // If redirect lands on /login?code=..., exchange code or forward to /auth/callback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const ssoError = params.get('error') || params.get('error_description');

    if (ssoError) {
      setError(`TciConnect: ${ssoError}`);
      return;
    }

    if (code) {
      setSsoLoading(true);
      const redirectUri = window.location.origin + '/login';
      axios.post(`${API_URL}/api/auth/tciconnect/callback`, {
        code,
        redirect_uri: redirectUri
      })
      .then((res) => {
        if (res.data.success && res.data.token) {
          login(res.data.token, res.data.user);
        } else {
          setError(res.data.error || 'การยืนยันตัวตนผ่าน TciConnect ล้มเหลว');
          setSsoLoading(false);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'เกิดข้อผิดพลาดในการแลกเปลี่ยนสิทธิ์กับ TciConnect');
        setSsoLoading(false);
      });
    }
  }, [login]);

  const handleTciConnectLogin = () => {
    setSsoLoading(true);
    const authorizeBase = process.env.NEXT_PUBLIC_TCICONNECT_AUTHORIZE_URL || 'http://172.10.3.106:5009/api/oauth/authorize';
    const clientId = process.env.NEXT_PUBLIC_TCICONNECT_CLIENT_ID || 'app_finance_01';
    const callbackUrl = window.location.origin + '/auth/callback';
    const authUrl = `${authorizeBase}?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(callbackUrl)}&response_type=code`;
    window.location.href = authUrl;
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await axios.post(`${API_URL}/api/auth/request-otp`, { email });
      setStep(2);
    } catch (err: any) {
      setError(err.response?.data?.error || 'เกิดข้อผิดพลาดในการส่ง OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await axios.post(`${API_URL}/api/auth/verify-otp`, { email, otp });
      if (res.data.success) {
        login(res.data.token, res.data.user);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'รหัส OTP ไม่ถูกต้อง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 bg-white p-8 sm:p-10 rounded-2xl shadow-xl border border-slate-100">
        
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto w-12 h-12 bg-blue-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-blue-500/20 mb-3">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            ระบบวางบิลและใบเสร็จรับเงิน
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Billing&amp;Receipt_System
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm text-center">
            {error}
          </div>
        )}

        {/* TciConnect OAuth 2.0 SSO Button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleTciConnectLogin}
            disabled={ssoLoading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl text-white font-medium bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:via-indigo-700 hover:to-blue-800 shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/30 active:scale-[0.99] transition-all duration-150 cursor-pointer disabled:opacity-60"
          >
            {ssoLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>กำลังเชื่อมต่อ TciConnect...</span>
              </>
            ) : (
              <>
                <div className="bg-white/20 p-1 rounded-lg">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <span className="text-base font-semibold">เข้าสู่ระบบด้วย TciConnect</span>
              </>
            )}
          </button>
          <p className="text-center text-xs text-slate-400 mt-2 flex items-center justify-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
            เข้าสู่ระบบด้วยบัญชีองค์กร TciConnect SSO
          </p>
        </div>

        {/* Divider */}
        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-slate-400 font-medium">หรือเข้าสู่ระบบด้วยอีเมล</span>
          </div>
        </div>

        {/* Traditional Email / OTP Form */}
        {step === 1 ? (
          <form className="space-y-4" onSubmit={handleRequestOtp}>
            <div>
              <label htmlFor="email-address" className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                อีเมลบริษัท / องค์กร
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="email-address"
                  name="email"
                  type="email"
                  required
                  className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  placeholder="your.name@thongchaiindustries.co.th"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || ssoLoading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังส่ง...</span>
                </>
              ) : (
                <>
                  <span>ขอรหัส OTP เข้าสู่ระบบ</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={handleVerifyOtp}>
            <div>
              <label htmlFor="otp" className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                รหัส OTP 6 หลัก (ส่งไปที่ {email})
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  id="otp"
                  name="otp"
                  type="text"
                  required
                  maxLength={6}
                  className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-center text-xl tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={loading || otp.length !== 6 || ssoLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังตรวจสอบ...</span>
                  </>
                ) : (
                  <span>เข้าสู่ระบบ</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs text-slate-500 hover:text-slate-800 text-center py-1 transition-colors"
              >
                ← กลับไปแก้ไขอีเมล
              </button>
            </div>
          </form>
        )}

        {/* Footer Registration Link */}
        <div className="mt-4 pt-4 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-500 mb-2">ยังไม่มีบัญชีผู้ใช้งานใช่หรือไม่?</p>
          <a
            href="http://172.10.3.104:3188/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center py-2 px-4 border border-blue-200 text-xs font-semibold rounded-lg text-blue-600 bg-blue-50/50 hover:bg-blue-100/50 transition-colors"
          >
            ขอเปิดสิทธิ์การใช้งานระบบ
          </a>
        </div>
      </div>
    </div>
  );
}
