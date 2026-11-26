"use client";
import { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { Shield, Receipt, DollarSign, Building2, CheckCircle2, ClipboardList } from 'lucide-react';
import TableScrollWrapper from '@/components/TableScrollWrapper';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://172.10.3.106:5006';

type UserRole = 'ADMIN' | 'AR' | 'FINANCE' | 'USER';

const ROLE_PRESET_PERMISSIONS: Record<string, string[]> = {
  AR: ['billing', 'invoices', 'statements', 'billing_notes', 'ocr', 'master', 'customers', 'companies', 'credit_terms', 'banks'],
  FINANCE: ['receipts_menu', 'receipts', 'upload', 'cashflow_menu', 'cashflow', 'collection', 'payments', 'master', 'customers', 'companies', 'credit_terms', 'banks'],
};

const ROLE_LABELS: Record<UserRole, { label: string; badge: string }> = {
  ADMIN: { label: 'ADMIN (ผู้ดูแลระบบ)', badge: 'bg-purple-100 text-purple-700' },
  AR: { label: 'AR (วางบิล + Master)', badge: 'bg-blue-100 text-blue-700' },
  FINANCE: { label: 'การเงิน (ใบเสร็จ + รับเงิน + Master)', badge: 'bg-emerald-100 text-emerald-700' },
  USER: { label: 'USER (กำหนดเอง)', badge: 'bg-gray-100 text-gray-700' },
};

interface UserData {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  phone?: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  permissions: string;
}

interface SubPermission {
  key: string;
  label: string;
}

interface PermissionCategory {
  key: string;
  title: string;
  badgeLabel: string;
  description: string;
  icon: any;
  badgeColor: string;
  subItems: SubPermission[];
}

const PERMISSION_CATEGORIES: PermissionCategory[] = [
  {
    key: 'billing',
    title: '1. ระบบวางบิล (Billing)',
    badgeLabel: 'ระบบวางบิล',
    description: 'จัดการ Invoice (QAD), รายการ Statement Invoice, รายการวางบิลรวม, ใบวางบิล รวมยอด/แยกรายการ, วางบิล OCR',
    icon: ClipboardList,
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    subItems: [
      { key: 'invoices', label: 'จัดการ Invoice (QAD)' },
      { key: 'statements', label: 'รายการ Statement Invoice' },
      { key: 'billing_notes', label: 'ใบวางบิล (รวมยอด, แยกรายการ, รายการรวม)' },
      { key: 'ocr', label: 'วางบิล OCR (สแกน PDF)' },
    ]
  },
  {
    key: 'receipts_menu',
    title: '2. ออกใบเสร็จรับเงิน (Receipts)',
    badgeLabel: 'ออกใบเสร็จ',
    description: 'รายการใบเสร็จรับเงิน, อัปโหลด Excel สร้างบิล',
    icon: Receipt,
    badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    subItems: [
      { key: 'receipts', label: 'รายการใบเสร็จรับเงิน' },
      { key: 'upload', label: 'อัปโหลด Excel สร้างบิล' },
    ]
  },
  {
    key: 'cashflow_menu',
    title: '3. บริหารแผนรับเงิน & รับจริง (Cashflow)',
    badgeLabel: 'แผนรับเงิน/รับจริง',
    description: 'Dashboard ภาพรวมเงินรับ, แผนเก็บเงิน (Collection Plan), รายการรับเงินจริง & กระทบยอด',
    icon: DollarSign,
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    subItems: [
      { key: 'cashflow', label: 'Dashboard ภาพรวมเงินรับ' },
      { key: 'collection', label: 'แผนเก็บเงิน (Collection Plan)' },
      { key: 'payments', label: 'รายการรับเงินจริง & กระทบยอด' },
    ]
  },
  {
    key: 'master',
    title: '4. ตั้งค่าข้อมูลหลัก (Master)',
    badgeLabel: 'ข้อมูลหลัก',
    description: 'ข้อมูลลูกค้า (Customers), ข้อมูลบริษัท (Companies), เครดิตเทอม (Credit Terms), ธนาคาร (Banks)',
    icon: Building2,
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    subItems: [
      { key: 'customers', label: 'ข้อมูลลูกค้า (Customers)' },
      { key: 'companies', label: 'ข้อมูลบริษัท (Companies)' },
      { key: 'credit_terms', label: 'เครดิตเทอม (Credit Terms)' },
      { key: 'banks', label: 'ธนาคาร (Banks)' },
    ]
  }
];

export default function UsersSettingsPage() {
  const { token, hasPermission } = useAuth();
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  
  const [formData, setFormData] = useState({
    email: '',
    firstname: '',
    lastname: '',
    phone: '',
    role: 'USER' as UserRole,
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    permissions: [] as string[]
  });

  useEffect(() => {
    fetchUsers();
  }, [token]);

  const fetchUsers = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${API_URL}/api/auth/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUsers(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const safeParsePermissions = (raw: any): string[] => {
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

  const handleOpenModal = (user: UserData | null = null) => {
    if (user) {
      setEditingUser(user);
      
      const parsedPerms: string[] = safeParsePermissions(user.permissions);

      // Backward compatibility & expansion
      if (parsedPerms.includes('customers') || parsedPerms.includes('companies') || parsedPerms.includes('credit_terms')) {
        if (!parsedPerms.includes('master')) parsedPerms.push('master');
      }
      if (parsedPerms.includes('billing')) {
        // Expand billing to its subItems if not already present
        const billingSubs = ['invoices', 'statements', 'billing_notes', 'ocr'];
        billingSubs.forEach(k => {
          if (!parsedPerms.includes(k)) parsedPerms.push(k);
        });
      }
      if (parsedPerms.includes('master')) {
        // Expand master to its subItems if not already present
        const masterSubs = ['customers', 'companies', 'credit_terms', 'banks'];
        masterSubs.forEach(k => {
          if (!parsedPerms.includes(k)) parsedPerms.push(k);
        });
      }

      setFormData({
        email: user.email,
        firstname: user.firstname || '',
        lastname: user.lastname || '',
        phone: user.phone || '',
        role: user.role,
        status: user.status,
        permissions: parsedPerms
      });
    } else {
      setEditingUser(null);
      setFormData({
        email: '',
        firstname: '',
        lastname: '',
        phone: '',
        role: 'USER',
        status: 'ACTIVE',
        permissions: ['billing', 'invoices', 'billing_notes', 'receipts']
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
  };

  // Toggle all permissions under a category
  const handleCategoryToggle = (category: PermissionCategory) => {
    const allCategoryKeys = [category.key, ...category.subItems.map(s => s.key)];
    const isCategoryFullyChecked = allCategoryKeys.every(k => formData.permissions.includes(k));

    setFormData(prev => {
      let updated: string[];
      if (isCategoryFullyChecked) {
        // Uncheck all keys of this category
        updated = prev.permissions.filter(p => !allCategoryKeys.includes(p));
      } else {
        // Check category key and all subItems
        const toAdd = allCategoryKeys.filter(k => !prev.permissions.includes(k));
        updated = [...prev.permissions, ...toAdd];
      }
      return { ...prev, permissions: updated };
    });
  };

  // Toggle individual sub-permission
  const handleSubPermissionToggle = (subKey: string, category: PermissionCategory) => {
    setFormData(prev => {
      let updated: string[];
      if (prev.permissions.includes(subKey) || prev.permissions.includes(category.key)) {
        // Remove this key
        updated = prev.permissions.filter(p => p !== subKey && p !== category.key);
        // If category master key was present, keep other subItems explicitly
        if (prev.permissions.includes(category.key)) {
          const otherSubKeys = category.subItems.map(s => s.key).filter(k => k !== subKey);
          otherSubKeys.forEach(k => {
            if (!updated.includes(k)) updated.push(k);
          });
        }
      } else {
        updated = [...prev.permissions, subKey];
        // If all subItems are now checked, also include category key
        const allSubChecked = category.subItems.every(s => s.key === subKey || updated.includes(s.key));
        if (allSubChecked && !updated.includes(category.key)) {
          updated.push(category.key);
        }
      }
      return { ...prev, permissions: updated };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        await axios.put(`${API_URL}/api/auth/users/${editingUser.id}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        await axios.post(`${API_URL}/api/auth/users`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      handleCloseModal();
      fetchUsers();
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    }
  };

  const parseUserPerms = (user: UserData): string[] => {
    try {
      const p = safeParsePermissions(user.permissions);
      if (p.includes('invoices') || p.includes('statements') || p.includes('billing_notes') || p.includes('ocr')) {
        if (!p.includes('billing')) p.push('billing');
      }
      if (p.includes('customers') || p.includes('companies') || p.includes('credit_terms')) {
        if (!p.includes('master')) p.push('master');
      }
      return p;
    } catch (e) {
      return [];
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="text-blue-600" size={26} />
            จัดการผู้ใช้งาน & สิทธิ์การเข้าถึง (User Permissions)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            กำหนดสิทธิ์การเข้าถึงเมนูระบบตาม 4 หมวดการทำงาน (ระบบวางบิล, ออกใบเสร็จ, แผนรับเงิน/Cash Flow, ข้อมูลหลัก)
          </p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm self-start sm:self-auto"
        >
          + เพิ่มผู้ใช้งานใหม่
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <TableScrollWrapper>
          <table className="w-full text-left text-sm min-w-[950px]">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
              <tr>
                <th className="px-5 py-3.5">อีเมล (Login)</th>
                <th className="px-5 py-3.5">ชื่อ - นามสกุล</th>
                <th className="px-5 py-3.5">เบอร์โทรศัพท์</th>
                <th className="px-5 py-3.5 text-center">บทบาท</th>
                <th className="px-5 py-3.5">สิทธิ์การเข้าถึงเมนู (4 หมวดหมู่)</th>
                <th className="px-5 py-3.5 text-center">สถานะ</th>
                <th className="px-5 py-3.5 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-gray-500">
                    กำลังโหลดข้อมูลผู้ใช้งาน...
                  </td>
                </tr>
              ) : users.map((user) => {
                const userPerms = parseUserPerms(user);
                return (
                  <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4 font-semibold text-gray-900 whitespace-nowrap">
                      {user.email}
                    </td>
                    <td className="px-5 py-4 text-gray-600 whitespace-nowrap">
                      {user.firstname || user.lastname ? `${user.firstname} ${user.lastname}`.trim() : '-'}
                    </td>
                    <td className="px-5 py-4 text-gray-600 whitespace-nowrap font-mono text-xs">
                      {user.phone || '-'}
                    </td>
                    <td className="px-5 py-4 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        ROLE_LABELS[user.role]?.badge || 'bg-gray-100 text-gray-700'
                      }`}>
                        {user.role === 'FINANCE' ? 'การเงิน' : user.role}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {user.role === 'ADMIN' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                          <CheckCircle2 size={13} />
                          ทุกเมนูในระบบ (Admin Access)
                        </span>
                      ) : user.role === 'AR' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                          <CheckCircle2 size={13} />
                          วางบิลทั้งหมด (CRUD) + ข้อมูล Master
                        </span>
                      ) : user.role === 'FINANCE' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={13} />
                          ออกใบเสร็จ + แผนรับเงิน/รับจริง + ข้อมูล Master
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {PERMISSION_CATEGORIES.map(cat => {
                            const allSubKeys = cat.subItems.map(s => s.key);
                            const hasCat = userPerms.includes(cat.key) || allSubKeys.some(k => userPerms.includes(k));
                            if (!hasCat) return null;
                            const Icon = cat.icon;
                            const isAll = userPerms.includes(cat.key) || allSubKeys.every(k => userPerms.includes(k));
                            return (
                              <span
                                key={cat.key}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border ${cat.badgeColor}`}
                                title={isAll ? `สิทธิ์ครบทุกเมนูใน ${cat.badgeLabel}` : `สิทธิ์บางเมนูใน ${cat.badgeLabel}`}
                              >
                                <Icon size={12} />
                                {cat.badgeLabel}
                                {!isAll && <span className="text-[10px] opacity-75 font-normal">(บางเมนู)</span>}
                              </span>
                            );
                          })}
                          {userPerms.length === 0 && (
                            <span className="text-xs text-gray-400">ยังไม่มีสิทธิ์</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        user.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {user.status === 'ACTIVE' ? 'เปิดใช้งาน' : 'รออนุมัติ / ระงับ'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleOpenModal(user)}
                        className="text-blue-600 hover:text-blue-800 font-medium text-xs px-2.5 py-1 rounded-lg border border-blue-200 hover:bg-blue-50 transition-colors"
                      >
                        แก้ไข
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    ไม่พบข้อมูลผู้ใช้งาน
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScrollWrapper>
      </div>

      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">
                {editingUser ? 'แก้ไขผู้ใช้งาน & สิทธิ์' : 'เพิ่มผู้ใช้งานใหม่'}
              </h2>
              <button onClick={handleCloseModal} className="text-gray-400 hover:text-gray-600 text-sm">
                ✕
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">อีเมล (Login ด้วย OTP)</label>
                <input
                  type="email"
                  required
                  disabled={!!editingUser}
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  placeholder="user@thongchaiindustries.co.th"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อ</label>
                  <input
                    type="text"
                    value={formData.firstname}
                    onChange={e => setFormData({ ...formData, firstname: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">นามสกุล</label>
                  <input
                    type="text"
                    value={formData.lastname}
                    onChange={e => setFormData({ ...formData, lastname: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">เบอร์โทรศัพท์ติดต่อ</label>
                <input
                  type="text"
                  placeholder="เช่น 02-6517717-8 หรือ 081-xxx-xxxx"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">บทบาท (Role)</label>
                  <select
                    value={formData.role}
                    onChange={e => {
                      const nextRole = e.target.value as UserRole;
                      setFormData(prev => ({
                        ...prev,
                        role: nextRole,
                        permissions: ROLE_PRESET_PERMISSIONS[nextRole]
                          ? [...ROLE_PRESET_PERMISSIONS[nextRole]]
                          : prev.permissions,
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="AR">AR (วางบิลทั้งหมด + ข้อมูล Master)</option>
                    <option value="FINANCE">การเงิน (ออกใบเสร็จ + แผนรับเงิน + ข้อมูล Master)</option>
                    <option value="USER">User (กำหนดสิทธิ์เองทีละเมนู)</option>
                    <option value="ADMIN">Admin (ผู้ดูแลระบบ — ทุกสิทธิ์)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">สถานะ</label>
                  <select
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="ACTIVE">Active (ใช้งานได้)</option>
                    <option value="INACTIVE">Inactive (ระงับการใช้งาน)</option>
                  </select>
                </div>
              </div>

              {/* Permissions Section */}
              <div className="pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-bold text-gray-800">
                    สิทธิ์การเข้าถึงเมนู (Menu Permissions)
                  </label>
                  <span className="text-[11px] text-gray-400">
                    สามารถเลือกทั้งหมวด หรือแยกเฉพาะเมนูย่อยได้
                  </span>
                </div>

                {formData.role === 'ADMIN' ? (
                  <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-purple-800 text-xs flex items-start gap-2">
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-purple-600" />
                    <span>บทบาท Admin สามารถเข้าถึงได้ทุกเมนูในระบบโดยอัตโนมัติ (รวมถึงหน้าจัดการผู้ใช้และดู Log)</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {PERMISSION_CATEGORIES.map(cat => {
                      const Icon = cat.icon;
                      const allSubKeys = cat.subItems.map(s => s.key);
                      const isCatChecked = formData.permissions.includes(cat.key) || allSubKeys.every(k => formData.permissions.includes(k));
                      const isPartiallyChecked = !isCatChecked && allSubKeys.some(k => formData.permissions.includes(k));

                      return (
                        <div
                          key={cat.key}
                          className={`rounded-xl border transition-all overflow-hidden ${
                            isCatChecked || isPartiallyChecked
                              ? 'border-blue-300 bg-blue-50/20'
                              : 'border-gray-200 bg-white'
                          }`}
                        >
                          {/* Category Header */}
                          <div className={`p-3 flex items-start justify-between border-b ${
                            isCatChecked
                              ? 'bg-blue-50/80 border-blue-200'
                              : isPartiallyChecked
                              ? 'bg-blue-50/40 border-blue-100'
                              : 'bg-gray-50/70 border-gray-100'
                          }`}>
                            <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                              <input
                                type="checkbox"
                                checked={isCatChecked}
                                ref={el => {
                                  if (el) el.indeterminate = isPartiallyChecked;
                                }}
                                onChange={() => handleCategoryToggle(cat)}
                                className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                                  <Icon size={15} className={isCatChecked ? 'text-blue-600' : 'text-gray-500'} />
                                  <span>{cat.title}</span>
                                </div>
                                <p className="text-[11px] text-gray-500 mt-0.5">{cat.description}</p>
                              </div>
                            </label>
                          </div>

                          {/* Sub Items */}
                          <div className="p-2.5 bg-white grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {cat.subItems.map(sub => {
                              const isSubChecked = formData.permissions.includes(sub.key) || formData.permissions.includes(cat.key);
                              return (
                                <label
                                  key={sub.key}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    isSubChecked
                                      ? 'bg-blue-50 border-blue-200 text-blue-800 font-medium'
                                      : 'bg-white border-gray-100 hover:bg-gray-50 text-gray-600'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSubChecked}
                                    onChange={() => handleSubPermissionToggle(sub.key, cat)}
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                                  />
                                  <span>{sub.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm"
                >
                  บันทึกข้อมูล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
