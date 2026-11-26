"use client";

import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  FileSpreadsheet,
  Download,
  Building2,
  Users,
  Search,
  X,
  AlertCircle,
  Loader2,
  Calendar,
  TrendingUp,
  Layers,
  CheckCircle2,
  Clock,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";
import SalesTrendChart, {
  MonthlyTrendItem,
  YearlyTrendItem,
} from "@/components/SalesTrendChart";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

type PeriodType = "all" | "weekly" | "monthly" | "yearly";

interface CustomerSalesItem {
  customer_code: string;
  customer_name: string;
  companies: string[];
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
  outstanding_amount: number;
}

interface CompanySalesItem {
  company_code: string;
  company_name: string;
  customer_count: number;
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
  outstanding_amount: number;
}

interface OptionCompany {
  company_code: string;
  company_name: string;
}

interface OptionCustomer {
  customer_code: string;
  customer_name: string;
}

const THAI_MONTHS = [
  { value: 1, label: "มกราคม (01)" },
  { value: 2, label: "กุมภาพันธ์ (02)" },
  { value: 3, label: "มีนาคม (03)" },
  { value: 4, label: "เมษายน (04)" },
  { value: 5, label: "พฤษภาคม (05)" },
  { value: 6, label: "มิถุนายน (06)" },
  { value: 7, label: "กรกฎาคม (07)" },
  { value: 8, label: "สิงหาคม (08)" },
  { value: 9, label: "กันยายน (09)" },
  { value: 10, label: "ตุลาคม (10)" },
  { value: 11, label: "พฤศจิกายน (11)" },
  { value: 12, label: "ธันวาคม (12)" },
];

const WEEK_OPTIONS = [
  { value: 1, label: "สัปดาห์ที่ 1 (วันที่ 1-7)" },
  { value: 2, label: "สัปดาห์ที่ 2 (วันที่ 8-14)" },
  { value: 3, label: "สัปดาห์ที่ 3 (วันที่ 15-21)" },
  { value: 4, label: "สัปดาห์ที่ 4 (วันที่ 22-28)" },
  { value: 5, label: "สัปดาห์ที่ 5 (วันที่ 29-31)" },
];

