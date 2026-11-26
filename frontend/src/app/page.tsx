"use client";

import { useEffect, useState, useMemo } from "react";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import axios from "axios";
import Link from "next/link";
import { Loader2, Receipt, TrendingUp, FileText, Building2, Users, Search, X, FileSpreadsheet } from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";
import SalesSummarySection from "@/components/SalesSummarySection";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface ReceiptData {
  id: number;
  company_name: string;
  company_code: string;
  customer_code: string;
  customer_name: string;
  invoice_no: string;
  date: string;
  total: number;
  receipt_no: string;
  po_no: string;
  createdAt: string;
  expected_date?: string;
  actualPayment?: any;
}

export default function Home() {
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [ocrStats, setOcrStats] = useState<{ total: number, data: Record<string, number> }>({ total: 0, data: {} });
  const [loading, setLoading] = useState(true);
  
  const [filterType, setFilterType] = useState<"all" | "date" | "month" | "year">("all");
  const [filterValue, setFilterValue] = useState("");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [cashflowView, setCashflowView] = useState<"weekly" | "monthly">("weekly");
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"receipts" | "sales">("receipts");

  useEffect(() => {
    fetchData();
  }, [filterType, filterValue]);

  const fetchData = async () => {
    setLoading(true);
    try {
      let query = "";
      if (filterType !== "all" && filterValue) {
        query = `?${filterType}=${filterValue}&_t=${Date.now()}`;
      } else if (filterType === "all") {
        query = `?all=true&_t=${Date.now()}`; // For OCR stats to fetch all instead of today
      } else {
        query = `?_t=${Date.now()}`;
      }

      const [receiptRes, ocrRes] = await Promise.all([
        axios.get(`${API_URL}/api/receipts${query}`).catch(() => ({ data: { data: [] } })),
        axios.get(`${API_URL}/api/ocr/stats${query}`).catch(() => ({ data: { total: 0, data: {} } }))
      ]);
      setReceipts(receiptRes.data.data || []);
      setOcrStats(ocrRes.data || { total: 0, data: {} });
    } catch (error) {
      console.error("Failed to fetch data:", error);
    } finally {
      setLoading(false);
    }
  };

  const availableCompanies = useMemo(() => {
    const map = new Map<string, string>();
    receipts.forEach((r) => {
      const code = (r.company_code || "").trim();
      if (code && !map.has(code)) {
        map.set(code, r.company_name || code);
      }
    });
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    if (companyFilter === "ALL") return receipts;
    return receipts.filter((r) => (r.company_code || "").trim() === companyFilter);
  }, [receipts, companyFilter]);

  const totalAmount = filteredReceipts.reduce((sum, r) => sum + Number(r.total || 0), 0);
  const totalActualAmount = filteredReceipts.reduce((sum, r) => {
    return sum + (r.actualPayment ? Number(r.actualPayment.actual_amount) : 0);
  }, 0);
  const totalDeductions = filteredReceipts.reduce((sum, r) => {
    if (!r.actualPayment) return sum;
    return sum + Number(r.actualPayment.wht_amount || 0) 
               + Number(r.actualPayment.bank_fee || 0) 
               + Number(r.actualPayment.tax_amount || 0) 
               + Number(r.actualPayment.other_deductions || 0);
  }, 0);
  const totalReceipts = filteredReceipts.length;
  const uniqueCompanies = new Set(filteredReceipts.map((r) => r.company_code)).size;
  const uniqueCustomers = new Set(filteredReceipts.map((r) => r.customer_code)).size;

  const formatCurrency = (val: number) =>
    val.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const formatDate = (dateStr: string) => formatDateDDMMYYYY(dateStr, dateStr);

  const cashflowData = useMemo(() => {
    const groups: Record<string, { 
      start: Date, 
      end: Date, 
      expectedAmount: number, 
      actualAmount: number,
      whtAmount: number,
      bankFee: number,
      taxAmount: number,
      otherDeductions: number
    }> = {};
    let maxAmount = 0;

    filteredReceipts.forEach(r => {
      // 1. Expected Date (แผน)
      if (r.expected_date) {
        const d = new Date(r.expected_date);
        if (!isNaN(d.getTime())) {
          let key = "";
          let start = new Date(d);
          let end = new Date(d);

          if (cashflowView === 'weekly') {
            const day = d.getDay();
            const diff = d.getDate() - day + (day === 0 ? -6 : 1);
            start = new Date(d.setDate(diff));
            start.setHours(0,0,0,0);
            end = new Date(start);
            end.setDate(end.getDate() + 6);
            key = start.getTime().toString();
          } else {
            // Monthly
            start = new Date(d.getFullYear(), d.getMonth(), 1);
            end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
            key = start.getTime().toString();
          }

          if (!groups[key]) groups[key] = { start, end, expectedAmount: 0, actualAmount: 0, whtAmount: 0, bankFee: 0, taxAmount: 0, otherDeductions: 0 };
          groups[key].expectedAmount += Number(r.total || 0);
          if (groups[key].expectedAmount > maxAmount) maxAmount = groups[key].expectedAmount;
        }
      }
      
      // 2. Actual Date (รับจริง)
      if (r.actualPayment) {
        const paymentDateStr = r.actualPayment.payment_date || r.expected_date || r.createdAt;
        const d = new Date(paymentDateStr);
        if (!isNaN(d.getTime())) {
          let key = "";
          let start = new Date(d);
          let end = new Date(d);

          if (cashflowView === 'weekly') {
            const day = d.getDay();
            const diff = d.getDate() - day + (day === 0 ? -6 : 1);
            start = new Date(d.setDate(diff));
            start.setHours(0,0,0,0);
            end = new Date(start);
            end.setDate(end.getDate() + 6);
            key = start.getTime().toString();
          } else {
            // Monthly
            start = new Date(d.getFullYear(), d.getMonth(), 1);
            end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
            key = start.getTime().toString();
          }

          if (!groups[key]) groups[key] = { start, end, expectedAmount: 0, actualAmount: 0, whtAmount: 0, bankFee: 0, taxAmount: 0, otherDeductions: 0 };
          groups[key].actualAmount += Number(r.actualPayment.actual_amount || 0);
          groups[key].whtAmount += Number(r.actualPayment.wht_amount || 0);
          groups[key].bankFee += Number(r.actualPayment.bank_fee || 0);
          groups[key].taxAmount += Number(r.actualPayment.tax_amount || 0);
          groups[key].otherDeductions += Number(r.actualPayment.other_deductions || 0);
          
          if (groups[key].actualAmount > maxAmount) maxAmount = groups[key].actualAmount;
        }
      }
    });

    const data = Object.values(groups)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map(g => {
         const startStr = formatDateDDMMYYYY(g.start);
         const endStr = formatDateDDMMYYYY(g.end);
         
         const monthName = g.start.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
         
         let label = monthName;
         let dateRange = monthName;
         
         if (cashflowView === 'weekly') {
           const weekNum = Math.ceil(g.start.getDate() / 7);
           label = `สัปดาห์ที่ ${weekNum} (${g.start.toLocaleDateString('th-TH', { month: 'long' })})`;
           dateRange = `${startStr} - ${endStr}`;
         }

         return {
           label,
           dateRange,
           expectedAmount: g.expectedAmount,
           actualAmount: g.actualAmount,
           whtAmount: g.whtAmount,
           bankFee: g.bankFee,
           taxAmount: g.taxAmount,
           otherDeductions: g.otherDeductions,
           expectedPercent: maxAmount > 0 ? (g.expectedAmount / maxAmount) * 100 : 0,
           actualPercent: maxAmount > 0 ? (g.actualAmount / maxAmount) * 100 : 0,
         };
      });
      
    return { data, maxAmount };
  }, [filteredReceipts, cashflowView]);

  const salesByCompany = useMemo(() => {
    const map = new Map<string, {
      company_code: string;
      company_name: string;
      count: number;
      totalAmount: number;
      actualAmount: number;
    }>();

    filteredReceipts.forEach((r) => {
      const code = (r.company_code || "-").trim() || "-";
      const existing = map.get(code) || {
        company_code: code,
        company_name: r.company_name || code,
        count: 0,
        totalAmount: 0,
        actualAmount: 0,
      };
      existing.count += 1;
      existing.totalAmount += Number(r.total || 0);
      if (r.actualPayment) {
        existing.actualAmount += Number(r.actualPayment.actual_amount || 0);
      }
      map.set(code, existing);
    });

    const list = Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
    const grandTotal = list.reduce((sum, item) => sum + item.totalAmount, 0);
    return list.map((item) => ({
      ...item,
      sharePercent: grandTotal > 0 ? (item.totalAmount / grandTotal) * 100 : 0,
    }));
  }, [filteredReceipts]);

  const salesByCustomer = useMemo(() => {
    const custSourceReceipts = selectedCompanyFilter
      ? filteredReceipts.filter((r) => (r.company_code || "-").trim() === selectedCompanyFilter)
      : filteredReceipts;

    const map = new Map<string, {
      customer_code: string;
      customer_name: string;
      companies: Set<string>;
      count: number;
      totalAmount: number;
      actualAmount: number;
    }>();

    custSourceReceipts.forEach((r) => {
      const code = (r.customer_code || "-").trim() || "-";
      const existing = map.get(code) || {
        customer_code: code,
        customer_name: r.customer_name || code,
        companies: new Set<string>(),
        count: 0,
        totalAmount: 0,
        actualAmount: 0,
      };
      if (r.company_code) existing.companies.add(r.company_code);
      existing.count += 1;
      existing.totalAmount += Number(r.total || 0);
      if (r.actualPayment) {
        existing.actualAmount += Number(r.actualPayment.actual_amount || 0);
      }
      map.set(code, existing);
    });

    const list = Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
    const grandTotal = list.reduce((sum, item) => sum + item.totalAmount, 0);
    const q = customerSearch.trim().toLowerCase();

    return list
      .filter((item) =>
        !q ||
        item.customer_code.toLowerCase().includes(q) ||
        item.customer_name.toLowerCase().includes(q)
      )
      .map((item) => ({
        ...item,
        companyList: Array.from(item.companies).sort(),
        sharePercent: grandTotal > 0 ? (item.totalAmount / grandTotal) * 100 : 0,
      }));
  }, [filteredReceipts, selectedCompanyFilter, customerSearch]);

  return (
    <div className="p-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">ภาพรวมระบบจัดการเอกสารบัญชีการเงิน</p>
        </div>

        {/* แท็บสลับระหว่าง ภาพรวมใบเสร็จ และ ยอดขาย (Import Excel) */}
        <div className="inline-flex bg-gray-100 p-1 rounded-xl border border-gray-200">
          <button
            onClick={() => setActiveTab("receipts")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === "receipts"
                ? "bg-white text-blue-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Receipt size={16} />
            ภาพรวมใบเสร็จ
          </button>
          <button
            onClick={() => setActiveTab("sales")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === "sales"
                ? "bg-white text-emerald-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <FileSpreadsheet size={16} />
            ยอดขาย & Export Excel
          </button>
        </div>
      </div>

      {activeTab === "sales" ? (
        <SalesSummarySection />
      ) : (
        <>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div className="flex flex-wrap items-center gap-3 bg-white p-2 rounded-lg border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-700 pl-2">ตัวกรองเวลา:</span>
          <select 
            value={filterType} 
            onChange={(e) => {
              setFilterType(e.target.value as any);
              setFilterValue("");
            }}
            className="text-sm border border-gray-300 rounded-md p-1.5 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">ทั้งหมด (All Time)</option>
            <option value="date">รายวัน (Day)</option>
            <option value="month">รายเดือน (Month)</option>
            <option value="year">รายปี (Year)</option>
          </select>

          {filterType === "date" && (
            <input type="date" value={filterValue} onChange={(e) => setFilterValue(e.target.value)} className="text-sm border border-gray-300 rounded-md p-1.5 focus:ring-blue-500 focus:border-blue-500" />
          )}
          {filterType === "month" && (
            <input type="month" value={filterValue} onChange={(e) => setFilterValue(e.target.value)} className="text-sm border border-gray-300 rounded-md p-1.5 focus:ring-blue-500 focus:border-blue-500" />
          )}
          {filterType === "year" && (
            <input type="number" min="2020" max="2100" placeholder="YYYY" value={filterValue} onChange={(e) => setFilterValue(e.target.value)} className="text-sm border border-gray-300 rounded-md p-1.5 w-24 focus:ring-blue-500 focus:border-blue-500" />
          )}

          <span className="text-sm font-medium text-gray-700 pl-2 border-l border-gray-200">บริษัท:</span>
          <select
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setSelectedCompanyFilter(null);
            }}
            className="text-sm border border-gray-300 rounded-md p-1.5 focus:ring-blue-500 focus:border-blue-500 max-w-[240px]"
          >
            <option value="ALL">ทุกบริษัท (All Companies)</option>
            {availableCompanies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">ใบเสร็จทั้งหมด</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{loading ? "..." : totalReceipts}</p>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Receipt className="text-blue-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm text-gray-500">ยอดบิลทั้งหมด</p>
              <p className="text-2xl font-bold text-gray-900">{loading ? "..." : `฿${formatCurrency(totalAmount)}`}</p>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <TrendingUp className="text-green-600" size={24} />
            </div>
          </div>
          <div className="pt-2 border-t border-gray-100 flex flex-col gap-1">
             <p className="text-sm text-gray-500 flex justify-between">
                <span>ยอดหักค่าใช้จ่าย:</span> 
                <span className="font-semibold text-gray-600">฿{loading ? "..." : formatCurrency(totalDeductions)}</span>
             </p>
             <p className="text-sm text-gray-500 flex justify-between">
                <span>ยอดรับจริงแล้ว:</span> 
                <span className="font-bold text-blue-700">฿{loading ? "..." : formatCurrency(totalActualAmount)}</span>
             </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">บริษัท (Company)</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{loading ? "..." : uniqueCompanies}</p>
            </div>
            <div className="p-3 bg-purple-50 rounded-lg">
              <Building2 className="text-purple-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">ลูกค้า (Customer)</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{loading ? "..." : uniqueCustomers}</p>
            </div>
            <div className="p-3 bg-orange-50 rounded-lg">
              <FileText className="text-orange-600" size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Sales Breakdown by Company & Customer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* By Company */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Building2 className="text-purple-600" size={20} />
                ยอดขายแยกตามบริษัท
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">คลิกที่บริษัทเพื่อกรองยอดขายตามลูกค้าของบริษัทนั้น</p>
            </div>
            <span className="text-xs px-2.5 py-1 bg-purple-50 text-purple-700 rounded-full font-medium shrink-0">
              {salesByCompany.length} บริษัท
            </span>
          </div>
          <div className="p-4 flex-1 overflow-y-auto max-h-[380px]">
            {loading ? (
              <div className="flex justify-center py-8 text-gray-400">
                <Loader2 className="animate-spin" size={24} />
              </div>
            ) : salesByCompany.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-8">ไม่มีข้อมูลยอดขายในช่วงเวลาที่เลือก</p>
            ) : (
              <div className="space-y-3">
                {salesByCompany.map((comp) => {
                  const isSelected = selectedCompanyFilter === comp.company_code;
                  return (
                    <button
                      key={comp.company_code}
                      type="button"
                      onClick={() =>
                        setSelectedCompanyFilter((prev) =>
                          prev === comp.company_code ? null : comp.company_code
                        )
                      }
                      className={`w-full text-left p-3 rounded-lg border transition-all ${
                        isSelected
                          ? "border-purple-400 bg-purple-50/70 ring-1 ring-purple-300"
                          : "border-gray-100 hover:border-gray-200 hover:bg-gray-50/70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="bg-purple-100 text-purple-700 text-xs font-semibold px-2 py-0.5 rounded">
                              {comp.company_code}
                            </span>
                            <span className="text-sm font-medium text-gray-800 truncate" title={comp.company_name}>
                              {comp.company_name}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {comp.count} รายการ • รับจริงแล้ว{" "}
                            <span className="font-semibold text-blue-700">฿{formatCurrency(comp.actualAmount)}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-gray-900">฿{formatCurrency(comp.totalAmount)}</div>
                          <div className="text-xs text-purple-600 font-medium">{comp.sharePercent.toFixed(1)}%</div>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-purple-500 rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(comp.sharePercent, 1)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* By Customer */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Users className="text-orange-600" size={20} />
                ยอดขายแยกตามลูกค้า
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                {selectedCompanyFilter ? (
                  <button
                    type="button"
                    onClick={() => setSelectedCompanyFilter(null)}
                    className="inline-flex items-center gap-1 text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full hover:bg-purple-200 transition-colors"
                  >
                    เฉพาะบริษัท: {selectedCompanyFilter}
                    <X size={12} />
                  </button>
                ) : (
                  <p className="text-xs text-gray-500">แสดงทั้งหมด {salesByCustomer.length} ราย</p>
                )}
              </div>
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
              <input
                type="text"
                placeholder="ค้นหารหัส/ชื่อลูกค้า..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[380px]">
            {loading ? (
              <div className="flex justify-center py-8 text-gray-400">
                <Loader2 className="animate-spin" size={24} />
              </div>
            ) : salesByCustomer.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-8">ไม่พบข้อมูลยอดขายลูกค้า</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-100 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 font-medium w-10 text-center">#</th>
                    <th className="px-4 py-2.5 font-medium">ลูกค้า</th>
                    <th className="px-4 py-2.5 font-medium text-right">ยอดขาย (฿)</th>
                    <th className="px-4 py-2.5 font-medium text-right">รับจริง (฿)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {salesByCustomer.map((cust, idx) => (
                    <tr key={cust.customer_code} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-4 py-2.5 text-center text-gray-400">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="bg-orange-50 text-orange-700 font-semibold px-1.5 py-0.5 rounded">
                            {cust.customer_code}
                          </span>
                          <span className="font-medium text-gray-800 truncate max-w-[190px]" title={cust.customer_name}>
                            {cust.customer_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          {cust.companyList.map((cCode) => (
                            <span key={cCode} className="bg-gray-100 text-gray-600 text-[10px] px-1.5 py-0.2 rounded">
                              {cCode}
                            </span>
                          ))}
                          <span className="text-[11px] text-gray-400">
                            {cust.count} รายการ ({cust.sharePercent.toFixed(1)}%)
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-gray-900 whitespace-nowrap">
                        ฿{formatCurrency(cust.totalAmount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-blue-700 whitespace-nowrap">
                        ฿{formatCurrency(cust.actualAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* OCR Usage Stats */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-lg font-semibold text-gray-900">สรุปการใช้งานระบบ AI (OCR) ประจำวัน</h2>
          <span className="text-sm px-3 py-1 bg-blue-50 text-blue-700 rounded-full font-medium">ใช้ไปแล้ว: {ocrStats.total} ครั้ง</span>
        </div>
        <div className="px-6 py-4">
          {Object.keys(ocrStats.data || {}).length === 0 ? (
            <p className="text-sm text-gray-500">ยังไม่มีการใช้งานระบบ OCR ในวันนี้</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Object.entries(ocrStats.data).map(([model, count]) => (
                <div key={model} className="p-4 border border-gray-100 rounded-lg bg-gray-50 flex justify-between items-center">
                  <span className="text-sm font-medium text-gray-600 truncate mr-2" title={model}>{model}</span>
                  <span className="text-lg font-bold text-gray-900">{count as number}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cashflow (Weekly/Monthly) */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">กระแสเงินสด (Cashflow)</h2>
            <p className="text-sm text-gray-500 mt-1">เปรียบเทียบยอดตามแผน (Expected) และ ยอดรับจริง (Actual)</p>
          </div>
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button 
              onClick={() => setCashflowView('weekly')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${cashflowView === 'weekly' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              รายสัปดาห์
            </button>
            <button 
              onClick={() => setCashflowView('monthly')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${cashflowView === 'monthly' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              รายเดือน
            </button>
          </div>
        </div>
        <div className="p-6">
          {cashflowData.data.length === 0 ? (
             <p className="text-sm text-gray-500 text-center py-4">ยังไม่มีข้อมูลวันที่คาดว่าจะได้รับเงิน</p>
          ) : (
            <div className="space-y-6">
              {cashflowData.data.map((item, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="w-full sm:w-56 shrink-0 flex flex-col">
                    <span className="text-sm font-bold text-gray-800">{item.label}</span>
                    <span className="text-xs text-gray-500">{item.dateRange}</span>
                  </div>
                  <div className="flex-1 flex flex-col gap-1.5">
                    {/* Expected Bar */}
                    <div className="flex items-center gap-2">
                      <div className="w-16 shrink-0 text-xs text-gray-500 text-right">ยอดตามแผน</div>
                      <div className="flex-1 h-5 bg-gray-100 rounded-md overflow-hidden relative">
                        <div 
                          className="absolute top-0 left-0 h-full bg-blue-300 rounded-md transition-all duration-500" 
                          style={{ width: `${Math.max(item.expectedPercent, 1)}%` }}
                        ></div>
                      </div>
                      <div className="w-auto min-w-[120px] text-right text-xs font-semibold text-gray-700 shrink-0">
                        ฿{formatCurrency(item.expectedAmount)}
                      </div>
                    </div>
                    {/* Actual Bar */}
                    <div className="flex items-center gap-2">
                      <div className="w-16 shrink-0 text-xs text-blue-600 text-right font-medium">รับจริง</div>
                      <div className="flex-1 flex flex-col gap-1">
                        <div className="h-5 bg-blue-50 rounded-md overflow-hidden relative border border-blue-100">
                          <div 
                            className="absolute top-0 left-0 h-full bg-blue-600 rounded-md transition-all duration-500" 
                            style={{ width: `${Math.max(item.actualPercent, 0)}%` }}
                          ></div>
                        </div>
                        {/* Deductions Breakdown */}
                        {(item.whtAmount > 0 || item.bankFee > 0 || item.taxAmount > 0 || item.otherDeductions > 0) && (
                          <div className="flex flex-wrap gap-2 text-[11px] text-gray-500 bg-white border border-gray-100 rounded px-2 py-1 shadow-sm mt-1">
                            <span className="font-semibold text-gray-700 border-r pr-2 border-gray-200">
                                รวมหัก: ฿{formatCurrency(item.whtAmount + item.bankFee + item.taxAmount + item.otherDeductions)}
                            </span>
                            {item.whtAmount > 0 && <span>WHT: ฿{formatCurrency(item.whtAmount)}</span>}
                            {item.bankFee > 0 && <span>แบงค์ชาร์จ: ฿{formatCurrency(item.bankFee)}</span>}
                            {item.taxAmount > 0 && <span>ภาษี: ฿{formatCurrency(item.taxAmount)}</span>}
                            {item.otherDeductions > 0 && <span>อื่นๆ: ฿{formatCurrency(item.otherDeductions)}</span>}
                          </div>
                        )}
                      </div>
                      <div className="w-auto min-w-[120px] text-right text-xs shrink-0 flex flex-row items-baseline justify-end gap-1.5">
                        <span className="font-bold text-blue-700">฿{formatCurrency(item.actualAmount)}</span>
                        {item.expectedAmount > 0 && (
                          <span className={`text-[10px] font-medium ${
                            (item.actualAmount / item.expectedAmount) >= 1 ? "text-green-600" : "text-orange-500"
                          }`}>
                            ({((item.actualAmount / item.expectedAmount) * 100).toFixed(1)}%)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Receipts Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-lg font-semibold text-gray-900">ใบเสร็จล่าสุด</h2>
          <Link href="/receipts" className="text-sm text-blue-600 hover:text-blue-700 font-medium">
            ดูทั้งหมด →
          </Link>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-500">
            <Loader2 className="animate-spin mb-2" size={32} />
            <p>กำลังโหลดข้อมูล...</p>
          </div>
        ) : filteredReceipts.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-400">
            <Receipt size={48} className="mb-4 text-gray-200" />
            <p className="text-lg font-medium text-gray-500">ยังไม่มีข้อมูลใบเสร็จ</p>
            <p className="text-sm mt-1">กรุณาอัปโหลดไฟล์ Excel เพื่อเริ่มต้นใช้งาน</p>
          </div>
        ) : (
          <TableScrollWrapper>
            <table className="w-full text-left text-sm min-w-[750px]">
              <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 font-medium">เลขที่ใบเสร็จ</th>
                  <th className="px-4 py-3 font-medium">บริษัท</th>
                  <th className="px-4 py-3 font-medium">ลูกค้า</th>
                  <th className="px-4 py-3 font-medium">เลขที่ Invoice</th>
                  <th className="px-4 py-3 font-medium">วันที่</th>
                  <th className="px-4 py-3 font-medium text-right">ยอดรวม (฿)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredReceipts.slice(0, 10).map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium text-blue-600">{r.receipt_no}</td>
                    <td className="px-4 py-3 text-gray-700">
                      <span className="bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded mr-1">{r.company_code}</span>
                      <span className="text-xs text-gray-500">{r.company_name.substring(0, 30)}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <span className="bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded mr-1">{r.customer_code}</span>
                      <span className="text-xs text-gray-500">{r.customer_name.substring(0, 25)}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 font-mono text-xs">{r.invoice_no}</td>
                    <td className="px-4 py-3 text-gray-500">{formatDate(r.date)}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">฿{formatCurrency(Number(r.total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScrollWrapper>
        )}
      </div>
        </>
      )}
    </div>
  );
}
