"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import {
  Upload,
  FileSpreadsheet,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  FileText,
  DollarSign,
  Building2,
  TrendingUp,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Printer,
  ExternalLink,
  Calendar,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronUp,
  RotateCcw,
  Trash2,
  ClipboardList,
  Download,
  Layers,
  Sparkles,
  Clock,
  Pencil,
  History,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface ArInvoice {
  id: number;
  company_code: string;
  customer_code: string;
  customer_name: string;
  raw_di_text: string;
  invoice_no: string;
  doc_type: string;
  invoice_date: string;
  amount: number;
  vat: number;
  total: number;
  currency: string;
  exchange_rate: number;
  gl_period?: number;
  daybook_code?: string;
  credit_terms_code?: string;
  status: string;
  billing_group_id?: string;
  receipt_no?: string;
  is_manual_edited?: boolean;
}

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<ArInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit, setLimit] = useState(50);
  const [selectingAllLoading, setSelectingAllLoading] = useState(false);
  const [isSelectRangeModalOpen, setIsSelectRangeModalOpen] = useState(false);
  const [selectPageFrom, setSelectPageFrom] = useState<number>(1);
  const [selectPageTo, setSelectPageTo] = useState<number>(1);

  // Filters
  const [selectedCompany, setSelectedCompany] = useState("");
  const [selectedDocType, setSelectedDocType] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filterInvoiceNo, setFilterInvoiceNo] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");
  const [stats, setStats] = useState({ totalAmount: 0, totalVat: 0, totalNet: 0 });

  // Pipeline filter & status breakdown
  const [pipelineFilter, setPipelineFilter] = useState<string>("all");
  const [pipelineStats, setPipelineStats] = useState({
    totalCount: 0,
    totalAmount: 0,
    matchedCount: 0,
    matchedAmount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    billingNoteCount: 0,
    billingNoteAmount: 0,
    statementCount: 0,
    statementAmount: 0,
    processedCount: 0,
    processedAmount: 0,
  });

  // Sorting state
  const [sortBy, setSortBy] = useState<string>("invoice_date");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [showColumnFilters, setShowColumnFilters] = useState<boolean>(true);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [crossPageMatchedIds, setCrossPageMatchedIds] = useState<number[]>([]);

  // Create Receipt Modal state
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptDate, setReceiptDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("transfer");
  const [bankName, setBankName] = useState<string>("");
  const [branch, setBranch] = useState<string>("");
  const [bankAccountNo, setBankAccountNo] = useState<string>("");
  const [chequeNo, setChequeNo] = useState<string>("");
  const [chequeDate, setChequeDate] = useState<string>("");
  const [expectedDate, setExpectedDate] = useState<string>("");
  const [createdReceiptsResult, setCreatedReceiptsResult] = useState<any[] | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [deleteAllCompany, setDeleteAllCompany] = useState<string>("ALL");

  // LC/LI Matching state
  const [isMatchModalOpen, setIsMatchModalOpen] = useState(false);
  const [matchLoading, setMatchLoading] = useState(false);
  const [isAutoMatchModalOpen, setIsAutoMatchModalOpen] = useState(false);
  const [autoMatchLoading, setAutoMatchLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [selectedPairIds, setSelectedPairIds] = useState<Set<string>>(new Set());
  const [matchingPairId, setMatchingPairId] = useState<string | null>(null);

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCompany, setUploadCompany] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);

  // Edit Invoice modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<ArInvoice | null>(null);
  const [editForm, setEditForm] = useState({
    invoice_no: "",
    invoice_date: "",
    company_code: "",
    doc_type: "",
    customer_code: "",
    customer_name: "",
    amount: "0",
    vat: "0",
    total: "0",
    currency: "THB",
    credit_terms_code: "",
  });
  const [autoCalculateVat, setAutoCalculateVat] = useState(true);
  const [editSaving, setEditSaving] = useState(false);
  const [editNotes, setEditNotes] = useState("");

  // Audit History modal state
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyInvoice, setHistoryInvoice] = useState<ArInvoice | null>(null);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Table horizontal drag-to-scroll state
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [isTablePanning, setIsTablePanning] = useState(false);
  const tablePanStartX = useRef(0);
  const tablePanScrollLeft = useRef(0);
  const hasTableMoved = useRef(false);

  const handleTableMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, select, a, textarea, [role='button']")) {
      return;
    }
    if (!tableContainerRef.current) return;
    setIsTablePanning(true);
    tablePanStartX.current = e.clientX;
    tablePanScrollLeft.current = tableContainerRef.current.scrollLeft;
    hasTableMoved.current = false;
  };

  const handleTableMouseMove = (e: React.MouseEvent) => {
    if (!isTablePanning || !tableContainerRef.current) return;
    const dx = e.clientX - tablePanStartX.current;
    if (Math.abs(dx) > 4) {
      hasTableMoved.current = true;
    }
    tableContainerRef.current.scrollLeft = tablePanScrollLeft.current - dx;
  };

  const handleTableMouseUp = () => {
    setIsTablePanning(false);
  };

  // Batch Billing Notes Modal (multi-company / multi-customer)
  const [isBatchBillingModalOpen, setIsBatchBillingModalOpen] = useState(false);
  const [batchBillingType, setBatchBillingType] = useState<"itemized" | "summary">("itemized");
  const [batchGroupTypes, setBatchGroupTypes] = useState<Record<string, "itemized" | "summary">>({});
  const [batchBillingDate, setBatchBillingDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [batchBillingLoading, setBatchBillingLoading] = useState(false);
  const [batchBillingResults, setBatchBillingResults] = useState<any[] | null>(null);
  const [batchPreviewGroups, setBatchPreviewGroups] = useState<any[]>([]);
  const [batchPreviewLoading, setBatchPreviewLoading] = useState(false);

  // Batch Statement Modal (multi-customer / multi-month)
  const [isBatchStmtModalOpen, setIsBatchStmtModalOpen] = useState(false);
  const [batchStmtGroups, setBatchStmtGroups] = useState<any[]>([]);
  const [batchStmtPreviewLoading, setBatchStmtPreviewLoading] = useState(false);
  const [batchStmtLoading, setBatchStmtLoading] = useState(false);
  const [batchStmtResults, setBatchStmtResults] = useState<any[] | null>(null);

  const handleOpenStatementFromSelection = async () => {
    const targetIds = selectedBillableIds;
    if (targetIds.length === 0) {
      alert("ไม่พบรายการปกติที่สามารถนำไปออก Statement ได้ (รายการที่เลือกถูกตัดคู่ทั้งหมดแล้ว)");
      return;
    }

    const visibleSelected = invoices.filter((i) => targetIds.includes(i.id));
    const distinctKeys = new Set(
      visibleSelected.map((i) => `${i.customer_code}__${String(i.invoice_date || "").slice(0, 7)}`)
    );
    const isSingleBatch = distinctKeys.size === 1 && visibleSelected.length === targetIds.length;

    if (isSingleBatch) {
      openStatementModal();
      return;
    }

    setBatchStmtResults(null);
    setBatchStmtGroups([]);
    setIsBatchStmtModalOpen(true);

    try {
      setBatchStmtPreviewLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.post(
        `${API_URL}/api/ar-invoices/statement-preview-batch`,
        { invoice_ids: targetIds },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (res.data?.success && Array.isArray(res.data.groups)) {
        setBatchStmtGroups(res.data.groups);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการรวมกลุ่ม Statement: " + (err.response?.data?.message || err.message));
    } finally {
      setBatchStmtPreviewLoading(false);
    }
  };

  const handleCreateBatchStatements = async () => {
    try {
      setBatchStmtLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.post(
        `${API_URL}/api/ar-invoices/statement-mark-sent-batch`,
        { invoice_ids: selectedBillableIds },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (res.data?.success) {
        setBatchStmtResults(res.data.statements || []);
        setSelectedIds([]);
        fetchInvoices();
      } else {
        alert(res.data?.message || "ไม่สามารถส่ง Statement แบบชุดได้");
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการส่ง Statement พร้อมกัน: " + (err.response?.data?.message || err.message));
    } finally {
      setBatchStmtLoading(false);
    }
  };

  const batchBillingGroups = useMemo(() => {
    const selected = invoices.filter((i) => selectedIds.includes(i.id));
    const map = new Map<
      string,
      { key: string; company_code: string; customer_code: string; customer_name: string; count: number; total: number }
    >();
    for (const inv of selected) {
      const key = `${inv.company_code}__${inv.customer_code}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          company_code: inv.company_code,
          customer_code: inv.customer_code,
          customer_name: inv.customer_name || inv.customer_code,
          count: 0,
          total: 0,
        });
      }
      const g = map.get(key)!;
      g.count += 1;
      g.total += Number(inv.total || 0);
    }
    return Array.from(map.values());
  }, [invoices, selectedIds]);

  const handleOpenBillingNotes = async () => {
    const targetIds = selectedBillableIds;
    if (targetIds.length === 0) {
      alert("ไม่พบรายการปกติที่สามารถนำไปออกใบวางบิลได้ (รายการที่เลือกถูกตัดคู่ทั้งหมดแล้ว)");
      return;
    }

    const visibleSelected = invoices.filter((i) => targetIds.includes(i.id));
    const visibleGroupMap = new Map<string, { company_code: string; customer_code: string }>();
    for (const inv of visibleSelected) {
      visibleGroupMap.set(`${inv.company_code}__${inv.customer_code}`, {
        company_code: inv.company_code,
        customer_code: inv.customer_code,
      });
    }
    const isSingleGroupOnPage = visibleGroupMap.size === 1 && visibleSelected.length === targetIds.length;

    if (isSingleGroupOnPage) {
      const g = Array.from(visibleGroupMap.values())[0];
      const defaultType = getCustomerDefaultBillingType(g.customer_code);
      router.push(`/billing-notes?type=${defaultType}&customer=${g.customer_code}&company=${g.company_code}&ids=${targetIds.join(",")}`);
      return;
    }

    // If cross-page selection, check actual groups from backend first before deciding single vs batch modal
    if (visibleSelected.length < targetIds.length) {
      try {
        setBatchPreviewLoading(true);
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        const res = await axios.post(
          `${API_URL}/api/billing-notes/preview-batch`,
          { invoice_ids: targetIds },
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (res.data?.success && Array.isArray(res.data.groups)) {
          const serverGroups = res.data.groups;
          if (serverGroups.length === 1) {
            const g = serverGroups[0];
            const defaultType = g.default_type || getCustomerDefaultBillingType(g.customer_code);
            router.push(`/billing-notes?type=${defaultType}&customer=${g.customer_code}&company=${g.company_code}&ids=${targetIds.join(",")}`);
            return;
          }
          setBatchPreviewGroups(serverGroups);
          const fullGroupTypes: Record<string, "itemized" | "summary"> = {};
          for (const g of serverGroups) {
            fullGroupTypes[g.key] = g.default_type || getCustomerDefaultBillingType(g.customer_code);
          }
          setBatchGroupTypes(fullGroupTypes);
          setBatchBillingResults(null);
          setBatchBillingDate(new Date().toISOString().split("T")[0]);
          setIsBatchBillingModalOpen(true);
          return;
        }
      } catch (err) {
        console.error("Failed to preview batch billing groups:", err);
      } finally {
        setBatchPreviewLoading(false);
      }
    }

    const initialGroupTypes: Record<string, "itemized" | "summary"> = {};
    for (const g of batchBillingGroups) {
      initialGroupTypes[g.key] = getCustomerDefaultBillingType(g.customer_code);
    }
    setBatchGroupTypes(initialGroupTypes);
    setBatchPreviewGroups(batchBillingGroups);
    setBatchBillingResults(null);
    setBatchBillingDate(new Date().toISOString().split("T")[0]);
    setIsBatchBillingModalOpen(true);
  };

  const handleCreateBatchBillingNotes = async () => {
    try {
      setBatchBillingLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.post(
        `${API_URL}/api/billing-notes/batch-from-invoices`,
        {
          invoice_ids: selectedBillableIds,
          type: batchBillingType,
          group_types: batchGroupTypes,
          billing_date: batchBillingDate,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (res.data?.success) {
        setBatchBillingResults(res.data.billingNotes || []);
        setSelectedIds([]);
        fetchInvoices();
      } else {
        alert(res.data?.message || "ไม่สามารถสร้างใบวางบิลได้");
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการสร้างใบวางบิลพร้อมกัน: " + (err.response?.data?.message || err.message));
    } finally {
      setBatchBillingLoading(false);
    }
  };
  const [uploadResult, setUploadResult] = useState<{
    success: boolean;
    message: string;
    preview?: ArInvoice[];
    totalParsed?: number;
    companies?: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Statement of Month Modal State
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [statementCustomer, setStatementCustomer] = useState("CLI04");
  const [statementMonth, setStatementMonth] = useState("2026-08");
  const [statementCompany, setStatementCompany] = useState("");
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementData, setStatementData] = useState<any | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState(0);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [markingSent, setMarkingSent] = useState(false);
  const [customersList, setCustomersList] = useState<any[]>([]);

  const getCustomerDefaultBillingType = useCallback(
    (customerCode: string): "itemized" | "summary" => {
      const clean = (customerCode || "").trim().toUpperCase();
      const cust = customersList.find(
        (c: any) => String(c.customer_code || "").trim().toUpperCase() === clean
      );
      const method = String(cust?.billing_method || "");
      if (method.includes("billing_note_summary") && !method.includes("billing_note_itemized")) {
        return "summary";
      }
      return "itemized";
    },
    [customersList]
  );

  const prevFilterKeyRef = useRef<string>("");
  const prevPageSortKeyRef = useRef<string>("");

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const filterKey = JSON.stringify([
        selectedCompany,
        selectedDocType,
        selectedStatus,
        pipelineFilter,
        searchTerm,
        filterInvoiceNo,
        filterCustomer,
        dateFrom,
        dateTo,
      ]);
      const pageSortKey = JSON.stringify([page, limit, sortBy, sortOrder]);
      const isPurePaginationOrSort =
        prevFilterKeyRef.current === filterKey &&
        prevPageSortKeyRef.current !== "" &&
        prevPageSortKeyRef.current !== pageSortKey;

      prevFilterKeyRef.current = filterKey;
      prevPageSortKeyRef.current = pageSortKey;

      const params = new URLSearchParams();
      params.append("page", String(page));
      params.append("limit", String(limit));
      if (isPurePaginationOrSort) params.append("include_stats", "false");
      if (selectedCompany) params.append("company", selectedCompany);
      if (selectedDocType) params.append("doc_type", selectedDocType);
      if (selectedStatus) params.append("status", selectedStatus);
      if (pipelineFilter && pipelineFilter !== "all") params.append("pipeline_status", pipelineFilter);
      if (searchTerm) params.append("search", searchTerm);
      if (filterInvoiceNo) params.append("invoice_no", filterInvoiceNo);
      if (filterCustomer) params.append("customer", filterCustomer);
      if (dateFrom) params.append("date_from", dateFrom);
      if (dateTo) params.append("date_to", dateTo);
      if (sortBy) params.append("sort_by", sortBy);
      if (sortOrder) params.append("sort_order", sortOrder);
      params.append("_t", String(Date.now()));

      const res = await axios.get(`${API_URL}/api/ar-invoices?${params.toString()}`);
      if (res.data.success) {
        setInvoices(res.data.data);
        setTotalCount(res.data.total);
        setTotalPages(res.data.totalPages);
        if (res.data.stats) {
          setStats(res.data.stats);
        }
        if (res.data.pipelineStats) {
          setPipelineStats(res.data.pipelineStats);
        }
      }
    } catch (err: any) {
      console.error("Error fetching invoices:", err);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    selectedCompany,
    selectedDocType,
    selectedStatus,
    pipelineFilter,
    searchTerm,
    filterInvoiceNo,
    filterCustomer,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
  ]);

  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(column);
      setSortOrder("ASC");
    }
    setPage(1);
  };



  const renderDocTypeBadge = (docType: string) => {
    if (!docType) return <span className="text-slate-400">-</span>;
    const upper = docType.toUpperCase();
    if (upper === "LI") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
          LI
        </span>
      );
    }
    if (upper === "LC") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          LC
        </span>
      );
    }
    if (upper === "EI") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
          EI
        </span>
      );
    }
    if (upper === "EC") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
          EC
        </span>
      );
    }
    if (upper === "NI") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200">
          NI
        </span>
      );
    }
    if (upper === "NC") {
      return (
        <span className="px-2 py-0.5 rounded text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
          NC
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
        {docType}
      </span>
    );
  };



  const renderSortIcon = (column: string) => {
    if (sortBy !== column) {
      return (
        <ArrowUpDown className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 inline ml-1 transition" />
      );
    }
    return sortOrder === "ASC" ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 inline ml-1 stroke-[2.5]" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 inline ml-1 stroke-[2.5]" />
    );
  };



  const clearAllFilters = () => {
    setSelectedCompany("");
    setSelectedDocType("");
    setSelectedStatus("");
    setPipelineFilter("all");
    setSearchTerm("");
    setFilterInvoiceNo("");
    setFilterCustomer("");
    setDateFrom("");
    setDateTo("");
    setSortBy("invoice_date");
    setSortOrder("DESC");
    setPage(1);
  };



  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInvoices();
    }, searchTerm || filterInvoiceNo || filterCustomer ? 250 : 0);
    return () => clearTimeout(timer);
  }, [fetchInvoices, searchTerm, filterInvoiceNo, filterCustomer]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      if (totalPages <= 1) {
        const pageIds = invoices.map((i) => i.id);
        setSelectedIds(Array.from(new Set([...selectedIds, ...pageIds])));
      } else {
        setSelectPageFrom(1);
        setSelectPageTo(Math.min(totalPages, Math.max(1, page)));
        setIsSelectRangeModalOpen(true);
      }
    } else {
      if (selectedIds.length > invoices.length) {
        setSelectedIds([]);
      } else {
        const pageIdSet = new Set(invoices.map((i) => i.id));
        setSelectedIds(selectedIds.filter((id) => !pageIdSet.has(id)));
      }
    }
  };

  const handleSelectPageRange = async (pFrom?: number, pTo?: number) => {
    try {
      setSelectingAllLoading(true);
      const params = new URLSearchParams();
      if (selectedCompany) params.append("company", selectedCompany);
      if (selectedDocType) params.append("doc_type", selectedDocType);
      if (selectedStatus) params.append("status", selectedStatus);
      if (pipelineFilter && pipelineFilter !== "all") params.append("pipeline_status", pipelineFilter);
      if (searchTerm) params.append("search", searchTerm);
      if (filterInvoiceNo) params.append("invoice_no", filterInvoiceNo);
      if (filterCustomer) params.append("customer", filterCustomer);
      if (dateFrom) params.append("date_from", dateFrom);
      if (dateTo) params.append("date_to", dateTo);
      if (sortBy) params.append("sort_by", sortBy);
      if (sortOrder) params.append("sort_order", sortOrder);
      if (pFrom !== undefined && pTo !== undefined) {
        params.append("page_from", String(pFrom));
        params.append("page_to", String(pTo));
        params.append("limit", String(limit));
      }

      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/all-ids?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.data.success && Array.isArray(res.data.ids)) {
        setSelectedIds(res.data.ids);
        setCrossPageMatchedIds(Array.isArray(res.data.matched_ids) ? res.data.matched_ids : []);
        setIsSelectRangeModalOpen(false);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการเลือกทั้งหมด: " + (err.response?.data?.message || err.message));
    } finally {
      setSelectingAllLoading(false);
    }
  };

  const handleSelectAllMatching = async () => {
    await handleSelectPageRange();
  };

  const handleToggleSelect = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const selectedMatchedIds = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    const visibleMatched = invoices
      .filter((i) => selectedSet.has(i.id) && i.status === "matched_cancelled")
      .map((i) => i.id);
    const visibleNonMatchedSet = new Set(
      invoices.filter((i) => i.status !== "matched_cancelled").map((i) => i.id)
    );
    const crossMatched = crossPageMatchedIds.filter(
      (id) => selectedSet.has(id) && !visibleNonMatchedSet.has(id)
    );
    return Array.from(new Set([...visibleMatched, ...crossMatched]));
  }, [invoices, selectedIds, crossPageMatchedIds]);

  const selectedBillableIds = useMemo(() => {
    const matchedSet = new Set(selectedMatchedIds);
    return selectedIds.filter((id) => !matchedSet.has(id));
  }, [selectedIds, selectedMatchedIds]);

  const selectedInvoices = invoices.filter((i) => selectedIds.includes(i.id));
  const selectedSum =
    selectedIds.length === totalCount && totalCount > 0
      ? stats.totalNet
      : selectedInvoices.reduce((sum, i) => sum + Number(i.total), 0);

  const handleCreateReceipt = async () => {
    if (selectedIds.length === 0) return;
    try {
      setReceiptLoading(true);
      const payload = {
        invoice_ids: selectedIds,
        payment_method: paymentMethod,
        receipt_date: receiptDate,
        expected_date: expectedDate || null,
        bank_name: bankName || null,
        branch: branch || null,
        bank_account_no: bankAccountNo || null,
        cheque_no: chequeNo || null,
        cheque_date: chequeDate || null,
      };



      const res = await axios.post(`${API_URL}/api/ar-invoices/create-receipt`, payload);
      if (res.data.success) {
        setCreatedReceiptsResult(res.data.receipts);
        setSelectedIds([]);
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการสร้างใบเสร็จ: " + (err.response?.data?.message || err.message));
    } finally {
      setReceiptLoading(false);
    }
  };



  const handleDeleteSingle = async (id: number, invoiceNo: string) => {
    const inv = invoices.find((i) => i.id === id);
    if (inv && (inv.status === "matched_cancelled" || inv.billing_group_id?.startsWith("MATCH-"))) {
      alert(`⚠️ ไม่สามารถลบ Invoice "${invoiceNo}" ได้เนื่องจากอยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI)\n\nกรุณากดยกเลิกการตัดคู่ก่อน จึงจะสามารถลบรายการนี้ได้`);
      return;
    }
    if (inv && (inv.receipt_no || inv.status === "invoiced" || inv.status === "paid")) {
      alert(`⚠️ ไม่สามารถลบ Invoice "${invoiceNo}" ได้เนื่องจากถูกนำไปออกบิลหรือชำระเงินแล้ว (เลขที่ใบเสร็จ: ${inv.receipt_no || '-'})\n\nหากต้องการลบ: กรุณายกเลิกใบเสร็จก่อน`);
      return;
    }
    if (!confirm(`คุณต้องการลบ Invoice เลขที่ "${invoiceNo}" ใช่หรือไม่?`)) return;
    try {
      setDeleteLoading(true);
      const res = await axios.delete(`${API_URL}/api/ar-invoices/${id}`);
      if (res.data.success) {
        setSelectedIds((prev) => prev.filter((i) => i !== id));
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการลบ: " + (err.response?.data?.message || err.message));
    } finally {
      setDeleteLoading(false);
    }
  };

  // Edit Invoice handlers
  const handleOpenEditModal = (inv: ArInvoice) => {
    if (inv.status === "matched_cancelled" || inv.billing_group_id?.startsWith("MATCH-")) {
      alert("⚠️ ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากอยู่ในสถานะ \"จับคู่แล้ว\" (LC/LI หรือ EC/EI)\nกรุณากดยกเลิกการตัดคู่ก่อน จึงจะสามารถแก้ไขได้");
      return;
    }
    if (inv.receipt_no || inv.status === "invoiced" || inv.status === "paid") {
      alert(`⚠️ ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากถูกนำไปออกบิลแล้ว (เลขที่ใบเสร็จ: ${inv.receipt_no || '-'})\nหากต้องการแก้ไข ต้องยกเลิกใบเสร็จก่อน`);
      return;
    }

    setEditingInvoice(inv);
    setEditNotes("");
    setEditForm({
      invoice_no: inv.invoice_no || "",
      invoice_date: inv.invoice_date || "",
      company_code: inv.company_code || "",
      doc_type: inv.doc_type || "",
      customer_code: inv.customer_code || "",
      customer_name: inv.customer_name || "",
      amount: inv.amount !== undefined && inv.amount !== null ? String(inv.amount) : "0",
      vat: inv.vat !== undefined && inv.vat !== null ? String(inv.vat) : "0",
      total: inv.total !== undefined && inv.total !== null ? String(inv.total) : "0",
      currency: inv.currency || "THB",
      credit_terms_code: inv.credit_terms_code || "",
    });
    setAutoCalculateVat(true);
    setIsEditModalOpen(true);
  };

  const handleEditAmountChange = (newAmountStr: string) => {
    const amt = parseFloat(newAmountStr);
    if (autoCalculateVat && !isNaN(amt)) {
      const calculatedVat = Math.round(amt * 0.07 * 100) / 100;
      const calculatedTotal = Math.round((amt + calculatedVat) * 100) / 100;
      setEditForm((prev) => ({
        ...prev,
        amount: newAmountStr,
        vat: String(calculatedVat),
        total: String(calculatedTotal),
      }));
    } else {
      setEditForm((prev) => ({
        ...prev,
        amount: newAmountStr,
      }));
    }
  };

  const handleEditVatChange = (newVatStr: string) => {
    const amt = parseFloat(editForm.amount) || 0;
    const v = parseFloat(newVatStr) || 0;
    setEditForm((prev) => ({
      ...prev,
      vat: newVatStr,
      total: String(Math.round((amt + v) * 100) / 100),
    }));
  };

  const handleEditCustomerCodeChange = (code: string) => {
    const trimmed = code.trim().toUpperCase();
    const matched = customersList.find((c) => (c.customer_code || "").toUpperCase() === trimmed);
    if (matched) {
      setEditForm((prev) => ({
        ...prev,
        customer_code: code,
        customer_name: matched.customer_name || prev.customer_name,
      }));
    } else {
      setEditForm((prev) => ({
        ...prev,
        customer_code: code,
      }));
    }
  };

  const handleOpenHistoryModal = async (inv: ArInvoice) => {
    setHistoryInvoice(inv);
    setIsHistoryModalOpen(true);
    setHistoryLoading(true);
    setHistoryLogs([]);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/${inv.id}/logs`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.data.success) {
        setHistoryLogs(res.data.logs || []);
      }
    } catch (err: any) {
      console.error("Failed to load audit logs:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveEditInvoice = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingInvoice) return;
    if (!editForm.invoice_no.trim()) {
      alert("กรุณาระบุเลขที่ Invoice");
      return;
    }

    try {
      setEditSaving(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const payload = {
        invoice_no: editForm.invoice_no.trim(),
        invoice_date: editForm.invoice_date.trim(),
        company_code: editForm.company_code.trim().toUpperCase(),
        doc_type: editForm.doc_type.trim().toUpperCase(),
        customer_code: editForm.customer_code.trim(),
        customer_name: editForm.customer_name.trim(),
        amount: parseFloat(editForm.amount) || 0,
        vat: parseFloat(editForm.vat) || 0,
        total: parseFloat(editForm.total) || 0,
        currency: editForm.currency.trim() || "THB",
        credit_terms_code: editForm.credit_terms_code.trim(),
        edit_notes: editNotes.trim() || undefined,
      };

      const res = await axios.put(`${API_URL}/api/ar-invoices/${editingInvoice.id}`, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.data.success) {
        alert("บันทึกการแก้ไข Invoice เรียบร้อยแล้ว");
        setIsEditModalOpen(false);
        setEditingInvoice(null);
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการแก้ไข: " + (err.response?.data?.message || err.message));
    } finally {
      setEditSaving(false);
    }
  };



  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;

    // ตรวจสอบว่ามีรายการที่จับคู่แล้วหรือไม่
    const matchedInvs = invoices.filter(
      (i) => selectedIds.includes(i.id) && (i.status === "matched_cancelled" || i.billing_group_id?.startsWith("MATCH-"))
    );
    if (matchedInvs.length > 0) {
      alert(
        `⚠️ ไม่สามารถลบได้เนื่องจากมี Invoice ที่อยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI) จำนวน ${matchedInvs.length} รายการ:\n- ` +
          matchedInvs.map((i) => i.invoice_no).join(", ") +
          "\n\nกรุณายกเลิกการตัดคู่ก่อน จึงจะสามารถลบได้"
      );
      return;
    }

    // ตรวจสอบว่ามีรายการที่ออกบิลแล้วหรือไม่
    const lockedInvs = invoices.filter(
      (i) => selectedIds.includes(i.id) && (i.receipt_no || i.status === "invoiced" || i.status === "paid")
    );
    if (lockedInvs.length > 0) {
      alert(
        `⚠️ มี Invoice ที่ออกบิลหรือชำระเงินแล้ว ไม่สามารถลบได้ (${lockedInvs.map((i) => i.invoice_no).join(", ")})\n\nกรุณายกเลิกใบเสร็จก่อนทำการลบ`
      );
      return;
    }

    if (!confirm(`คุณต้องการลบ Invoice ที่เลือกจำนวน ${selectedIds.length} รายการ ใช่หรือไม่?`)) return;
    try {
      setDeleteLoading(true);
      const res = await axios.post(`${API_URL}/api/ar-invoices/bulk-delete`, {
        ids: selectedIds,
      });
      if (res.data.success) {
        alert(res.data.message || `ลบสำเร็จ ${selectedIds.length} รายการ`);
        setSelectedIds([]);
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการลบ: " + (err.response?.data?.message || err.message));
    } finally {
      setDeleteLoading(false);
    }
  };

  // LC/LI Matching Handlers
  const openMatchModal = () => {
    if (selectedIds.length < 2) {
      alert("กรุณาเลือก Invoice อย่างน้อย 2 รายการเพื่อตัดคู่ (LI และ LC)");
      return;
    }
    setIsMatchModalOpen(true);
  };

  const handleConfirmMatch = async (force: boolean = false) => {
    if (selectedIds.length < 2) {
      alert("กรุณาเลือก Invoice อย่างน้อย 2 รายการเพื่อตัดคู่ (LI และ LC)");
      return;
    }
    try {
      setMatchLoading(true);
      const res = await axios.post(`${API_URL}/api/ar-invoices/match-lc-li`, {
        invoice_ids: selectedIds,
        force,
      });
      if (res.data.success) {
        alert(res.data.message || "ตัดคู่ LC/LI สำเร็จเรียบร้อยแล้ว");
        setIsMatchModalOpen(false);
        setSelectedIds([]);
        fetchInvoices();
      }
    } catch (err: any) {
      if (err.response?.data?.requiresConfirmation) {
        if (confirm(err.response.data.message)) {
          handleConfirmMatch(true);
          return;
        }
      } else {
        alert("เกิดข้อผิดพลาดในการตัดคู่: " + (err.response?.data?.message || err.message));
      }
    } finally {
      setMatchLoading(false);
    }
  };

  const handleUnmatch = async (ids: number[]) => {
    if (!confirm(`คุณต้องการยกเลิกการตัดคู่ ${ids.length} รายการนี้ ให้กลับมาเป็นบิลปกติใช่หรือไม่?`)) return;
    try {
      setMatchLoading(true);
      const res = await axios.post(`${API_URL}/api/ar-invoices/unmatch-lc-li`, {
        invoice_ids: ids,
      });
      if (res.data.success) {
        alert(res.data.message || "ยกเลิกการตัดคู่เรียบร้อยแล้ว");
        setSelectedIds([]);
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setMatchLoading(false);
    }
  };

  const handleUnmatchAll = async () => {
    const compText = selectedCompany && selectedCompany !== "ALL" ? `เฉพาะของบริษัท ${selectedCompany}` : "ทั้งหมดในระบบ";
    if (
      !confirm(
        `⚠️ ยืนยันการยกเลิกตัดคู่ทั้งหมด!\n\nคุณต้องการยกเลิกการตัดคู่ ${compText} จำนวน ${pipelineStats.matchedCount} รายการ ให้กลับมาเป็นบิลปกติ (Imported) ใช่หรือไม่?`
      )
    )
      return;

    try {
      setMatchLoading(true);
      const res = await axios.post(`${API_URL}/api/ar-invoices/unmatch-lc-li`, {
        unmatch_all: true,
        company_code: selectedCompany !== "ALL" ? selectedCompany : undefined,
      });
      if (res.data.success) {
        alert(res.data.message || "ยกเลิกการตัดคู่ทั้งหมดเรียบร้อยแล้ว");
        setSelectedIds([]);
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการยกเลิกการตัดคู่: " + (err.response?.data?.message || err.message));
    } finally {
      setMatchLoading(false);
    }
  };

  const openAutoMatchModal = async () => {
    setIsAutoMatchModalOpen(true);
    setAutoMatchLoading(true);
    try {
      const res = await axios.get(`${API_URL}/api/ar-invoices/auto-match-suggestions`, {
        params: {
          customer_code: filterCustomer || undefined,
          company: selectedCompany || undefined,
        },
      });
      if (res.data.success) {
        const list = res.data.suggestions || [];
        setSuggestions(list);
        setSelectedPairIds(new Set(list.map((p: any) => p.id)));
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการค้นหาคู่แนะนำ: " + (err.response?.data?.message || err.message));
    } finally {
      setAutoMatchLoading(false);
    }
  };

  const togglePairSelect = (pairId: string) => {
    setSelectedPairIds((prev) => {
      const next = new Set(prev);
      if (next.has(pairId)) next.delete(pairId);
      else next.add(pairId);
      return next;
    });
  };

  const toggleSelectAllPairs = () => {
    if (selectedPairIds.size === suggestions.length) {
      setSelectedPairIds(new Set());
    } else {
      setSelectedPairIds(new Set(suggestions.map((p) => p.id)));
    }
  };

  const handleCandidateChange = (pairId: string, candidateId: number) => {
    setSuggestions((prev) =>
      prev.map((p) => {
        if (p.id !== pairId) return p;
        const chosen = p.candidate_invoices?.find((c: any) => c.id === candidateId);
        if (!chosen) return p;
        return {
          ...p,
          li_invoice: chosen,
          net_total: Math.round((Number(chosen.total) + Number(p.lc_invoice.total)) * 100) / 100,
        };
      })
    );
  };

  const handleMatchSingleSuggestion = async (pair: any) => {
    try {
      setMatchingPairId(pair.id);
      const ids = [pair.li_invoice.id, pair.lc_invoice.id];
      const res = await axios.post(`${API_URL}/api/ar-invoices/match-lc-li`, {
        invoice_ids: ids,
        force: true,
      });
      if (res.data.success) {
        setSuggestions((prev) => prev.filter((p) => p.id !== pair.id));
        setSelectedPairIds((prev) => {
          const next = new Set(prev);
          next.delete(pair.id);
          return next;
        });
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setMatchingPairId(null);
    }
  };

  const handleMatchSelectedSuggestions = async () => {
    const pairsToMatch = suggestions.filter((p) => selectedPairIds.has(p.id));
    if (pairsToMatch.length === 0) {
      alert("กรุณาเลือกคู่ที่ต้องการตัดคู่อย่างน้อย 1 คู่");
      return;
    }
    if (
      !confirm(
        `คุณต้องการตัดคู่ที่เลือกจำนวน ${pairsToMatch.length} คู่ (${pairsToMatch.length * 2} รายการ) ใช่หรือไม่?`
      )
    )
      return;
    try {
      setAutoMatchLoading(true);
      const allIds = pairsToMatch.flatMap((p) => [p.li_invoice.id, p.lc_invoice.id]);
      const res = await axios.post(`${API_URL}/api/ar-invoices/match-lc-li`, {
        invoice_ids: allIds,
        force: true,
      });
      if (res.data.success) {
        alert(res.data.message || `ตัดคู่ที่เลือกเรียบร้อยแล้ว`);
        const matchedIdsSet = new Set(pairsToMatch.map((p) => p.id));
        const remaining = suggestions.filter((p) => !matchedIdsSet.has(p.id));
        setSuggestions(remaining);
        setSelectedPairIds(new Set(remaining.map((p) => p.id)));
        if (remaining.length === 0) {
          setIsAutoMatchModalOpen(false);
        }
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setAutoMatchLoading(false);
    }
  };

  const handleMatchAllSuggestions = async () => {
    if (suggestions.length === 0) return;
    if (!confirm(`คุณต้องการตัดคู่ทั้งหมดที่ตรวจพบจำนวน ${suggestions.length} คู่ (${suggestions.length * 2} รายการ) ใช่หรือไม่?`)) return;
    try {
      setAutoMatchLoading(true);
      const allIds = suggestions.flatMap((p) => [p.li_invoice.id, p.lc_invoice.id]);
      const res = await axios.post(`${API_URL}/api/ar-invoices/match-lc-li`, {
        invoice_ids: allIds,
        force: true,
      });
      if (res.data.success) {
        alert(res.data.message || `ตัดคู่ทั้งหมดเรียบร้อยแล้ว`);
        setSuggestions([]);
        setSelectedPairIds(new Set());
        setIsAutoMatchModalOpen(false);
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setAutoMatchLoading(false);
    }
  };



  const handleDeleteAll = async (targetCompany?: string) => {
    const comp = targetCompany || deleteAllCompany;
    const compText = comp && comp !== "ALL" ? `ของบริษัท ${comp}` : "ทั้งหมดในระบบ";
    if (
      !confirm(
        `⚠️ คำเตือนยืนยันการลบ!\nคุณต้องการลบข้อมูล Invoice ${compText} ใช่หรือไม่?\nข้อมูลที่ถูกลบจะไม่สามารถกู้คืนได้!`
      )
    ) {
      return;
    }
    try {
      setDeleteLoading(true);
      const res = await axios.post(`${API_URL}/api/ar-invoices/delete-all`, {
        company_code: comp === "ALL" ? null : comp,
      });
      if (res.data.success) {
        alert(res.data.message);
        setSelectedIds([]);
        setIsDeleteAllModalOpen(false);
        fetchInvoices();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการลบ: " + (err.response?.data?.message || err.message));
    } finally {
      setDeleteLoading(false);
    }
  };



  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const f = e.dataTransfer.files[0];
      if (f.name.endsWith(".xlsx") || f.name.endsWith(".xls")) {
        setUploadFile(f);
        setUploadResult(null);
      }
    }
  };



  const handlePreviewUpload = async () => {
    if (!uploadFile) return;
    try {
      setUploadLoading(true);
      const formData = new FormData();
      formData.append("file", uploadFile);

      const url = `${API_URL}/api/ar-invoices/upload?mode=preview${
        uploadCompany ? `&company=${uploadCompany}` : ""
      }`;
      const res = await axios.post(url, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data.success) {
        setUploadResult({
          success: true,
          message: `วิเคราะห์ไฟล์สำเร็จ พบทั้งหมด ${res.data.totalParsed} รายการ`,
          preview: res.data.preview,
          totalParsed: res.data.totalParsed,
          companies: res.data.companies,
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setUploadLoading(false);
    }
  };



  const handleConfirmImport = async () => {
    if (!uploadFile) return;
    try {
      setUploadLoading(true);
      const formData = new FormData();
      formData.append("file", uploadFile);

      const url = `${API_URL}/api/ar-invoices/upload?mode=save${
        uploadCompany ? `&company=${uploadCompany}` : ""
      }`;
      const res = await axios.post(url, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data.success) {
        alert(res.data.message);
        setIsUploadOpen(false);
        setUploadFile(null);
        setUploadResult(null);
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setUploadLoading(false);
    }
  };



  useEffect(() => {
    const fetchCustomersList = async () => {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        const res = await axios.get(`${API_URL}/api/customers`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.data.success) {
          setCustomersList(res.data.data || []);
        }
      } catch (err) {
        console.error("Failed to fetch customers list:", err);
      }
    };
    fetchCustomersList();
  }, []);

  const fetchStatementPreview = useCallback(async () => {
    if (!statementCustomer || !statementMonth) return;
    try {
      setStatementLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const params = new URLSearchParams();
      params.append("customer_code", statementCustomer);
      params.append("month", statementMonth);
      if (statementCompany) params.append("company_code", statementCompany);

      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-data?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.data.success) {
        setStatementData(res.data);
        setSelectedSheetTab(0);
      } else {
        setStatementData(null);
      }
    } catch (err: any) {
      console.error("Failed to load statement data:", err);
      setStatementData(null);
    } finally {
      setStatementLoading(false);
    }
  }, [statementCustomer, statementMonth, statementCompany]);

  useEffect(() => {
    if (isStatementModalOpen) {
      fetchStatementPreview();
    }
  }, [isStatementModalOpen, fetchStatementPreview]);

  const handleDownloadStatementExcel = async () => {
    if (!statementCustomer || !statementMonth) return;
    try {
      setExportingExcel(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const params = new URLSearchParams();
      params.append("customer_code", statementCustomer);
      params.append("month", statementMonth);
      if (statementCompany) params.append("company_code", statementCompany);
      if (token) params.append("token", token);

      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-excel?${params.toString()}`, {
        responseType: "blob",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Statement_of_Month_${statementCustomer}_${statementMonth.replace("-", "_")}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการดาวน์โหลด Excel: " + (err.response?.data?.message || err.message));
    } finally {
      setExportingExcel(false);
    }
  };

  const handleMarkStatementSent = async () => {
    if (!statementData || !statementData.sheets) return;
    const allIds: number[] = [];
    statementData.sheets.forEach((sh: any) => {
      sh.items.forEach((it: any) => {
        if (it.id) allIds.push(it.id);
      });
    });

    if (allIds.length === 0) return;
    if (
      !confirm(
        `คุณต้องการอัปเดตสถานะของ Invoice ทั้งหมด ${allIds.length} รายการเป็น 'ส่ง Statement รอยืนยัน' ใช่หรือไม่?`
      )
    )
      return;

    try {
      setMarkingSent(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.post(
        `${API_URL}/api/ar-invoices/statement-mark-sent`,
        {
          invoice_ids: allIds,
          billing_group_id: `STMT-${statementCustomer}-${statementMonth.replace("-", "")}`,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (res.data.success) {
        alert(res.data.message || "อัปเดตสถานะสำเร็จ");
        fetchInvoices();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message;
      setUploadResult({
        success: false,
        message: msg,
      });
      alert("เกิดข้อผิดพลาด: " + msg);
    } finally {
      setMarkingSent(false);
    }
  };

  const extractCompanyFromInvoiceNo = (invNo: string): string => {
    if (!invNo) return "";
    const clean = String(invNo).trim();
    const match = clean.match(/^\d{2}([A-Za-z]{3,4})/);
    if (match) {
      const p = match[1].toUpperCase();
      if (p.startsWith("TRM")) return "TRM";
      if (p.startsWith("TCI")) return "TCI";
      if (p.startsWith("TRA")) return "TRA";
      if (p.startsWith("TMC") || p.startsWith("TCM")) return "TMC";
      if (p.startsWith("AGS")) return "AGS";
      if (p.startsWith("TTC")) return "TTC";
      return p;
    }
    return "";
  };

  const openStatementModal = (preferredCompany?: string, preferredCustomer?: string) => {
    if (preferredCustomer) {
      setStatementCustomer(preferredCustomer);
    } else if (filterCustomer) {
      setStatementCustomer(filterCustomer);
    }

    if (preferredCompany) {
      setStatementCompany(preferredCompany);
    } else if (selectedIds.length > 0) {
      const firstSel = invoices.find((i) => selectedIds.includes(i.id));
      if (firstSel) {
        if (firstSel.customer_code) setStatementCustomer(firstSel.customer_code);
        const codeFromInv = extractCompanyFromInvoiceNo(firstSel.invoice_no);
        if (codeFromInv) setStatementCompany(codeFromInv);
        if (firstSel.invoice_date) {
          const parts = firstSel.invoice_date.split("-");
          if (parts.length >= 2) setStatementMonth(`${parts[0]}-${parts[1]}`);
        }
      }
    } else if (filterInvoiceNo) {
      const codeFromInv = extractCompanyFromInvoiceNo(filterInvoiceNo);
      if (codeFromInv) setStatementCompany(codeFromInv);
    } else if (selectedCompany) {
      const compMap: Record<string, string> = {
        TR: "TRM",
        TRM: "TRM",
        TI: "TCI",
        TCI: "TCI",
        TRA: "TRA",
        TMC: "TMC",
        TM: "TMC",
        TCM: "TMC",
        AGS: "AGS",
        TTC: "TTC",
      };
      setStatementCompany(compMap[selectedCompany.toUpperCase()] || selectedCompany);
    } else {
      setStatementCompany("");
    }
    setIsStatementModalOpen(true);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "-";
    const clean = String(dateStr).split("T")[0];
    const parts = clean.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return clean;
  };



  const getDocTypeBadge = (docType: string) => {
    switch (docType) {
      case "LI":
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-700">LI (ขาย)</span>;
      case "LC":
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700">LC (ลดหนี้/คืน)</span>;
      case "EI":
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-700">EI (ส่งออก)</span>;
      case "EC":
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-orange-100 text-orange-700">EC (ลดหนี้ส่งออก)</span>;
      case "NI":
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-700">NI (ในเครือ)</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">{docType}</span>;
    }
  };



  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <FileSpreadsheet className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-bold text-slate-800">จัดการข้อมูล Invoice (AR / QAD)</h1>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            นำเข้าไฟล์ Invoice ดิบจาก QAD คำนวณ Amount, VAT, Total อัตโนมัติ เพื่อเตรียมจัดรอบบิลและออกใบเสร็จรับเงิน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedIds.length > 0 && (
            <button
              disabled={deleteLoading}
              onClick={handleBulkDelete}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold rounded-xl transition cursor-pointer"
              title="ลบเฉพาะรายการที่เลือก"
            >
              <Trash2 className="w-4 h-4 text-red-500" />
              ลบรายการที่เลือก ({selectedIds.length})
            </button>
          )}

          <button
            disabled={totalCount === 0 || deleteLoading}
            onClick={() => {
              setDeleteAllCompany(selectedCompany || "ALL");
              setIsDeleteAllModalOpen(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-white hover:bg-red-50 text-red-600 border border-red-200 hover:border-red-300 font-medium rounded-xl transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="ลบข้อมูล Invoice ทั้งหมด"
          >
            <Trash2 className="w-4 h-4 text-red-500" />
            ลบรายการทั้งหมด
          </button>

          {selectedBillableIds.length > 0 && (
            <button
              onClick={handleOpenBillingNotes}
              className="flex items-center gap-2 px-4 py-2.5 font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-200 transition cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              ออกใบวางบิล ({selectedBillableIds.length} ใบ)
            </button>
          )}

          {selectedBillableIds.length > 0 && (
            <button
              onClick={openMatchModal}
              className="flex items-center gap-2 px-4 py-2.5 font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-200 transition cursor-pointer"
              title="ตัดคู่บิลขาย (LI, EI, NI) กับใบลดหนี้ (LC, EC, NC)"
            >
              <Layers className="w-4 h-4" />
              ตัดคู่ (LC/LI, EC/EI) ({selectedBillableIds.length} ใบ)
            </button>
          )}

          {selectedMatchedIds.length > 0 && (
            <button
              disabled={matchLoading}
              onClick={() => handleUnmatch(selectedMatchedIds)}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 font-bold rounded-xl transition cursor-pointer"
              title="ยกเลิกการตัดคู่ เฉพาะรายการที่ตัดคู่แล้ว"
            >
              <RotateCcw className="w-4 h-4 text-amber-600" />
              ยกเลิกตัดคู่ ({selectedMatchedIds.length})
            </button>
          )}

          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              setCreatedReceiptsResult(null);
              setIsReceiptModalOpen(true);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 font-bold rounded-xl transition ${
              selectedIds.length > 0
                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-200 cursor-pointer"
                : "bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
          >
            <Receipt className="w-4 h-4" />
            ออกใบเสร็จ {selectedIds.length > 0 ? `(${selectedIds.length} ใบ)` : ""}
          </button>
          <button
            onClick={() => fetchInvoices()}
            className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="รีเฟรช"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin text-blue-600" : ""}`} />
          </button>
          <button
            onClick={openAutoMatchModal}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold rounded-xl shadow-2xs transition cursor-pointer"
            title="ตรวจหาคู่ LI/LC และ EI/EC ที่ยอดหักล้างกันพอดีโดยอัตโนมัติ"
          >
            <Sparkles className="w-4 h-4 text-purple-600" />
            ตรวจหาคู่ LC/LI, EC/EI อัตโนมัติ
          </button>
          {pipelineStats.matchedCount > 0 && (
            <button
              disabled={matchLoading}
              onClick={handleUnmatchAll}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50"
              title="ยกเลิกการตัดคู่ทั้งหมดในระบบ ให้กลับมาเป็นบิลปกติ"
            >
              <RotateCcw className={`w-4 h-4 text-amber-600 ${matchLoading ? "animate-spin" : ""}`} />
              ยกเลิกตัดคู่ทั้งหมด ({pipelineStats.matchedCount})
            </button>
          )}
          <button
            onClick={() => {
              setIsUploadOpen(true);
              setUploadFile(null);
              setUploadResult(null);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl shadow-sm shadow-blue-200 transition"
          >
            <Upload className="w-4 h-4" />
            นำเข้าไฟล์ QAD Excel
          </button>
          <button
            onClick={() => openStatementModal()}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm shadow-emerald-200 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Statement (ลูกค้าไม่วางบิล)
          </button>
        </div>
      </div>

      {/* Interactive Status Pipeline (6 Cards) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              สถานะกระบวนการ Invoice (คลิกที่การ์ดเพื่อกรองข้อมูล)
            </span>
            {pipelineFilter !== "all" && (
              <button
                onClick={() => {
                  setPipelineFilter("all");
                  setPage(1);
                }}
                className="text-xs text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                ล้างตัวกรองสถานะ
              </button>
            )}
          </div>
          <span className="text-xs text-slate-400">
            {pipelineFilter === "all" ? "แสดงทั้งหมด" : `กำลังกรอง: ${
              pipelineFilter === "matched" ? "จับคู่แล้วทั้งหมด" :
              pipelineFilter === "pending" ? "ยังไม่ออกบิล / Statement" :
              pipelineFilter === "billing_note" ? "ออกใบวางบิลแล้ว" :
              pipelineFilter === "statement" ? "ออก Statement แล้ว" :
              pipelineFilter === "processed" ? "รวมที่ออกบิล/Statement" : ""
            }`}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Card 1: ทั้งหมด */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter("all");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "all"
                ? "bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-900/20"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-slate-400 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "all" ? "bg-white/15 text-slate-200" : "bg-slate-100 text-slate-600"
              }`}>
                ทั้งหมด
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
              }`}>
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight">
              {pipelineStats.totalCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "all" ? "text-slate-300" : "text-slate-500"
            }`}>
              ฿{formatNumber(pipelineStats.totalAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "all" ? "text-slate-400" : "text-slate-400"
            }`}>
              Invoice ทั้งหมดในระบบ
            </div>
          </button>

          {/* Card 2: จับคู่แล้วทั้งหมด */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter(pipelineFilter === "matched" ? "all" : "matched");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "matched"
                ? "bg-purple-600 text-white border-purple-600 shadow-md ring-2 ring-purple-600/30"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-purple-300 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "matched" ? "bg-white/20 text-purple-100" : "bg-purple-50 text-purple-700"
              }`}>
                จับคู่แล้วทั้งหมด
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "matched" ? "bg-white/20 text-white" : "bg-purple-50 text-purple-600"
              }`}>
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight text-purple-700" style={{ color: pipelineFilter === "matched" ? "#ffffff" : undefined }}>
              {pipelineStats.matchedCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "matched" ? "text-purple-100" : "text-purple-600"
            }`}>
              ฿{formatNumber(pipelineStats.matchedAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "matched" ? "text-purple-200" : "text-slate-400"
            }`}>
              LC/LI, EC/EI ตัดคู่แล้ว
            </div>
          </button>

          {/* Card 3: ยังไม่ออกบิล / Statement */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter(pipelineFilter === "pending" ? "all" : "pending");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "pending"
                ? "bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-600/30"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-amber-300 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "pending" ? "bg-white/20 text-amber-100" : "bg-amber-50 text-amber-700"
              }`}>
                ยังไม่ออกบิล/Stmt
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "pending" ? "bg-white/20 text-white" : "bg-amber-50 text-amber-600"
              }`}>
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight text-amber-700" style={{ color: pipelineFilter === "pending" ? "#ffffff" : undefined }}>
              {pipelineStats.pendingCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "pending" ? "text-amber-100" : "text-amber-600"
            }`}>
              ฿{formatNumber(pipelineStats.pendingAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "pending" ? "text-amber-200" : "text-slate-400"
            }`}>
              รอทำใบวางบิล / Statement
            </div>
          </button>

          {/* Card 4: ออกใบวางบิลแล้ว */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter(pipelineFilter === "billing_note" ? "all" : "billing_note");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "billing_note"
                ? "bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-600/30"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-blue-300 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "billing_note" ? "bg-white/20 text-blue-100" : "bg-blue-50 text-blue-700"
              }`}>
                ออกใบวางบิลแล้ว
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "billing_note" ? "bg-white/20 text-white" : "bg-blue-50 text-blue-600"
              }`}>
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight text-blue-700" style={{ color: pipelineFilter === "billing_note" ? "#ffffff" : undefined }}>
              {pipelineStats.billingNoteCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "billing_note" ? "text-blue-100" : "text-blue-600"
            }`}>
              ฿{formatNumber(pipelineStats.billingNoteAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "billing_note" ? "text-blue-200" : "text-slate-400"
            }`}>
              รวมในใบวางบิลแล้ว
            </div>
          </button>

          {/* Card 5: ออก Statement แล้ว */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter(pipelineFilter === "statement" ? "all" : "statement");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "statement"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-md ring-2 ring-emerald-600/30"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-emerald-300 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "statement" ? "bg-white/20 text-emerald-100" : "bg-emerald-50 text-emerald-700"
              }`}>
                ออก Statement แล้ว
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "statement" ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-600"
              }`}>
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight text-emerald-700" style={{ color: pipelineFilter === "statement" ? "#ffffff" : undefined }}>
              {pipelineStats.statementCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "statement" ? "text-emerald-100" : "text-emerald-600"
            }`}>
              ฿{formatNumber(pipelineStats.statementAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "statement" ? "text-emerald-200" : "text-slate-400"
            }`}>
              ลูกค้ากลุ่มไม่วางบิล
            </div>
          </button>

          {/* Card 6: รวมออกบิล / Statement */}
          <button
            type="button"
            onClick={() => {
              setPipelineFilter(pipelineFilter === "processed" ? "all" : "processed");
              setPage(1);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
              pipelineFilter === "processed"
                ? "bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-600/30"
                : "bg-white text-slate-800 border-slate-200/80 hover:border-indigo-300 hover:shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                pipelineFilter === "processed" ? "bg-white/20 text-indigo-100" : "bg-indigo-50 text-indigo-700"
              }`}>
                รวมที่ออกบิล/Stmt
              </span>
              <div className={`p-1.5 rounded-lg ${
                pipelineFilter === "processed" ? "bg-white/20 text-white" : "bg-indigo-50 text-indigo-600"
              }`}>
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black tracking-tight leading-tight text-indigo-700" style={{ color: pipelineFilter === "processed" ? "#ffffff" : undefined }}>
              {pipelineStats.processedCount.toLocaleString()} <span className="text-xs font-normal opacity-75">ใบ</span>
            </div>
            <div className={`text-xs font-semibold mt-1 truncate ${
              pipelineFilter === "processed" ? "text-indigo-100" : "text-indigo-600"
            }`}>
              ฿{formatNumber(pipelineStats.processedAmount)}
            </div>
            <div className={`text-[10px] mt-1 truncate ${
              pipelineFilter === "processed" ? "text-indigo-200" : "text-slate-400"
            }`}>
              วางบิล + Statement แล้ว
            </div>
          </button>
        </div>

        {/* Financial Summary Strip */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              สรุปมูลค่าทางการเงิน {pipelineFilter !== "all" && "(ตามตัวกรองปัจจุบัน)"} :
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/60">
              <span className="text-slate-500">ยอดก่อนภาษี:</span>
              <span className="font-bold text-slate-800">฿{formatNumber(stats.totalAmount)}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/60">
              <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
              <span className="font-bold text-slate-800">฿{formatNumber(stats.totalVat)}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200/60">
              <span className="text-blue-700 font-medium">ยอดรวมสุทธิ:</span>
              <span className="font-bold text-blue-900 text-sm">฿{formatNumber(stats.totalNet)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            placeholder="ค้นหาเลข Invoice, ชื่อ/รหัสลูกค้า..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Date range filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs text-slate-600">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="font-semibold text-slate-600">วันที่:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 text-xs text-slate-700 focus:outline-none focus:ring-0 p-0 cursor-pointer"
              title="วันที่เริ่มต้น"
            />
            <span className="text-slate-400 font-bold">-</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 text-xs text-slate-700 focus:outline-none focus:ring-0 p-0 cursor-pointer"
              title="วันที่สิ้นสุด"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                  setPage(1);
                }}
                className="p-1 hover:bg-slate-200 rounded-md text-slate-400 hover:text-slate-600 ml-1 transition"
                title="ล้างตัวกรองวันที่"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Company filter */}
          <select
            value={selectedCompany}
            onChange={(e) => {
              setSelectedCompany(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">ทุกบริษัท (All)</option>
            <option value="TRM">TRM</option>
            <option value="TCI">TCI</option>
            <option value="TCM">TCM</option>
            <option value="AGS">AGS</option>
            <option value="TMC">TMC</option>
            <option value="TRA">TRA</option>
            <option value="TTC">TTC</option>
          </select>

          {/* Doc Type filter */}
          <select
            value={selectedDocType}
            onChange={(e) => {
              setSelectedDocType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">ทุกประเภท (Doc Type)</option>
            <option value="LI">LI - ขายในประเทศ</option>
            <option value="LC">LC - ใบลดหนี้/คืนสินค้า</option>
            <option value="EI">EI - ส่งออกต่างประเทศ</option>
            <option value="EC">EC - ใบลดหนี้ส่งออก</option>
            <option value="NI">NI - ระหว่างบริษัทในเครือ</option>
            <option value="NC">NC - ใบลดหนี้ (ตัด NI)</option>
          </select>

          {/* Status filter */}
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">ทุกสถานะ (Status)</option>
            <option value="imported">ยังไม่ออกบิล (Imported)</option>
            <option value="invoiced">ออกใบเสร็จแล้ว (Invoiced)</option>
            <option value="matched_cancelled">ตัดคู่แล้ว (LC/LI, EC/EI)</option>
            <option value="grouped">จัดรอบบิลแล้ว</option>
          </select>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {/* Multi-page selection notice */}
        {invoices.length > 0 && invoices.every((i) => selectedIds.includes(i.id)) && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {selectedIds.length === totalCount ? (
                <span>
                  เลือกครบทั้ง <strong className="font-bold font-mono">{totalCount.toLocaleString()}</strong> รายการตามเงื่อนไขที่ค้นหาแล้ว
                </span>
              ) : (
                <span>
                  เลือกแล้ว <strong className="font-bold font-mono">{selectedIds.length}</strong> รายการในหน้านี้ (จากทั้งหมด {totalCount.toLocaleString()} รายการ)
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {totalPages > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectPageFrom(1);
                    setSelectPageTo(Math.min(totalPages, Math.max(1, page)));
                    setIsSelectRangeModalOpen(true);
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-semibold rounded-lg text-xs cursor-pointer transition"
                >
                  เลือกช่วงหน้า...
                </button>
              )}
              {selectedIds.length < totalCount ? (
                <button
                  type="button"
                  onClick={handleSelectAllMatching}
                  disabled={selectingAllLoading}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  {selectingAllLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> กำลังเลือกทั้งหมด...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      คลิกเพื่อเลือกทั้งหมด {totalCount.toLocaleString()} รายการ (ทุกหน้า)
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                >
                  ล้างการเลือกทั้งหมด
                </button>
              )}
            </div>
          </div>
        )}

        <div
          ref={tableContainerRef}
          onMouseDown={handleTableMouseDown}
          onMouseMove={handleTableMouseMove}
          onMouseUp={handleTableMouseUp}
          onMouseLeave={handleTableMouseUp}
          className={`overflow-x-auto select-none ${
            isTablePanning ? "cursor-grabbing" : "cursor-grab"
          }`}
          title="🖱️ คลิกเมาส์ค้างแล้วลากซ้าย-ขวาเพื่อเลื่อนดูตาราง"
        >
          <table className="w-full min-w-[1150px] text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold text-xs uppercase tracking-wider">
                <th className="py-3.5 px-3 w-16 text-center select-none" onClick={(e) => e.stopPropagation()}>
                  <div className="flex flex-col items-center justify-center gap-1">
                    <span className="text-[10px] text-slate-500 font-bold">เลือก</span>
                    <input
                      type="checkbox"
                      style={{ width: "20px", height: "20px", cursor: "pointer", accentColor: "#059669" }}
                      checked={
                        invoices.length > 0 &&
                        invoices.every((i) => selectedIds.includes(i.id))
                      }
                      onChange={handleSelectAll}
                      title="เลือกทั้งหมดในหน้านี้"
                    />
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("company_code");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 select-none group transition"
                >
                  <div className="flex items-center gap-1">
                    <span>บริษัท</span>
                    {renderSortIcon("company_code")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("invoice_no");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 select-none group transition"
                >
                  <div className="flex items-center gap-1">
                    <span>เลขที่ Invoice</span>
                    {renderSortIcon("invoice_no")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("doc_type");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 select-none group transition"
                >
                  <div className="flex items-center gap-1">
                    <span>ประเภท</span>
                    {renderSortIcon("doc_type")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("customer_name");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 select-none group transition"
                >
                  <div className="flex items-center gap-1">
                    <span>รหัส / ชื่อลูกค้า</span>
                    {renderSortIcon("customer_name")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("invoice_date");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 select-none group transition whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>วันที่ Invoice</span>
                    {renderSortIcon("invoice_date")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("amount");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 text-right cursor-pointer hover:bg-slate-100 select-none group transition whitespace-nowrap"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>ยอดก่อนภาษี</span>
                    {renderSortIcon("amount")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("vat");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 text-right cursor-pointer hover:bg-slate-100 select-none group transition whitespace-nowrap"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>ภาษี (VAT)</span>
                    {renderSortIcon("vat")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("total");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 text-right cursor-pointer hover:bg-slate-100 select-none group transition whitespace-nowrap"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>ยอดรวมสุทธิ</span>
                    {renderSortIcon("total")}
                  </div>
                </th>
                <th
                  onClick={() => {
                    if (hasTableMoved.current) return;
                    handleSort("status");
                  }}
                  title="คลิกเพื่อเรียงลำดับ"
                  className="py-3.5 px-4 text-center cursor-pointer hover:bg-slate-100 select-none group transition"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>สถานะ</span>
                    {renderSortIcon("status")}
                  </div>
                </th>
                <th className="py-3.5 px-4 text-center select-none" onClick={(e) => e.stopPropagation()}>จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูล Invoice...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    ไม่พบข้อมูล Invoice ตามเงื่อนไขที่เลือก (สามารถกดปุ่ม "นำเข้าไฟล์ QAD Excel" ด้านบนเพื่อเริ่มใช้งาน)
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className={`hover:bg-slate-50/70 transition cursor-pointer ${
                      selectedIds.includes(inv.id) ? "bg-emerald-50/40" : ""
                    }`}
                    onClick={() => {
                      if (hasTableMoved.current) return;
                      handleToggleSelect(inv.id);
                    }}
                  >
                    <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        style={{ width: "20px", height: "20px", cursor: "pointer", accentColor: "#059669" }}
                        checked={selectedIds.includes(inv.id)}
                        onChange={() => handleToggleSelect(inv.id)}
                        title="ติ๊กเลือก Invoice นี้"
                      />
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-700">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                        {inv.company_code}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-blue-600">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{inv.invoice_no}</span>
                        {inv.is_manual_edited && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenHistoryModal(inv);
                            }}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition cursor-pointer"
                            title="คลิกเพื่อดูประวัติการแก้ไขบิลนี้"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            แก้ไขแล้ว
                          </span>
                        )}
                      </div>
                      {inv.raw_di_text && inv.raw_di_text !== inv.invoice_no && (
                        <span className="block text-[11px] text-slate-400 font-normal">
                          ดิบ: {inv.raw_di_text}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {renderDocTypeBadge(inv.doc_type)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{inv.customer_code}</div>
                      <div className="text-xs text-slate-500 truncate max-w-xs">{inv.customer_name}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {formatDate(inv.invoice_date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {formatNumber(inv.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {formatNumber(inv.vat)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold ${
                        inv.total < 0 ? "text-red-600" : "text-slate-800"
                      }`}
                    >
                      {formatNumber(inv.total)} {inv.currency !== "THB" ? inv.currency : ""}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {inv.receipt_no ? (
                        <Link
                          href={`/receipts`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {inv.receipt_no}
                        </Link>
                      ) : inv.status === "matched_cancelled" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 border border-purple-200">
                          <Layers className="w-3 h-3 text-purple-600" />
                          ตัดคู่แล้ว
                        </span>
                      ) : (
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                          {inv.status === "imported" ? "ยังไม่ออกบิล" : inv.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1.5">
                        {inv.status === "matched_cancelled" ? (
                          <button
                            onClick={() => handleUnmatch([inv.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition cursor-pointer"
                            title="ยกเลิกการตัดคู่ เพื่อให้กลับมาเป็นบิลปกติ"
                          >
                            <RotateCcw className="w-3 h-3 text-amber-600" />
                            ยกเลิกตัดคู่
                          </button>
                        ) : inv.receipt_no ? (
                          <Link
                            href={`/receipts/${inv.receipt_no}/print`}
                            target="_blank"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            พิมพ์
                          </Link>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedIds([inv.id]);
                              setCreatedReceiptsResult(null);
                              setIsReceiptModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-200 transition cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            ออกบิลนี้
                          </button>
                        )}
                        <button
                          onClick={() => {
                            const comp = extractCompanyFromInvoiceNo(inv.invoice_no);
                            if (inv.invoice_date) {
                              const p = inv.invoice_date.split("-");
                              if (p.length >= 2) setStatementMonth(`${p[0]}-${p[1]}`);
                            }
                            openStatementModal(comp, inv.customer_code);
                          }}
                          title="ออก Statement ตามบริษัทของ Invoice นี้"
                          className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                        </button>
                        {inv.status === "matched_cancelled" || inv.billing_group_id?.startsWith("MATCH-") ? (
                          <button
                            onClick={() =>
                              alert("⚠️ ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากอยู่ในสถานะ \"จับคู่แล้ว\" (LC/LI หรือ EC/EI)\n\nหากต้องการแก้ไข: กรุณากดยกเลิกการตัดคู่ เพื่อให้บิลกลับมาเป็นสถานะปกติก่อน")
                            }
                            title="ไม่สามารถแก้ไขได้ขณะจับคู่อยู่ (ต้องยกเลิกตัดคู่ก่อน)"
                            className="p-1.5 text-slate-300 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition cursor-not-allowed opacity-60"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        ) : inv.receipt_no || inv.status === "invoiced" || inv.status === "paid" ? (
                          <button
                            onClick={() =>
                              alert(`⚠️ ไม่สามารถแก้ไข Invoice นี้ได้เนื่องจากถูกนำไปออกบิลแล้ว (เลขที่ใบเสร็จ: ${inv.receipt_no || '-'})\n\nหากต้องการแก้ไขข้อมูล: กรุณายกเลิกใบเสร็จก่อน`)
                            }
                            title={`ออกบิลแล้ว (${inv.receipt_no || 'Invoiced'}) ไม่สามารถแก้ไขข้อมูลได้`}
                            className="p-1.5 text-slate-300 hover:text-slate-500 hover:bg-slate-100 rounded-lg transition cursor-not-allowed opacity-60"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleOpenEditModal(inv)}
                            title="แก้ไขข้อมูล Invoice (เลขที่, วันที่, ยอดเงิน, ลูกค้า)"
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenHistoryModal(inv)}
                          title="ดูประวัติการแก้ไข Invoice นี้"
                          className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {inv.status === "matched_cancelled" || inv.billing_group_id?.startsWith("MATCH-") ? (
                          <button
                            onClick={() =>
                              alert(`⚠️ ไม่สามารถลบ Invoice "${inv.invoice_no}" ได้เนื่องจากอยู่ในสถานะ "จับคู่แล้ว" (LC/LI หรือ EC/EI)\n\nกรุณากดยกเลิกการตัดคู่ก่อน จึงจะสามารถลบรายการนี้ได้`)
                            }
                            title="จับคู่แล้ว (LC/LI หรือ EC/EI) ไม่สามารถลบได้ ต้องยกเลิกตัดคู่ก่อน"
                            className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-not-allowed opacity-60"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : inv.receipt_no || inv.status === "invoiced" || inv.status === "paid" ? (
                          <button
                            onClick={() =>
                              alert(`⚠️ ไม่สามารถลบ Invoice "${inv.invoice_no}" ได้เนื่องจากถูกนำไปออกบิลหรือชำระเงินแล้ว (เลขที่ใบเสร็จ: ${inv.receipt_no || '-'})\n\nหากต้องการลบ: กรุณายกเลิกใบเสร็จก่อน`)
                            }
                            title={`ออกบิลแล้ว (${inv.receipt_no || 'Invoiced'}) ไม่สามารถลบได้`}
                            className="p-1.5 text-slate-300 hover:text-slate-500 hover:bg-slate-100 rounded-lg transition cursor-not-allowed opacity-60"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDeleteSingle(inv.id, inv.invoice_no)}
                            disabled={deleteLoading}
                            title="ลบรายการนี้"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Limit Selector */}
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              แสดงหน้า <span className="font-semibold text-slate-700">{page}</span> จาก{" "}
              <span className="font-semibold text-slate-700">{totalPages}</span> (ทั้งหมด{" "}
              <span className="font-semibold text-slate-700">{totalCount.toLocaleString()}</span> รายการ)
            </div>
            <div className="flex items-center gap-1.5 pl-3 border-l border-slate-200">
              <span className="text-xs text-slate-500">แสดงต่อหน้า:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2.5 py-1 text-xs font-semibold border border-slate-200 rounded-lg text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
              >
                <option value={50}>50 รายการ</option>
                <option value={100}>100 รายการ</option>
                <option value={200}>200 รายการ</option>
                <option value={500}>500 รายการ</option>
                <option value={1000}>1,000 รายการ</option>
              </select>
            </div>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-2 rounded-lg border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition cursor-pointer"
                title="หน้าก่อนหน้า"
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
                title="หน้าถัดไป"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Floating Action Bar for Selected Invoices */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-6 border border-slate-800 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div>
            <div className="text-xs text-slate-400">เลือก {selectedIds.length} รายการ</div>
            <div className="text-lg font-bold text-emerald-400">
              รวมสุทธิ: ฿{formatNumber(selectedSum)}
            </div>
          </div>

          <div className="h-8 w-px bg-slate-800" />

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedIds([])}
              className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition"
            >
              ยกเลิกการเลือก
            </button>
            <button
              disabled={deleteLoading}
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 hover:text-red-100 border border-red-500/30 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบที่เลือก ({selectedIds.length})
            </button>
            {selectedBillableIds.length > 0 && (
              <>
                <button
                  onClick={handleOpenBillingNotes}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/20 transition cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  ออกใบวางบิล ({selectedBillableIds.length})
                </button>
                <button
                  onClick={handleOpenStatementFromSelection}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-teal-500/20 transition cursor-pointer"
                  title="ออก Statement of Month (รองรับเลือกพร้อมกันหลายลูกค้า / หลายเดือน)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  ออก Statement ({selectedBillableIds.length})
                </button>
                <button
                  onClick={openMatchModal}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-500/20 transition cursor-pointer"
                  title="ตัดคู่บิลขาย (LI, EI, NI) กับใบลดหนี้ (LC, EC, NC)"
                >
                  <Layers className="w-3.5 h-3.5" />
                  ตัดคู่ (LC/LI, EC/EI) ({selectedBillableIds.length})
                </button>
              </>
            )}
            {selectedMatchedIds.length > 0 && (
              <button
                disabled={matchLoading}
                onClick={() => handleUnmatch(selectedMatchedIds)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-amber-500/20 transition cursor-pointer"
                title="ยกเลิกการตัดคู่ เฉพาะรายการที่ตัดคู่แล้ว"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ยกเลิกตัดคู่ ({selectedMatchedIds.length})
              </button>
            )}
            <button
              onClick={() => {
                setCreatedReceiptsResult(null);
                setIsReceiptModalOpen(true);
              }}
              className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm rounded-xl shadow-lg shadow-emerald-500/20 transition cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              กดเปิดทำบิลออกใบเสร็จ
            </button>
          </div>
        </div>
      )}

      {/* Create Receipt Modal */}
      {isReceiptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Receipt className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ออกใบเสร็จรับเงินจาก Invoice</h2>
                  <p className="text-xs text-slate-500">
                    เลือกไว้ทั้งหมด {selectedIds.length} รายการ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsReceiptModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {createdReceiptsResult ? (
                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-bold text-slate-800">
                    สร้างใบเสร็จรับเงินสำเร็จเรียบร้อย!
                  </h3>
                  <div className="space-y-2">
                    {createdReceiptsResult.map((r, idx) => (
                      <div
                        key={idx}
                        className="bg-white p-4 rounded-xl border border-emerald-100 flex items-center justify-between"
                      >
                        <div className="text-left">
                          <p className="font-mono font-bold text-blue-600">{r.receipt_no}</p>
                          <p className="text-xs text-slate-500">
                            {r.customer_name} ({r.items_count} บิล)
                          </p>
                        </div>
                        <div className="text-right flex items-center gap-3">
                          <span className="font-bold font-mono text-slate-800">
                            ฿{formatNumber(r.total)}
                          </span>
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
                      onClick={() => setIsReceiptModalOpen(false)}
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
                      <span className="text-slate-500">จำนวน Invoice ที่เลือก:</span>
                      <span className="font-bold text-slate-800">{selectedIds.length} รายการ</span>
                    </div>
                    <div className="flex items-center justify-between text-base">
                      <span className="text-slate-600 font-medium">ยอดรวมสุทธิที่จะออกบิล:</span>
                      <span className="font-bold font-mono text-emerald-600 text-lg">
                        ฿{formatNumber(selectedSum)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      * ระบบจะแยกใบเสร็จตามบริษัทและลูกค้าให้อัตโนมัติ (1 ลูกค้า / 1 ใบเสร็จ)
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
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        วิธีการชำระเงิน:
                      </label>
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
                      <p className="text-[11px] text-slate-400 mt-1">
                        * หากเว้นว่าง ระบบจะคำนวณตามเงื่อนไข Credit Terms ของลูกค้าให้อัตโนมัติ
                      </p>
                    </div>

                    {paymentMethod === "cheque" && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            เลขที่เช็ค:
                          </label>
                          <input
                            type="text"
                            placeholder="ระบุเลขที่เช็ค"
                            value={chequeNo}
                            onChange={(e) => setChequeNo(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            ลงวันที่เช็ค:
                          </label>
                          <input
                            type="date"
                            value={chequeDate}
                            onChange={(e) => setChequeDate(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            {!createdReceiptsResult && (
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={receiptLoading}
                  onClick={handleCreateReceipt}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-sm shadow-emerald-200 transition text-sm disabled:opacity-50"
                >
                  {receiptLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Receipt className="w-4 h-4" />
                  )}
                  ยืนยันและออกใบเสร็จรับเงิน
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-3xl shadow-xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Upload className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-slate-800">นำเข้าไฟล์ Invoice จาก QAD</h2>
              </div>
              <button
                onClick={() => setIsUploadOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition ${
                  isDragging
                    ? "border-blue-500 bg-blue-50/50"
                    : uploadFile
                    ? "border-emerald-500 bg-emerald-50/30"
                    : "border-slate-200 hover:border-blue-400 hover:bg-slate-50/50"
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setUploadFile(e.target.files[0]);
                      setUploadResult(null);
                    }
                  }}
                  accept=".xlsx,.xls"
                  className="hidden"
                />

                {uploadFile ? (
                  <div className="flex flex-col items-center">
                    <CheckCircle2 className="w-12 h-12 text-emerald-600 mb-2" />
                    <p className="font-semibold text-slate-800">{uploadFile.name}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {(uploadFile.size / (1024 * 1024)).toFixed(2)} MB • คลิกเพื่อเลือกไฟล์ใหม่
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload className="w-12 h-12 text-slate-400 mb-2" />
                    <p className="font-semibold text-slate-700">ลากและวางไฟล์ QAD Excel ที่นี่</p>
                    <p className="text-xs text-slate-500 mt-1">
                      รองรับไฟล์ .xlsx หรือ .xls (ระบบจะอ่านชีตดิบ TR, TI, TM, AGS, TMC, TRA, TTC อัตโนมัติ)
                    </p>
                  </div>
                )}
              </div>

              {/* Company Selection */}
              <div className="flex items-center gap-4">
                <label className="text-sm font-medium text-slate-700 whitespace-nowrap">
                  ชีตบริษัทเป้าหมาย:
                </label>
                <select
                  value={uploadCompany}
                  onChange={(e) => setUploadCompany(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">ประมวลผลทุกบริษัทในไฟล์อัตโนมัติ (แนะนำ)</option>
                  <option value="TRM">TRM</option>
                  <option value="TCI">TCI</option>
                  <option value="TCM">TCM</option>
                  <option value="AGS">AGS</option>
                  <option value="TMC">TMC</option>
                  <option value="TRA">TRA</option>
                  <option value="TTC">TTC</option>
                </select>
              </div>

              {/* Preview Result */}
              {uploadResult && (
                <div
                  className={`p-4 rounded-2xl border ${
                    uploadResult.success
                      ? "bg-slate-50 border-slate-200"
                      : "bg-red-50 border-red-200 text-red-700"
                  }`}
                >
                  <p className="text-sm font-semibold mb-2">{uploadResult.message}</p>
                  {uploadResult.companies && (
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xs text-slate-500">บริษัทที่พบในไฟล์:</span>
                      {uploadResult.companies.map((c) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-bold"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                  {uploadResult.preview && (
                    <div className="overflow-x-auto max-h-60 border border-slate-200 rounded-xl bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 sticky top-0">
                          <tr>
                            <th className="p-2">บ.</th>
                            <th className="p-2">Invoice No</th>
                            <th className="p-2">ลูกค้า</th>
                            <th className="p-2">วันที่</th>
                            <th className="p-2 text-right">ก่อนภาษี</th>
                            <th className="p-2 text-right">VAT</th>
                            <th className="p-2 text-right">สุทธิ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {uploadResult.preview.map((p, idx) => (
                            <tr key={idx}>
                              <td className="p-2 font-bold">{p.company_code}</td>
                              <td className="p-2 font-mono text-blue-600">{p.invoice_no}</td>
                              <td className="p-2">{p.customer_code}</td>
                              <td className="p-2">{formatDate(p.invoice_date)}</td>
                              <td className="p-2 text-right">{formatNumber(p.amount)}</td>
                              <td className="p-2 text-right">{formatNumber(p.vat)}</td>
                              <td className="p-2 text-right font-bold">{formatNumber(p.total)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium"
              >
                ยกเลิก
              </button>

              <button
                type="button"
                disabled={!uploadFile || uploadLoading}
                onClick={handlePreviewUpload}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-600 text-blue-600 hover:bg-blue-50 transition text-sm font-medium disabled:opacity-50"
              >
                {uploadLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
                ดูตัวอย่าง (Preview)
              </button>

              <button
                type="button"
                disabled={!uploadFile || uploadLoading}
                onClick={handleConfirmImport}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition text-sm font-medium shadow-sm shadow-blue-200 disabled:opacity-50"
              >
                {uploadLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                ยืนยันบันทึกเข้าระบบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Invoices Modal */}
      {isDeleteAllModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-red-100 text-red-600 rounded-2xl">
                  <AlertCircle className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ลบข้อมูล Invoice</h2>
                  <p className="text-xs text-slate-500">
                    เลือกขอบเขตข้อมูลที่ต้องการลบ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsDeleteAllModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-amber-800 text-sm flex gap-3 items-start">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">คำเตือนสำคัญ</div>
                  <div className="text-xs text-amber-700 mt-1">
                    เมื่อลบแล้ว ข้อมูล Invoice จะหายไปจากระบบทันทีและไม่สามารถกู้คืนได้ หากต้องการนำเข้าใหม่จะต้องอัปโหลดไฟล์ QAD อีกครั้ง
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 block">
                  เลือกข้อมูลที่ต้องการลบ:
                </label>
                <div className="space-y-2">
                  <label
                    onClick={() => setDeleteAllCompany("ALL")}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                      deleteAllCompany === "ALL"
                        ? "border-red-500 bg-red-50/40 text-red-900 ring-2 ring-red-500/20"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="delScope"
                      checked={deleteAllCompany === "ALL"}
                      onChange={() => setDeleteAllCompany("ALL")}
                      className="mt-1 text-red-600 focus:ring-red-500"
                    />
                    <div>
                      <div className="font-bold text-sm">ลบรายการ Invoice ทั้งหมดในระบบ</div>
                      <div className="text-xs text-slate-500">
                        ลบข้อมูลทุกบริษัท รวมทั้งหมด {totalCount.toLocaleString()} รายการ
                      </div>
                    </div>
                  </label>

                  {selectedCompany && (
                    <label
                      onClick={() => setDeleteAllCompany(selectedCompany)}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        deleteAllCompany === selectedCompany
                          ? "border-red-500 bg-red-50/40 text-red-900 ring-2 ring-red-500/20"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="delScope"
                        checked={deleteAllCompany === selectedCompany}
                        onChange={() => setDeleteAllCompany(selectedCompany)}
                        className="mt-1 text-red-600 focus:ring-red-500"
                      />
                      <div>
                        <div className="font-bold text-sm">
                          ลบเฉพาะบริษัท {selectedCompany}
                        </div>
                        <div className="text-xs text-slate-500">
                          ลบเฉพาะ Invoice ของบริษัทที่กำลังกรองอยู่ ({selectedCompany})
                        </div>
                      </div>
                    </label>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteAllModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => handleDeleteAll(deleteAllCompany)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white transition text-sm font-bold shadow-md shadow-red-200 disabled:opacity-50 cursor-pointer"
              >
                {deleteLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                ยืนยันลบข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* Modal: ออก Statement of Month (Excel ยืนยันยอดลูกค้า) */}
      {/* ============================================================== */}
      {isStatementModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50 via-teal-50 to-white">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-emerald-600 text-white rounded-2xl shadow-sm shadow-emerald-200">
                  <FileSpreadsheet className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    ออก Statement of Month (Excel ยืนยันยอดลูกค้า)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    สำหรับลูกค้ารายที่ไม่เอาใบวางบิล (เช่น ISUZU) แยก Sheet ตามบริษัท และตรวจจับเงื่อนไขแบ่งจ่าย 2 งวดให้อัตโนมัติ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsStatementModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="p-5 bg-slate-50/80 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                  เลือกลูกค้า (Customer)
                </label>
                <select
                  value={statementCustomer}
                  onChange={(e) => setStatementCustomer(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none shadow-xs"
                >
                  {customersList.length > 0 ? (
                    customersList.map((c) => (
                      <option key={c.id || c.customer_code} value={c.customer_code}>
                        {c.customer_code} - {c.customer_name}
                      </option>
                    ))
                  ) : (
                    <option value="CLI04">CLI04 - ISUZU MOTORS CO.,(THAILAND) LTD.</option>
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  เดือน/ปี (Month / Year)
                </label>
                <input
                  type="month"
                  value={statementMonth}
                  onChange={(e) => setStatementMonth(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none shadow-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  ระบุบริษัท (Company)
                </label>
                <select
                  value={statementCompany}
                  onChange={(e) => setStatementCompany(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none shadow-xs"
                >
                  <option value="">ทุกบริษัท (All Companies)</option>
                  <option value="TRM">TRM (Thai Radiator Manufacturing)</option>
                  <option value="TCI">TCI (Thongchai Industries)</option>
                  <option value="TRA">TRA (TR Asia)</option>
                  <option value="TMC">TMC (Thongchai Mitoyo)</option>
                  <option value="AGS">AGS (AGS Auto Parts)</option>
                  <option value="TTC">TTC (TR Technical Center)</option>
                </select>
              </div>
            </div>

            {/* Modal Body: Loading or Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {statementLoading ? (
                <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                  <p className="text-sm font-semibold">กำลังวิเคราะห์ข้อมูล Invoice และจัดกลุ่มชีท...</p>
                </div>
              ) : !statementData || statementData.sheets.length === 0 ? (
                <div className="py-16 text-center text-slate-400">
                  <FileSpreadsheet className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="text-base font-bold text-slate-600">ไม่พบรายการ Invoice ในช่วงเดือนที่เลือก</p>
                  <p className="text-xs text-slate-400 mt-1">
                    กรุณาตรวจสอบว่ามีข้อมูล Invoice ของลูกค้ารายนี้ในเดือนดังกล่าวหรือไม่
                  </p>
                </div>
              ) : (
                <>
                  {/* Summary Info Banner */}
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-emerald-950 text-sm">
                          {statementData.customer.customer_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-200 text-emerald-900">
                          {statementData.customer.customer_code}
                        </span>
                      </div>
                      <div className="text-xs text-emerald-800 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          เงื่อนไข:{" "}
                          <strong className="font-semibold">
                            {statementData.customer.payment_terms_mode === "bi_monthly"
                              ? `แบ่งจ่าย 2 งวด/เดือน (เฉพาะ ${statementData.customer.bi_monthly_company_code || "ทุกบริษัท"})`
                              : "จ่ายงวดเดียวปกติ"}
                          </strong>
                        </span>
                        <span>
                          ประจำเดือน: <strong className="font-semibold">{statementData.monthHeader}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div className="px-3 py-1.5 bg-white rounded-xl border border-emerald-200 shadow-2xs">
                        <span className="text-[10px] text-slate-500 block">จำนวนทั้งหมด</span>
                        <span className="font-extrabold text-sm text-slate-800 font-mono">
                          {statementData.totalInvoiceCount} ใบ
                        </span>
                      </div>
                      <div className="px-3 py-1.5 bg-white rounded-xl border border-emerald-200 shadow-2xs">
                        <span className="text-[10px] text-slate-500 block">ยอดรวมสุทธิ</span>
                        <span className="font-extrabold text-sm text-emerald-700 font-mono">
                          ฿{formatNumber(statementData.overallTotalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sheet Tabs */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-600" />
                        แผ่นงาน Excel ที่จะถูกสร้าง (ทั้งหมด {statementData.sheets.length} ชีท):
                      </span>
                    </div>
                    <div className="flex border-b border-slate-200 gap-1.5 overflow-x-auto pb-1">
                      {statementData.sheets.map((sh: any, idx: number) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedSheetTab(idx)}
                          className={`px-3.5 py-2 rounded-t-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 shrink-0 ${
                            selectedSheetTab === idx
                              ? "bg-white border-t-2 border-x border-emerald-600 text-emerald-800 shadow-xs"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                          }`}
                        >
                          <FileSpreadsheet
                            className={`w-3.5 h-3.5 ${
                              selectedSheetTab === idx ? "text-emerald-600" : "text-slate-400"
                            }`}
                          />
                          <span>ชีท {idx + 1}: {sh.sheetName}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                              selectedSheetTab === idx
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {sh.items.length}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sheet Content Preview */}
                  {statementData.sheets[selectedSheetTab] && (() => {
                    const currentSheet = statementData.sheets[selectedSheetTab];
                    return (
                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                        {/* Sheet Meta Box */}
                        <div className="p-4 bg-slate-50/60 border-b border-slate-200 text-xs flex flex-wrap justify-between items-center gap-2">
                          <div>
                            <span className="text-slate-500">From : </span>
                            <span className="font-bold text-slate-800">{currentSheet.companyName}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">ช่วงเวลา : </span>
                            <span className="font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              {currentSheet.periodText}
                            </span>
                          </div>
                        </div>

                        {/* Sheet Table */}
                        <div className="max-h-72 overflow-y-auto">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-slate-100 text-slate-700 sticky top-0 font-bold border-b border-slate-200">
                              <tr>
                                <th className="py-2 px-2 text-center w-12">ITEM</th>
                                <th className="py-2 px-2 text-center w-14">Code</th>
                                <th className="py-2 px-3">Invoice No.</th>
                                <th className="py-2 px-3 text-center">Invoice Date</th>
                                <th className="py-2 px-3 text-right">Base Amount</th>
                                <th className="py-2 px-3 text-right">VAT Amount</th>
                                <th className="py-2 px-3 text-right">Total Amount</th>
                                <th className="py-2 px-2 text-center text-slate-400">WHT</th>
                                <th className="py-2 px-2 text-center text-slate-400">Net Payment</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                              {currentSheet.items.map((it: any) => (
                                <tr key={it.id || it.invoice_no} className="hover:bg-slate-50/80 transition">
                                  <td className="py-1.5 px-2 text-center text-slate-500 font-sans">{it.item_no}</td>
                                  <td className="py-1.5 px-2 text-center font-bold text-slate-700 font-sans">{it.code}</td>
                                  <td className="py-1.5 px-3 font-bold text-slate-800">{it.invoice_no}</td>
                                  <td className="py-1.5 px-3 text-center text-slate-600 font-sans">{formatDate(it.invoice_date)}</td>
                                  <td className="py-1.5 px-3 text-right">{formatNumber(it.amount)}</td>
                                  <td className="py-1.5 px-3 text-right text-slate-500">{formatNumber(it.vat)}</td>
                                  <td className="py-1.5 px-3 text-right font-bold text-emerald-700">{formatNumber(it.total)}</td>
                                  <td className="py-1.5 px-2 text-center text-slate-300">-</td>
                                  <td className="py-1.5 px-2 text-center text-slate-300">-</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot className="bg-slate-100/80 font-bold text-xs border-t-2 border-slate-300">
                              <tr>
                                <td></td>
                                <td className="py-2 px-2 text-center font-bold text-slate-800">TOTAL</td>
                                <td></td>
                                <td></td>
                                <td className="py-2 px-3 text-right font-mono">{formatNumber(currentSheet.totalBase)}</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-600">{formatNumber(currentSheet.totalVat)}</td>
                                <td className="py-2 px-3 text-right font-mono text-emerald-800 font-extrabold">{formatNumber(currentSheet.totalAmount)}</td>
                                <td></td>
                                <td></td>
                              </tr>
                              {currentSheet.isInstallment && currentSheet.installmentNo === 2 && currentSheet.grandTotalAmount && (
                                <tr className="bg-emerald-50 text-emerald-950 border-t border-emerald-300 font-extrabold">
                                  <td></td>
                                  <td></td>
                                  <td></td>
                                  <td className="py-2 px-3 text-right font-sans text-xs">Total (รวม 2 งวด):</td>
                                  <td className="py-2 px-3 text-right font-mono">{formatNumber(currentSheet.grandTotalBase)}</td>
                                  <td className="py-2 px-3 text-right font-mono">{formatNumber(currentSheet.grandTotalVat)}</td>
                                  <td className="py-2 px-3 text-right font-mono text-emerald-900">{formatNumber(currentSheet.grandTotalAmount)}</td>
                                  <td></td>
                                  <td></td>
                                </tr>
                              )}
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                {statementData && statementData.sheets.length > 0 && (
                  <button
                    type="button"
                    disabled={markingSent}
                    onClick={handleMarkStatementSent}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition cursor-pointer disabled:opacity-50"
                    title="บันทึกว่าส่ง Statement ให้ลูกค้ารอยืนยันยอดแล้ว"
                  >
                    {markingSent ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    อัปเดตสถานะ: ส่งลูกค้ารอยืนยัน
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsStatementModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  disabled={!statementData || statementData.sheets.length === 0 || exportingExcel}
                  onClick={handleDownloadStatementExcel}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-200 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {exportingExcel ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  ดาวน์โหลดไฟล์ Excel (.xlsx)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LC/LI Match Confirmation Modal */}
      {isMatchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                  <Layers className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ยืนยันการตัดคู่ (LC/LI, EC/EI)</h2>
                  <p className="text-xs text-slate-500">
                    เลือกไว้ {selectedIds.length} รายการ (รายการที่ตัดคู่แล้วจะไม่ถูกนำไปวางบิลหรือออก Statement ซ้ำ)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMatchModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              {/* Selected Invoices Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">ประเภท</th>
                      <th className="py-2.5 px-3">เลขที่ Invoice</th>
                      <th className="py-2.5 px-3">ลูกค้า</th>
                      <th className="py-2.5 px-3">วันที่</th>
                      <th className="py-2.5 px-3 text-right">ยอดรวม (Total)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            inv.doc_type === 'EC'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : inv.doc_type === 'EI'
                                ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                : inv.doc_type === 'NC'
                                  ? 'bg-orange-100 text-orange-800 border border-orange-200'
                                  : inv.doc_type === 'LC' || inv.total < 0
                                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                    : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}>
                            {inv.doc_type || 'LI'}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono font-medium text-slate-800">{inv.invoice_no}</td>
                        <td className="py-2 px-3 text-slate-600 truncate max-w-[150px]">{inv.customer_code} - {inv.customer_name}</td>
                        <td className="py-2 px-3 text-slate-500">{formatDate(inv.invoice_date)}</td>
                        <td className={`py-2 px-3 text-right font-mono font-bold ${
                          inv.total < 0 ? 'text-rose-600' : 'text-slate-800'
                        }`}>
                          {formatNumber(inv.total)} {inv.currency !== 'THB' ? inv.currency : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Net Summary calculation */}
              {(() => {
                const totalInvoices = selectedInvoices
                  .filter((i) => i.doc_type !== 'LC' && i.doc_type !== 'EC' && i.doc_type !== 'NC' && Number(i.total) > 0)
                  .reduce((s, i) => s + Number(i.total), 0);
                const totalCredits = selectedInvoices
                  .filter((i) => i.doc_type === 'LC' || i.doc_type === 'EC' || i.doc_type === 'NC' || Number(i.total) < 0)
                  .reduce((s, i) => s + Number(i.total), 0);
                const net = Math.round((totalInvoices + totalCredits) * 100) / 100;
                const isZero = Math.abs(net) < 0.05;
                const currencies = Array.from(new Set(selectedInvoices.map((i) => i.currency || 'THB')));
                const currStr = currencies.length === 1 ? currencies[0] : currencies.join(', ');

                return (
                  <div className={`p-4 rounded-2xl border ${
                    isZero
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50/80 border-amber-200 text-amber-900'
                  }`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span>ยอดบิลขาย (LI / EI):</span>
                      <span className="font-mono font-bold text-emerald-700">+{formatNumber(totalInvoices)} {currStr}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span>ยอดใบลดหนี้/คืนของ (LC / EC):</span>
                      <span className="font-mono font-bold text-rose-600">{formatNumber(totalCredits)} {currStr}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between font-bold text-sm">
                      <span className="flex items-center gap-1.5">
                        {isZero ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>ยอดหักล้างกันพอดี (Net 0.00 {currStr})</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-amber-600" />
                            <span>ยอดรวมสุทธิมีส่วนต่าง:</span>
                          </>
                        )}
                      </span>
                      <span className={`font-mono text-base ${isZero ? 'text-emerald-700' : 'text-amber-800'}`}>
                        {formatNumber(net)} {currStr}
                      </span>
                    </div>
                    {!isZero && (
                      <p className="text-[11px] text-amber-700 mt-2">
                        ⚠️ ยอดรวมของบิลขายและใบลดหนี้ไม่เท่ากับ 0 พอดี แต่คุณยังสามารถกดยืนยันตัดคู่ได้หากเป็นนโยบายปรับยอด
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsMatchModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={matchLoading}
                onClick={() => handleConfirmMatch(false)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-md shadow-purple-200 transition cursor-pointer disabled:opacity-50"
              >
                {matchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                ยืนยันการตัดคู่
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto Match Suggestions Modal */}
      {isAutoMatchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ระบบตรวจหาคู่ LC/LI & EC/EI อัตโนมัติ</h2>
                  <p className="text-xs text-slate-500">
                    ค้นหาคู่บิลขาย (LI, EI) และใบลดหนี้ (LC, EC) ของลูกค้ารายเดียวกันที่มียอดตรงข้ามกันพอดี (Net = 0)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAutoMatchModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              {autoMatchLoading ? (
                <div className="py-16 text-center text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-purple-600" />
                  <p className="text-sm">กำลังสแกนค้นหาคู่ LC/LI และ EC/EI จากฐานข้อมูล...</p>
                </div>
              ) : suggestions.length === 0 ? (
                <div className="py-16 text-center text-slate-400 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-500" />
                  <p className="text-sm font-semibold text-slate-700">ไม่พบคู่ LC/LI หรือ EC/EI ที่ค้างตัดคู่ในระบบ</p>
                  <p className="text-xs text-slate-400 mt-1">บิลทั้งหมดได้รับการจัดการแล้ว หรือยังไม่มีคู่ยอดที่ตรงกันพอดี</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Select All & Action Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-slate-700 select-none">
                        <input
                          type="checkbox"
                          checked={selectedPairIds.size === suggestions.length && suggestions.length > 0}
                          ref={(el) => {
                            if (el) el.indeterminate = selectedPairIds.size > 0 && selectedPairIds.size < suggestions.length;
                          }}
                          onChange={toggleSelectAllPairs}
                          className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                        />
                        <span>เลือกทั้งหมด ({suggestions.length} คู่)</span>
                      </label>
                      <span className="text-xs text-slate-500 border-l border-slate-200 pl-3">
                        เลือกแล้ว <strong className="text-purple-700 font-bold">{selectedPairIds.size}</strong> จาก {suggestions.length} คู่
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={autoMatchLoading || selectedPairIds.size === 0}
                        onClick={handleMatchSelectedSuggestions}
                        className="px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-sm shadow-purple-200 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4" />
                        ⚡ ตัดคู่ที่เลือก ({selectedPairIds.size} คู่)
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {suggestions.map((pair) => {
                      const isSelected = selectedPairIds.has(pair.id);
                      return (
                        <div
                          key={pair.id}
                          className={`p-4 transition flex flex-col md:flex-row md:items-start justify-between gap-3.5 ${
                            isSelected ? 'bg-purple-50/20' : 'bg-slate-50/30 opacity-75'
                          }`}
                        >
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            {/* Checkbox */}
                            <label className="flex items-center cursor-pointer pt-1 shrink-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => togglePairSelect(pair.id)}
                                className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                              />
                            </label>

                            <div className="space-y-2 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">
                                  {pair.company_code}
                                </span>
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  pair.pair_type === 'EC/EI'
                                    ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                    : pair.pair_type === 'NC/NI'
                                      ? 'bg-orange-100 text-orange-800 border border-orange-200'
                                      : 'bg-purple-100 text-purple-800 border border-purple-200'
                                }`}>
                                  {pair.pair_type === 'EC/EI'
                                    ? '⚡ คู่ส่งออก (EC ↔ EI)'
                                    : pair.pair_type === 'NC/NI'
                                      ? '⚡ คู่ลดหนี้ (NC ↔ NI)'
                                      : '⚡ คู่ในประเทศ (LC ↔ LI)'}
                                </span>
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {pair.customer_code} - {pair.customer_name}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {/* Normal Invoice (LI / EI) */}
                                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5 truncate">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        pair.li_invoice.doc_type === 'EI'
                                          ? 'bg-sky-200 text-sky-800'
                                          : 'bg-emerald-200 text-emerald-800'
                                      }`}>
                                        {pair.li_invoice.doc_type || 'LI'}
                                      </span>
                                      <span className="font-mono font-bold text-slate-800 truncate text-xs">
                                        {pair.li_invoice.invoice_no}
                                      </span>
                                    </div>
                                    <span className="font-mono font-bold text-emerald-700 ml-2 whitespace-nowrap text-xs">
                                      +{formatNumber(pair.li_invoice.total)} {pair.currency || 'THB'}
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                                    <span>วันที่: {formatDate(pair.li_invoice.invoice_date)}</span>
                                    <span className="font-mono">{pair.li_invoice.company_code || pair.company_code}</span>
                                  </div>

                                  {/* Dropdown switch if multiple candidate invoices available */}
                                  {pair.candidate_invoices && pair.candidate_invoices.length > 1 && (
                                    <div className="pt-1.5 border-t border-emerald-200/80">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] text-emerald-800 font-bold shrink-0">
                                          🔄 สลับคู่บิล ({pair.candidate_invoices.length}):
                                        </span>
                                        <select
                                          value={pair.li_invoice.id}
                                          onChange={(e) => handleCandidateChange(pair.id, Number(e.target.value))}
                                          className="text-[11px] bg-white border border-emerald-300 rounded-lg px-2 py-0.5 text-slate-800 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 w-full cursor-pointer font-semibold shadow-xs"
                                        >
                                          {pair.candidate_invoices.map((cand: any) => (
                                            <option key={cand.id} value={cand.id}>
                                              {cand.invoice_no} ({formatDate(cand.invoice_date)}) {cand.company_code ? `[${cand.company_code}]` : ''}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Credit Note (LC / EC) */}
                                <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5 truncate">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        pair.lc_invoice.doc_type === 'EC'
                                          ? 'bg-amber-200 text-amber-800'
                                          : pair.lc_invoice.doc_type === 'NC'
                                            ? 'bg-orange-200 text-orange-800'
                                            : 'bg-rose-200 text-rose-800'
                                      }`}>
                                        {pair.lc_invoice.doc_type || 'LC'}
                                      </span>
                                      <span className="font-mono font-bold text-slate-800 truncate text-xs">
                                        {pair.lc_invoice.invoice_no}
                                      </span>
                                    </div>
                                    <span className="font-mono font-bold text-rose-700 ml-2 whitespace-nowrap text-xs">
                                      {formatNumber(pair.lc_invoice.total)} {pair.currency || 'THB'}
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                                    <span>วันที่: {formatDate(pair.lc_invoice.invoice_date)}</span>
                                    <span className="font-mono">{pair.lc_invoice.company_code || pair.company_code}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-3 shrink-0 pt-2 md:pt-0 self-center">
                            <div className="text-right">
                              <span className="text-[10px] text-slate-400 block">ยอดสุทธิ</span>
                              <span className="text-xs font-mono font-bold text-emerald-600">
                                {formatNumber(pair.net_total || 0)} {pair.currency || 'THB'}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={matchingPairId === pair.id}
                              onClick={() => handleMatchSingleSuggestion(pair)}
                              className="px-3 py-1.5 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                            >
                              {matchingPairId === pair.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                              ตัดคู่นี้
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsAutoMatchModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Invoice Modal */}
      {isEditModalOpen && editingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100">
                  <Pencil className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">แก้ไขข้อมูล Invoice QAD</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    รหัสรายการ #{editingInvoice.id} | เลขที่เดิม: <span className="font-mono font-semibold text-slate-700">{editingInvoice.invoice_no}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenHistoryModal(editingInvoice)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
                  title="ดูประวัติการแก้ไขบิลนี้"
                >
                  <History className="w-3.5 h-3.5" />
                  ประวัติแก้ไข
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveEditInvoice} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Warning if Invoice was in a Statement or grouped */}
              {(editingInvoice.billing_group_id?.startsWith("STATEMENT-") || editingInvoice.status === "grouped") && (
                <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-300 text-amber-900 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div className="space-y-1">
                    <div className="font-bold">⚠️ บิลนี้เคยถูกจัดรอบบิล / ส่งใน Statement ไปแล้ว ({editingInvoice.billing_group_id || "grouped"})</div>
                    <p className="text-amber-800 leading-relaxed">
                      หากท่านทำการแก้ไขราคาหรือข้อมูลของบิลนี้ กรุณาแจ้งลูกค้าและ Export Statement ฉบับแก้ไข (Revised) ส่งให้ลูกค้าใหม่อีกครั้งเพื่อป้องกันยอดเงินโอนไม่ตรงกัน
                    </p>
                  </div>
                </div>
              )}

              {/* Row 1: Invoice No & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    เลขที่ Invoice <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.invoice_no}
                    onChange={(e) => setEditForm({ ...editForm, invoice_no: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm bg-white"
                    placeholder="เช่น 26TRMLI00000001"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    วันที่ออก Invoice <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={editForm.invoice_date}
                    onChange={(e) => setEditForm({ ...editForm, invoice_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                  />
                </div>
              </div>

              {/* Row 2: Company & Doc Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    บริษัท (Company Code)
                  </label>
                  <input
                    type="text"
                    list="company-options"
                    value={editForm.company_code}
                    onChange={(e) => setEditForm({ ...editForm, company_code: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white uppercase font-semibold"
                    placeholder="เช่น TRM, TCI, TMC, TRA, AGS, TTC"
                  />
                  <datalist id="company-options">
                    <option value="TRM">TRM (Thai Radiator Manufacturing)</option>
                    <option value="TCI">TCI (Thongchai Industries)</option>
                    <option value="TMC">TMC (Thongchai Mitoyo)</option>
                    <option value="TRA">TRA (TR Asia)</option>
                    <option value="AGS">AGS (AGS Auto Parts)</option>
                    <option value="TTC">TTC (TR Technical Center)</option>
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    ประเภทเอกสาร (Doc Type)
                  </label>
                  <select
                    value={editForm.doc_type}
                    onChange={(e) => setEditForm({ ...editForm, doc_type: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                  >
                    <option value="LI">LI - บิลในประเทศ (Local Invoice)</option>
                    <option value="LC">LC - ใบลดหนี้/คืนสินค้าในประเทศ (Local Credit)</option>
                    <option value="EI">EI - บิลส่งออกต่างประเทศ (Export Invoice)</option>
                    <option value="EC">EC - ใบลดหนี้ส่งออก (Export Credit)</option>
                    <option value="NI">NI - บิลจัดส่ง/อื่นๆ</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Customer Code (with autocomplete from customersList) & Customer Name */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>รหัสลูกค้า (Customer Code)</span>
                    {customersList.length > 0 && (
                      <span className="text-[10px] text-blue-600 font-normal">มีระบบ Auto-fill</span>
                    )}
                  </label>
                  <input
                    type="text"
                    list="customer-code-list"
                    value={editForm.customer_code}
                    onChange={(e) => handleEditCustomerCodeChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white font-mono uppercase font-semibold"
                    placeholder="เช่น CLI04"
                  />
                  <datalist id="customer-code-list">
                    {customersList.map((c) => (
                      <option key={c.id || c.customer_code} value={c.customer_code}>
                        {c.customer_code} - {c.customer_name}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    ชื่อลูกค้า (Customer Name)
                  </label>
                  <input
                    type="text"
                    value={editForm.customer_name}
                    onChange={(e) => setEditForm({ ...editForm, customer_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                    placeholder="เช่น ISUZU MOTORS CO.,(THAILAND) LTD."
                  />
                </div>
              </div>

              {/* Row 4: Credit Terms & Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>เครดิตเทอม (Credit Terms)</span>
                    <span className="text-[10px] text-blue-600 font-normal">มีระบบ Auto-complete QAD</span>
                  </label>
                  <input
                    type="text"
                    list="credit-terms-datalist"
                    value={editForm.credit_terms_code}
                    onChange={(e) => setEditForm({ ...editForm, credit_terms_code: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white font-mono uppercase font-semibold"
                    placeholder="เช่น 60EOM, 30INV, CASH"
                  />
                  <datalist id="credit-terms-datalist">
                    <option value="15EOM">15EOM - 15 days after end of month</option>
                    <option value="25EOM">25EOM - 25 days after end of month</option>
                    <option value="30EOM">30EOM - 30 days after end of month</option>
                    <option value="30INV">30INV - 30 days after invoice date</option>
                    <option value="30T/T">30T/T - 30 Date from Invoice (After Inv Date)</option>
                    <option value="30E">30E - 30d after monthend of delivery(inv) date</option>
                    <option value="30TT">30TT - T/T Remittance</option>
                    <option value="45EOM">45EOM - 45 days after end of month</option>
                    <option value="45INV">45INV - 45 days after invoice date</option>
                    <option value="60EOM">60EOM - 60 days after end of month</option>
                    <option value="60INV">60INV - 60 days after invoice date</option>
                    <option value="60E">60E - 60d after monthend of delivery(inv) date</option>
                    <option value="60TT">60TT - T/T at 60 Days</option>
                    <option value="90EOM">90EOM - 90 days after end of month</option>
                    <option value="90INV">90INV - 90 days Invoice date</option>
                    <option value="90E">90E - 90d after monthend of delivery(inv) date</option>
                    <option value="90TT">90TT - T/T at 90 Days</option>
                    <option value="90LC">90LC - L/C at 90 Days after Sight</option>
                    <option value="15LC">15LC - L/C at Sight</option>
                    <option value="90TR">90TR - T/R 90 Days at Sight</option>
                    <option value="180TR">180TR - T/R 180 Days at Sight</option>
                    <option value="180EOM">180EOM - 180 days after end of month</option>
                    <option value="CASH">CASH - Immediate due</option>
                    <option value="TTADV">TTADV - T/T in Advance</option>
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    สกุลเงิน (Currency)
                  </label>
                  <input
                    type="text"
                    value={editForm.currency}
                    onChange={(e) => setEditForm({ ...editForm, currency: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white uppercase font-mono font-semibold"
                    placeholder="THB, USD, JPY"
                  />
                </div>
              </div>

              {/* Pricing & VAT Box */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/30 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-blue-600" />
                    จำนวนเงินและภาษีมูลค่าเพิ่ม
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoCalculateVat}
                      onChange={(e) => setAutoCalculateVat(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <span className="text-xs text-slate-600 font-medium">คำนวณ VAT 7% อัตโนมัติ</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      มูลค่าก่อน VAT (Base Amount)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editForm.amount}
                      onChange={(e) => handleEditAmountChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm bg-white font-semibold text-slate-800"
                      placeholder="0.00"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ภาษีมูลค่าเพิ่ม (VAT 7%)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editForm.vat}
                      onChange={(e) => handleEditVatChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm bg-white text-slate-700"
                      placeholder="0.00"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                      ยอดสุทธิรวม VAT (Total)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editForm.total}
                      onChange={(e) => setEditForm({ ...editForm, total: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm bg-blue-50/50 font-bold text-blue-700"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* VAT Mismatch Warning Check */}
                {(() => {
                  const amt = parseFloat(editForm.amount) || 0;
                  const v = parseFloat(editForm.vat) || 0;
                  const expVat = Math.round(amt * 0.07 * 100) / 100;
                  const isMismatched = !autoCalculateVat && amt !== 0 && Math.abs(v - expVat) > 1.0;
                  if (isMismatched) {
                    return (
                      <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-[11px] flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          ข้อสังเกต: ยอด VAT ที่ระบุ (฿{formatNumber(v)}) แตกต่างจาก 7% ตามคำนวณ (฿{formatNumber(expVat)}) กรุณาตรวจสอบเอกสารจริง
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}

                <p className="text-[11px] text-slate-500">
                  💡 หากเป็นใบลดหนี้ (LC / EC) มูลค่าสามารถใส่เป็นยอดติดลบ หรือยอดปกติได้ตามมาตรฐานของระบบ
                </p>
              </div>

              {/* Edit Note Input for Audit Log */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  บันทึกช่วยจำ / เหตุผลในการแก้ไข (Audit Log Note) <span className="text-slate-400 font-normal">(ทางเลือก)</span>
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                  placeholder="เช่น ปรับราคาตามใบกำกับภาษีจริง, แก้ไขรหัสลูกค้าให้ตรงกับ Master Data"
                />
              </div>

              {/* Notice */}
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  การแก้ไขข้อมูลที่นี่จะอัปเดตข้อมูล Invoice ในระบบทันที พร้อมบันทึกประวัติการแก้ไขลง Audit Log เพื่อใช้ตรวจสอบย้อนหลัง
                </span>
              </div>

              {/* Hidden submit button to allow Enter to submit */}
              <button type="submit" className="hidden" />
            </form>

            {/* Modal Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between sticky bottom-0">
              <button
                type="button"
                onClick={() => handleOpenHistoryModal(editingInvoice)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-purple-700 hover:bg-purple-50 transition cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                ประวัติการแก้ไข (#{editingInvoice.id})
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={editSaving}
                  onClick={handleSaveEditInvoice}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  {editSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      บันทึกการแก้ไข
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Audit History Modal */}
      {isHistoryModalOpen && historyInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-purple-50 text-purple-600 rounded-2xl border border-purple-100">
                  <History className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">ประวัติการแก้ไข Invoice</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    เลขที่ Invoice: <span className="font-mono font-semibold text-slate-700">{historyInvoice.invoice_no}</span> | รหัสรายการ: #{historyInvoice.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {historyLoading ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin text-purple-600 mb-2" />
                  <p className="text-xs">กำลังโหลดประวัติการแก้ไข...</p>
                </div>
              ) : historyLogs.length === 0 ? (
                <div className="py-16 text-center text-slate-400 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                  <Clock className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-700">ยังไม่มีประวัติการแก้ไข</p>
                  <p className="text-xs text-slate-400 mt-1">Invoice นี้เป็นข้อมูลเดิมที่นำเข้าจาก QAD และยังไม่เคยถูกปรับปรุงข้อมูลด้วยตนเอง</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-slate-500 mb-2">
                    พบบันทึกการแก้ไขทั้งหมด <span className="font-bold text-purple-700">{historyLogs.length}</span> ครั้ง
                  </div>

                  <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-purple-100">
                    {historyLogs.map((log: any, idx: number) => {
                      let changes: Record<string, { old: any; new: any }> = {};
                      try {
                        changes = log.changed_fields ? JSON.parse(log.changed_fields) : {};
                      } catch (e) {}

                      const fieldNameMap: Record<string, string> = {
                        invoice_no: "เลขที่ Invoice",
                        invoice_date: "วันที่ Invoice",
                        company_code: "บริษัท",
                        doc_type: "ประเภทเอกสาร",
                        customer_code: "รหัสลูกค้า",
                        customer_name: "ชื่อลูกค้า",
                        amount: "มูลค่าก่อน VAT",
                        vat: "ภาษี VAT 7%",
                        total: "ยอดสุทธิรวม VAT",
                        credit_terms_code: "เครดิตเทอม",
                        currency: "สกุลเงิน",
                      };

                      return (
                        <div key={log.id || idx} className="relative group">
                          {/* Timeline dot */}
                          <div className="absolute -left-6 top-1.5 w-3 h-3 rounded-full bg-purple-600 ring-4 ring-purple-100" />

                          <div className="p-4 rounded-2xl border border-slate-200/90 bg-white hover:border-purple-200 transition shadow-xs space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                              <span className="text-xs font-bold text-slate-800">
                                {new Date(log.createdAt).toLocaleString("th-TH", {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 truncate max-w-[200px]" title={log.changed_by}>
                                👤 {log.changed_by || "SYSTEM"}
                              </span>
                            </div>

                            {log.notes && (
                              <p className="text-xs text-slate-600 italic bg-slate-50 p-2 rounded-xl">
                                💬 "{log.notes}"
                              </p>
                            )}

                            {Object.keys(changes).length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {Object.entries(changes).map(([field, diff]) => (
                                  <div key={field} className="text-xs flex flex-wrap items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-50/70 border border-slate-100">
                                    <span className="font-semibold text-slate-700">
                                      {fieldNameMap[field] || field}:
                                    </span>
                                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                      <span className="text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded line-through">
                                        {diff.old ?? "ว่าง"}
                                      </span>
                                      <span className="text-slate-400">➔</span>
                                      <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold">
                                        {diff.new ?? "ว่าง"}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Billing Notes Modal (Multiple Companies / Customers) */}
      {isBatchBillingModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-blue-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-100 text-blue-700 rounded-xl">
                  <ClipboardList className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    {batchBillingResults
                      ? `สร้างใบวางบิลสำเร็จ ${batchBillingResults.length} ใบ`
                      : "ออกใบวางบิลพร้อมกันหลายใบ (แยกตามบริษัท / ลูกค้า)"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {batchBillingResults
                      ? "ระบบได้สร้างใบวางบิลแยกตามบริษัทและรหัสลูกค้าให้เรียบร้อยแล้ว"
                      : `พบรายการที่เลือกทั้งหมด ${selectedIds.length} ใบ — ระบบจะแยกออกใบวางบิลให้ตามบริษัทและลูกค้าอัตโนมัติ`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchBillingModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {!batchBillingResults ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">ตั้งค่ารูปแบบทุกรายการพร้อมกัน</label>
                      <select
                        value={batchBillingType}
                        onChange={(e) => {
                          const nextVal = e.target.value as "itemized" | "summary";
                          setBatchBillingType(nextVal);
                          const groupsList = batchPreviewGroups.length > 0 ? batchPreviewGroups : batchBillingGroups;
                          const updated: Record<string, "itemized" | "summary"> = {};
                          for (const g of groupsList) {
                            updated[g.key] = nextVal;
                          }
                          setBatchGroupTypes(updated);
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="itemized">แยกรายการ (Itemized)</option>
                        <option value="summary">รวมยอด (Summary)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">วันที่วางบิล</label>
                      <input
                        type="date"
                        value={batchBillingDate}
                        onChange={(e) => setBatchBillingDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>

                  {batchPreviewLoading ? (
                    <div className="py-10 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                      <span>กำลังรวมกลุ่ม Invoice ทั้งหมด ({selectedIds.length.toLocaleString()} ใบ)...</span>
                    </div>
                  ) : (batchPreviewGroups.length > 0 ? batchPreviewGroups : batchBillingGroups).length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                        <span>รายการใบวางบิลที่จะสร้าง ({(batchPreviewGroups.length > 0 ? batchPreviewGroups : batchBillingGroups).length} ใบ)</span>
                        <span className="text-slate-500 font-normal">
                          รวม {(batchPreviewGroups.length > 0 ? batchPreviewGroups : batchBillingGroups).reduce((s, g) => s + Number(g.count || 0), 0).toLocaleString()} รายการ Invoice
                        </span>
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">บริษัท</th>
                            <th className="py-2.5 px-3">ลูกค้า</th>
                            <th className="py-2.5 px-3">รูปแบบใบวางบิล</th>
                            <th className="py-2.5 px-3 text-center">จำนวนบิล</th>
                            <th className="py-2.5 px-3 text-right">ยอดรวม (฿)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(batchPreviewGroups.length > 0 ? batchPreviewGroups : batchBillingGroups).map((g) => {
                            const rowType = batchGroupTypes[g.key] || g.default_type || getCustomerDefaultBillingType(g.customer_code);
                            return (
                              <tr key={g.key} className="hover:bg-slate-50">
                                <td className="py-2.5 px-3">
                                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded">
                                    {g.company_code}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-mono font-semibold text-slate-800">{g.customer_code}</span>
                                  <span className="text-slate-500 ml-1.5">{g.customer_name}</span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <select
                                    value={rowType}
                                    onChange={(e) =>
                                      setBatchGroupTypes((prev) => ({
                                        ...prev,
                                        [g.key]: e.target.value as "itemized" | "summary",
                                      }))
                                    }
                                    className={`px-2 py-1 text-xs font-semibold border rounded-lg cursor-pointer ${
                                      rowType === "summary"
                                        ? "bg-blue-50 text-blue-800 border-blue-200"
                                        : "bg-teal-50 text-teal-800 border-teal-200"
                                    }`}
                                  >
                                    <option value="itemized">แยกรายการ (Itemized)</option>
                                    <option value="summary">รวมยอด (Summary)</option>
                                  </select>
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                                  {g.count} ใบ
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                                  {formatNumber(g.total)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="border border-emerald-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-emerald-50 text-emerald-900 font-semibold border-b border-emerald-200">
                      <tr>
                        <th className="py-2.5 px-3">เลขที่ใบวางบิล</th>
                        <th className="py-2.5 px-3">บริษัท / ลูกค้า</th>
                        <th className="py-2.5 px-3 text-right">ยอดรวม (฿)</th>
                        <th className="py-2.5 px-3 text-center">พิมพ์ PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchBillingResults.map((bn) => (
                        <tr key={bn.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-blue-700">{bn.billing_no}</div>
                            <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              bn.type === "summary"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-teal-50 text-teal-700"
                            }`}>
                              {bn.type === "summary" ? "รวมยอด" : "แยกรายการ"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 font-bold rounded mr-1.5">
                              {bn.company_code}
                            </span>
                            <span className="text-slate-700">{bn.customer_code} - {bn.customer_name}</span>
                            <span className="text-slate-400 ml-1">({bn.invoice_count} ใบ)</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                            {formatNumber(bn.total)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <a
                              href={`/billing-notes/${bn.id}/print`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-semibold"
                            >
                              เปิด PDF
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              {!batchBillingResults ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsBatchBillingModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-medium cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={batchBillingLoading}
                    onClick={handleCreateBatchBillingNotes}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {batchBillingLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>ยืนยันสร้างใบวางบิลพร้อมกัน</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => router.push("/billing-notes")}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                  >
                    ไปหน้าใบวางบิลทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBatchBillingModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-medium cursor-pointer"
                  >
                    ปิด
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Select All Options Modal (First Page / Page Range / All Pages) */}
      {isSelectRangeModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <div>
                <h3 className="text-base font-bold text-slate-800">เลือกขอบเขตการเลือกทั้งหมด</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  มีทั้งหมด {totalCount.toLocaleString()} รายการ ({totalPages} หน้า, หน้าละ {limit} รายการ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSelectRangeModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Option 1: Current page / First page */}
              <button
                type="button"
                disabled={selectingAllLoading}
                onClick={() => {
                  if (page === 1) {
                    const pageIds = invoices.map((i) => i.id);
                    setSelectedIds(Array.from(new Set([...selectedIds, ...pageIds])));
                    setIsSelectRangeModalOpen(false);
                  } else {
                    handleSelectPageRange(1, 1);
                  }
                }}
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 text-left transition flex items-center justify-between cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="text-sm font-bold text-slate-800">เลือกทั้งหมดเฉพาะหน้าแรก (หน้า 1)</div>
                  <div className="text-xs text-slate-500">เลือก {Math.min(limit, totalCount)} รายการในหน้า 1</div>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </button>

              {page > 1 && (
                <button
                  type="button"
                  disabled={selectingAllLoading}
                  onClick={() => {
                    const pageIds = invoices.map((i) => i.id);
                    setSelectedIds(Array.from(new Set([...selectedIds, ...pageIds])));
                    setIsSelectRangeModalOpen(false);
                  }}
                  className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 text-left transition flex items-center justify-between cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-800">เลือกเฉพาะหน้านี้ (หน้า {page})</div>
                    <div className="text-xs text-slate-500">เลือก {invoices.length} รายการที่แสดงอยู่</div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                </button>
              )}

              {/* Option 2: Page Range */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                <div className="text-sm font-bold text-slate-800">เลือกทั้งหมดตั้งแต่หน้า ... ถึงหน้า ...</div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">หน้า</span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={selectPageFrom}
                    onChange={(e) => setSelectPageFrom(Math.max(1, Math.min(totalPages, Number(e.target.value) || 1)))}
                    className="w-20 px-2.5 py-1.5 text-sm font-mono font-bold border border-slate-300 rounded-lg bg-white text-center"
                  />
                  <span className="text-xs text-slate-600">ถึงหน้า</span>
                  <input
                    type="number"
                    min={selectPageFrom}
                    max={totalPages}
                    value={selectPageTo}
                    onChange={(e) => setSelectPageTo(Math.max(selectPageFrom, Math.min(totalPages, Number(e.target.value) || selectPageFrom)))}
                    className="w-20 px-2.5 py-1.5 text-sm font-mono font-bold border border-slate-300 rounded-lg bg-white text-center"
                  />
                  <button
                    type="button"
                    disabled={selectingAllLoading}
                    onClick={() => handleSelectPageRange(selectPageFrom, Math.max(selectPageFrom, selectPageTo))}
                    className="ml-auto px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    เลือกช่วงนี้
                  </button>
                </div>
                <div className="text-[11px] text-slate-500">
                  สูงสุดประมาณ {Math.min(totalCount, (Math.max(selectPageFrom, selectPageTo) - selectPageFrom + 1) * limit).toLocaleString()} รายการ
                </div>
              </div>

              {/* Option 3: All Pages */}
              <button
                type="button"
                disabled={selectingAllLoading}
                onClick={() => handleSelectPageRange()}
                className="w-full p-3 rounded-xl border border-emerald-300 bg-emerald-600 hover:bg-emerald-700 text-white text-left transition flex items-center justify-between cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <div>
                  <div className="text-sm font-bold">เลือกทุกหน้าทั้งหมด ({totalPages} หน้า)</div>
                  <div className="text-xs text-emerald-100">เลือกครบทั้ง {totalCount.toLocaleString()} รายการตามตัวกรองปัจจุบัน</div>
                </div>
                {selectingAllLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Statement Modal (Multiple Customers / Months - Mark Sent Batch) */}
      {isBatchStmtModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-teal-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-teal-100 text-teal-700 rounded-xl">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    {batchStmtResults
                      ? `ส่ง Statement สำเร็จ ${batchStmtResults.length} ชุด`
                      : "ส่ง Statement Invoice พร้อมกันหลายชุด (แยกตามลูกค้า / เดือน)"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {batchStmtResults
                      ? "อัปเดตสถานะเป็นส่ง Statement รอยืนยันเรียบร้อยแล้ว สามารถดูตัวอย่างหรือโหลด Excel รายชุดได้จากหน้า Statements"
                      : `พบรายการที่เลือกทั้งหมด ${selectedIds.length.toLocaleString()} ใบ — ระบบจะจัดกลุ่มเป็นชุด Statement แยกตามลูกค้าและเดือนให้อัตโนมัติ`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchStmtModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {!batchStmtResults ? (
                batchStmtPreviewLoading ? (
                  <div className="py-10 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                    <span>กำลังจัดกลุ่ม Statement ทั้งหมด ({selectedIds.length.toLocaleString()} ใบ)...</span>
                  </div>
                ) : batchStmtGroups.length > 0 ? (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>ชุด Statement ที่จะส่งทั้งหมด ({batchStmtGroups.length} ชุด)</span>
                      <span className="text-slate-500 font-normal">
                        รวม {batchStmtGroups.reduce((s, g) => s + Number(g.count || 0), 0).toLocaleString()} รายการ Invoice
                      </span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">รอบเดือน</th>
                          <th className="py-2.5 px-3">ลูกค้า</th>
                          <th className="py-2.5 px-3">บริษัท</th>
                          <th className="py-2.5 px-3 text-center">จำนวนบิล</th>
                          <th className="py-2.5 px-3 text-right">ยอดรวม (฿)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {batchStmtGroups.map((g) => (
                          <tr key={g.key} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-teal-800">{g.month}</td>
                            <td className="py-2.5 px-3">
                              <span className="font-mono font-semibold text-slate-800">{g.customer_code}</span>
                              <span className="text-slate-500 ml-1.5">{g.customer_name}</span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {(g.companies || []).map((c: string) => (
                                  <span key={c} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 font-bold rounded text-[11px]">
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{g.count} ใบ</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                              {formatNumber(g.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-8 text-center text-slate-400 text-sm">ไม่พบรายการที่สามารถส่ง Statement ได้</div>
                )
              ) : (
                <div className="border border-teal-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-teal-50 text-teal-900 font-semibold border-b border-teal-200">
                      <tr>
                        <th className="py-2.5 px-3">รอบเดือน / รหัสชุด</th>
                        <th className="py-2.5 px-3">ลูกค้า / บริษัท</th>
                        <th className="py-2.5 px-3 text-right">ยอดรวม (฿)</th>
                        <th className="py-2.5 px-3 text-center">ดู / โหลด Excel</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchStmtResults.map((st) => (
                        <tr key={st.billing_group_id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-teal-700">{st.month}</div>
                            <div className="text-[10px] font-mono text-slate-400">{st.billing_group_id}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-700 font-semibold">
                              {st.customer_code} - {st.customer_name} ({st.invoice_count} ใบ)
                            </div>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {(st.companies || []).map((c: string) => (
                                <span key={c} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 font-bold rounded text-[10px]">
                                  {c}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                            {formatNumber(st.total)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <a
                              href={`/statements?customer=${encodeURIComponent(st.customer_code)}&month=${encodeURIComponent(st.month)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[11px] font-semibold"
                            >
                              เปิด Statements
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              {!batchStmtResults ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsBatchStmtModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-medium cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={batchStmtLoading || batchStmtPreviewLoading || batchStmtGroups.length === 0}
                    onClick={handleCreateBatchStatements}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {batchStmtLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>ยืนยันส่ง Statement พร้อมกัน ({batchStmtGroups.length} ชุด)</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => router.push("/statements")}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold cursor-pointer"
                  >
                    ไปหน้า Statements ทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBatchStmtModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-medium cursor-pointer"
                  >
                    ปิด
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
