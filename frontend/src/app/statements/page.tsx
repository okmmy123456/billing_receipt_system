"use client";

import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import Link from "next/link";
import {
  FileSpreadsheet,
  Download,
  Eye,
  Receipt,
  CheckCircle2,
  Clock,
  Building2,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  ExternalLink,
  Layers,
  ArrowRight,
  FileText,
  DollarSign,
  TrendingUp,
  RefreshCw,
  Printer,
  Table as TableIcon,
  LayoutGrid,
  Send,
  CheckCheck,
  RotateCcw,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface CompanyBreakdown {
  company: string;
  count: number;
  total: number;
}

interface StatementBatch {
  key: string;
  month: string;
  customer_code: string;
  customer_name: string;
  total_invoices: number;
  total_amount: number;
  invoiced_count: number;
  sent_count: number;
  imported_count: number;
  companies: CompanyBreakdown[];
  status: "imported" | "statement_sent" | "invoiced";
}

interface BatchSummary {
  total_batches: number;
  total_invoices: number;
  total_amount: number;
  invoiced_batches: number;
  sent_batches: number;
  pending_batches: number;
}

export default function StatementBatchesPage() {
  const [batches, setBatches] = useState<StatementBatch[]>([]);
  const [summary, setSummary] = useState<BatchSummary>({
    total_batches: 0,
    total_invoices: 0,
    total_amount: 0,
    invoiced_batches: 0,
    sent_batches: 0,
    pending_batches: 0,
  });
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [selectedCompany, setSelectedCompany] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [viewMode, setViewMode] = useState<"table" | "card">("table");

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBatches, setTotalBatches] = useState(0);

  // Preview Modal
  const [previewBatch, setPreviewBatch] = useState<StatementBatch | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState(0);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Receipt Modal
  const [receiptBatch, setReceiptBatch] = useState<StatementBatch | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptDate, setReceiptDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("transfer");
  const [bankName, setBankName] = useState<string>("");
  const [branch, setBranch] = useState<string>("");
  const [bankAccountNo, setBankAccountNo] = useState<string>("");
  const [expectedDate, setExpectedDate] = useState<string>("");
  const [createdReceiptsResult, setCreatedReceiptsResult] = useState<any[] | null>(null);

  // Status update loading
  const [markingBatchKey, setMarkingBatchKey] = useState<string | null>(null);

  // Read URL query params on mount (e.g. redirected from Receipts page)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const cust = urlParams.get("customer") || urlParams.get("search");
      const m = urlParams.get("month");
      if (cust) setCustomerSearch(cust);
      if (m) setSelectedMonth(m);
    }
  }, []);

  const fetchBatches = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.append("page", String(page));
      params.append("limit", String(limit));
      if (selectedMonth) params.append("month", selectedMonth);
      if (customerSearch) params.append("customer", customerSearch);
      if (selectedCompany) params.append("company", selectedCompany);
      if (selectedStatus) params.append("status", selectedStatus);
      params.append("_t", String(Date.now()));

      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-batches?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.data.success) {
        setBatches(res.data.batches || []);
        if (res.data.summary) setSummary(res.data.summary);
        if (res.data.available_months) setAvailableMonths(res.data.available_months);
        if (res.data.pagination) {
          setTotalPages(res.data.pagination.totalPages || 1);
          setTotalBatches(res.data.pagination.totalBatches || 0);
        }
      }
    } catch (err: any) {
      console.error("Error fetching statement batches:", err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, selectedMonth, customerSearch, selectedCompany, selectedStatus]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };

  const formatMonthThai = (monthStr: string) => {
    if (!monthStr) return "";
    const [y, m] = monthStr.split("-");
    const mNum = parseInt(m, 10);
    const monthsThai = [
      "มกราคม",
      "กุมภาพันธ์",
      "มีนาคม",
      "เมษายน",
      "พฤษภาคม",
      "มิถุนายน",
      "กรกฎาคม",
      "สิงหาคม",
      "กันยายน",
      "ตุลาคม",
      "พฤศจิกายน",
      "ธันวาคม",
    ];
    const monthName = monthsThai[mNum - 1] || m;
    const yearThai = parseInt(y, 10) + 543;
    return `${monthName} ${yearThai} (${monthStr})`;
  };

  const handleDownloadExcel = async (customerCode: string, month: string) => {
    try {
      setExportingExcel(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-excel`, {
        params: {
          customer_code: customerCode,
          customer: customerCode,
          month: month,
          token: token,
        },
        responseType: "blob",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Statement_of_Month_${customerCode}_${month.replace("-", "_")}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      let errMsg = err.message;
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          if (json.message) errMsg = json.message;
        } catch (_) {}
      } else if (err.response?.data?.message) {
        errMsg = err.response.data.message;
      }
      alert("เกิดข้อผิดพลาดในการดาวน์โหลด Excel: " + errMsg);
    } finally {
      setExportingExcel(false);
    }
  };

  const handleOpenPreview = async (batch: StatementBatch) => {
    setPreviewBatch(batch);
    setPreviewLoading(true);
    setSelectedSheetTab(0);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-data`, {
        params: {
          customer_code: batch.customer_code,
          customer: batch.customer_code,
          month: batch.month,
        },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.data.success) {
        setPreviewData(res.data);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการโหลดตัวอย่าง: " + (err.response?.data?.message || err.message));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleMarkBatchSent = async (batch: StatementBatch) => {
    if (
      !confirm(
        `คุณต้องการทำเครื่องหมายว่า "ส่ง Statement รอยืนยัน" สำหรับ ${batch.customer_name} ประจำเดือน ${batch.month} ใช่หรือไม่?`
      )
    ) {
      return;
    }

    try {
      setMarkingBatchKey(batch.key);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

      // 1. Get all IDs for this customer + month
      const idsRes = await axios.get(`${API_URL}/api/ar-invoices/all-ids`, {
        params: {
          customer: batch.customer_code,
          date_from: `${batch.month}-01`,
          date_to: `${batch.month}-31`,
        },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!idsRes.data.ids || idsRes.data.ids.length === 0) {
        alert("ไม่พบรายการ Invoice ในชุดนี้");
        return;
      }

      // 2. Mark sent
      const res = await axios.post(
        `${API_URL}/api/ar-invoices/statement-mark-sent`,
        {
          invoice_ids: idsRes.data.ids,
          billing_group_id: `STMT-${batch.customer_code}-${batch.month.replace("-", "")}`,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      if (res.data.success) {
        alert(res.data.message || "อัปเดตสถานะสำเร็จ");
        fetchBatches();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาด: " + (err.response?.data?.message || err.message));
    } finally {
      setMarkingBatchKey(null);
    }
  };

  const handleUnmarkBatchSent = async (batch: StatementBatch) => {
    if (
      !confirm(
        `คุณต้องการยกเลิกสถานะ "ส่งลูกค้าแล้ว" สำหรับ ${batch.customer_name} ประจำเดือน ${batch.month} ใช่หรือไม่?\n(สถานะจะเปลี่ยนกลับเป็น "ยังไม่ส่งลูกค้า")`
      )
    ) {
      return;
    }

    try {
      setMarkingBatchKey(batch.key);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

      // 1. Get all IDs for this customer + month
      const idsRes = await axios.get(`${API_URL}/api/ar-invoices/all-ids`, {
        params: {
          customer: batch.customer_code,
          date_from: `${batch.month}-01`,
          date_to: `${batch.month}-31`,
        },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!idsRes.data.ids || idsRes.data.ids.length === 0) {
        alert("ไม่พบรายการ Invoice ในชุดนี้");
        return;
      }

      // 2. Unmark sent
      const res = await axios.post(
        `${API_URL}/api/ar-invoices/statement-unmark-sent`,
        {
          invoice_ids: idsRes.data.ids,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      if (res.data.success) {
        alert(res.data.message || "ยกเลิกสถานะส่งลูกค้าแล้วเรียบร้อย");
        fetchBatches();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาด: " + (err.response?.data?.message || err.message));
    } finally {
      setMarkingBatchKey(null);
    }
  };

  const handleOpenReceiptModal = (batch: StatementBatch) => {
    setReceiptBatch(batch);
    setCreatedReceiptsResult(null);
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    setReceiptDate(`${yyyy}-${mm}-${dd}`);
    setExpectedDate("");
  };

  const handleCreateBatchReceipt = async () => {
    if (!receiptBatch) return;
    try {
      setReceiptLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

      // Fetch all IDs for this batch
      const idsRes = await axios.get(`${API_URL}/api/ar-invoices/all-ids`, {
        params: {
          customer: receiptBatch.customer_code,
          date_from: `${receiptBatch.month}-01`,
          date_to: `${receiptBatch.month}-31`,
        },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const invoiceIds = idsRes.data.ids || [];
      if (invoiceIds.length === 0) {
        alert("ไม่พบรายการ Invoice สำหรับการออกใบเสร็จ");
        return;
      }

      const payload = {
        invoice_ids: invoiceIds,
        payment_method: paymentMethod,
        receipt_date: receiptDate,
        expected_date: expectedDate || null,
        bank_name: bankName || null,
        branch: branch || null,
        bank_account_no: bankAccountNo || null,
        statement_month: receiptBatch.month,
        statement_customer_code: receiptBatch.customer_code,
        billing_group_id: `STMT-${receiptBatch.customer_code}-${receiptBatch.month.replace("-", "")}`,
        source: "statement",
      };

      const res = await axios.post(`${API_URL}/api/ar-invoices/create-receipt`, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.data.success) {
        setCreatedReceiptsResult(res.data.receipts);
        fetchBatches();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการสร้างใบเสร็จ: " + (err.response?.data?.message || err.message));
    } finally {
      setReceiptLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <FileSpreadsheet className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                รายการ Statement Invoice (ยืนยันยอดลูกค้า)
              </h1>
              <p className="text-xs text-slate-500">
                ระบบจัดการ Statement ประจำเดือน ดึงเฉพาะลูกค้ารายใหญ่ที่ไม่รับใบวางบิล (เช่น ISUZU) ตามที่กำหนดไว้ใน{" "}
                <Link href="/customers" className="text-emerald-700 underline font-semibold hover:text-emerald-900">
                  ข้อมูลลูกค้า (Customer Master)
                </Link>{" "}
                — จัดกลุ่มและแยกบริษัทให้อัตโนมัติทันที
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchBatches()}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </button>
          <Link
            href="/invoices"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
          >
            <Layers className="w-3.5 h-3.5" />
            ไปหน้าจัดการ Invoice (QAD)
          </Link>
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">ชุด Statement ทั้งหมด</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{summary.total_batches.toLocaleString()} ชุด</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">แบ่งตามลูกค้ารายเดือน</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">จำนวน Invoice ทั้งหมด</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{summary.total_invoices.toLocaleString()} ใบ</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">ยอดบิลทั้งหมดที่รอและตัดชำระ</p>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">ยอดรวมสุทธิทั้งระบบ</p>
            <h3 className="text-2xl font-bold text-emerald-600 font-mono mt-1">
              ฿{formatNumber(summary.total_amount)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Net Total (CR - DR)</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">สถานะการดำเนินการ</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-semibold rounded text-xs border border-amber-200">
                ยังไม่ส่ง {summary.pending_batches}
              </span>
              <span className="px-2.5 py-0.5 bg-teal-600 text-white font-extrabold rounded text-xs shadow-xs flex items-center gap-1">
                <CheckCheck className="w-3.5 h-3.5" />
                ส่งลูกค้าแล้ว {summary.sent_batches}
              </span>
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded text-xs border border-emerald-200">
                เสร็จสิ้น {summary.invoiced_batches}
              </span>
            </div>
          </div>
          <div className="p-3 bg-teal-50 text-teal-600 rounded-xl">
            <CheckCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            placeholder="ค้นหาชื่อหรือรหัสลูกค้า..."
            value={customerSearch}
            onChange={(e) => {
              setCustomerSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Month selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs text-slate-600">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="font-semibold text-slate-600">รอบเดือน:</span>
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="">ทุกรอบเดือน (All Months)</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthThai(m)}
                </option>
              ))}
            </select>
          </div>

          {/* Company filter */}
          <select
            value={selectedCompany}
            onChange={(e) => {
              setSelectedCompany(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            <option value="">ทุกบริษัท (All Companies)</option>
            <option value="TRM">TRM (Thai Radiator)</option>
            <option value="TCI">TCI (Thongchai Ind.)</option>
            <option value="TMC">TMC (Thongchai Mitoyo)</option>
            <option value="TRA">TRA (TR Asia)</option>
          </select>

          {/* Status filter */}
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            <option value="">ทุกสถานะ (All Status)</option>
            <option value="imported">ยังไม่ส่งลูกค้า (Imported)</option>
            <option value="grouped">✓ ส่งลูกค้าแล้ว (Statement Sent)</option>
            <option value="invoiced">ออกใบเสร็จแล้ว (Invoiced)</option>
          </select>

          {/* View Toggle (Table / Card) */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 ml-auto md:ml-0">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === "table"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
              title="แสดงแบบตาราง"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>ตาราง</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("card")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === "card"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
              title="แสดงแบบการ์ด"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>การ์ด</span>
            </button>
          </div>
        </div>
      </div>

      {/* Batches View: Table (Default) or Cards */}
      {viewMode === "table" ? (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <TableScrollWrapper>
            <table className="w-full text-left border-collapse text-sm min-w-[1000px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-28">รอบเดือน</th>
                  <th className="py-3.5 px-4 min-w-[220px]">รหัส / ชื่อลูกค้า</th>
                  <th className="py-3.5 px-4 min-w-[280px]">ยอดแยกตามบริษัท (Breakdown)</th>
                  <th className="py-3.5 px-4 text-center w-24">จำนวนบิล</th>
                  <th className="py-3.5 px-4 text-right w-36">ยอดรวมสุทธิ</th>
                  <th className="py-3.5 px-4 text-center w-36">สถานะ</th>
                  <th className="py-3.5 px-4 text-center min-w-[200px]">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
                      กำลังโหลดข้อมูล Statement Batches...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      ไม่พบข้อมูล Statement ตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  batches.map((batch) => {
                    const isIsuzu = batch.customer_code.startsWith("CLI");
                    const isSent = batch.status === "statement_sent";
                    const isInvoiced = batch.status === "invoiced";
                    return (
                      <tr
                        key={batch.key}
                        className={`transition ${
                          isSent
                            ? "bg-teal-50/50 hover:bg-teal-100/60 border-l-4 border-l-teal-600"
                            : isInvoiced
                            ? "bg-emerald-50/20 hover:bg-emerald-50/40"
                            : "hover:bg-slate-50/80"
                        }`}
                      >
                        {/* รอบเดือน */}
                        <td className="py-3.5 px-4 align-middle">
                          <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold font-mono text-xs rounded-lg border border-blue-200 block w-fit">
                            {batch.month}
                          </span>
                          <span className="text-[11px] text-slate-400 block mt-1">
                            {formatMonthThai(batch.month)}
                          </span>
                        </td>

                        {/* รหัส / ชื่อลูกค้า */}
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 bg-slate-900 text-white font-mono font-bold text-xs rounded shadow-2xs">
                              {batch.customer_code}
                            </span>
                            {isIsuzu && (
                              <span className="px-1.5 py-0.2 bg-rose-50 text-rose-700 text-[10px] font-bold rounded border border-rose-200">
                                ไม่รับใบวางบิล
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-slate-800 text-xs sm:text-sm mt-1 leading-snug">
                            {batch.customer_name}
                          </div>
                        </td>

                        {/* ยอดแยกตามบริษัท */}
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex flex-wrap gap-1.5">
                            {batch.companies.map((comp) => {
                              const hasTwoInstallments = comp.company === "TMC";
                              return (
                                <span
                                  key={comp.company}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-50 border border-slate-200 text-slate-700"
                                >
                                  <span className="font-bold text-slate-900">{comp.company}:</span>
                                  <span className="text-slate-600">{comp.count} ใบ</span>
                                  <span className="text-slate-300">|</span>
                                  <span className="font-mono font-semibold text-emerald-700">
                                    ฿{formatNumber(comp.total)}
                                  </span>
                                  {hasTwoInstallments && (
                                    <span className="text-[10px] bg-teal-100 text-teal-800 px-1.5 py-0.2 rounded font-bold">
                                      2 งวด
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </td>

                        {/* จำนวนบิล */}
                        <td className="py-3.5 px-4 text-center align-middle">
                          <span className="font-bold text-slate-800 text-sm font-mono">
                            {batch.total_invoices.toLocaleString()}
                          </span>
                          <span className="text-xs text-slate-400 block">ใบ</span>
                        </td>

                        {/* ยอดรวมสุทธิ */}
                        <td className="py-3.5 px-4 text-right align-middle">
                          <span className="font-bold font-mono text-emerald-600 text-sm sm:text-base">
                            ฿{formatNumber(batch.total_amount)}
                          </span>
                        </td>

                        {/* สถานะ */}
                        <td className="py-3.5 px-4 text-center align-middle">
                          {batch.status === "invoiced" ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full border border-emerald-300 shadow-2xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ออกใบเสร็จแล้ว
                            </span>
                          ) : batch.status === "statement_sent" ? (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 text-white font-extrabold text-xs rounded-full shadow-md shadow-teal-500/25 ring-2 ring-teal-300">
                              <CheckCheck className="w-4 h-4 text-white" />
                              ✓ ส่งลูกค้าแล้ว
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 font-semibold text-xs rounded-full border border-amber-200">
                              <Clock className="w-3.5 h-3.5 text-amber-500" />
                              ยังไม่ส่งลูกค้า
                            </span>
                          )}
                        </td>

                        {/* จัดการ */}
                        <td className="py-3.5 px-4 text-center align-middle">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => handleDownloadExcel(batch.customer_code, batch.month)}
                              disabled={exportingExcel}
                              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="ดาวน์โหลดไฟล์ Statement of Month (.xlsx)"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Excel</span>
                            </button>

                            <button
                              onClick={() => handleOpenPreview(batch)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1"
                              title="ดูตัวอย่าง (Preview)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>ดู</span>
                            </button>

                            {batch.status === "invoiced" ? (
                              <Link
                                href={`/receipts?searchTerm=${batch.customer_code}`}
                                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                title="ดูใบเสร็จรับเงินทั้งหมด"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>ดูใบเสร็จ</span>
                              </Link>
                            ) : (
                              <button
                                onClick={() => handleOpenReceiptModal(batch)}
                                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                title="ออกใบเสร็จทั้งชุด"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>ออกบิล</span>
                              </button>
                            )}

                            {batch.status === "statement_sent" ? (
                              <div className="flex items-center gap-1">
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-teal-100 text-teal-800 border border-teal-300 rounded-lg text-xs font-bold shadow-2xs"
                                  title="ส่ง Statement ให้ลูกค้าเรียบร้อยแล้ว"
                                >
                                  <CheckCheck className="w-3.5 h-3.5 text-teal-700" />
                                  <span>ส่งแล้ว</span>
                                </span>
                                <button
                                  onClick={() => handleUnmarkBatchSent(batch)}
                                  disabled={markingBatchKey === batch.key}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 text-xs transition cursor-pointer"
                                  title="ยกเลิกสถานะส่งลูกค้าแล้ว"
                                >
                                  {markingBatchKey === batch.key ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            ) : batch.status === "imported" ? (
                              <button
                                onClick={() => handleMarkBatchSent(batch)}
                                disabled={markingBatchKey === batch.key}
                                className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 active:scale-95 text-teal-700 border border-teal-300 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                title="ทำเครื่องหมายว่าส่งลูกค้าแล้ว"
                              >
                                {markingBatchKey === batch.key ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                                ) : (
                                  <Send className="w-3.5 h-3.5 text-teal-600" />
                                )}
                                <span>ส่งลูกค้า</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </TableScrollWrapper>
        </div>
      ) : (
        /* Batches Card View (Alternative) */
        <div className="space-y-4">
          {loading ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-100 shadow-sm">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
              <p className="mt-3 text-sm text-slate-500 font-medium">กำลังโหลดข้อมูล Statement Batches...</p>
            </div>
          ) : batches.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-100 shadow-sm">
              <FileSpreadsheet className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="mt-3 text-base font-bold text-slate-700">ไม่พบข้อมูล Statement ตามเงื่อนไขที่เลือก</h3>
              <p className="text-xs text-slate-400 mt-1">ลองเปลี่ยนตัวกรองรอบเดือนหรือชื่อลูกค้า</p>
            </div>
          ) : (
            batches.map((batch) => {
              const isIsuzu = batch.customer_code.startsWith("CLI");
              const isSent = batch.status === "statement_sent";
              const isInvoiced = batch.status === "invoiced";
              return (
                <div
                  key={batch.key}
                  className={`bg-white rounded-2xl border transition duration-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${
                    isSent
                      ? "border-teal-300 bg-gradient-to-r from-teal-50/50 via-white to-white shadow-md shadow-teal-500/5 border-l-[6px] border-l-teal-600"
                      : isInvoiced
                      ? "border-emerald-200 bg-white shadow-sm hover:shadow-md"
                      : "border-slate-200/80 shadow-sm hover:shadow-md"
                  }`}
                >
                  {/* Left: Customer & Month info */}
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 bg-slate-900 text-white font-mono font-bold text-xs rounded-lg shadow-sm">
                        {batch.customer_code}
                      </span>
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-semibold text-xs rounded-lg border border-blue-200">
                        รอบ {batch.month} ({formatMonthThai(batch.month)})
                      </span>
                      {batch.status === "invoiced" ? (
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ออกใบเสร็จแล้ว
                        </span>
                      ) : batch.status === "statement_sent" ? (
                        <span className="px-3.5 py-1.5 bg-teal-600 text-white font-extrabold text-xs rounded-full flex items-center gap-1.5 shadow-md shadow-teal-500/25 ring-2 ring-teal-300">
                          <CheckCheck className="w-4 h-4 text-white" />
                          ✓ ส่งลูกค้าแล้ว
                        </span>
                      ) : (
                        <span className="px-3 py-1 bg-amber-50 text-amber-700 font-semibold text-xs rounded-full border border-amber-200 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          ยังไม่ส่งลูกค้า (รอยืนยัน)
                        </span>
                      )}
                      {isIsuzu && (
                        <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[11px] font-bold rounded border border-rose-200">
                          ลูกค้ารายใหญ่ (ไม่รับใบวางบิล)
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="text-lg font-bold text-slate-800 tracking-tight">
                        {batch.customer_name}
                      </h2>
                    </div>

                    {/* Company breakdown pills */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-slate-400 font-medium mr-1">แยกตามบริษัท:</span>
                      {batch.companies.map((comp) => {
                        const hasTwoInstallments = comp.company === "TMC";
                        return (
                          <div
                            key={comp.company}
                            className="px-2.5 py-1 rounded-lg text-xs bg-slate-50 border border-slate-200 text-slate-700 flex items-center gap-1.5"
                          >
                            <span className="font-bold text-slate-900">{comp.company}:</span>
                            <span>{comp.count} บิล</span>
                            <span className="text-slate-400">|</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              ฿{formatNumber(comp.total)}
                            </span>
                            {hasTwoInstallments && (
                              <span className="ml-1 px-1 py-0.2 text-[10px] bg-teal-100 text-teal-800 rounded font-bold">
                                2 งวด (1-15 & 16-31)
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Middle: Amount & Invoices count */}
                  <div className="lg:text-right border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6 shrink-0 min-w-[200px]">
                    <div className="text-xs text-slate-400 font-medium">จำนวน Invoice รวม</div>
                    <div className="text-lg font-bold text-slate-800 mt-0.5">
                      {batch.total_invoices.toLocaleString()} ใบ
                    </div>
                    <div className="text-xs text-slate-400 font-medium mt-2">ยอดรวมสุทธิ (Net Total)</div>
                    <div className="text-xl font-bold font-mono text-emerald-600 mt-0.5">
                      ฿{formatNumber(batch.total_amount)}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap lg:flex-col gap-2 shrink-0 border-t lg:border-t-0 border-slate-100 pt-4 lg:pt-0">
                    <button
                      onClick={() => handleDownloadExcel(batch.customer_code, batch.month)}
                      disabled={exportingExcel}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
                      title="ดาวน์โหลดไฟล์ Statement of Month (.xlsx) แบ่งชีทตามบริษัทและงวดชำระ"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ดาวน์โหลด Excel (.xlsx)
                    </button>

                    <button
                      onClick={() => handleOpenPreview(batch)}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      ดูตัวอย่าง (Preview)
                    </button>

                    {batch.status === "invoiced" ? (
                      <Link
                        href={`/receipts?searchTerm=${batch.customer_code}`}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        ดูใบเสร็จรับเงินที่สร้างแล้ว
                      </Link>
                    ) : (
                      <button
                        onClick={() => handleOpenReceiptModal(batch)}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        ออกใบเสร็จทั้งชุด
                      </button>
                    )}

                    {batch.status === "statement_sent" && (
                      <div className="flex items-center justify-between gap-2 bg-teal-50 border border-teal-200 px-3 py-2 rounded-xl">
                        <div className="flex items-center gap-1.5 text-teal-800 font-extrabold text-xs">
                          <CheckCheck className="w-4 h-4 text-teal-600" />
                          <span>ส่งลูกค้าแล้ว</span>
                        </div>
                        <button
                          onClick={() => handleUnmarkBatchSent(batch)}
                          disabled={markingBatchKey === batch.key}
                          className="text-[11px] text-slate-500 hover:text-rose-600 underline font-semibold flex items-center gap-1 cursor-pointer transition"
                          title="ยกเลิกสถานะส่งลูกค้าแล้ว"
                        >
                          {markingBatchKey === batch.key ? (
                            <Loader2 className="w-3 h-3 animate-spin text-rose-500" />
                          ) : (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          ยกเลิกส่ง
                        </button>
                      </div>
                    )}

                    {batch.status === "imported" && (
                      <button
                        onClick={() => handleMarkBatchSent(batch)}
                        disabled={markingBatchKey === batch.key}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-300 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer"
                      >
                        {markingBatchKey === batch.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                        ) : (
                          <Send className="w-3.5 h-3.5 text-teal-600" />
                        )}
                        ทำเครื่องหมายว่าส่งลูกค้าแล้ว
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              แสดงหน้า <strong className="text-slate-800">{page}</strong> จาก{" "}
              <strong className="text-slate-800">{totalPages}</strong> (ทั้งหมด {totalBatches.toLocaleString()} ชุด)
            </span>
            <div className="flex items-center gap-1.5 pl-3 border-l border-slate-200">
              <span className="text-xs text-slate-500">แสดงต่อหน้า:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 text-xs border border-slate-200 rounded-lg text-slate-700 bg-white"
              >
                <option value={10}>10 ชุด</option>
                <option value={15}>15 ชุด</option>
                <option value={30}>30 ชุด</option>
                <option value={50}>50 ชุด</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
              {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-2 rounded-lg border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Statement Preview Modal                                                   */}
      {/* ========================================================================= */}
      {previewBatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <FileSpreadsheet className="w-6 h-6" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold text-slate-800">
                      ตัวอย่าง Statement of Month — {previewBatch.customer_name}
                    </h2>
                    {previewBatch.status === "invoiced" ? (
                      <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ออกใบเสร็จแล้ว
                      </span>
                    ) : previewBatch.status === "statement_sent" ? (
                      <span className="px-3 py-1 bg-teal-600 text-white font-extrabold text-xs rounded-full flex items-center gap-1.5 shadow-sm ring-2 ring-teal-200">
                        <CheckCheck className="w-4 h-4 text-white" />
                        ✓ ส่งลูกค้าแล้ว
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 font-semibold text-xs rounded-full border border-amber-200 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                        ยังไม่ส่งลูกค้า (รอยืนยัน)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    รอบประจำเดือน: <strong>{previewBatch.month}</strong> | รหัสลูกค้า:{" "}
                    <strong>{previewBatch.customer_code}</strong> | ทั้งหมด{" "}
                    <strong>{previewBatch.total_invoices}</strong> ใบ (฿{formatNumber(previewBatch.total_amount)})
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setPreviewBatch(null);
                  setPreviewData(null);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto space-y-4">
              {previewLoading ? (
                <div className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
                  <p className="text-sm text-slate-500 mt-2">กำลังโหลดข้อมูล Statement sheets...</p>
                </div>
              ) : previewData?.sheets ? (
                <>
                  {/* Sheet Tabs */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    <span className="text-xs font-bold text-slate-500 mr-2">ชีทในไฟล์ Excel:</span>
                    {previewData.sheets.map((sheet: any, idx: number) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedSheetTab(idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                          selectedSheetTab === idx
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        <span>{sheet.sheetName}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                            selectedSheetTab === idx ? "bg-emerald-700 text-white" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {sheet.items?.length || 0}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Active Sheet Detail */}
                  {previewData.sheets[selectedSheetTab] && (
                    <div className="space-y-3">
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <span className="text-xs font-bold text-slate-500">ชื่อบริษัท:</span>
                          <h4 className="text-sm font-bold text-slate-800">
                            {previewData.sheets[selectedSheetTab].companyName}
                          </h4>
                        </div>
                        <div className="flex flex-wrap items-center gap-6">
                          <div>
                            <span className="text-xs font-bold text-slate-500">จำนวนบิล:</span>
                            <p className="text-sm font-bold text-slate-800">
                              {previewData.sheets[selectedSheetTab].items?.length || 0} ใบ
                            </p>
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-500">ยอดก่อนภาษี:</span>
                            <p className="text-sm font-bold font-mono text-slate-700">
                              ฿{formatNumber(previewData.sheets[selectedSheetTab].totalBase || 0)}
                            </p>
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-500">ภาษี VAT:</span>
                            <p className="text-sm font-bold font-mono text-slate-700">
                              ฿{formatNumber(previewData.sheets[selectedSheetTab].totalVat || 0)}
                            </p>
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-500">ยอดรวมชีทนี้:</span>
                            <p className="text-base font-bold font-mono text-emerald-600">
                              ฿{formatNumber(
                                previewData.sheets[selectedSheetTab].totalAmount ??
                                previewData.sheets[selectedSheetTab].totalSum ??
                                0
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Items Table */}
                      <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                        <TableScrollWrapper>
                          <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                          <thead className="bg-slate-100 sticky top-0 text-slate-600 font-semibold border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3 text-center w-12">ลำดับ</th>
                              <th className="py-2.5 px-3">วันที่ (Date)</th>
                              <th className="py-2.5 px-3">เลขที่ Invoice</th>
                              <th className="py-2.5 px-3">ประเภท</th>
                              <th className="py-2.5 px-3 text-right">จำนวนเงิน (Total)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {previewData.sheets[selectedSheetTab].items?.map((it: any, i: number) => (
                              <tr key={i} className="hover:bg-slate-50">
                                <td className="py-2 px-3 text-center text-slate-400">{i + 1}</td>
                                <td className="py-2 px-3 text-slate-600 font-mono">
                                  {it.formattedDate || formatDateDDMMYYYY(it.invoice_date)}
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-800 font-mono">
                                  {it.invoice_no}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 font-semibold text-slate-600">
                                    {it.doc_type || "LI"}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">
                                  ฿{formatNumber(it.total)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </TableScrollWrapper>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-center text-sm text-slate-400 py-10">ไม่พบข้อมูลตัวอย่าง</p>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                ไฟล์ Excel จะจัดรูปแบบตาราง เส้นขอบ สรุปยอด รวมเป็น multi-sheets อัตโนมัติ
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {previewBatch.status === "statement_sent" ? (
                  <button
                    onClick={async () => {
                      await handleUnmarkBatchSent(previewBatch);
                      setPreviewBatch((prev) => (prev ? { ...prev, status: "imported" } : null));
                    }}
                    disabled={markingBatchKey === previewBatch.key}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    {markingBatchKey === previewBatch.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    ยกเลิกสถานะส่ง
                  </button>
                ) : previewBatch.status === "imported" ? (
                  <button
                    onClick={async () => {
                      await handleMarkBatchSent(previewBatch);
                      setPreviewBatch((prev) => (prev ? { ...prev, status: "statement_sent" } : null));
                    }}
                    disabled={markingBatchKey === previewBatch.key}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                  >
                    {markingBatchKey === previewBatch.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    ทำเครื่องหมายว่าส่งลูกค้าแล้ว
                  </button>
                ) : null}

                <button
                  onClick={() => handleDownloadExcel(previewBatch.customer_code, previewBatch.month)}
                  disabled={exportingExcel}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ดาวน์โหลดไฟล์ Excel
                </button>
                <button
                  onClick={() => {
                    setPreviewBatch(null);
                    setPreviewData(null);
                  }}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Batch Receipt Creation Modal                                              */}
      {/* ========================================================================= */}
      {receiptBatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Receipt className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ออกใบเสร็จรับเงินจาก Statement</h2>
                  <p className="text-xs text-slate-500">
                    {receiptBatch.customer_name} ({receiptBatch.customer_code}) — รอบ {receiptBatch.month}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReceiptBatch(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {createdReceiptsResult ? (
                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-bold text-slate-800">สร้างใบเสร็จรับเงินสำเร็จเรียบร้อย!</h3>
                  <div className="space-y-2">
                    {createdReceiptsResult.map((r, idx) => (
                      <div
                        key={idx}
                        className="bg-white p-4 rounded-xl border border-emerald-100 flex items-center justify-between"
                      >
                        <div className="text-left">
                          <p className="font-mono font-bold text-blue-600">{r.receipt_no}</p>
                          <p className="text-xs text-slate-500">
                            {r.company_name} ({r.items_count} บิล)
                          </p>
                        </div>
                        <div className="text-right flex items-center gap-3">
                          <span className="font-bold font-mono text-slate-800">฿{formatNumber(r.total)}</span>
                          <Link
                            href={`/receipts/${r.receipt_no}/print`}
                            target="_blank"
                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            พิมพ์
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex justify-center gap-3">
                    <Link
                      href="/receipts"
                      className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition"
                    >
                      ไปหน้ารายการใบเสร็จ
                    </Link>
                    <button
                      onClick={() => setReceiptBatch(null)}
                      className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-100 transition"
                    >
                      ปิดหน้าต่าง
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Selected Summary */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">จำนวน Invoice ทั้งหมดในชุดนี้:</span>
                      <span className="font-bold text-slate-800">{receiptBatch.total_invoices} รายการ</span>
                    </div>
                    <div className="flex items-center justify-between text-base">
                      <span className="text-slate-600 font-medium">ยอดรวมสุทธิที่จะออกบิล:</span>
                      <span className="font-bold font-mono text-emerald-600 text-lg">
                        ฿{formatNumber(receiptBatch.total_amount)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      * ระบบจะแยกใบเสร็จตามบริษัท ({receiptBatch.companies.map((c) => c.company).join(", ")})
                      และแยกตามงวดชำระ (กรณีเงื่อนไขแบ่งจ่าย 2 งวด เช่น TMC) ให้อัตโนมัติ
                    </p>
                  </div>

                  {/* Form fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        วันที่ออกใบเสร็จ:
                      </label>
                      <input
                        type="date"
                        value={receiptDate}
                        onChange={(e) => setReceiptDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">วิธีการชำระเงิน:</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:outline-none bg-white"
                      >
                        <option value="transfer">โอนเงินเข้าบัญชี (Transfer)</option>
                        <option value="cheque">เช็ค (Cheque)</option>
                        <option value="cash">เงินสด (Cash)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ธนาคาร (ไม่บังคับ):
                      </label>
                      <input
                        type="text"
                        placeholder="เช่น ธนาคารกรุงเทพ, กสิกรไทย"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        วันที่คาดว่าจะได้รับเงิน (Expected Date):
                      </label>
                      <input
                        type="date"
                        value={expectedDate}
                        onChange={(e) => setExpectedDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            {!createdReceiptsResult && (
              <div className="p-6 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setReceiptBatch(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-white transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleCreateBatchReceipt}
                  disabled={receiptLoading}
                  className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20 transition disabled:opacity-50"
                >
                  {receiptLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังสร้างใบเสร็จ...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      ยืนยันสร้างใบเสร็จรับเงิน
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
