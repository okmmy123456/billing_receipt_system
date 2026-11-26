"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  FileUp,
  Receipt,
  Settings,
  DollarSign,
  Building2,
  Users,
  FileText,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  ClipboardList,
  LogOut,
  GripVertical,
  User as UserIcon,
  Clock,
  Landmark,
  Percent,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

interface NavItem {
  href: string;
  label: string;
  icon: any;
  permission?: string;
  tag?: string;
}

interface NavSection {
  id: string;
  stepNumber: string;
  title: string;
  badgeBg: string;
  badgeText: string;
  activeBorder: string;
  activeBg: string;
  icon: any;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    id: "billing_section",
    stepNumber: "1",
    title: "ระบบวางบิล (Billing)",
    badgeBg: "bg-blue-600",
    badgeText: "text-white",
    activeBorder: "border-blue-300",
    activeBg: "bg-blue-50/80",
    icon: ClipboardList,
    items: [
      { href: "/invoices", label: "จัดการ Invoice (QAD)", icon: FileSpreadsheet, permission: "invoices", tag: "QAD" },
      { href: "/statements", label: "รายการ Statement Invoice", icon: FileSpreadsheet, permission: "statements", tag: "ใหม่" },
      { href: "/billing-notes?type=all", label: "รายการวางบิลรวม", icon: ClipboardList, permission: "billing_notes" },
      { href: "/billing-notes?type=summary", label: "ใบวางบิล (รวมยอด)", icon: FileSpreadsheet, permission: "billing_notes" },
      { href: "/billing-notes?type=itemized", label: "ใบวางบิล (แยกรายการ)", icon: FileText, permission: "billing_notes" },
      { href: "/ocr", label: "วางบิล OCR (สแกน PDF)", icon: FileText, permission: "ocr", tag: "AI" },
    ]
  },
  {
    id: "receipt_section",
    stepNumber: "2",
    title: "ออกใบเสร็จรับเงิน (Receipts)",
    badgeBg: "bg-emerald-600",
    badgeText: "text-white",
    activeBorder: "border-emerald-300",
    activeBg: "bg-emerald-50/80",
    icon: Receipt,
    items: [
      { href: "/receipts", label: "รายการใบเสร็จรับเงิน", icon: Receipt, permission: "receipts" },
      { href: "/upload", label: "อัปโหลด Excel สร้างบิล", icon: FileUp, permission: "upload" },
    ]
  },
  {
    id: "cashflow_section",
    stepNumber: "3",
    title: "บริหารแผนรับเงิน & รับจริง",
    badgeBg: "bg-amber-600",
    badgeText: "text-white",
    activeBorder: "border-amber-300",
    activeBg: "bg-amber-50/80",
    icon: DollarSign,
    items: [
      { href: "/", label: "Dashboard ภาพรวมเงินรับ", icon: LayoutDashboard, permission: "cashflow" },
      { href: "/collection", label: "แผนเก็บเงิน (Collection Plan)", icon: FileSpreadsheet, permission: "collection" },
      { href: "/payments", label: "รายการรับเงินจริง & กระทบยอด", icon: DollarSign, permission: "payments" },
    ]
  },
  {
    id: "master_section",
    stepNumber: "4",
    title: "ตั้งค่าข้อมูลหลัก (Master)",
    badgeBg: "bg-purple-600",
    badgeText: "text-white",
    activeBorder: "border-purple-300",
    activeBg: "bg-purple-50/80",
    icon: Building2,
    items: [
      { href: "/customers", label: "ข้อมูลลูกค้า (Customers)", icon: Users, permission: "customers" },
      { href: "/companies", label: "ข้อมูลบริษัท (Companies)", icon: Building2, permission: "companies" },
      { href: "/credit-terms", label: "เครดิตเทอม (Credit Terms)", icon: Clock, permission: "credit_terms" },
      { href: "/banks", label: "ธนาคาร (Banks)", icon: Landmark, permission: "banks" },
      { href: "/tax-rates", label: "อัตราภาษี / หัก ณ ที่จ่าย", icon: Percent, permission: "payments" },
    ]
  }
];

interface SidebarProps {
  width?: number;
  onWidthChange?: (width: number) => void;
  isResizing?: boolean;
  setIsResizing?: (val: boolean) => void;
}

