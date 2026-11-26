"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import Sidebar from "./Sidebar";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { Lock } from "lucide-react";

const getRequiredPermission = (path: string): string | null => {
  if (path.startsWith('/invoices')) return 'invoices';
  if (path.startsWith('/statements')) return 'statements';
  if (path.startsWith('/billing-notes')) return 'billing_notes';
  if (path.startsWith('/ocr')) return 'ocr';

  if (path.startsWith('/receipts')) return 'receipts';
  if (path.startsWith('/upload')) return 'upload';

  if (path.startsWith('/collection')) return 'collection';
  if (path.startsWith('/payments')) return 'payments';
  if (path === '/') return 'cashflow';

  if (path.startsWith('/customers')) return 'customers';
  if (path.startsWith('/companies')) return 'companies';
  if (path.startsWith('/credit-terms')) return 'credit_terms';
  if (path.startsWith('/banks')) return 'banks';

  if (path.startsWith('/settings')) return 'ADMIN_ONLY';

  return null;
};

const LayoutContent = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, token, hasPermission } = useAuth();
  
  // Resizable sidebar state
  const [sidebarWidth, setSidebarWidth] = useState(256);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("finance_sidebar_width");
      if (saved) {
        const num = parseInt(saved, 10);
        if (!isNaN(num) && num >= 190 && num <= 480) {
          setSidebarWidth(num);
        }
      }
    } catch {
      // ignore local storage errors
    }
  }, []);

  // No sidebar for auth pages (login, oauth callback) or print page
  const isAuthPage = pathname === '/login' || pathname?.startsWith('/auth');
  const isPrintPage = pathname?.includes('/print');

  // Automatic redirect if landing on '/' but user does not have cashflow permission
  useEffect(() => {
    if (token && user && pathname === '/' && user.role !== 'ADMIN') {
      if (!hasPermission('cashflow')) {
        if (hasPermission('billing_notes') || hasPermission('billing')) {
          router.replace('/billing-notes');
        } else if (hasPermission('invoices')) {
          router.replace('/invoices');
        } else if (hasPermission('statements')) {
          router.replace('/statements');
        } else if (hasPermission('receipts')) {
          router.replace('/receipts');
        } else if (hasPermission('customers') || hasPermission('companies') || hasPermission('credit_terms') || hasPermission('banks') || hasPermission('master')) {
          if (hasPermission('customers')) router.replace('/customers');
          else if (hasPermission('companies')) router.replace('/companies');
          else if (hasPermission('credit_terms')) router.replace('/credit-terms');
          else router.replace('/banks');
        }
      }
    }
  }, [token, user, pathname, hasPermission, router]);

  if (isAuthPage || isPrintPage) {
    return <main className="min-h-screen">{children}</main>;
  }

  // If not authenticated (while token is loading/checking or redirecting to /login), render loading state instead of pure white null
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500 text-sm flex items-center gap-2">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          กำลังตรวจสอบข้อมูลผู้ใช้งาน...
        </div>
      </div>
    );
  }

  const requiredPerm = getRequiredPermission(pathname);
  const isAllowed = !requiredPerm || (requiredPerm === 'ADMIN_ONLY' ? user?.role === 'ADMIN' : hasPermission(requiredPerm));

  if (!isAllowed) {
    return (
      <>
        <Suspense fallback={<aside style={{ width: `${sidebarWidth}px` }} className="fixed inset-y-0 left-0 bg-white border-r border-gray-200" />}>
          <Sidebar
            width={sidebarWidth}
            onWidthChange={setSidebarWidth}
            isResizing={isResizing}
            setIsResizing={setIsResizing}
          />
        </Suspense>
        <main
          style={{
            marginLeft: `${sidebarWidth}px`,
            width: `calc(100% - ${sidebarWidth}px)`
          }}
          className="min-h-screen flex flex-col items-center justify-center p-8 text-center bg-gray-50/50"
        >
          <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center mb-4 border border-rose-100 shadow-sm">
            <Lock size={30} />
          </div>
          <h2 className="text-xl font-bold text-gray-800">ไม่มีสิทธิ์เข้าถึงหน้านี้</h2>
          <p className="text-gray-500 text-sm mt-1.5 max-w-md">
            บัญชีของคุณไม่ได้รับสิทธิ์เข้าถึงส่วนงานนี้ กรุณาติดต่อผู้ดูแลระบบ (Admin) เพื่อเปิดสิทธิ์การใช้งาน
          </p>
        </main>
      </>
    );
  }

  return (
    <>
      <Suspense fallback={<aside style={{ width: `${sidebarWidth}px` }} className="fixed inset-y-0 left-0 bg-white border-r border-gray-200" />}>
        <Sidebar
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
          isResizing={isResizing}
          setIsResizing={setIsResizing}
        />
      </Suspense>
      <main
        style={{
          marginLeft: `${sidebarWidth}px`,
          width: `calc(100% - ${sidebarWidth}px)`
        }}
        className={`min-h-screen overflow-x-hidden ${isResizing ? 'select-none pointer-events-none' : ''}`}
      >
        {children}
      </main>
    </>
  );
};

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <LayoutContent>{children}</LayoutContent>
    </AuthProvider>
  );
}
