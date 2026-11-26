"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import axios from "axios";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import {
  Loader2,
  Receipt,
  Trash2,
  Search,
  Edit,
  Plus,
  X,
  FileText,
  FileSpreadsheet,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Mail,
  CheckCircle2,
  Clock,
  ArrowRight,
  ChevronRight,
  Check,
  AlertCircle,
  Filter,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface ReceiptData {
  id: number;
  company_name: string;
  company_code: string;
  customer_code: string;
  customer_name: string;
  invoice_no: string;
  date: string;
  receipt_date?: string;
  total: number;
  receipt_no: string;
  po_no: string;
  createdAt: string;
  invoice_count?: number; // from the API grouped response
  is_closed?: boolean;
  created_by?: string | null;
  prepared_by?: string | null;
  billing_note_id?: number;
  billing_no?: string;
  billing_type?: string;
  statement_group_id?: string;
  statement_month?: string;
  statement_customer_code?: string;
}

interface InvoiceItem {
  invoice_no: string;
  date: string;
  total: string;
  po_no: string;
}

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);

  // Status Filter: 'all' | 'pending' (รอการเงินตรวจสอบ) | 'acknowledged' (การเงินรับทราบ) | 'closed' (ส่งลูกค้าแล้ว)
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'acknowledged' | 'closed'>('all');

  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReceiptNo, setEditingReceiptNo] = useState<string | null>(null);
  const [lastEditedReceiptNo, setLastEditedReceiptNo] = useState<string | null>(null);
  
  const [companies, setCompanies] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  
  const [formCompanyCode, setFormCompanyCode] = useState("");
  const [formCompanyName, setFormCompanyName] = useState("");
  const [formCustomerCode, setFormCustomerCode] = useState("");
  const [formCustomerName, setFormCustomerName] = useState("");
  const [customerSearchText, setCustomerSearchText] = useState("");
  const [formItems, setFormItems] = useState<InvoiceItem[]>([]);
  
  const [paymentMethod, setPaymentMethod] = useState(""); // cash, cheque, transfer
  const [bankName, setBankName] = useState("");
  const [branch, setBranch] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [receiptDate, setReceiptDate] = useState(""); // วันที่ออกบิล
  const [expectedDate, setExpectedDate] = useState(""); // วันที่คาดว่าจะได้รับเงิน

  const [saving, setSaving] = useState(false);

  // Statement of Month Preview Modal (per company)
  const [stmtPreviewReceipt, setStmtPreviewReceipt] = useState<ReceiptData | null>(null);
  const [stmtPreviewData, setStmtPreviewData] = useState<any>(null);
  const [stmtPreviewLoading, setStmtPreviewLoading] = useState(false);
  const [stmtSelectedSheetTab, setStmtSelectedSheetTab] = useState(0);

  const handleOpenStatementPreview = async (r: ReceiptData) => {
    let month = r.statement_month || "";
    if (!month && r.statement_group_id) {
      const m = String(r.statement_group_id).match(/(\d{4})(\d{2})$/);
      if (m) month = `${m[1]}-${m[2]}`;
    }
    const custCode = r.statement_customer_code || r.customer_code;
    if (!custCode || !month) {
      alert("ไม่พบข้อมูลรอบเดือน Statement สำหรับใบเสร็จนี้");
      return;
    }

    setStmtPreviewReceipt(r);
    setStmtPreviewData(null);
    setStmtPreviewLoading(true);
    setStmtSelectedSheetTab(0);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await axios.get(`${API_URL}/api/ar-invoices/statement-data`, {
        params: {
          customer_code: custCode,
          customer: custCode,
          month,
          company_code: r.company_code,
          company: r.company_code,
        },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.data?.success) {
        setStmtPreviewData(res.data);
      } else {
        alert(res.data?.message || "ไม่สามารถโหลดตัวอย่าง Statement of Month ได้");
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการโหลดตัวอย่าง Statement of Month: " + (err.response?.data?.message || err.message));
    } finally {
      setStmtPreviewLoading(false);
    }
  };

  useEffect(() => {
    fetchReceipts();
    fetchMetadata();

    // Check query params if any
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const sTerm = urlParams.get("searchTerm") || urlParams.get("billing_no");
      if (sTerm) {
        setSearchTerm(sTerm);
      }
      if (urlParams.get("status") === "pending") {
        setStatusFilter("pending");
      }
    }

    // Re-fetch when user switches back to this tab (e.g. after printing in a new tab)
    const handleFocus = () => {
      fetchReceipts();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  const fetchReceipts = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/receipts`);
      setReceipts(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch receipts:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMetadata = async () => {
    try {
      const [compRes, custRes, bankRes] = await Promise.all([
        axios.get(`${API_URL}/api/companies`),
        axios.get(`${API_URL}/api/customers`),
        axios.get(`${API_URL}/api/banks`)
      ]);
      setCompanies(compRes.data.data || []);
      setCustomers(custRes.data.data || []);
      setBanks(bankRes.data.data || []);
    } catch (error) {
      console.error("Failed to fetch metadata:", error);
    }
  };

  const calculateFrontendReceiptDate = (baseDateStr: string, c: any) => {
    if (!c) return baseDateStr;
    const rule = c.receipt_date_rule || 'billing_date';
    if (rule === 'billing_date') {
      return baseDateStr;
    }
    if (rule === 'today') {
      return new Date().toISOString().split('T')[0];
    }

    const base = new Date(baseDateStr || new Date().toISOString().split('T')[0]);
    if (isNaN(base.getTime())) return baseDateStr;

    const lastDayOfMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    let targetDay = lastDayOfMonth;
    if (rule === 'fixed_day') {
      const fixed = c.receipt_fixed_day || 30;
      targetDay = Math.min(fixed, lastDayOfMonth);
    } else if (rule === 'end_of_month') {
      targetDay = lastDayOfMonth;
    }

    base.setDate(targetDay);

    const dayOfWeek = base.getDay();
    const weekendRule = c.receipt_weekend_rule || 'shift_friday';
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      if (weekendRule === 'shift_friday') {
        // ถอยหลังให้เป็นวันศุกร์ ไม่ให้ข้ามเดือน
        base.setDate(base.getDate() - (dayOfWeek === 6 ? 1 : 2));
      } else if (weekendRule === 'shift_monday') {
        base.setDate(base.getDate() + (dayOfWeek === 6 ? 2 : 1));
      }
    }

    const yyyy = base.getFullYear();
    const mm = String(base.getMonth() + 1).padStart(2, '0');
    const dd = String(base.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const calculateFrontendExpectedDate = (baseDateStr: string, c: any, companyCode?: string) => {
    if (!c) return "";
    const base = new Date(baseDateStr);
    if (isNaN(base.getTime())) return "";

    let dueDay = c.payment_due_day;
    let offset = c.payment_month_offset !== null && c.payment_month_offset !== undefined ? c.payment_month_offset : 1;
    const weekendRule = c.payment_weekend_rule || 'shift_friday';

    // ตรวจสอบเงื่อนไข 2 งวด (bi_monthly เช่น TMC)
    // หากลูกค้าระบุ bi_monthly_company_code (เช่น 'TMC') เงื่อนไข 2 งวดจะมีผลเฉพาะเมื่อออกบิลในนามบริษัทนั้น
    const isBiMonthlyAllowed = c.payment_terms_mode === 'bi_monthly' &&
      (!c.bi_monthly_company_code || 
       (companyCode && c.bi_monthly_company_code.trim().toUpperCase() === companyCode.trim().toUpperCase()));

    if (isBiMonthlyAllowed) {
      const cutoff = c.cutoff_day_1 || 15;
      const baseDay = base.getDate();
      if (baseDay <= cutoff) {
        dueDay = c.payment_due_day || 15;
        offset = c.payment_month_offset !== null && c.payment_month_offset !== undefined ? c.payment_month_offset : 0;
      } else {
        dueDay = c.payment_due_day_2 || 30;
        offset = c.payment_month_offset_2 !== null && c.payment_month_offset_2 !== undefined ? c.payment_month_offset_2 : 0;
      }
    } else if (c.payment_terms_mode === 'bi_monthly') {
      // กรณีลูกค้าเป็น bi_monthly แต่บริษัทอื่นในเครือขาย -> คิดเป็นจ่ายก้อนเดียว (ครบกำหนดสิ้นเดือน/งวดหลัง)
      dueDay = c.payment_due_day_2 || 30;
      offset = c.payment_month_offset_2 !== null && c.payment_month_offset_2 !== undefined ? c.payment_month_offset_2 : (c.payment_month_offset !== null && c.payment_month_offset !== undefined ? c.payment_month_offset : 1);
    }

    if (!dueDay) return "";

    base.setDate(1);
    base.setMonth(base.getMonth() + offset);

    const lastDayOfMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const targetDay = Math.min(dueDay, lastDayOfMonth);
    base.setDate(targetDay);

    const dayOfWeek = base.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      if (weekendRule === 'shift_friday') {
        base.setDate(base.getDate() - (dayOfWeek === 6 ? 1 : 2));
      } else if (weekendRule === 'shift_monday') {
        base.setDate(base.getDate() + (dayOfWeek === 6 ? 2 : 1));
      } else if (weekendRule === 'next_month') {
        base.setMonth(base.getMonth() + 1);
        const nextLastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
        base.setDate(Math.min(dueDay, nextLastDay));
      }
    }
    
    const yyyy = base.getFullYear();
    const mm = String(base.getMonth() + 1).padStart(2, '0');
    const dd = String(base.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  useEffect(() => {
    if (isModalOpen && !editingReceiptNo && formCustomerCode) {
      const c = customers.find(x => x.customer_code === formCustomerCode);
      if (c) {
        const baseInvoiceDate = formItems.length > 0 && formItems[0].date ? formItems[0].date : new Date().toISOString().split('T')[0];
        
        // คำนวณวันที่ออกใบเสร็จอัตโนมัติตาม Master ลูกค้า
        let effectiveReceiptDate = receiptDate;
        if (c.receipt_date_rule && c.receipt_date_rule !== 'billing_date') {
          const autoReceiptDate = calculateFrontendReceiptDate(baseInvoiceDate, c);
          if (autoReceiptDate) {
            setReceiptDate(autoReceiptDate);
            effectiveReceiptDate = autoReceiptDate;
          }
        }

        const dateForExpected = effectiveReceiptDate || baseInvoiceDate;
        if (dateForExpected) {
          const autoExpectedDate = calculateFrontendExpectedDate(dateForExpected, c, formCompanyCode);
          setExpectedDate(autoExpectedDate);
        }
      }
    }
  }, [formCustomerCode, formCompanyCode, formItems, isModalOpen, editingReceiptNo, customers]);

  useEffect(() => {
    if (isModalOpen && !editingReceiptNo && formCustomerCode && receiptDate) {
      const c = customers.find(x => x.customer_code === formCustomerCode);
      if (c) {
        const autoExpectedDate = calculateFrontendExpectedDate(receiptDate, c, formCompanyCode);
        setExpectedDate(autoExpectedDate);
      }
    }
  }, [receiptDate, formCompanyCode]);

  const handleDelete = async (id: number) => {
    const reason = window.prompt("กรุณาระบุเหตุผลในการยกเลิก/ลบใบเสร็จนี้ (Void Reason):");
    if (reason === null) return; // กดยกเลิก
    if (!reason.trim()) {
      alert("จำเป็นต้องระบุเหตุผลในการยกเลิก/ลบใบเสร็จ");
      return;
    }

    setDeleting(id);
    try {
      await axios.delete(`${API_URL}/api/receipts/${id}?reason=${encodeURIComponent(reason.trim())}`);
      fetchReceipts();
    } catch (error) {
      console.error("Failed to delete receipt:", error);
      alert("เกิดข้อผิดพลาดในการลบใบเสร็จ");
    } finally {
      setDeleting(null);
    }
  };

  const openAddModal = () => {
    setEditingReceiptNo(null);
    setFormCompanyCode("");
    setFormCompanyName("");
    setFormCustomerCode("");
    setFormCustomerName("");
    setCustomerSearchText("");
    setFormItems([{ invoice_no: "", date: new Date().toISOString().split('T')[0], total: "", po_no: "" }]);
    setPaymentMethod("");
    setBankName("");
    setBranch("");
    setBankAccountNo("");
    setChequeNo("");
    setChequeDate("");
    setReceiptDate(new Date().toISOString().split('T')[0]);
    setExpectedDate("");
    setIsModalOpen(true);
  };

  const openEditModal = async (receipt_no: string, company_code?: string) => {
    try {
      const qs = company_code ? `?company_code=${encodeURIComponent(company_code)}` : "";
      const res = await axios.get(`${API_URL}/api/receipts/${receipt_no}${qs}`);
      const itemsData = res.data.data;
      if (itemsData.length > 0) {
        setEditingReceiptNo(receipt_no);
        setLastEditedReceiptNo(receipt_no);
        setFormCompanyCode(itemsData[0].company_code);
        setFormCompanyName(itemsData[0].company_name);
        setFormCustomerCode(itemsData[0].customer_code);
        setFormCustomerName(itemsData[0].customer_name);
        setCustomerSearchText(`${itemsData[0].customer_code} | ${itemsData[0].customer_name}`);
        
        const loadedMethod = itemsData[0].payment_method || "";
        setPaymentMethod(loadedMethod);
        if (loadedMethod === 'cash') {
          setBankName("");
          setBranch("");
          setBankAccountNo("");
          setChequeNo("");
          setChequeDate("");
        } else {
          setBankName(itemsData[0].bank_name || "");
          setBranch(itemsData[0].branch || "");
          setBankAccountNo(itemsData[0].bank_account_no || (loadedMethod === 'transfer' ? itemsData[0].cheque_no : "") || "");
          setChequeNo(loadedMethod === 'cheque' ? (itemsData[0].cheque_no || "") : "");
          setChequeDate(itemsData[0].cheque_date ? itemsData[0].cheque_date.split('T')[0] : "");
        }
        setReceiptDate(itemsData[0].receipt_date ? itemsData[0].receipt_date.split('T')[0] : (itemsData[0].createdAt ? itemsData[0].createdAt.split('T')[0] : ""));
        setExpectedDate(itemsData[0].expected_date ? itemsData[0].expected_date.split('T')[0] : "");
        
        const loadedItems = itemsData.map((it: any) => ({
          invoice_no: it.invoice_no,
          date: it.date.split('T')[0],
          total: it.total.toString(),
          po_no: it.po_no || ""
        }));
        setFormItems(loadedItems);
        setIsModalOpen(true);
      }
    } catch (error) {
      console.error("Failed to fetch receipt details:", error);
      alert("ไม่สามารถดึงข้อมูลใบเสร็จได้");
    }
  };

  const handleCompanyChange = (code: string) => {
    setFormCompanyCode(code);
    const c = companies.find(x => x.company_code === code);
    if (c) setFormCompanyName(c.company_name);

    if (formCustomerCode) {
      const cust = customers.find(x => x.customer_code === formCustomerCode);
      if (cust) {
        const baseDate = receiptDate || (formItems[0]?.date) || new Date().toISOString().split('T')[0];
        const newExpected = calculateFrontendExpectedDate(baseDate, cust, code);
        setExpectedDate(newExpected);
      }
    }
  };

  const handleCustomerChange = (val: string) => {
    setCustomerSearchText(val);
    
    // If they selected from datalist "CODE | NAME"
    if (val.includes(' | ')) {
      const [code, ...nameParts] = val.split(' | ');
      setFormCustomerCode(code.trim());
      setFormCustomerName(nameParts.join(' | ').trim());
    } else {
      // Free text or just typing code
      setFormCustomerCode(val);
      const c = customers.find(x => x.customer_code === val);
      if (c) {
        setFormCustomerName(c.customer_name);
      } else {
        // If not found, just use the typed text as name too (or leave it blank)
        setFormCustomerName(val);
      }
    }
  };

  const selectedCompanyObj = companies.find(x => x.company_code === formCompanyCode);
  const companyBankAccounts: Array<{
    id?: number;
    bank_name: string;
    branch?: string | null;
    bank_account_no: string;
    is_default?: boolean;
  }> = selectedCompanyObj?.bank_accounts || [];

  const handleSelectCompanyBankAccount = (acc: { bank_name: string; branch?: string | null; bank_account_no: string }) => {
    setPaymentMethod('transfer');
    setBankName(acc.bank_name || "");
    setBranch(acc.branch || "");
    setBankAccountNo(acc.bank_account_no || "");
    setChequeNo("");
  };

  const handlePullCustomerBank = () => {
    const comp = companies.find(x => x.company_code === formCompanyCode);
    if (comp) {
      const accounts: any[] = comp.bank_accounts || [];
      const primaryAcc = accounts.find(a => a.is_default) || accounts[0] || null;
      const targetBank = primaryAcc?.bank_name || comp.bank_name || "";
      const targetBranch = primaryAcc?.branch || comp.branch || "";
      const targetAccNo = primaryAcc?.bank_account_no || comp.bank_account_no || "";

      if (targetBank || targetBranch || targetAccNo) {
        setPaymentMethod('transfer');
        setBankName(targetBank);
        setBranch(targetBranch);
        setBankAccountNo(targetAccNo);
        setChequeNo(""); // เคลียร์เลขที่เช็คออก ไม่ให้แสดงเมื่อดึงข้อมูลบัญชีธนาคาร
      } else {
        alert('ไม่พบข้อมูลธนาคารของบริษัทนี้ในระบบ (กรุณาไปเพิ่มในหน้า "จัดการบริษัท")');
      }
    } else {
      alert('กรุณาเลือกบริษัทก่อนดึงข้อมูล');
    }
  };

  const handleClearBank = () => {
    setBankName("");
    setBranch("");
    setBankAccountNo("");
    setChequeNo("");
    setChequeDate("");
  };

  const addItem = () => {
    setFormItems([...formItems, { invoice_no: "", date: new Date().toISOString().split('T')[0], total: "", po_no: "" }]);
  };

  const removeItem = (idx: number) => {
    setFormItems(formItems.filter((_, i) => i !== idx));
  };

  const updateItem = (idx: number, field: keyof InvoiceItem, value: string) => {
    const newItems = [...formItems];
    newItems[idx][field] = value;
    setFormItems(newItems);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCompanyCode || !formCustomerCode || formItems.length === 0) {
      alert("กรุณากรอกข้อมูลให้ครบถ้วน");
      return;
    }

    setSaving(true);
    const payload: any = {
      company_code: formCompanyCode,
      company_name: formCompanyName,
      customer_code: formCustomerCode,
      customer_name: formCustomerName,
      items: formItems,
      payment_method: paymentMethod,
      bank_name: paymentMethod === 'cash' ? null : bankName,
      branch: paymentMethod === 'cash' ? null : branch,
      bank_account_no: paymentMethod === 'cash' ? null : (paymentMethod === 'transfer' ? bankAccountNo : (bankAccountNo || null)),
      cheque_no: paymentMethod === 'cheque' ? chequeNo : null,
      cheque_date: paymentMethod === 'cash' ? null : chequeDate,
      receipt_date: receiptDate,
      expected_date: expectedDate || undefined
    };

    try {
      if (editingReceiptNo) {
        const qs = formCompanyCode ? `?company_code=${encodeURIComponent(formCompanyCode)}` : "";
        await axios.put(`${API_URL}/api/receipts/${editingReceiptNo}${qs}`, payload);
      } else {
        const res = await axios.post(`${API_URL}/api/receipts`, payload);
        const createdReceiptNo = res.data?.receipt_no;
        if (createdReceiptNo) {
          setLastEditedReceiptNo(createdReceiptNo);
        }
      }
      setIsModalOpen(false);
      await fetchReceipts();
    } catch (error) {
      console.error("Save error:", error);
      alert("เกิดข้อผิดพลาดในการบันทึก");
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (val: number) =>
    val.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const formatDate = (dateStr: string) => formatDateDDMMYYYY(dateStr, "");

  type ReceiptWorkflowStatus = 'pending' | 'acknowledged' | 'closed';

  const getReceiptWorkflowStatus = (r: ReceiptData): ReceiptWorkflowStatus => {
    if (r.is_closed) return 'closed';
    if (r.created_by) return 'acknowledged';
    return 'pending';
  };

  const handleCycleWorkflowStatus = async (r: ReceiptData, explicitTarget?: ReceiptWorkflowStatus) => {
    const currentStatus = getReceiptWorkflowStatus(r);
    const nextStatus: ReceiptWorkflowStatus = explicitTarget
      ? explicitTarget
      : currentStatus === 'pending'
        ? 'acknowledged'
        : currentStatus === 'acknowledged'
          ? 'closed'
          : 'pending';

    const prevClosed = r.is_closed;
    const prevCreator = r.created_by;

    try {
      const res = await axios.patch(`${API_URL}/api/receipts/${r.receipt_no}/toggle-close`, {
        status: nextStatus,
        is_closed: nextStatus === 'closed',
        company_code: r.company_code,
      });
      const updatedClosed = res.data?.data?.is_closed ?? (nextStatus === 'closed');
      const updatedCreator = res.data?.data?.created_by !== undefined ? res.data.data.created_by : prevCreator;
      setReceipts(prev =>
        prev.map(item =>
          item.receipt_no === r.receipt_no
            ? { ...item, is_closed: updatedClosed, created_by: updatedCreator }
            : item
        )
      );
    } catch (error) {
      console.error("Update workflow status error:", error);
      alert("เกิดข้อผิดพลาดในการอัปเดตสถานะ");
      setReceipts(prev =>
        prev.map(item =>
          item.receipt_no === r.receipt_no
            ? { ...item, is_closed: prevClosed, created_by: prevCreator }
            : item
        )
      );
    }
  };

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  const filtered = receipts.filter((r) => {
    const wfStatus = getReceiptWorkflowStatus(r);
    if (statusFilter !== 'all' && wfStatus !== statusFilter) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.receipt_no.toLowerCase().includes(term) ||
      r.company_code.toLowerCase().includes(term) ||
      r.company_name.toLowerCase().includes(term) ||
      r.customer_code.toLowerCase().includes(term) ||
      r.customer_name.toLowerCase().includes(term) ||
      r.invoice_no.toLowerCase().includes(term) ||
      (r.billing_no && r.billing_no.toLowerCase().includes(term)) ||
      (r.statement_group_id && r.statement_group_id.toLowerCase().includes(term)) ||
      (r.statement_month && r.statement_month.toLowerCase().includes(term))
    );
  });

  const sortedFiltered = useMemo(() => {
    let sortableItems = [...filtered];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aVal = (a as any)[sortConfig.key];
        let bVal = (b as any)[sortConfig.key];
        
        if (sortConfig.key === 'total' || sortConfig.key === 'invoice_count') {
            aVal = Number(aVal || 0);
            bVal = Number(bVal || 0);
        } else if (sortConfig.key === 'date') {
            aVal = new Date(a.receipt_date || a.date).getTime();
            bVal = new Date(b.receipt_date || b.date).getTime();
        } else {
            aVal = String(aVal || '').toLowerCase();
            bVal = String(bVal || '').toLowerCase();
        }
        
        if (aVal < bVal) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aVal > bVal) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filtered, sortConfig]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const renderSortIcon = (key: string) => {
    if (sortConfig?.key === key) {
      return sortConfig.direction === 'asc' ? <ChevronUp size={14} className="inline ml-1" /> : <ChevronDown size={14} className="inline ml-1" />;
    }
    return <ArrowUpDown size={12} className="inline ml-1 text-gray-300 group-hover:text-gray-400" />;
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">ระบบใบเสร็จรับเงิน</h1>
          <p className="text-gray-500 text-sm mt-1">
            AR เตรียมใบเสร็จรับเงินรอไว้ • ฝ่ายการเงินตรวจสอบ รับจัดทำ และพิมพ์ส่งลูกค้า
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <Plus size={18} />
          เพิ่มใบเสร็จใหม่
        </button>
      </div>

      {/* Status Filter Bar */}
      {(() => {
        const pendingCount = receipts.filter((r) => getReceiptWorkflowStatus(r) === 'pending').length;
        const acknowledgedCount = receipts.filter((r) => getReceiptWorkflowStatus(r) === 'acknowledged').length;
        const closedCount = receipts.filter((r) => getReceiptWorkflowStatus(r) === 'closed').length;
        return (
          <div className="flex flex-wrap items-center gap-2 mb-5 border-b border-gray-200 pb-3">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
              }`}
            >
              <Receipt size={16} />
              <span>ทั้งหมด ({receipts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                statusFilter === 'pending'
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
              }`}
            >
              <Clock size={16} />
              <span>รอการเงินตรวจสอบ</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                statusFilter === 'pending'
                  ? "bg-white text-amber-800"
                  : (pendingCount > 0 ? "bg-amber-600 text-white" : "bg-amber-200/70 text-amber-800")
              }`}>
                {pendingCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('acknowledged')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                statusFilter === 'acknowledged'
                  ? "bg-sky-600 text-white shadow-sm"
                  : "bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100"
              }`}
            >
              <Check size={16} />
              <span>การเงินรับทราบ</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                statusFilter === 'acknowledged'
                  ? "bg-white text-sky-800"
                  : (acknowledgedCount > 0 ? "bg-sky-600 text-white" : "bg-sky-200/70 text-sky-800")
              }`}>
                {acknowledgedCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('closed')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                statusFilter === 'closed'
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              <CheckCircle2 size={16} />
              <span>ส่งลูกค้าแล้ว</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                statusFilter === 'closed'
                  ? "bg-white text-emerald-800"
                  : "bg-emerald-200/70 text-emerald-800"
              }`}>
                {closedCount}
              </span>
            </button>
          </div>
        );
      })()}

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหาเลขที่ใบเสร็จ, ใบวางบิล, บริษัท, ลูกค้า, Invoice..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
          />
        </div>
      </div>

      {/* Receipts Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            {loading ? (
              <div className="flex flex-col items-center justify-center p-12 text-gray-500">
                <Loader2 className="animate-spin mb-2" size={32} />
                <p>กำลังโหลดข้อมูล...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-gray-400">
                <Receipt size={48} className="mb-4 text-gray-200" />
                <p className="text-lg font-medium text-gray-500">
                  {searchTerm ? "ไม่พบข้อมูลที่ค้นหา" : "ยังไม่มีข้อมูลใบเสร็จ"}
                </p>
              </div>
            ) : (
              <TableScrollWrapper>
                <table className="w-full text-left text-sm min-w-[1000px]">
                  <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3 font-medium">#</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('receipt_no')}>เลขที่ใบเสร็จ {renderSortIcon('receipt_no')}</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('company_code')}>บริษัท {renderSortIcon('company_code')}</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('customer_name')}>ลูกค้า {renderSortIcon('customer_name')}</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('invoice_no')}>Invoice {renderSortIcon('invoice_no')}</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('date')}>วันที่ {renderSortIcon('date')}</th>
                      <th className="px-4 py-3 font-medium text-right cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('total')}>ยอดรวม (฿) {renderSortIcon('total')}</th>
                      <th className="px-4 py-3 font-medium text-center cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('is_closed')}>สถานะ {renderSortIcon('is_closed')}</th>
                      <th className="px-4 py-3 font-medium cursor-pointer hover:bg-gray-100 group select-none" onClick={() => handleSort('created_by')}>ผู้จัดทำ {renderSortIcon('created_by')}</th>
                      <th className="px-4 py-3 font-medium text-center">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {sortedFiltered.map((r, index) => (
                      <tr 
                        key={r.receipt_no} 
                        className={`${r.receipt_no === lastEditedReceiptNo ? "bg-yellow-100 hover:bg-yellow-200 border-l-4 border-l-yellow-500" : (r.is_closed ? "bg-green-100 hover:bg-green-200 border-l-4 border-l-green-500" : "hover:bg-blue-50")} transition-colors`}
                      >
                        <td className="px-4 py-3 text-gray-400 text-xs relative">
                          {r.is_closed && <div className="absolute left-0 top-0 bottom-0 w-1 bg-green-500"></div>}
                          {r.receipt_no === lastEditedReceiptNo && <div className="absolute left-0 top-0 bottom-0 w-1 bg-yellow-500"></div>}
                          {index + 1}
                        </td>
                        <td className="px-4 py-3 font-medium text-blue-600">
                          <div>{r.receipt_no}</div>
                          {r.billing_no && (
                            <div className="mt-1">
                              <Link
                                href={
                                  r.billing_note_id
                                    ? `/billing-notes/${r.billing_note_id}/print`
                                    : `/billing-notes?type=all&search=${encodeURIComponent(r.billing_no)}`
                                }
                                target="_blank"
                                className="inline-flex items-center gap-1 text-[11px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-mono hover:bg-amber-100 transition-colors"
                                title={r.billing_note_id ? "คลิกเพื่อเปิด PDF ใบวางบิลต้นทาง" : "คลิกเพื่อดูใบวางบิลต้นทาง"}
                              >
                                <FileText size={10} />
                                <span>วางบิล: {r.billing_no}</span>
                              </Link>
                            </div>
                          )}
                          {r.statement_group_id && !r.billing_no && (
                            <div className="mt-1">
                              <button
                                type="button"
                                onClick={() => handleOpenStatementPreview(r)}
                                className="inline-flex items-center gap-1 text-[11px] bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded font-mono hover:bg-teal-100 transition-colors shadow-2xs font-semibold cursor-pointer"
                                title={`คลิกเพื่อดูตัวอย่าง Statement of Month (${r.company_code})`}
                              >
                                <FileSpreadsheet size={10} className="text-teal-600" />
                                <span>Statement: {r.statement_month ? `รอบ ${r.statement_month}` : r.statement_group_id}</span>
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          <div>
                            <span className="bg-blue-50 text-blue-700 text-xs px-1.5 py-0.5 rounded font-medium">{r.company_code}</span>
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[150px]">{r.company_name}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          <div>
                            <span className="bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded">{r.customer_code}</span>
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[150px]">{r.customer_name}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-700 font-mono text-xs">
                          {r.invoice_count ? `${r.invoice_count} รายการ` : r.invoice_no}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          <div className="font-medium text-gray-900">{formatDate(r.receipt_date || r.date)}</div>
                          {r.receipt_date && r.date && String(r.receipt_date).split('T')[0] !== String(r.date).split('T')[0] && (
                            <div className="text-[11px] text-gray-400 font-mono">บิล: {formatDate(r.date)}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-gray-900">
                          ฿{formatCurrency(Number(r.total))}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {(() => {
                            const wfStatus = getReceiptWorkflowStatus(r);
                            return (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCycleWorkflowStatus(r)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                                    wfStatus === 'closed'
                                      ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100"
                                      : wfStatus === 'acknowledged'
                                        ? "bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100"
                                        : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                                  }`}
                                  title={
                                    wfStatus === 'pending'
                                      ? "คลิกเพื่อเปลี่ยนเป็น 'การเงินรับทราบ' (บันทึกชื่อคุณเป็นผู้รับผิดชอบ)"
                                      : wfStatus === 'acknowledged'
                                        ? "คลิกเพื่อเปลี่ยนเป็น 'ส่งลูกค้าแล้ว' (หรือกด ✕ ด้านข้างเพื่อคืนคิว/ลบชื่อ)"
                                        : "คลิกเพื่อสลับกลับเป็น 'รอการเงินตรวจสอบ' (ลบชื่อผู้รับผิดชอบออก)"
                                  }
                                >
                                  {wfStatus === 'closed' ? (
                                    <>
                                      <CheckCircle2 size={13} className="text-emerald-600" />
                                      <span>ส่งลูกค้าแล้ว</span>
                                    </>
                                  ) : wfStatus === 'acknowledged' ? (
                                    <>
                                      <Check size={13} className="text-sky-600" />
                                      <span>การเงินรับทราบ</span>
                                    </>
                                  ) : (
                                    <>
                                      <Clock size={13} className="text-amber-600" />
                                      <span>รอการเงินตรวจสอบ</span>
                                    </>
                                  )}
                                </button>
                                {wfStatus === 'acknowledged' && (
                                  <button
                                    type="button"
                                    onClick={() => handleCycleWorkflowStatus(r, 'pending')}
                                    className="p-1 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                    title="ยกเลิกการรับทราบ (ลบชื่อการเงินออกและกลับเป็นรอการเงินตรวจสอบ)"
                                  >
                                    <X size={13} />
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {r.created_by ? (
                            <div>
                              <div className="font-medium text-gray-800">{r.created_by}</div>
                              {r.prepared_by && r.prepared_by !== r.created_by && (
                                <div className="text-[11px] text-gray-400">AR ส่งเรื่อง: {r.prepared_by}</div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div className="text-amber-700 font-medium">รอฝ่ายการเงินรับจัดทำ</div>
                              {r.prepared_by && (
                                <div className="text-[11px] text-gray-400">AR ส่งเรื่อง: {r.prepared_by}</div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex justify-center items-center gap-2">
                            <button
                              onClick={() => {
                                window.open(`/receipts/${r.receipt_no}/print?company_code=${encodeURIComponent(r.company_code)}`, '_blank');
                              }}
                              className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                              title="พิมพ์ PDF / ออกบิล"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                            </button>
                            <button
                              onClick={() => {
                                window.open(`/receipts/${r.receipt_no}/print?mode=envelope_only&company_code=${encodeURIComponent(r.company_code)}`, '_blank');
                              }}
                              className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors cursor-pointer"
                              title="พิมพ์เฉพาะซองจดหมาย (Envelope)"
                            >
                              <Mail size={16} />
                            </button>
                            <button
                              onClick={() => openEditModal(r.receipt_no, r.company_code)}
                              className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors cursor-pointer"
                              title="แก้ไขใบเสร็จ"
                            >
                              <Edit size={16} />
                            </button>
                            <button
                              onClick={() => handleDelete(r.id)}
                              disabled={deleting === r.id}
                              className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
                              title="ลบใบเสร็จ"
                            >
                              {deleting === r.id ? (
                                <Loader2 size={16} className="animate-spin" />
                              ) : (
                                <Trash2 size={16} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScrollWrapper>
            )}
          </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    {editingReceiptNo
                      ? `แก้ไขใบเสร็จ ${editingReceiptNo}`
                      : "เพิ่มใบเสร็จใหม่"}
                  </h2>
                  {(() => {
                    const currentRec = receipts.find((r) => r.receipt_no === editingReceiptNo);
                    if (!currentRec) return null;
                    if (currentRec.billing_no) {
                      return (
                        <Link
                          href={
                            currentRec.billing_note_id
                              ? `/billing-notes/${currentRec.billing_note_id}/print`
                              : `/billing-notes?type=all&search=${encodeURIComponent(currentRec.billing_no)}`
                          }
                          target="_blank"
                          className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 border border-amber-300 px-2.5 py-0.5 rounded-full font-mono hover:bg-amber-100 font-medium"
                          title={currentRec.billing_note_id ? "คลิกเพื่อเปิด PDF ใบวางบิลต้นทาง" : "คลิกเพื่อเปิดดูใบวางบิลต้นทาง"}
                        >
                          <FileText size={12} />
                          <span>มาจากใบวางบิล: {currentRec.billing_no}</span>
                        </Link>
                      );
                    }
                    if (currentRec.statement_group_id) {
                      return (
                        <button
                          type="button"
                          onClick={() => handleOpenStatementPreview(currentRec)}
                          className="inline-flex items-center gap-1 text-xs bg-teal-50 text-teal-800 border border-teal-300 px-2.5 py-0.5 rounded-full font-mono hover:bg-teal-100 font-medium shadow-2xs cursor-pointer"
                          title={`คลิกเพื่อดูตัวอย่าง Statement of Month (${currentRec.company_code})`}
                        >
                          <FileSpreadsheet size={12} className="text-teal-600" />
                          <span>มาจาก Statement: {currentRec.statement_month ? `รอบ ${currentRec.statement_month}` : currentRec.statement_group_id}</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto">
              <form id="receiptForm" onSubmit={handleSave} className="space-y-6">
                
                <div className="grid grid-cols-2 gap-4">
                  {/* Receipt Date */}
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-sm font-medium text-gray-700 mb-1">วันที่ออกบิล (Receipt Date)</label>
                    <input
                      type="date"
                      value={receiptDate}
                      onChange={e => setReceiptDate(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <p className="text-xs text-gray-400 mt-1">ถ้าไม่ระบุ จะใช้วันที่ของบิลใบแรกแทน</p>
                  </div>
                  
                  {/* Expected Date */}
                  <div className="col-span-2 sm:col-span-1">
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-sm font-medium text-gray-700">วันที่คาดว่าจะได้รับเงิน (Expected Date)</label>
                      {(() => {
                        const cust = customers.find(x => x.customer_code === formCustomerCode);
                        if (!cust || cust.payment_terms_mode !== 'bi_monthly') return null;
                        const is2Installments = !cust.bi_monthly_company_code || (formCompanyCode && cust.bi_monthly_company_code.trim().toUpperCase() === formCompanyCode.trim().toUpperCase());
                        return is2Installments ? (
                          <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full font-bold">
                            🟢 แบ่ง 2 งวด ({cust.bi_monthly_company_code || 'ทุกบริษัท'})
                          </span>
                        ) : (
                          <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-bold">
                            🔵 จ่ายก้อนเดียว (ไม่ใช่ {cust.bi_monthly_company_code})
                          </span>
                        );
                      })()}
                    </div>
                    <input
                      type="date"
                      value={expectedDate}
                      onChange={e => setExpectedDate(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-semibold text-gray-800"
                    />
                    <p className="text-xs text-gray-400 mt-1">ถ้าไม่ระบุ ระบบจะคำนวณอัตโนมัติจากเงื่อนไขลูกค้าและบริษัทผู้ออกบิล</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Company */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">บริษัท (ผู้ออกบิล) *</label>
                    <select
                      required
                      value={formCompanyCode}
                      onChange={e => handleCompanyChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- เลือกบริษัท --</option>
                      {companies.map(c => (
                        <option key={c.company_code} value={c.company_code}>
                          {c.company_code} - {c.company_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  {/* Customer */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ลูกค้า (ผู้รับบิล) *</label>
                    <input
                      required
                      type="text"
                      list="customer-list"
                      value={customerSearchText}
                      onChange={e => handleCustomerChange(e.target.value)}
                      placeholder="พิมพ์หรือเลือกลูกค้า..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <datalist id="customer-list">
                      {customers.map(c => (
                        <option key={c.customer_code} value={`${c.customer_code} | ${c.customer_name}`} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <hr className="border-gray-100" />
                
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="text-md font-medium text-gray-800">ข้อมูลการชำระเงิน</h3>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handlePullCustomerBank}
                        className="text-xs bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 px-3 py-1 rounded"
                      >
                        ดึงจากฐานข้อมูลบริษัท
                      </button>
                      <button
                        type="button"
                        onClick={handleClearBank}
                        className="text-xs bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100 px-3 py-1 rounded"
                      >
                        ล้างข้อมูล / พิมพ์เอง
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                    <div className="col-span-1 sm:col-span-2 md:col-span-5 flex items-center gap-6 mb-2">
                      <span className="text-sm font-medium text-gray-700">ชำระโดย:</span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="paymentMethod" 
                          value="cash" 
                          checked={paymentMethod === 'cash'} 
                          onChange={e => {
                            setPaymentMethod(e.target.value);
                            setBankName("");
                            setBranch("");
                            setBankAccountNo("");
                            setChequeNo("");
                            setChequeDate("");
                          }} 
                          className="w-4 h-4 text-blue-600" 
                        />
                        <span className="text-sm">เงินสด</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="paymentMethod" 
                          value="cheque" 
                          checked={paymentMethod === 'cheque'} 
                          onChange={e => {
                            setPaymentMethod(e.target.value);
                            setBankAccountNo("");
                          }} 
                          className="w-4 h-4 text-blue-600" 
                        />
                        <span className="text-sm">เช็ค</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="paymentMethod" 
                          value="transfer" 
                          checked={paymentMethod === 'transfer'} 
                          onChange={e => {
                            setPaymentMethod(e.target.value);
                            setChequeNo("");
                          }} 
                          className="w-4 h-4 text-blue-600" 
                        />
                        <span className="text-sm">โอนเข้าบัญชี</span>
                      </label>
                    </div>

                    {paymentMethod === 'transfer' && companyBankAccounts.length > 0 && (
                      <div className="col-span-full bg-blue-50/70 border border-blue-200/80 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <label className="text-xs font-semibold text-blue-900 whitespace-nowrap shrink-0">
                          เลือกบัญชีบริษัท {formCompanyCode} ({companyBankAccounts.length} บัญชี):
                        </label>
                        <select
                          value={
                            companyBankAccounts.find(
                              (a) => a.bank_name === bankName && a.bank_account_no === bankAccountNo
                            )?.bank_account_no || "__custom__"
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "__custom__") return;
                            const chosen = companyBankAccounts.find((a) => a.bank_account_no === val);
                            if (chosen) handleSelectCompanyBankAccount(chosen);
                          }}
                          className="flex-1 h-9 px-3 text-sm border border-blue-200 rounded-md bg-white text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        >
                          <option value="__custom__">-- เลือกบัญชีธนาคารเพื่อเติมข้อมูลอัตโนมัติ --</option>
                          {companyBankAccounts.map((acc, idx) => (
                            <option key={acc.id || idx} value={acc.bank_account_no}>
                              {acc.bank_name} • {acc.branch ? `สาขา ${acc.branch} • ` : ""}{acc.bank_account_no}{acc.is_default ? " (บัญชีหลัก)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm text-gray-600 mb-1 whitespace-nowrap">ธนาคาร</label>
                      <input
                        type="text"
                        list="bank-list"
                        value={bankName}
                        onChange={e => setBankName(e.target.value)}
                        placeholder="พิมพ์หรือเลือกธนาคาร..."
                        className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={paymentMethod === 'cash' || !paymentMethod}
                      />
                      <datalist id="bank-list">
                        {banks.map(b => (
                          <option key={b.bank_code} value={b.bank_name}>{b.bank_name}</option>
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1 whitespace-nowrap">สาขา</label>
                      <input
                        type="text"
                        value={branch}
                        onChange={e => setBranch(e.target.value)}
                        placeholder="สาขา..."
                        className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={paymentMethod === 'cash' || !paymentMethod}
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1 whitespace-nowrap">
                        เลขที่บัญชี
                        {paymentMethod === 'transfer' && <span className="text-xs text-blue-600 ml-1 font-normal">(โอนเงิน)</span>}
                      </label>
                      <input
                        type="text"
                        value={bankAccountNo}
                        onChange={e => setBankAccountNo(e.target.value)}
                        placeholder="เลขที่บัญชีธนาคาร..."
                        className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={paymentMethod === 'cash' || !paymentMethod}
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1 whitespace-nowrap">
                        เลขที่เช็ค
                        {paymentMethod === 'cheque' && <span className="text-xs text-blue-600 ml-1 font-normal">(เช็ค)</span>}
                      </label>
                      <input
                        type="text"
                        value={chequeNo}
                        onChange={e => setChequeNo(e.target.value)}
                        placeholder="เลขที่เช็ค..."
                        className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={paymentMethod !== 'cheque'}
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1 whitespace-nowrap">ลงวันที่</label>
                      <input
                        type="date"
                        value={chequeDate}
                        onChange={e => setChequeDate(e.target.value)}
                        className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={paymentMethod === 'cash' || !paymentMethod}
                      />
                    </div>
                  </div>
                </div>

                <hr className="border-gray-100" />
                
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="text-md font-medium text-gray-800">รายการ Invoice</h3>
                    <button
                      type="button"
                      onClick={addItem}
                      className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1 font-medium"
                    >
                      <Plus size={16} /> เพิ่มรายการ
                    </button>
                  </div>

                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <TableScrollWrapper>
                      <table className="w-full text-sm text-left min-w-[500px]">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-3 py-2">No.เลขที่</th>
                          <th className="px-3 py-2">วัน / เดือน / ปี</th>
                          <th className="px-3 py-2">จำนวนเงิน (AMOUNT)</th>
                          <th className="px-3 py-2 w-10 text-center">ลบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {formItems.map((item, idx) => (
                          <tr key={idx} className="bg-white">
                            <td className="p-2">
                              <input
                                required
                                type="text"
                                value={item.invoice_no}
                                onChange={e => updateItem(idx, 'invoice_no', e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                              />
                            </td>
                            <td className="p-2">
                              <div className="flex items-center gap-1.5 min-w-[210px]">
                                {item.date && item.date.length === 7 ? (
                                  <input
                                    required
                                    type="month"
                                    value={item.date}
                                    onChange={e => updateItem(idx, 'date', e.target.value)}
                                    className="w-full px-2 py-1.5 border border-blue-400 bg-blue-50/20 rounded focus:ring-1 focus:ring-blue-500 text-sm font-medium"
                                  />
                                ) : (
                                  <input
                                    required
                                    type="date"
                                    value={item.date}
                                    onChange={e => updateItem(idx, 'date', e.target.value)}
                                    className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 text-sm"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.date && item.date.length === 7) {
                                      updateItem(idx, 'date', `${item.date}-01`);
                                    } else {
                                      const val = item.date ? item.date.slice(0, 7) : new Date().toISOString().slice(0, 7);
                                      updateItem(idx, 'date', val);
                                    }
                                  }}
                                  className={`px-2 py-1 text-xs font-medium rounded border transition-colors shrink-0 ${
                                    item.date && item.date.length === 7
                                      ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 shadow-sm"
                                      : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                                  }`}
                                  title={
                                    item.date && item.date.length === 7
                                      ? "กำลังเลือกเฉพาะ เดือน/ปี (คลิกเพื่อเปลี่ยนเป็น วัน/เดือน/ปี)"
                                      : "กำลังเลือก วัน/เดือน/ปี (คลิกเพื่อเปลี่ยนเป็น เดือน/ปี ไม่ระบุวัน)"
                                  }
                                >
                                  {item.date && item.date.length === 7 ? "เดือน/ปี" : "วัน/ด/ป"}
                                </button>
                              </div>
                            </td>
                            <td className="p-2">
                              <input
                                required
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.total}
                                onChange={e => updateItem(idx, 'total', e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                disabled={formItems.length === 1}
                                className="text-gray-400 hover:text-red-500 disabled:opacity-30 transition-colors"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-gray-50 border-t border-gray-200 font-medium">
                        <tr>
                          <td colSpan={2} className="px-3 py-2 text-right text-gray-700">ยอดรวมทั้งหมด (Total Amount):</td>
                          <td className="px-3 py-2 text-blue-600">
                            {formItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                    </TableScrollWrapper>
                  </div>
                </div>

              </form>
            </div>
            
            <div className="p-5 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:ring-2 focus:ring-gray-200"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="receiptForm"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 flex items-center justify-center min-w-[100px]"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : "บันทึกข้อมูล"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Statement of Month Preview Modal (Per Company) */}
      {stmtPreviewReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-teal-50/40">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-teal-100 text-teal-700 rounded-xl">
                  <FileSpreadsheet className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    ตัวอย่าง Statement of Month — {stmtPreviewReceipt.customer_name} ({stmtPreviewReceipt.company_code})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    เลขที่ใบเสร็จ: <strong className="font-mono">{stmtPreviewReceipt.receipt_no}</strong> | รอบประจำเดือน:{" "}
                    <strong>{stmtPreviewData?.month || stmtPreviewReceipt.statement_month || "-"}</strong> | รหัสลูกค้า:{" "}
                    <strong>{stmtPreviewReceipt.statement_customer_code || stmtPreviewReceipt.customer_code}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStmtPreviewReceipt(null);
                  setStmtPreviewData(null);
                }}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {stmtPreviewLoading ? (
                <div className="py-16 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-teal-600 mx-auto" />
                  <p className="text-sm text-gray-500 mt-2">กำลังโหลดตัวอย่าง Statement of Month...</p>
                </div>
              ) : stmtPreviewData?.sheets?.length > 0 ? (
                <>
                  {stmtPreviewData.sheets.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
                      <span className="text-xs font-bold text-gray-500 mr-2">ชีท / งวดของบริษัท {stmtPreviewReceipt.company_code}:</span>
                      {stmtPreviewData.sheets.map((sheet: any, idx: number) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setStmtSelectedSheetTab(idx)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                            stmtSelectedSheetTab === idx
                              ? "bg-teal-600 text-white shadow-sm"
                              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                          }`}
                        >
                          <span>{sheet.sheetName}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                              stmtSelectedSheetTab === idx ? "bg-teal-700 text-white" : "bg-gray-200 text-gray-700"
                            }`}
                          >
                            {sheet.items?.length || 0}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {(() => {
                    const activeSheet = stmtPreviewData.sheets[stmtSelectedSheetTab] || stmtPreviewData.sheets[0];
                    if (!activeSheet) return null;
                    return (
                      <div className="space-y-3">
                        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <span className="text-xs font-bold text-gray-500">บริษัท:</span>
                            <h4 className="text-sm font-bold text-gray-800">{activeSheet.companyName}</h4>
                            {activeSheet.periodText && (
                              <p className="text-[11px] text-gray-500 mt-0.5">ช่วงวันที่: {activeSheet.periodText}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-6">
                            <div>
                              <span className="text-xs font-bold text-gray-500">จำนวนบิล:</span>
                              <p className="text-sm font-bold text-gray-800">{activeSheet.items?.length || 0} ใบ</p>
                            </div>
                            <div>
                              <span className="text-xs font-bold text-gray-500">ยอดก่อนภาษี:</span>
                              <p className="text-sm font-bold font-mono text-gray-700">
                                ฿{formatCurrency(Number(activeSheet.totalBase || 0))}
                              </p>
                            </div>
                            <div>
                              <span className="text-xs font-bold text-gray-500">ภาษี VAT:</span>
                              <p className="text-sm font-bold font-mono text-gray-700">
                                ฿{formatCurrency(Number(activeSheet.totalVat || 0))}
                              </p>
                            </div>
                            <div>
                              <span className="text-xs font-bold text-gray-500">ยอดรวม:</span>
                              <p className="text-base font-bold font-mono text-teal-600">
                                ฿{formatCurrency(Number(activeSheet.totalAmount ?? activeSheet.totalSum ?? 0))}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="border border-gray-200 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                          <TableScrollWrapper>
                            <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                              <thead className="bg-gray-100 sticky top-0 text-gray-600 font-semibold border-b border-gray-200">
                                <tr>
                                  <th className="py-2.5 px-3 text-center w-12">ลำดับ</th>
                                  <th className="py-2.5 px-3">วันที่ (Date)</th>
                                  <th className="py-2.5 px-3">เลขที่ Invoice</th>
                                  <th className="py-2.5 px-3">บริษัท</th>
                                  <th className="py-2.5 px-3 text-right">จำนวนเงิน (Total)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {activeSheet.items?.map((it: any, idx: number) => (
                                  <tr key={idx} className="hover:bg-gray-50">
                                    <td className="py-2 px-3 text-center text-gray-400">{idx + 1}</td>
                                    <td className="py-2 px-3 text-gray-600 font-mono">
                                      {it.formattedDate || formatDateDDMMYYYY(it.invoice_date)}
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-gray-800 font-mono">
                                      {it.invoice_no}
                                    </td>
                                    <td className="py-2 px-3 text-gray-600">{it.code || activeSheet.companyCode}</td>
                                    <td className="py-2 px-3 text-right font-mono font-semibold text-gray-800">
                                      ฿{formatCurrency(Number(it.total || 0))}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </TableScrollWrapper>
                        </div>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="py-12 text-center text-gray-400 text-sm">
                  ไม่พบข้อมูล Statement of Month สำหรับบริษัท {stmtPreviewReceipt.company_code}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
              <Link
                href={`/statements?customer=${encodeURIComponent(stmtPreviewReceipt.statement_customer_code || stmtPreviewReceipt.customer_code)}&month=${encodeURIComponent(stmtPreviewData?.month || stmtPreviewReceipt.statement_month || "")}`}
                target="_blank"
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline flex items-center gap-1"
              >
                <FileSpreadsheet size={14} />
                <span>เปิดหน้า Statement เต็ม (สำหรับดาวน์โหลด Excel)</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setStmtPreviewReceipt(null);
                  setStmtPreviewData(null);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