export default function Sidebar({
  width = 256,
  onWidthChange,
  isResizing = false,
  setIsResizing,
}: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, logout, hasPermission } = useAuth();

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    billing_section: true,
    receipt_section: true,
    cashflow_section: true,
    master_section: true,
  });

  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const isItemActive = (itemHref: string) => {
    const [itemPath, itemQuery] = itemHref.split('?');
    if (pathname !== itemPath) return false;

    if (itemQuery) {
      const itemParams = new URLSearchParams(itemQuery);
      const expectedType = itemParams.get('type');
      const currentType = searchParams?.get('type') || 'all';

      if (expectedType) {
        return expectedType === currentType;
      }
      return false;
    }

    if (itemPath === '/billing-notes') {
      const currentType = searchParams?.get('type') || 'all';
      return currentType === 'all';
    }

    return pathname === itemHref || (itemHref !== "/" && pathname.startsWith(itemHref));
  };

  // Drag to resize handler
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!onWidthChange || !setIsResizing) return;

    setIsResizing(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(190, Math.min(480, moveEvent.clientX));
      onWidthChange(newWidth);
    };

    const handleMouseUp = (upEvent: MouseEvent) => {
      setIsResizing(false);
      const finalWidth = Math.max(190, Math.min(480, upEvent.clientX));
      onWidthChange(finalWidth);
      try {
        localStorage.setItem("finance_sidebar_width", finalWidth.toString());
      } catch {
        // ignore
      }
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleDoubleClick = () => {
    if (!onWidthChange) return;
    const defaultWidth = 256;
    onWidthChange(defaultWidth);
    try {
      localStorage.setItem("finance_sidebar_width", defaultWidth.toString());
    } catch {
      // ignore
    }
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="fixed inset-y-0 left-0 bg-white border-r border-gray-200 flex flex-col z-30 justify-between shadow-sm select-none"
    >
      <div className="flex-1 flex flex-col min-h-0">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-4.5 py-4 border-b border-gray-100 bg-white shrink-0">
          <div className="p-2.5 bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 rounded-xl text-white shadow-md shadow-blue-500/25 flex items-center justify-center shrink-0">
            <DollarSign size={20} className="stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-gray-900 tracking-tight leading-tight truncate">
                Billing&amp;Receipt_System
              </h1>
              <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-blue-50 text-blue-700 rounded border border-blue-200 shrink-0">
                AR & FIN
              </span>
            </div>
            <p className="text-xs text-gray-500 font-medium truncate">ระบบวางบิลและใบเสร็จรับเงิน</p>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 px-3 py-3.5 space-y-3.5 overflow-y-auto overflow-x-hidden">
          {navSections.map((section) => {
            // Filter visible items by permission
            const visibleItems = section.items.filter(item => 
              !item.permission || hasPermission(item.permission)
            );

            if (visibleItems.length === 0) return null;

            const isOpen = openSections[section.id];
            const hasActiveItem = visibleItems.some(item => isItemActive(item.href));

            return (
              <div key={section.id} className="space-y-1">
                {/* หัวข้อใหญ่ 1, 2, 3, 4 (เด่นสะดุดตา) */}
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl transition-all border ${
                    hasActiveItem
                      ? `${section.activeBg} ${section.activeBorder} shadow-sm ring-1 ring-blue-100`
                      : "bg-slate-50/90 hover:bg-slate-100/90 border-slate-200/90 text-gray-800"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* วงกลมตัวเลข 1, 2, 3, 4 เด่นสะดุดตา */}
                    <div className={`w-6 h-6 rounded-lg ${section.badgeBg} ${section.badgeText} flex items-center justify-center text-xs font-black shadow-sm shrink-0`}>
                      {section.stepNumber}
                    </div>
                    <span className={`text-xs font-bold truncate tracking-wide ${
                      hasActiveItem ? "text-gray-900 font-extrabold" : "text-gray-800"
                    }`}>
                      {section.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pl-1">
                    {hasActiveItem && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                    )}
                    {isOpen ? (
                      <ChevronDown size={15} className="text-gray-500 transition-transform duration-200" />
                    ) : (
                      <ChevronRight size={15} className="text-gray-400 transition-transform duration-200" />
                    )}
                  </div>
                </button>

                {/* Sub Menu Items */}
                {isOpen && (
                  <div className="space-y-0.5 pt-1 pl-2 border-l-2 border-gray-100 ml-3">
                    {visibleItems.map((item) => {
                      const isActive = isItemActive(item.href);
                      const ItemIcon = item.icon;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                            isActive
                              ? "bg-blue-600 text-white font-semibold shadow-md shadow-blue-500/20"
                              : "text-gray-600 hover:text-blue-600 hover:bg-blue-50/60"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ItemIcon 
                              size={16} 
                              className={isActive ? "text-white shrink-0" : "text-gray-400 group-hover:text-blue-600 shrink-0 transition-colors"} 
                            />
                            <span className="truncate">{item.label}</span>
                          </div>

                          {item.tag && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded tracking-wider shrink-0 ${
                              isActive 
                                ? "bg-white/20 text-white" 
                                : item.tag === 'ใหม่'
                                  ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                                  : item.tag === 'AI'
                                    ? "bg-purple-100 text-purple-700 border border-purple-200"
                                    : "bg-sky-100 text-sky-700 border border-sky-200"
                            }`}>
                              {item.tag}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Footer User Info & Logout */}
      <div className="px-3 py-3 border-t border-gray-100 bg-gray-50/70 shrink-0 space-y-2">
        {/* User Card with Link to Profile */}
        <Link
          href="/profile"
          className="flex items-center gap-2.5 p-2 rounded-xl bg-white hover:bg-blue-50/70 border border-gray-200/90 hover:border-blue-200 shadow-2xs transition-all group"
          title="คลิกเพื่อดูและแก้ไขโปรไฟล์ส่วนตัว"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0 group-hover:scale-105 transition-transform">
            {user?.firstname ? user.firstname.charAt(0).toUpperCase() : user?.email?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-gray-800 group-hover:text-blue-600 transition-colors truncate">
              {user?.firstname ? `${user.firstname} ${user.lastname || ''}`.trim() : user?.email}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${
                user?.role === 'ADMIN'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}>
                {user?.role === 'ADMIN' ? 'ผู้ดูแลระบบ' : 'เจ้าหน้าที่การเงิน'}
              </span>
              <span className="text-[10px] text-gray-400 group-hover:text-blue-500 font-medium ml-auto">
                โปรไฟล์ &rarr;
              </span>
            </div>
          </div>
        </Link>
        
        {user?.role === 'ADMIN' ? (
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            <Link
              href="/profile"
              className="flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[11px] font-medium text-gray-700 bg-white hover:bg-gray-100 hover:text-gray-900 border border-gray-200 transition-colors shadow-2xs truncate"
              title="โปรไฟล์ส่วนตัว"
            >
              <UserIcon size={12} className="text-blue-600 shrink-0" />
              <span className="truncate">โปรไฟล์</span>
            </Link>
            <Link
              href="/settings/users"
              className="flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[11px] font-medium text-gray-700 bg-white hover:bg-gray-100 hover:text-gray-900 border border-gray-200 transition-colors shadow-2xs truncate"
            >
              <Settings size={12} className="text-gray-500 shrink-0" />
              <span className="truncate">ผู้ใช้งาน</span>
            </Link>
            <Link
              href="/settings/logs"
              className="flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[11px] font-medium text-gray-700 bg-white hover:bg-gray-100 hover:text-gray-900 border border-gray-200 transition-colors shadow-2xs truncate"
            >
              <ClipboardList size={12} className="text-gray-500 shrink-0" />
              <span className="truncate">ประวัติ</span>
            </Link>
          </div>
        ) : (
          <div className="pt-0.5">
            <Link
              href="/profile"
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 hover:text-gray-900 border border-gray-200 transition-colors shadow-2xs"
            >
              <UserIcon size={13} className="text-blue-600 shrink-0" />
              <span>โปรไฟล์ส่วนตัว</span>
            </Link>
          </div>
        )}
        
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 hover:text-red-700 border border-red-200/80 transition-all mt-0.5 bg-white"
        >
          <LogOut size={14} />
          <span>ออกจากระบบ</span>
        </button>
      </div>

      {/* Drag Handle to Resize Sidebar (คลิกลากซ้าย-ขวาเพื่อปรับขนาด) */}
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        title="คลิกลากซ้าย-ขวา เพื่อปรับความกว้างเมนู (ดับเบิ้ลคลิกเพื่อรีเซ็ตขนาดเดิม)"
        className={`absolute top-0 right-0 -mr-1.5 w-3 h-full cursor-col-resize z-40 flex items-center justify-center group ${
          isResizing ? "bg-blue-500/20" : "hover:bg-blue-500/10"
        }`}
      >
        {/* Visual Grip Bar */}
        <div
          className={`w-1 h-8 rounded-full transition-all duration-150 ${
            isResizing
              ? "bg-blue-600 h-16 shadow-md shadow-blue-400"
              : "bg-gray-300 group-hover:bg-blue-500 group-hover:h-12"
          }`}
        />

        {/* Floating Width Indicator Pill while Resizing */}
        {isResizing && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-gray-900/90 backdrop-blur-xs text-white text-[11px] font-bold rounded-lg shadow-xl pointer-events-none whitespace-nowrap border border-white/20">
            {Math.round(width)} px
          </div>
        )}
      </div>
    </aside>
  );
}
