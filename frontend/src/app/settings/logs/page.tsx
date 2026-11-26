"use client";
import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { 
  Printer, 
  Trash2, 
  AlertTriangle, 
  ShieldAlert, 
  CheckCircle2, 
  Search, 
  Filter, 
  RefreshCw, 
  FileSpreadsheet, 
  UserCheck, 
  History 
} from 'lucide-react';
import TableScrollWrapper from '@/components/TableScrollWrapper';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://172.10.3.106:5006';

interface AuditLog {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
}

type FilterCategory = 'ALL' | 'PRINT_EXPORT' | 'VOID_DELETE' | 'FAILED_LOGIN' | 'LOGIN' | 'DATA_MUTATION';

export default function LogsPage() {
  const { token, user } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('ALL');

  useEffect(() => {
    if (token && user?.role === 'ADMIN') {
      fetchLogs();
    }
  }, [token, user]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_URL}/api/logs?limit=300`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setLogs(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getActionBadge = (action: string) => {
    if (action.startsWith('FAILED_')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <ShieldAlert size={12} className="text-rose-600" />
          {action}
        </span>
      );
    }
    if (action.startsWith('VOID_') || action.includes('DELETE')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-red-50 text-red-700 border border-red-200">
          <Trash2 size={12} className="text-red-600" />
          {action}
        </span>
      );
    }
    if (action.startsWith('PRINT_')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Printer size={12} className="text-purple-600" />
          {action}
        </span>
      );
    }
    if (action.startsWith('EXPORT_')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <FileSpreadsheet size={12} className="text-indigo-600" />
          {action}
        </span>
      );
    }
    if (action === 'LOGIN') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <UserCheck size={12} className="text-emerald-600" />
          LOGIN
        </span>
      );
    }
    if (action.includes('CREATE')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <CheckCircle2 size={12} className="text-blue-600" />
          {action}
        </span>
      );
    }
    if (action.includes('UPDATE')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
          {action}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
        {action}
      </span>
    );
  };

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // 1. Category Filter
      if (selectedCategory === 'PRINT_EXPORT') {
        if (!log.action.startsWith('PRINT_') && !log.action.startsWith('EXPORT_')) return false;
      } else if (selectedCategory === 'VOID_DELETE') {
        if (!log.action.startsWith('VOID_') && !log.action.includes('DELETE')) return false;
      } else if (selectedCategory === 'FAILED_LOGIN') {
        if (!log.action.startsWith('FAILED_')) return false;
      } else if (selectedCategory === 'LOGIN') {
        if (log.action !== 'LOGIN') return false;
      } else if (selectedCategory === 'DATA_MUTATION') {
        if (
          log.action.startsWith('FAILED_') || 
          log.action.startsWith('PRINT_') || 
          log.action.startsWith('EXPORT_') || 
          log.action === 'LOGIN' || 
          log.action.startsWith('VOID_') || 
          log.action.includes('DELETE')
        ) return false;
      }

      // 2. Keyword Search
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const emailMatch = (log.userEmail || '').toLowerCase().includes(term);
        const actionMatch = (log.action || '').toLowerCase().includes(term);
        const detailsMatch = (log.details || '').toLowerCase().includes(term);
        const entityIdMatch = (log.entityId || '').toLowerCase().includes(term);
        const ipMatch = (log.ipAddress || '').toLowerCase().includes(term);
        return emailMatch || actionMatch || detailsMatch || entityIdMatch || ipMatch;
      }

      return true;
    });
  }, [logs, selectedCategory, searchTerm]);

  // Count summaries
  const counts = useMemo(() => {
    let printExport = 0;
    let voidDelete = 0;
    let failedLogin = 0;
    let login = 0;

    logs.forEach(l => {
      if (l.action.startsWith('PRINT_') || l.action.startsWith('EXPORT_')) printExport++;
      else if (l.action.startsWith('VOID_') || l.action.includes('DELETE')) voidDelete++;
      else if (l.action.startsWith('FAILED_')) failedLogin++;
      else if (l.action === 'LOGIN') login++;
    });

    return {
      all: logs.length,
      printExport,
      voidDelete,
      failedLogin,
      login
    };
  }, [logs]);

  if (user?.role !== 'ADMIN') {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="text-center text-gray-500">
          <p className="text-lg font-medium">คุณไม่มีสิทธิ์เข้าถึงหน้านี้</p>
          <p className="text-sm">เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้น</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <History className="text-blue-600" size={26} />
            บันทึกการกระทำ & ตรวจสอบประวัติ (Audit Logs)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            เก็บบันทึกประวัติการกระทำของผู้ใช้ทั้งหมด: สั่งพิมพ์/Export, ยกเลิกเอกสารพร้อมเหตุผล, การล็อกอิน และความปลอดภัย
          </p>
        </div>
        <button
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors shadow-sm self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-3">
        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
              selectedCategory === 'ALL'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            ทั้งหมด ({counts.all})
          </button>

          <button
            onClick={() => setSelectedCategory('PRINT_EXPORT')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === 'PRINT_EXPORT'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100'
            }`}
          >
            <Printer size={13} />
            พิมพ์ & ส่งออก ({counts.printExport})
          </button>

          <button
            onClick={() => setSelectedCategory('VOID_DELETE')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === 'VOID_DELETE'
                ? 'bg-red-600 text-white shadow-sm'
                : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
            }`}
          >
            <Trash2 size={13} />
            ยกเลิก/ลบเอกสาร ({counts.voidDelete})
          </button>

          <button
            onClick={() => setSelectedCategory('FAILED_LOGIN')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === 'FAILED_LOGIN'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <ShieldAlert size={13} />
            Login ล้มเหลว ({counts.failedLogin})
          </button>

          <button
            onClick={() => setSelectedCategory('LOGIN')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === 'LOGIN'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <UserCheck size={13} />
            เข้าสู่ระบบสำเร็จ ({counts.login})
          </button>

          <button
            onClick={() => setSelectedCategory('DATA_MUTATION')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === 'DATA_MUTATION'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
            }`}
          >
            <CheckCircle2 size={13} />
            สร้าง & แก้ไขข้อมูล
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหาด้วยอีเมลผู้ใช้, Action, รายละเอียดเหตุผล, รหัสเอกสาร, หรือ IP Address..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 focus:bg-white transition-colors"
          />
        </div>
      </div>

      {/* Table List */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <TableScrollWrapper>
          <table className="w-full text-left text-sm min-w-[900px]">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
              <tr>
                <th className="px-5 py-3.5 whitespace-nowrap">วันที่ / เวลา</th>
                <th className="px-5 py-3.5 whitespace-nowrap">ผู้ทำรายการ</th>
                <th className="px-5 py-3.5 whitespace-nowrap">Action</th>
                <th className="px-5 py-3.5 whitespace-nowrap">หมวด / รหัสอ้างอิง</th>
                <th className="px-5 py-3.5">รายละเอียด & เหตุผล</th>
                <th className="px-5 py-3.5 whitespace-nowrap font-mono text-xs">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>กำลังโหลดประวัติการใช้งาน...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="px-5 py-3.5 text-gray-600 whitespace-nowrap text-xs font-mono">
                    {new Date(log.createdAt).toLocaleString('th-TH', {
                      year: 'numeric',
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-gray-900 whitespace-nowrap text-xs">
                    {log.userEmail || <span className="text-gray-400 font-normal">ระบบ / บุคคลภายนอก</span>}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    {getActionBadge(log.action)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-gray-600 whitespace-nowrap">
                    <span className="font-semibold text-gray-800">{log.entityType}</span>
                    {log.entityId && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-[11px]">
                        {log.entityId}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-gray-700 text-xs leading-relaxed max-w-md">
                    {log.details ? (
                      <div className={`${log.action.startsWith('VOID_') ? 'text-red-700 font-medium' : ''}`}>
                        {log.details}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-gray-400 font-mono text-xs whitespace-nowrap">
                    {log.ipAddress || '-'}
                  </td>
                </tr>
              ))}
              {!loading && filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-gray-500">
                    ไม่พบรายการประวัติการใช้งานตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScrollWrapper>
      </div>
    </div>
  );
}