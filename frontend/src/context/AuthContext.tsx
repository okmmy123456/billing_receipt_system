"use client";
import { createContext, useContext, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import axios from 'axios';

interface User {
  id: number;
  email: string;
  firstname?: string;
  lastname?: string;
  phone?: string;
  role: string;
  permissions: string[];
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  updateUserProfile: (updatedUser: Partial<User>, newToken?: string) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  hasPermission: () => false,
  updateUserProfile: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('token');
      const savedUser = localStorage.getItem('user');
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        
        // Setup axios default authorization header
        axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
      }
    } catch (e) {
      console.warn('Failed to read from localStorage:', e);
    }
    
    // Add interceptor for future requests
    const interceptor = axios.interceptors.request.use(config => {
      try {
        const token = localStorage.getItem('token');
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // ignore
      }
      return config;
    });

    // Add response interceptor to handle 401 (expired/invalid/inactive token)
    const responseInterceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error.response?.status;
        const code = error.response?.data?.code;
        // หลุดไปหน้า login เฉพาะกรณี 401 (token หมดอายุ/บัญชีถูกระงับ) ไม่ใช่ 403 จากไม่มีสิทธิ์บางเมนู
        if (status === 401 || (status === 403 && code !== 'FORBIDDEN_PERMISSION' && code !== 'FORBIDDEN_ADMIN' && code !== 'PENDING_APPROVAL' && code !== 'ACCOUNT_INACTIVE')) {
          setToken(null);
          setUser(null);
          try {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
          } catch {
            // ignore
          }
          delete axios.defaults.headers.common['Authorization'];
          router.push('/login');
        }
        return Promise.reject(error);
      }
    );

    setIsMounted(true);

    return () => {
      axios.interceptors.request.eject(interceptor);
      axios.interceptors.response.eject(responseInterceptor);
    };
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    
    const isPrintPage = pathname?.includes('/print');
    const isAuthPage = pathname === '/login' || pathname?.startsWith('/auth');
    
    if (!token && !isAuthPage && !isPrintPage) {
      router.push('/login');
    }
  }, [token, pathname, isMounted, router]);

  const login = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    try {
      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(newUser));
    } catch (e) {
      console.warn('Failed to save to localStorage:', e);
    }
    axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    router.push('/');
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      // ignore
    }
    delete axios.defaults.headers.common['Authorization'];
    router.push('/login');
  };

  const updateUserProfile = (updatedUser: Partial<User>, newToken?: string) => {
    setUser(prev => {
      if (!prev) return null;
      const merged = { ...prev, ...updatedUser };
      try {
        localStorage.setItem('user', JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
    if (newToken) {
      setToken(newToken);
      try {
        localStorage.setItem('token', newToken);
      } catch {
        // ignore
      }
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    }
  };

  useEffect(() => {
    if (!token || !isMounted) return;

    let timeoutId: NodeJS.Timeout;
    let lastActivity = Date.now();

    const resetTimeout = () => {
      if (timeoutId) clearTimeout(timeoutId);
      // 2 hours in ms
      timeoutId = setTimeout(() => {
        logout();
      }, 2 * 60 * 60 * 1000);
    };

    const handleActivity = () => {
      const now = Date.now();
      // Only reset the timer if 1 minute has passed since the last activity check
      if (now - lastActivity > 60000) {
        lastActivity = now;
        resetTimeout();
      }
    };

    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    events.forEach(event => window.addEventListener(event, handleActivity, { passive: true }));

    // Initialize timeout
    resetTimeout();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(event => window.removeEventListener(event, handleActivity));
    };
  }, [token, isMounted]);

  const ROLE_DEFAULT_PERMS: Record<string, string[]> = {
    AR: ['billing', 'invoices', 'statements', 'billing_notes', 'ocr', 'master', 'customers', 'companies', 'credit_terms', 'banks'],
    FINANCE: ['receipts_menu', 'receipts', 'upload', 'cashflow_menu', 'cashflow', 'collection', 'payments', 'master', 'customers', 'companies', 'credit_terms', 'banks'],
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    
    let customPerms: string[] = [];
    try {
      let val: unknown = user.permissions;
      for (let i = 0; i < 3; i++) {
        if (typeof val === 'string') {
          val = JSON.parse(val || '[]');
        } else {
          break;
        }
      }
      customPerms = Array.isArray(val) ? val.map((item) => String(item)) : [];
    } catch (e) {
      customPerms = [];
    }

    const perms = Array.from(new Set([...(ROLE_DEFAULT_PERMS[user.role] || []), ...customPerms]));

    // Direct match
    if (perms.includes(perm)) return true;

    // Billing permissions hierarchy
    const billingSubs = ['invoices', 'statements', 'billing_notes', 'ocr'];
    if ((perm === 'billing' || billingSubs.includes(perm)) && perms.includes('billing')) {
      return true;
    }
    if (perm === 'billing' && billingSubs.some(s => perms.includes(s))) {
      return true;
    }
    if (perm === 'statements' && perms.includes('invoices')) {
      return true;
    }

    // Receipts permissions hierarchy (only expand if receipts_menu is granted, NOT when only 'receipts' sub-item is granted)
    const receiptSubs = ['receipts', 'upload'];
    if ((perm === 'receipts_menu' || receiptSubs.includes(perm)) && perms.includes('receipts_menu')) {
      return true;
    }
    if (perm === 'receipts_menu' && receiptSubs.some(s => perms.includes(s))) {
      return true;
    }

    // Cashflow permissions hierarchy
    const cashflowSubs = ['cashflow', 'collection', 'payments'];
    if ((perm === 'cashflow_menu' || cashflowSubs.includes(perm)) && perms.includes('cashflow_menu')) {
      return true;
    }
    if (perm === 'cashflow_menu' && cashflowSubs.some(s => perms.includes(s))) {
      return true;
    }

    // Master permissions hierarchy
    const masterSubs = ['customers', 'companies', 'credit_terms', 'banks'];
    if ((perm === 'master' || masterSubs.includes(perm)) && perms.includes('master')) {
      return true;
    }
    if (perm === 'master' && masterSubs.some(s => perms.includes(s))) {
      return true;
    }

    return false;
  };

  if (!isMounted) return null;

  return (
    <AuthContext.Provider value={{ user, token, login, logout, hasPermission, updateUserProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
