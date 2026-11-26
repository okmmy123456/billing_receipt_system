"use client";

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://172.10.3.106:5006';

export default function AuthCallbackPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [status, setStatus] = useState<'loading' | 'error' | 'success'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const exchangedRef = useRef(false);

  useEffect(() => {
    // Prevent double execution in React StrictMode
    if (exchangedRef.current) return;
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const error = params.get('error');
    const errorDescription = params.get('error_description');

    if (error) {
      setStatus('error');
      setErrorMessage(errorDescription || error || 'การเข้าสู่ระบบผ่าน TciConnect ถูกยกเลิกหรือไม่สำเร็จ');
      return;
    }

    if (!code) {
      setStatus('error');
      setErrorMessage('ไม่พบ Authorization Code จาก TciConnect');
      return;
    }

    exchangedRef.current = true;

    const exchangeCode = async () => {
      try {
        const redirectUri = window.location.origin + '/auth/callback';
        const response = await axios.post(`${API_URL}/api/auth/tciconnect/callback`, {
          code,
          redirect_uri: redirectUri
        });

        if (response.data.success && response.data.token) {
          setStatus('success');
          login(response.data.token, response.data.user);
          window.location.href = '/';
        } else {
          setStatus('error');
          setErrorMessage(response.data.error || 'การยืนยันตัวตนล้มเหลว');
        }
      } catch (err: any) {
        setStatus('error');
        const msg = err.response?.data?.error || err.response?.data?.message || err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับระบบ TciConnect';
        setErrorMessage(msg);
      }
    };

    exchangeCode();
  }, [login, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-lg border border-gray-100 text-center">
        {status === 'loading' && (
          <div className="py-6 flex flex-col items-center">
            <div className="relative mb-4">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <ShieldCheck className="w-9 h-9" />
              </div>
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin absolute -top-1 -right-1" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              กำลังยืนยันตัวตนผ่าน TciConnect
            </h3>
            <p className="text-sm text-gray-500">
              กรุณารอสักครู่ ระบบกำลังแลกเปลี่ยนข้อมูลและนำท่านเข้าสู่ระบบ...
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="py-6 flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-green-50 border border-green-200 flex items-center justify-center text-green-600 mb-4">
              <ShieldCheck className="w-9 h-9" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              เข้าสู่ระบบสำเร็จ!
            </h3>
            <p className="text-sm text-gray-500">
              กำลังนำท่านไปยังหน้าหลัก...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="py-6 flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mb-4">
              <AlertCircle className="w-9 h-9" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              เข้าสู่ระบบไม่สำเร็จ
            </h3>
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg border border-red-100 mb-6 text-center w-full">
              {errorMessage}
            </div>
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
            >
              กลับสู่หน้าเข้าสู่ระบบ
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
