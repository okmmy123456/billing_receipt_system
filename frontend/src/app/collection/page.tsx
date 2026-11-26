"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import axios from "axios";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import {
  Upload,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  Search,
  Calendar,
  Save,
  Filter,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Check,
  Building2,
  DollarSign,
  Clock,
  Layers,
  X
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface ReceiptItem {
  id: number;
  receipt_no: string;
  company_code: string;
  company_name: string;
  customer_code: string;
  customer_name: string;
  invoice_no: string;
  invoice_count?: number;
  total: number;
  receipt_date?: string | null;
  expected_date?: string | null;
  is_closed?: boolean;
  actualPayment?: any;
}

export default function CollectionPlanPage() {
  // Receipts list & status
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Upload Excel State
  const [showUploadCard, setShowUploadCard] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ success: boolean; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [dateStatusFilter, setDateStatusFilter] = useState("all"); // 'all', 'has_date', 'no_date'
  const [monthFilter, setMonthFilter] = useState("");

  // Quick edit state per row: { [receipt_no]: "YYYY-MM-DD" }
  const [editedDates, setEditedDates] = useState<{ [receipt_no: string]: string }>({});
  const [savingReceipts, setSavingReceipts] = useState<{ [receipt_no: string]: boolean }>({});
  const [savedSuccessReceipts, setSavedSuccessReceipts] = useState<{ [receipt_no: string]: boolean }>({});

  // Batch Selection State
  const [selectedReceiptNos, setSelectedReceiptNos] = useState<string[]>([]);
  const [batchDate, setBatchDate] = useState("");
  const [isBatchSaving, setIsBatchSaving] = useState(false);
  const [batchMessage, setBatchMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  useEffect(() => {
    fetchReceipts();
  }, []);

  const fetchReceipts = async () => {
    try {
      setRefreshing(true);
      const res = await axios.get(`${API_URL}/api/receipts?_t=${Date.now()}`);
      setReceipts(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch receipts:", error);
      showToast("เกิดข้อผิดพลาดในการโหลดรายการใบเสร็จ", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Upload Excel Handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadResult(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await axios.post(`${API_URL}/api/receipts/collection-upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setUploadResult({ success: true, message: res.data.message });
      showToast(res.data.message || "อัปเดตแผนเก็บเงินจากไฟล์สำเร็จ!");
      await fetchReceipts(); // รีเฟรชตารางด้านล่างทันที
    } catch (error: any) {
      console.error("Upload error:", error);
      setUploadResult({
        success: false,
        message: error.response?.data?.error || "เกิดข้อผิดพลาดในการอัปโหลด"
      });
      showToast("เกิดข้อผิดพลาดในการอัปโหลด", "error");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Save single row date change
  const handleSaveDate = async (receiptNo: string) => {
    const newDate = editedDates[receiptNo];
    if (newDate === undefined) return;

    try {
      setSavingReceipts(prev => ({ ...prev, [receiptNo]: true }));
      await axios.patch(`${API_URL}/api/receipts/${receiptNo}/expected-date`, {
        expected_date: newDate || null
      });

      // อัปเดตข้อมูลใน receipts list โดยตรง
      setReceipts(prev =>
        prev.map(r =>
          r.receipt_no === receiptNo ? { ...r, expected_date: newDate || null } : r
        )
      );

      // แสดง Check icon สำเร็จชั่วขณะ
      setSavedSuccessReceipts(prev => ({ ...prev, [receiptNo]: true }));
      setTimeout(() => {
        setSavedSuccessReceipts(prev => ({ ...prev, [receiptNo]: false }));
      }, 2500);

      showToast(`บันทึกวันที่ของบิล ${receiptNo} เรียบร้อยแล้ว`);
    } catch (error: any) {
      console.error("Save date error:", error);
      showToast(error.response?.data?.error || "บันทึกวันที่ไม่สำเร็จ", "error");
    } finally {
      setSavingReceipts(prev => ({ ...prev, [receiptNo]: false }));
    }
  };

  // Batch Update Handler
  const handleBatchUpdate = async () => {
    if (selectedReceiptNos.length === 0) {
      setBatchMessage({ type: "error", text: "กรุณาเลือกอย่างน้อย 1 รายการ" });
      return;
    }
    if (!batchDate) {
      setBatchMessage({ type: "error", text: "กรุณาเลือกวันที่คาดว่าจะได้รับเงินที่ต้องการเปลี่ยน" });
      return;
    }

    try {
      setIsBatchSaving(true);
      setBatchMessage(null);

      const res = await axios.post(`${API_URL}/api/receipts/batch-expected-date`, {
        receipt_nos: selectedReceiptNos,
        expected_date: batchDate
      });

      // อัปเดตใน state
      setReceipts(prev =>
        prev.map(r =>
          selectedReceiptNos.includes(r.receipt_no)
            ? { ...r, expected_date: batchDate }
            : r
        )
      );

      // เคลียร์ค่าที่แก้ไขค้างไว้ใน editedDates ของรายการที่เลือก
      setEditedDates(prev => {
        const next = { ...prev };
        selectedReceiptNos.forEach(no => delete next[no]);
        return next;
      });

      showToast(`อัปเดตวันที่ให้ ${selectedReceiptNos.length} ใบเสร็จเรียบร้อยแล้ว`);
      setSelectedReceiptNos([]);
      setBatchDate("");
    } catch (error: any) {
      console.error("Batch update error:", error);
      setBatchMessage({
        type: "error",
        text: error.response?.data?.error || "เกิดข้อผิดพลาดในการอัปเดตแบบกลุ่ม"
      });
    } finally {
      setIsBatchSaving(false);
    }
  };

  // Unique companies for filter dropdown
  const uniqueCompanies = useMemo(() => {
    const comps = new Map<string, string>();
    receipts.forEach(r => {
      if (r.company_code) {
        comps.set(r.company_code, r.company_name || r.company_code);
      }
    });
    return Array.from(comps.entries()).map(([code, name]) => ({ code, name }));
  }, [receipts]);

  // Filtered Receipts
  const filteredReceipts = useMemo(() => {
    return receipts.filter(r => {
      // 1. Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchNo = r.receipt_no?.toLowerCase().includes(term);
        const matchCust = r.customer_name?.toLowerCase().includes(term) || r.customer_code?.toLowerCase().includes(term);
        const matchInv = r.invoice_no?.toLowerCase().includes(term);
        const matchComp = r.company_name?.toLowerCase().includes(term) || r.company_code?.toLowerCase().includes(term);
        if (!matchNo && !matchCust && !matchInv && !matchComp) return false;
      }

      // 2. Company filter
      if (selectedCompany && r.company_code !== selectedCompany) {
        return false;
      }

      // 3. Date status filter
      if (dateStatusFilter === "has_date" && !r.expected_date) return false;
      if (dateStatusFilter === "no_date" && r.expected_date) return false;

      // 4. Month filter (match expected_date or receipt_date)
      if (monthFilter) {
        const expMonth = r.expected_date ? r.expected_date.substring(0, 7) : "";
        const recMonth = r.receipt_date ? r.receipt_date.substring(0, 7) : "";
        if (expMonth !== monthFilter && recMonth !== monthFilter) return false;
      }

      return true;
    });
  }, [receipts, searchTerm, selectedCompany, dateStatusFilter, monthFilter]);

  // Statistics
  const stats = useMemo(() => {
    const totalBills = receipts.length;
    const withDate = receipts.filter(r => !!r.expected_date).length;
    const withoutDate = totalBills - withDate;
    const totalAmount = receipts.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
    return { totalBills, withDate, withoutDate, totalAmount };
  }, [receipts]);

  // Pagination slice
  const totalPages = Math.ceil(filteredReceipts.length / pageSize) || 1;
  const paginatedReceipts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredReceipts.slice(start, start + pageSize);
  }, [filteredReceipts, currentPage, pageSize]);

  // Selection helpers
  const isAllPaginatedSelected =
    paginatedReceipts.length > 0 &&
    paginatedReceipts.every(r => selectedReceiptNos.includes(r.receipt_no));

  const toggleSelectAll = () => {
    if (isAllPaginatedSelected) {
      // เอาออกเฉพาะหน้านี้
      const paginatedNos = new Set(paginatedReceipts.map(r => r.receipt_no));
      setSelectedReceiptNos(prev => prev.filter(no => !paginatedNos.has(no)));
    } else {
      // เพิ่มทุกรายการในหน้านี้
      const newSelected = new Set(selectedReceiptNos);
      paginatedReceipts.forEach(r => newSelected.add(r.receipt_no));
      setSelectedReceiptNos(Array.from(newSelected));
    }
  };

  const toggleSelectOne = (receiptNo: string) => {
    setSelectedReceiptNos(prev =>
      prev.includes(receiptNo) ? prev.filter(no => no !== receiptNo) : [...prev, receiptNo]
    );
  };

  // Helper date formatter
  const formatDateDisplay = (dateStr?: string | null) => formatDateDDMMYYYY(dateStr, "-");

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 text-white transition-all transform animate-bounce duration-300 ${
            toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <span className="font-medium text-sm">{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 hover:opacity-75">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">แผนเก็บเงิน (Collection Plan)</h1>
              <p className="text-gray-500 text-sm mt-0.5">
                กำหนดและปรับเปลี่ยน "วันที่คาดว่าจะได้รับเงิน" เพื่อวางแผนกระแสเงินสด Cash Flow
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchReceipts()}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition-colors shadow-sm"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin text-blue-600" : ""} />
            รีเฟรช
          </button>

          <button
            onClick={() => setShowUploadCard(!showUploadCard)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm ${
              showUploadCard
                ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
                : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            <FileSpreadsheet size={16} />
            {showUploadCard ? "ซ่อนกล่องอัปโหลด Excel" : "อัปโหลด Excel แผนเก็บเงิน"}
            {showUploadCard ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Layers size={22} />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">ใบเสร็จทั้งหมด</div>
            <div className="text-xl font-bold text-gray-800">{stats.totalBills.toLocaleString()} บิล</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">กำหนดวันรับเงินแล้ว</div>
            <div className="text-xl font-bold text-emerald-700">{stats.withDate.toLocaleString()} บิล</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Clock size={22} />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">ยังไม่กำหนดวัน</div>
            <div className="text-xl font-bold text-amber-700">{stats.withoutDate.toLocaleString()} บิล</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <DollarSign size={22} />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">ยอดเงินรวมทั้งหมด</div>
            <div className="text-xl font-bold text-indigo-700">฿{formatCurrency(stats.totalAmount)}</div>
          </div>
        </div>
      </div>

      {/* Collapsible Excel Upload Card */}
      {showUploadCard && (
        <div className="bg-white rounded-2xl shadow-sm border border-blue-100 p-6 transition-all duration-300">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="text-blue-600" size={20} />
              <h2 className="text-base font-semibold text-gray-800">
                นำเข้าแผนเก็บเงินผ่านไฟล์ Excel (Batch Import)
              </h2>
            </div>
            <a
              href="/Collection_Plan_Template.xlsx"
              download
              className="text-xs flex items-center gap-1.5 text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-medium transition-colors border border-blue-200"
            >
              <Download size={14} />
              ดาวน์โหลดตัวอย่าง Template
            </a>
          </div>

          <div
            className="border-2 border-dashed border-blue-200 rounded-xl p-8 flex flex-col items-center justify-center bg-blue-50/40 hover:bg-blue-50/70 transition-colors cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".xlsx,.xls,.csv"
              className="hidden"
            />

            {isUploading ? (
              <>
                <Loader2 size={40} className="text-blue-600 animate-spin mb-3" />
                <p className="text-base font-medium text-gray-700">กำลังประมวลผลไฟล์ Excel...</p>
                <p className="text-xs text-gray-500 mt-1">ระบบกำลังจับคู่ใบเสร็จและอัปเดตวันที่ให้อัตโนมัติ</p>
              </>
            ) : (
              <>
                <FileSpreadsheet size={40} className="text-blue-500 mb-2" />
                <p className="text-base font-medium text-gray-700">คลิกที่นี่เพื่อเลือกไฟล์ Excel ของแผนก Collection</p>
                <p className="text-xs text-gray-500 mt-1">
                  ระบบจะตรวจหาคอลัมน์ที่มีคำว่า "Invoice" หรือ "เลขที่" คู่กับคอลัมน์ "Date" หรือ "วันที่"
                </p>
                <button
                  type="button"
                  className="mt-4 flex items-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm"
                >
                  <Upload size={16} />
                  เลือกไฟล์อัปโหลด
                </button>
              </>
            )}
          </div>

          {uploadResult && (
            <div
              className={`mt-4 p-4 rounded-xl flex items-start gap-3 ${
                uploadResult.success
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border border-rose-200 text-rose-800"
              }`}
            >
              {uploadResult.success ? (
                <CheckCircle2 className="shrink-0 mt-0.5 text-emerald-600" size={18} />
              ) : (
                <AlertCircle className="shrink-0 mt-0.5 text-rose-600" size={18} />
              )}
              <div className="text-sm">
                <p className="font-semibold">{uploadResult.success ? "อัปโหลดสำเร็จ" : "เกิดข้อผิดพลาด"}</p>
                <p className="mt-0.5">{uploadResult.message}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Table Top Header & Filters */}
        <div className="p-5 border-b border-gray-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-gray-800">ตารางจัดการวันที่คาดว่าจะได้รับเงิน</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                คลิกเลือกวันที่ใหม่ในช่อง แล้วกดปุ่มบันทึก เพื่ออัปเดตวันตามแผน
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>แสดงผล {filteredReceipts.length} จาก {receipts.length} รายการ</span>
            </div>
          </div>

          {/* Filter Controls Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="ค้นหาเลขที่บิล, Invoice, ลูกค้า..."
                value={searchTerm}
                onChange={e => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Company Filter */}
            <div>
              <select
                value={selectedCompany}
                onChange={e => {
                  setSelectedCompany(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
              >
                <option value="">ทุกบริษัทผู้ขาย (All Companies)</option>
                {uniqueCompanies.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Status Filter */}
            <div>
              <select
                value={dateStatusFilter}
                onChange={e => {
                  setDateStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
              >
                <option value="all">สถานะวัน: ทั้งหมด</option>
                <option value="has_date">มีกำหนดวันแล้ว</option>
                <option value="no_date">ยังไม่มีกำหนดวัน</option>
              </select>
            </div>

            {/* Month Filter */}
            <div>
              <input
                type="month"
                value={monthFilter}
                onChange={e => {
                  setMonthFilter(e.target.value);
                  setCurrentPage(1);
                }}
                title="กรองตามเดือน"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
              />
            </div>
          </div>

          {/* Batch Action Bar (Appears when items are checked) */}
          {selectedReceiptNos.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold">
                  {selectedReceiptNos.length}
                </span>
                <span className="text-sm font-semibold text-blue-900">
                  เลือก {selectedReceiptNos.length} ใบเสร็จแล้ว
                </span>
                <span className="text-xs text-blue-600">
                  (เปลี่ยนวันที่คาดว่าจะได้รับเงินพร้อมกัน)
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-blue-300">
                  <span className="text-xs text-gray-500 font-medium">วันที่ใหม่:</span>
                  <input
                    type="date"
                    value={batchDate}
                    onChange={e => setBatchDate(e.target.value)}
                    className="text-xs font-medium text-gray-800 outline-none"
                  />
                </div>

                <button
                  onClick={handleBatchUpdate}
                  disabled={isBatchSaving || !batchDate}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
                >
                  {isBatchSaving ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  เปลี่ยนวันที่พร้อมกัน
                </button>

                <button
                  onClick={() => setSelectedReceiptNos([])}
                  className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1"
                >
                  ยกเลิกการเลือก
                </button>
              </div>
            </div>
          )}

          {batchMessage && (
            <div
              className={`p-2.5 rounded-lg text-xs font-medium ${
                batchMessage.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              {batchMessage.text}
            </div>
          )}
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-gray-400">
              <Loader2 size={36} className="animate-spin text-blue-600 mb-3" />
              <p className="text-sm font-medium">กำลังโหลดข้อมูลใบเสร็จ...</p>
            </div>
          ) : paginatedReceipts.length === 0 ? (
            <div className="py-16 text-center text-gray-400">
              <Calendar size={40} className="mx-auto mb-2 text-gray-300" />
              <p className="text-base font-semibold text-gray-600">ไม่พบรายการใบเสร็จ</p>
              <p className="text-xs text-gray-400 mt-1">ลองเปลี่ยนเงื่อนไขค้นหา หรือสร้างบิลใหม่ในระบบ</p>
            </div>
          ) : (
            <TableScrollWrapper>
              <table className="w-full text-left border-collapse text-sm min-w-[1000px]">
                <thead>
                  <tr className="bg-gray-50/75 border-b border-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  <th className="py-3 px-3 text-center w-10">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="text-gray-400 hover:text-blue-600"
                      title={isAllPaginatedSelected ? "ยกเลิกการเลือกหน้านี้" : "เลือกทั้งหมดในหน้านี้"}
                    >
                      {isAllPaginatedSelected ? (
                        <CheckSquare size={18} className="text-blue-600" />
                      ) : (
                        <Square size={18} />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3">เลขที่ใบเสร็จ</th>
                  <th className="py-3 px-3">บริษัท / ลูกค้า</th>
                  <th className="py-3 px-3">เลขที่ Invoice</th>
                  <th className="py-3 px-3 text-right">ยอดรวม (บาท)</th>
                  <th className="py-3 px-3">วันที่ออกบิล</th>
                  <th className="py-3 px-3">วันคาดว่าจะได้รับ (เดิม)</th>
                  <th className="py-3 px-3 min-w-[220px]">เปลี่ยนวันคาดว่าจะได้รับเงิน</th>
                  <th className="py-3 px-3 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedReceipts.map(receipt => {
                  const isSelected = selectedReceiptNos.includes(receipt.receipt_no);
                  const isSaving = savingReceipts[receipt.receipt_no] || false;
                  const isSavedSuccess = savedSuccessReceipts[receipt.receipt_no] || false;

                  // Value in the quick-edit date input
                  const currentEffectiveDate =
                    editedDates[receipt.receipt_no] !== undefined
                      ? editedDates[receipt.receipt_no]
                      : receipt.expected_date
                      ? receipt.expected_date.split("T")[0]
                      : "";

                  const hasChanges =
                    editedDates[receipt.receipt_no] !== undefined &&
                    editedDates[receipt.receipt_no] !==
                      (receipt.expected_date ? receipt.expected_date.split("T")[0] : "");

                  return (
                    <tr
                      key={receipt.receipt_no}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        isSelected ? "bg-blue-50/60" : ""
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(receipt.receipt_no)}
                          className="text-gray-400 hover:text-blue-600"
                        >
                          {isSelected ? (
                            <CheckSquare size={18} className="text-blue-600" />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>
                      </td>

                      {/* Receipt No */}
                      <td className="py-3 px-3 font-semibold text-gray-800 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-blue-600 hover:underline">{receipt.receipt_no}</span>
                        </div>
                      </td>

                      {/* Company & Customer */}
                      <td className="py-3 px-3 max-w-xs">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px]">
                            {receipt.company_code || "N/A"}
                          </span>
                          <span className="truncate" title={receipt.customer_name}>
                            {receipt.customer_name}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          รหัส: {receipt.customer_code}
                        </div>
                      </td>

                      {/* Invoice No */}
                      <td className="py-3 px-3 text-xs text-gray-600 whitespace-nowrap">
                        <div className="truncate max-w-[150px]" title={receipt.invoice_no}>
                          {receipt.invoice_no}
                        </div>
                        {receipt.invoice_count && receipt.invoice_count > 1 && (
                          <span className="inline-block px-1.5 py-0.2 rounded bg-purple-50 text-purple-600 text-[10px] mt-0.5">
                            รวม {receipt.invoice_count} Invoice
                          </span>
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3 px-3 text-right font-medium text-gray-800 whitespace-nowrap">
                        ฿{formatCurrency(Number(receipt.total) || 0)}
                      </td>

                      {/* Receipt Date */}
                      <td className="py-3 px-3 text-xs text-gray-600 whitespace-nowrap">
                        {formatDateDisplay(receipt.receipt_date)}
                      </td>

                      {/* Current Expected Date Badge */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {receipt.expected_date ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Calendar size={12} />
                            {formatDateDisplay(receipt.expected_date)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock size={12} />
                            ยังไม่ระบุ
                          </span>
                        )}
                      </td>

                      {/* Quick Edit Expected Date */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={currentEffectiveDate}
                            onChange={e => {
                              const val = e.target.value;
                              setEditedDates(prev => ({
                                ...prev,
                                [receipt.receipt_no]: val
                              }));
                            }}
                            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-all outline-none ${
                              hasChanges
                                ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-100"
                                : "border-gray-200 bg-white hover:border-gray-300"
                            }`}
                          />

                          <button
                            type="button"
                            onClick={() => handleSaveDate(receipt.receipt_no)}
                            disabled={!hasChanges || isSaving}
                            className={`p-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-center ${
                              isSavedSuccess
                                ? "bg-emerald-600 text-white"
                                : hasChanges
                                ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                                : "bg-gray-100 text-gray-400 cursor-not-allowed"
                            }`}
                            title={hasChanges ? "บันทึกวันที่ใหม่" : "ไม่มีการเปลี่ยนแปลง"}
                          >
                            {isSaving ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : isSavedSuccess ? (
                              <Check size={14} />
                            ) : (
                              <Save size={14} />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {receipt.is_closed ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">
                            ปิดจ็อบแล้ว
                          </span>
                        ) : receipt.actualPayment ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                            รับเงินแล้ว
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                            รอรับเงิน
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </TableScrollWrapper>
          )}
        </div>

        {/* Pagination & Footer */}
        <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span>แสดงแถวต่อหน้า:</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-gray-200 rounded px-2 py-1 bg-white text-xs outline-none"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span>
              หน้าที่ {currentPage} จากทั้งหมด {totalPages} หน้า
            </span>
          </div>

          <div className="flex items-center gap-1.5 self-center sm:self-auto">
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
            >
              ก่อนหน้า
            </button>

            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let pageNum = i + 1;
              if (totalPages > 5 && currentPage > 3) {
                pageNum = currentPage - 2 + i;
                if (pageNum > totalPages) pageNum = totalPages - (4 - i);
              }
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-7 h-7 rounded-lg text-xs font-medium transition-colors ${
                    currentPage === pageNum
                      ? "bg-blue-600 text-white"
                      : "border border-gray-200 bg-white hover:bg-gray-50 text-gray-700"
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
            >
              ถัดไป
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