const formatCurrency = (val: number) =>
  Number(val || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function SalesSummarySection() {
  const now = new Date();
  const currentYear = now.getFullYear();

  // ตัวเลือก Dropdown สำหรับกรองและ Export Excel
  const [periodType, setPeriodType] = useState<PeriodType>("monthly");
  const [periodYear, setPeriodYear] = useState<string>(String(currentYear));
  const [periodMonth, setPeriodMonth] = useState<string>(String(now.getMonth() + 1));
  const [periodWeek, setPeriodWeek] = useState<string>("ALL");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [customerFilter, setCustomerFilter] = useState<string>("ALL");
  const [customerSearch, setCustomerSearch] = useState<string>("");

  // ข้อมูลจาก API (ar_invoices)
  const [byCustomer, setByCustomer] = useState<CustomerSalesItem[]>([]);
  const [byCompany, setByCompany] = useState<CompanySalesItem[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([currentYear]);
  const [availableCompanies, setAvailableCompanies] = useState<OptionCompany[]>([]);
  const [availableCustomers, setAvailableCustomers] = useState<OptionCustomer[]>([]);
  const [chartYear, setChartYear] = useState<number>(currentYear);
  const [prevYear, setPrevYear] = useState<number>(currentYear - 1);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrendItem[]>([]);
  const [yearlyTrend, setYearlyTrend] = useState<YearlyTrendItem[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // สร้าง Query Params จากตัวกรองปัจจุบัน
  const buildFilterParams = () => {
    const params = new URLSearchParams();
    params.set("period_type", periodType);
    if (periodType !== "all" && periodYear !== "ALL") {
      params.set("period_year", periodYear);
    }
    if ((periodType === "monthly" || periodType === "weekly") && periodMonth !== "ALL") {
      params.set("period_month", periodMonth);
    }
    if (periodType === "weekly" && periodWeek !== "ALL") {
      params.set("period_week", periodWeek);
    }
    if (companyFilter !== "ALL") {
      params.set("company_code", companyFilter);
    }
    if (customerFilter !== "ALL") {
      params.set("customer_code", customerFilter);
    }
    return params;
  };

  // โหลดสรุปยอดขายจากฐานข้อมูล ar_invoices
  useEffect(() => {
    const fetchSales = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = buildFilterParams();
        params.set("_t", String(Date.now()));

        const res = await axios.get(`${API_URL}/api/sales-summary?${params.toString()}`);
        setByCustomer(res.data?.by_customer || []);
        setByCompany(res.data?.by_company || []);

        const trends = res.data?.trends;
        if (trends) {
          setChartYear(trends.chart_year || currentYear);
          setPrevYear(trends.prev_year || currentYear - 1);
          setMonthlyTrend(trends.monthly || []);
          setYearlyTrend(trends.yearly || []);
        }

        const opts = res.data?.options;
        if (opts?.years?.length > 0) setAvailableYears(opts.years);
        if (opts?.companies) setAvailableCompanies(opts.companies);
        if (opts?.customers) setAvailableCustomers(opts.customers);
      } catch (err: any) {
        console.error("Failed to fetch sales summary:", err);
        setErrorMsg(err?.response?.data?.error || "ไม่สามารถโหลดข้อมูลยอดขายได้");
      } finally {
        setLoading(false);
      }
    };

    fetchSales();
  }, [periodType, periodYear, periodMonth, periodWeek, companyFilter, customerFilter]);

  // กรองรายชื่อลูกค้าด้วยช่องค้นหาเพิ่มเติมบนหน้าจอ
  const displayedCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const list = q
      ? byCustomer.filter(
          (item) =>
            item.customer_code.toLowerCase().includes(q) ||
            item.customer_name.toLowerCase().includes(q)
        )
      : byCustomer;

    const grandTotal = list.reduce((s, r) => s + r.sum_total, 0);
    return list.map((item) => ({
      ...item,
      sharePercent: grandTotal > 0 ? (item.sum_total / grandTotal) * 100 : 0,
    }));
  }, [byCustomer, customerSearch]);

  const displayedCompanies = useMemo(() => {
    const grandTotal = byCompany.reduce((s, r) => s + r.sum_total, 0);
    return byCompany.map((item) => ({
      ...item,
      sharePercent: grandTotal > 0 ? (item.sum_total / grandTotal) * 100 : 0,
    }));
  }, [byCompany]);

  // ยอดรวม KPI
  const kpi = useMemo(() => {
    const sum_value = displayedCustomers.reduce((s, r) => s + r.sum_value, 0);
    const sum_vat = displayedCustomers.reduce((s, r) => s + r.sum_vat, 0);
    const sum_total = displayedCustomers.reduce((s, r) => s + r.sum_total, 0);
    const collected_amount = displayedCustomers.reduce((s, r) => s + Number(r.collected_amount || 0), 0);
    const outstanding_amount = displayedCustomers.reduce((s, r) => s + Number(r.outstanding_amount || 0), 0);
    const invoice_count = displayedCustomers.reduce((s, r) => s + r.invoice_count, 0);
    const collectionRate = sum_total > 0 ? (collected_amount / sum_total) * 100 : 0;
    return {
      sum_value,
      sum_vat,
      sum_total,
      collected_amount,
      outstanding_amount,
      collectionRate,
      invoice_count,
      customerCount: displayedCustomers.length,
      companyCount: displayedCompanies.length,
    };
  }, [displayedCustomers, displayedCompanies]);

  // Export Excel เฉพาะ 5 หัวข้อ: Code, Customer Name, Sum of Value, Sum of Vat, Sum of Total
  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      const params = buildFilterParams();
      if (customerSearch.trim()) {
        params.set("search", customerSearch.trim());
      }

      const res = await axios.get(`${API_URL}/api/sales-summary/export?${params.toString()}`, {
        responseType: "blob",
      });

      // อ่านชื่อไฟล์จาก header หรือสร้างชื่อไฟล์ตามตัวกรอง
      const disposition = res.headers["content-disposition"] || "";
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackName = `Sales_${companyFilter}_${periodType}_${periodYear}.xlsx`;
      const filename = match?.[1] || fallbackName;

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Failed to export Excel:", err);
      setErrorMsg("ไม่สามารถส่งออกไฟล์ Excel ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* แถบตัวเลือก Dropdown (ช่วงเวลา / บริษัท / ลูกค้า) + ปุ่ม Export Excel */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                รายงานยอดขาย & Export Excel
              </h2>
              <p className="text-xs text-gray-500">
                ส่งออกหัวข้อ: Code, Customer Name, Sum of Value, Sum of Vat, Sum of Total
              </p>
            </div>
          </div>

          <button
            onClick={handleExportExcel}
            disabled={exporting || loading || displayedCustomers.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-lg shadow-sm transition-colors"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Export Excel ({displayedCustomers.length} ลูกค้า)
          </button>
        </div>

        {/* ตัวเลือก Dropdown สำหรับ Export */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-3 border-t border-gray-100">
          {/* ช่วงเวลา */}
          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-gray-600 mb-1">
              <Calendar className="w-3.5 h-3.5 text-gray-400" />
              ช่วงเวลา
            </label>
            <select
              value={periodType}
              onChange={(e) => {
                const next = e.target.value as PeriodType;
                setPeriodType(next);
                if (next === "yearly" || next === "all") {
                  setPeriodMonth("ALL");
                  setPeriodWeek("ALL");
                } else if (next === "monthly") {
                  setPeriodWeek("ALL");
                  if (periodMonth === "ALL") setPeriodMonth(String(now.getMonth() + 1));
                } else if (next === "weekly") {
                  if (periodMonth === "ALL") setPeriodMonth(String(now.getMonth() + 1));
                }
              }}
              className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="weekly">รายสัปดาห์ (Weekly)</option>
              <option value="monthly">รายเดือน (Monthly)</option>
              <option value="yearly">รายปี (Yearly)</option>
              <option value="all">ทั้งหมด (All Time)</option>
            </select>
          </div>

          {/* ปี */}
          {periodType !== "all" && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">ปี (ค.ศ.)</label>
              <select
                value={periodYear}
                onChange={(e) => setPeriodYear(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="ALL">ทุกปี</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* เดือน */}
          {(periodType === "monthly" || periodType === "weekly") && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">เดือน</label>
              <select
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="ALL">ทุกเดือน</option>
                {THAI_MONTHS.map((m) => (
                  <option key={m.value} value={String(m.value)}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* สัปดาห์ */}
          {periodType === "weekly" && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">สัปดาห์</label>
              <select
                value={periodWeek}
                onChange={(e) => setPeriodWeek(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="ALL">ทุกสัปดาห์</option>
                {WEEK_OPTIONS.map((w) => (
                  <option key={w.value} value={String(w.value)}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* บริษัท */}
          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-gray-600 mb-1">
              <Building2 className="w-3.5 h-3.5 text-gray-400" />
              บริษัท
            </label>
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setCustomerFilter("ALL");
              }}
              className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="ALL">ทุกบริษัท (All)</option>
              {availableCompanies.map((c) => (
                <option key={c.company_code} value={c.company_code}>
                  {c.company_code} - {c.company_name}
                </option>
              ))}
            </select>
          </div>

          {/* ลูกค้า */}
          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-gray-600 mb-1">
              <Users className="w-3.5 h-3.5 text-gray-400" />
              ลูกค้า
            </label>
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="ALL">ทุกลูกค้า (All)</option>
              {availableCustomers.map((c) => (
                <option key={c.customer_code} value={c.customer_code}>
                  {c.customer_code} - {c.customer_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Sum of Value
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-gray-900">
            ฿{formatCurrency(kpi.sum_value)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            {kpi.customerCount} ลูกค้า · {kpi.invoice_count.toLocaleString()} บิล
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Sum of Vat
            </span>
            <Layers className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-amber-700">
            ฿{formatCurrency(kpi.sum_vat)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">ภาษีขายจาก Invoice</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Sum of Total (Invoice)
            </span>
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-indigo-700">
            ฿{formatCurrency(kpi.sum_total)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">ยอดขายรวมทั้งสิ้น</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-emerald-200 shadow-sm bg-emerald-50/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
              เก็บเงินแล้ว
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-700">
            ฿{formatCurrency(kpi.collected_amount)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-medium">
            {kpi.collectionRate.toFixed(1)}% ของยอด Invoice
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-orange-200 shadow-sm bg-orange-50/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-orange-700 uppercase tracking-wider">
              ค้างรับ
            </span>
            <Clock className="w-4 h-4 text-orange-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-orange-700">
            ฿{formatCurrency(kpi.outstanding_amount)}
          </div>
          <div className="mt-1 text-[11px] text-orange-600 font-medium">
            {(100 - kpi.collectionRate).toFixed(1)}% รอรับชำระ
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mr-2" />
          <span className="text-sm text-gray-500">กำลังโหลดข้อมูลยอดขาย...</span>
        </div>
      ) : (
        <>
          {/* กราฟเปรียบเทียบยอดขาย รายเดือน / รายปี */}
          <SalesTrendChart
            chartYear={chartYear}
            prevYear={prevYear}
            monthly={monthlyTrend}
            yearly={yearlyTrend}
            selectedMonth={periodType === "monthly" || periodType === "weekly" ? periodMonth : undefined}
            selectedYear={periodType !== "all" ? periodYear : undefined}
            onSelectMonth={(m) => {
              setPeriodType("monthly");
              setPeriodYear(String(chartYear));
              setPeriodMonth(String(m));
              setPeriodWeek("ALL");
            }}
            onSelectYear={(y) => {
              setPeriodType("yearly");
              setPeriodYear(String(y));
              setPeriodMonth("ALL");
              setPeriodWeek("ALL");
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ยอดขายตามบริษัท (4 cols) */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-gray-900 text-sm">ยอดขายตามบริษัท</h3>
              </div>
              {companyFilter !== "ALL" && (
                <button
                  onClick={() => {
                    setCompanyFilter("ALL");
                    setCustomerFilter("ALL");
                  }}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> ดูทุกบริษัท
                </button>
              )}
            </div>

            {displayedCompanies.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-400">
                ไม่มีข้อมูลยอดขายในช่วงเวลาที่เลือก
              </div>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[540px] overflow-y-auto">
                {displayedCompanies.map((comp) => {
                  const isActive = companyFilter === comp.company_code;
                  return (
                    <button
                      key={comp.company_code}
                      onClick={() => {
                        setCompanyFilter(isActive ? "ALL" : comp.company_code);
                        setCustomerFilter("ALL");
                      }}
                      className={`w-full text-left px-5 py-3.5 transition-colors hover:bg-blue-50/60 ${
                        isActive ? "bg-blue-50 border-l-4 border-l-blue-600" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-blue-100 text-blue-800">
                              {comp.company_code}
                            </span>
                            <span className="text-xs text-gray-500">
                              {comp.customer_count} ลูกค้า · {comp.invoice_count.toLocaleString()} บิล
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 truncate mt-1">
                            {comp.company_name}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-gray-900">
                            ฿{formatCurrency(comp.sum_total)}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            {comp.sharePercent.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-blue-600 h-1.5 rounded-full"
                          style={{ width: `${Math.min(100, comp.sharePercent)}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[11px] text-gray-500">
                        <span>Value: ฿{formatCurrency(comp.sum_value)}</span>
                        <span>VAT: ฿{formatCurrency(comp.sum_vat)}</span>
                      </div>
                      <div className="mt-1 flex justify-between text-[11px] font-medium">
                        <span className="text-emerald-700">
                          เก็บแล้ว: ฿{formatCurrency(comp.collected_amount || 0)}
                        </span>
                        <span className="text-orange-600">
                          ค้างรับ: ฿{formatCurrency(comp.outstanding_amount || 0)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ยอดขายตามลูกค้า (8 cols) */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-gray-900 text-sm">
                  ยอดขายตามลูกค้า
                  {companyFilter !== "ALL" && (
                    <span className="text-blue-600 ml-1">({companyFilter})</span>
                  )}
                </h3>
                <span className="text-xs text-gray-400">
                  ({displayedCustomers.length} รายการ)
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="ค้นหารหัส (Code) หรือชื่อลูกค้า..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>

            {displayedCustomers.length === 0 ? (
              <div className="p-12 text-center">
                <FileSpreadsheet className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">
                  ไม่พบข้อมูลยอดขายตามเงื่อนไขที่เลือก
                </p>
              </div>
            ) : (
              <TableScrollWrapper>
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 text-gray-600 text-xs uppercase border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Customer Name</th>
                      <th className="px-4 py-3 font-semibold text-right">Sum of Value</th>
                      <th className="px-4 py-3 font-semibold text-right">Sum of Vat</th>
                      <th className="px-4 py-3 font-semibold text-right">Sum of Total</th>
                      <th className="px-4 py-3 font-semibold text-right text-emerald-700 bg-emerald-50/50">เก็บเงินแล้ว</th>
                      <th className="px-4 py-3 font-semibold text-right text-orange-700 bg-orange-50/50">ค้างรับ</th>
                      <th className="px-4 py-3 font-semibold text-right">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {displayedCustomers.map((item) => (
                      <tr key={item.customer_code} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-gray-900 whitespace-nowrap">
                          {item.customer_code}
                          {companyFilter === "ALL" && item.companies.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {item.companies.map((c) => (
                                <span
                                  key={c}
                                  className="text-[10px] font-sans px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-gray-800">{item.customer_name}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-gray-700 whitespace-nowrap">
                          {formatCurrency(item.sum_value)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-amber-700 whitespace-nowrap">
                          {formatCurrency(item.sum_vat)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-indigo-700 whitespace-nowrap">
                          {formatCurrency(item.sum_total)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 bg-emerald-50/30 whitespace-nowrap">
                          {formatCurrency(item.collected_amount || 0)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-orange-600 bg-orange-50/30 whitespace-nowrap">
                          {formatCurrency(item.outstanding_amount || 0)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-gray-500 whitespace-nowrap">
                          {item.sharePercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-bold text-gray-900">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-right">
                        รวมทั้งหมด (Grand Total)
                      </td>
                      <td className="px-4 py-3 text-right font-mono whitespace-nowrap">
                        {formatCurrency(kpi.sum_value)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-amber-700 whitespace-nowrap">
                        {formatCurrency(kpi.sum_vat)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-indigo-700 whitespace-nowrap">
                        {formatCurrency(kpi.sum_total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700 bg-emerald-50/50 whitespace-nowrap">
                        {formatCurrency(kpi.collected_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-orange-700 bg-orange-50/50 whitespace-nowrap">
                        {formatCurrency(kpi.outstanding_amount)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">100.0%</td>
                    </tr>
                  </tfoot>
                </table>
              </TableScrollWrapper>
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
