"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import axios from "axios";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  ClipboardList,
  FileText,
  History,
  Printer,
  Calendar,
  Building2,
  Users,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Plus,
  Trash2,
  ArrowRight,
  Eye,
  FileSpreadsheet,
  Clock,
  Sparkles,
  CheckSquare,
  Square,
  FileCheck2,
  Pencil,
  X,
  Check,
  Save,
  Receipt,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

function formatNumber(num: number | string | undefined | null): string {
  if (num === undefined || num === null || num === "") return "0.00";
  const val = Number(num);
  if (isNaN(val)) return "0.00";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateThai(dateStr: string): string {
  if (!dateStr) return "";
  try {
    const [y, m, d] = dateStr.split("-");
    if (!y || !m || !d) return dateStr;
    const monthsThai = [
      "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
      "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
    ];
    const mIdx = parseInt(m, 10) - 1;
    const mThai = monthsThai[mIdx] || m;
    const yBuddhist = (parseInt(y, 10) + 543).toString().slice(-2);
    return `${parseInt(d, 10)} ${mThai} ${yBuddhist}`;
  } catch {
    return dateStr;
  }
}

function BillingNotesContent() {
  const { user } = useAuth();
  // เฉพาะ ADMIN และ AR เท่านั้นที่สร้าง แก้ไข ยืนยัน หรือลบใบวางบิลได้ (FINANCE ดูและพิมพ์ได้อย่างเดียว)
  const canEditBillingNotes = user?.role === "ADMIN" || user?.role === "AR";
  const searchParams = useSearchParams();
  const router = useRouter();

  // Tab State: 'all' (รายการวางบิลรวม) | 'summary' (รวมยอด) | 'itemized' (แยกรายการ)
  const initialType = searchParams.get("type");
  const initialCustomer = searchParams.get("customer") || "";
  const initialCompany = searchParams.get("company") || "";
  const initialMonth = searchParams.get("month") || "";
  const initialIds = searchParams.get("ids") || "";

  const [activeTab, setActiveTab] = useState<"all" | "summary" | "itemized">(
    initialType === "summary" ? "summary" : initialType === "itemized" ? "itemized" : "all"
  );

  // Common Selectors
  const [companies, setCompanies] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const normalizeInitComp = (c: string) => {
    const u = (c || "").trim().toUpperCase();
    if (u === "TR") return "TRM";
    if (u === "TI") return "TCI";
    if (u === "TM") return "TCM";
    return u || "TRM";
  };
  const [selectedCompany, setSelectedCompany] = useState<string>(normalizeInitComp(initialCompany));
  const [customerSearchText, setCustomerSearchText] = useState<string>(initialCustomer || "");
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState<boolean>(false);
  const [selectedCustomer, setSelectedCustomer] = useState<string>(initialCustomer || "");
  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth || "");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // Invoices & calculation state
  const [fetchedInvoices, setFetchedInvoices] = useState<any[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<number[]>([]);
  const [fetchingInvoices, setFetchingInvoices] = useState(false);
  const [customerDetail, setCustomerDetail] = useState<any>(null);
  const [companyDetail, setCompanyDetail] = useState<any>(null);

  // Form details - Type 1: Summary (รวมยอด)
  const [summaryBillingNo, setSummaryBillingNo] = useState<string>("");
  const [summaryBillingDate, setSummaryBillingDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [summaryCreditTerm, setSummaryCreditTerm] = useState<string>("Credit Term : 60 Days");
  const [summaryPeriodText, setSummaryPeriodText] = useState<string>("สรุปยอดวางบิล invoice เดือน 8/2026");
  const [summaryAmount, setSummaryAmount] = useState<number>(0);
  const [summaryVat, setSummaryVat] = useState<number>(0);
  const [summaryTotal, setSummaryTotal] = useState<number>(0);
  const [summaryConfirmText, setSummaryConfirmText] = useState<string>("");
  const [summaryReceiptDueDate, setSummaryReceiptDueDate] = useState<string>("30.10.2026");
  const [summaryReceiptDeliveryDate, setSummaryReceiptDeliveryDate] = useState<string>("22.09.2026");
  const [summaryReceiptReceiver, setSummaryReceiptReceiver] = useState<string>("");
  const [summaryContactPerson, setSummaryContactPerson] = useState<string>("");
  const [summaryContactPhone, setSummaryContactPhone] = useState<string>("");
  const [summaryContactEmail, setSummaryContactEmail] = useState<string>("");

  // Form details - Type 2: Itemized (แยกรายการ)
  const [itemizedBillingNo, setItemizedBillingNo] = useState<string>("");
  const [itemizedBillingDate, setItemizedBillingDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [itemizedPaymentDueDate, setItemizedPaymentDueDate] = useState<string>("");
  const [itemizedContactPerson, setItemizedContactPerson] = useState<string>("");
  const [itemizedContactPhone, setItemizedContactPhone] = useState<string>("");
  const [itemizedContactEmail, setItemizedContactEmail] = useState<string>("");

  // History & List State for "รายการวางบิลรวม"
  const [historyNotes, setHistoryNotes] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("");
  const [historyConfirmFilter, setHistoryConfirmFilter] = useState("");
  const [historyCompanyFilter, setHistoryCompanyFilter] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);

  // Edit Modal State
  const [editingNote, setEditingNote] = useState<any>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [editItems, setEditItems] = useState<any[]>([]);

  // Saving state
  const [savingLoading, setSavingLoading] = useState(false);

  // Load companies & customers on mount
  useEffect(() => {
    const loadMaster = async () => {
      try {
        const [compRes, custRes] = await Promise.all([
          axios.get(`${API_URL}/api/companies`).catch(() => ({ data: { data: [] } })),
          axios.get(`${API_URL}/api/customers`).catch(() => ({ data: { data: [] } })),
        ]);
        setCompanies(compRes.data?.data || []);
        const loadedCusts = custRes.data?.data || [];
        setCustomers(loadedCusts);
        if (initialCustomer) {
          const matched = loadedCusts.find(
            (c: any) => String(c.customer_code || "").toUpperCase() === initialCustomer.toUpperCase()
          );
          if (matched) {
            setCustomerSearchText(`${matched.customer_code} - ${matched.customer_name}`);
          }
        }
      } catch (err) {
        console.error("Error loading master data:", err);
      }
    };
    loadMaster();
  }, []);

  // Pre-fill user contact info from login session
  useEffect(() => {
    if (user) {
      const fullName = [user.firstname, user.lastname].filter(Boolean).join(" ") || user.email || "";
      const phone = user.phone || "";
      const email = user.email || "";

      setSummaryContactPerson((prev) => (!prev ? fullName : prev));
      setSummaryContactPhone((prev) => (!prev ? phone : prev));
      setSummaryContactEmail((prev) => (!prev ? email : prev));

      setItemizedContactPerson((prev) => (!prev ? fullName : prev));
      setItemizedContactPhone((prev) => (!prev ? phone : prev));
      setItemizedContactEmail((prev) => (!prev ? email : prev));
    }
  }, [user]);

  const QAD_TO_MASTER_COMPANY: Record<string, string> = { TR: "TRM", TI: "TCI", TM: "TCM" };
  const mappedSelectedCompanyCode =
    QAD_TO_MASTER_COMPANY[(selectedCompany || "").toUpperCase()] || (selectedCompany || "").toUpperCase();
  const activePreviewCompany =
    companies.find(
      (c: any) => String(c.company_code || "").toUpperCase() === mappedSelectedCompanyCode
    ) ||
    companyDetail ||
    null;
  const previewCompanyNameTh =
    activePreviewCompany?.company_name_th ||
    activePreviewCompany?.company_name ||
    "บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด";
  const previewCompanyNameEn =
    activePreviewCompany?.company_name || "THAI RADIATOR MANUFACTURING CO.,LTD.";
  const previewCompanyAddress =
    activePreviewCompany?.address ||
    "เลขที่ 1091/244-245 ถนนเพชรบุรีตัดใหม่ แขวงมักกะสัน เขตราชเทวี กรุงเทพฯ 10400";
  const previewCompanyTaxId = activePreviewCompany?.tax_id || "0105525001658";

  // Pre-fill billing receipt receiver when customer is selected
  useEffect(() => {
    if (selectedCustomer) {
      const custObj = customers.find((c) => c.customer_code === selectedCustomer) || customerDetail;
      if (custObj && (custObj.billing_receiver || custObj.contact_person)) {
        setSummaryReceiptReceiver(custObj.billing_receiver || custObj.contact_person || "");
      }
    }
  }, [selectedCustomer, customers, customerDetail]);

  // Sync activeTab whenever URL query changes (e.g. from Sidebar click or browser back/forward)
  useEffect(() => {
    if (!canEditBillingNotes) {
      setActiveTab("all");
      return;
    }
    const typeParam = searchParams.get("type");
    if (typeParam === "summary" || typeParam === "itemized" || typeParam === "all") {
      setActiveTab(typeParam);
    } else if (!typeParam) {
      setActiveTab("all");
    }
  }, [searchParams, canEditBillingNotes]);

  // Update URL tab param
  const handleTabChange = (tab: "all" | "summary" | "itemized") => {
    if (!canEditBillingNotes && tab !== "all") return;
    setActiveTab(tab);
    router.replace(`/billing-notes?type=${tab}`, { scroll: false });
  };

  // Fetch Invoices from QAD for billing
  const fetchInvoicesForBilling = useCallback(async () => {
    if (!selectedCustomer) return;
    try {
      setFetchingInvoices(true);
      const params = new URLSearchParams();
      if (selectedCompany && selectedCompany !== "ALL") params.append("company_code", selectedCompany);
      params.append("customer_code", selectedCustomer);
      if (initialIds) {
        params.append("invoice_ids", initialIds);
      } else if (selectedMonth) {
        params.append("month", selectedMonth);
      } else if (dateFrom || dateTo) {
        if (dateFrom) params.append("date_from", dateFrom);
        if (dateTo) params.append("date_to", dateTo);
      }

      const res = await axios.get(`${API_URL}/api/billing-notes/invoices-for-billing?${params.toString()}`);
      if (res.data.success) {
        const invs = res.data.invoices || [];
        setFetchedInvoices(invs);
        setSelectedInvoiceIds(invs.map((i: any) => i.id));
        setCustomerDetail(res.data.customer);
        setCompanyDetail(res.data.company);

        // Pre-fill receipt receiver from returned customer
        if (res.data.customer?.billing_receiver || res.data.customer?.contact_person) {
          setSummaryReceiptReceiver(res.data.customer.billing_receiver || res.data.customer.contact_person);
        }

        // Update amounts
        setSummaryAmount(res.data.stats.totalAmount);
        setSummaryVat(res.data.stats.totalVat);
        setSummaryTotal(res.data.stats.totalNet);

        // Set Next Billing No
        if (res.data.nextBillingNo) {
          if (!summaryBillingNo) setSummaryBillingNo(res.data.nextBillingNo);
          if (!itemizedBillingNo) setItemizedBillingNo(res.data.nextBillingNo);
        }

        // Auto update period text from selectedMonth or actual fetched invoice month
        const effectiveMonth =
          selectedMonth ||
          (invs[0]?.invoice_date ? String(invs[0].invoice_date).slice(0, 7) : "");
        if (effectiveMonth && effectiveMonth.includes("-")) {
          const [yr, mo] = effectiveMonth.split("-");
          setSummaryPeriodText(`สรุปยอดวางบิล invoice เดือน ${parseInt(mo, 10)}/${yr}`);
        }
      }
    } catch (err: any) {
      console.error("Error fetching invoices for billing:", err);
      alert("เกิดข้อผิดพลาดในการดึงข้อมูล Invoice: " + (err.response?.data?.message || err.message));
    } finally {
      setFetchingInvoices(false);
    }
  }, [
    selectedCustomer,
    selectedCompany,
    selectedMonth,
    dateFrom,
    dateTo,
    initialIds,
    summaryBillingNo,
    itemizedBillingNo,
  ]);

  // When customer changes, automatically fetch invoices
  useEffect(() => {
    if (selectedCustomer) {
      fetchInvoicesForBilling();
    }
  }, [selectedCustomer, selectedCompany, selectedMonth]);

  // Recalculate itemized total based on selected checkboxes
  const selectedItemizedInvoices = fetchedInvoices.filter((inv) =>
    selectedInvoiceIds.includes(inv.id)
  );
  const itemizedValueSum = selectedItemizedInvoices.reduce(
    (sum, inv) => sum + Number(inv.amount || 0),
    0
  );
  const itemizedVatSum = selectedItemizedInvoices.reduce(
    (sum, inv) => sum + Number(inv.vat || 0),
    0
  );
  const itemizedTotalSum = selectedItemizedInvoices.reduce(
    (sum, inv) => sum + Number(inv.total || 0),
    0
  );

  // Toggle selection for itemized table
  const handleToggleSelectInvoice = (id: number) => {
    if (selectedInvoiceIds.includes(id)) {
      setSelectedInvoiceIds(selectedInvoiceIds.filter((i) => i !== id));
    } else {
      setSelectedInvoiceIds([...selectedInvoiceIds, id]);
    }
  };

  const handleSelectAllInvoices = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedInvoiceIds(fetchedInvoices.map((inv) => inv.id));
    } else {
      setSelectedInvoiceIds([]);
    }
  };

  // Save Billing Note (Summary)
  const handleSaveSummaryNote = async () => {
    if (!selectedCustomer || !selectedCompany) {
      alert("กรุณาเลือกลูกค้าและบริษัท");
      return;
    }
    try {
      setSavingLoading(true);
      const custObj = customers.find((c) => c.customer_code === selectedCustomer);
      const custName = custObj?.customer_name || fetchedInvoices[0]?.customer_name || selectedCustomer;
      const custAddress = custObj?.address || custObj?.address_street1 || "";
      const custTaxId = custObj?.tax_id || "";

      const payload = {
        billing_no: summaryBillingNo,
        type: "summary",
        company_code: selectedCompany,
        customer_code: selectedCustomer,
        customer_name: custName,
        customer_address: custAddress,
        customer_tax_id: custTaxId,
        billing_date: summaryBillingDate,
        credit_term: summaryCreditTerm,
        period_text: summaryPeriodText,
        amount: summaryAmount,
        vat: summaryVat,
        total: summaryTotal,
        confirm_text: summaryConfirmText,
        receipt_due_date: summaryReceiptDueDate,
        receipt_delivery_date: summaryReceiptDeliveryDate,
        receipt_receiver: summaryReceiptReceiver,
        contact_person: summaryContactPerson,
        contact_phone: summaryContactPhone,
        contact_email: summaryContactEmail,
        invoice_ids: selectedInvoiceIds,
      };

      const res = await axios.post(`${API_URL}/api/billing-notes`, payload);
      if (res.data.success) {
        alert(res.data.message || "บันทึกใบวางบิลสำเร็จ!");
        router.push(`/billing-notes/${res.data.data.id}/print`);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการบันทึก: " + (err.response?.data?.message || err.message));
    } finally {
      setSavingLoading(false);
    }
  };

  // Save Billing Note (Itemized)
  const handleSaveItemizedNote = async () => {
    if (!selectedCustomer || !selectedCompany) {
      alert("กรุณาเลือกลูกค้าและบริษัท");
      return;
    }
    if (selectedItemizedInvoices.length === 0) {
      alert("กรุณาติ๊กเลือกรายการ Invoice อย่างน้อย 1 ใบ");
      return;
    }
    try {
      setSavingLoading(true);
      const custObj = customers.find((c) => c.customer_code === selectedCustomer);
      const custName = custObj?.customer_name || fetchedInvoices[0]?.customer_name || selectedCustomer;
      const custAddress = custObj?.address || custObj?.address_street1 || "";
      const custTaxId = custObj?.tax_id || "";

      const items = selectedItemizedInvoices.map((inv, idx) => ({
        item_no: idx + 1,
        invoice_id: inv.id,
        invoice_no: inv.invoice_no,
        invoice_date: inv.invoice_date,
        amount: Number(inv.amount || 0),
        vat: Number(inv.vat || 0),
        total: Number(inv.total || 0),
        po_no: inv.po_no || "",
      }));

      const payload = {
        billing_no: itemizedBillingNo,
        type: "itemized",
        company_code: selectedCompany,
        customer_code: selectedCustomer,
        customer_name: custName,
        customer_address: custAddress,
        customer_tax_id: custTaxId,
        billing_date: itemizedBillingDate,
        amount: itemizedValueSum,
        vat: itemizedVatSum,
        total: itemizedTotalSum,
        payment_due_date: itemizedPaymentDueDate,
        contact_person: itemizedContactPerson,
        contact_phone: itemizedContactPhone,
        contact_email: itemizedContactEmail,
        items,
        invoice_ids: selectedItemizedInvoices.map((i) => i.id),
      };

      const res = await axios.post(`${API_URL}/api/billing-notes`, payload);
      if (res.data.success) {
        alert(res.data.message || "บันทึกใบวางบิลสำเร็จ!");
        router.push(`/billing-notes/${res.data.data.id}/print`);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการบันทึก: " + (err.response?.data?.message || err.message));
    } finally {
      setSavingLoading(false);
    }
  };

  // Fetch History / All Billing Notes
  const fetchHistory = useCallback(async () => {
    try {
      setHistoryLoading(true);
      const params = new URLSearchParams();
      params.append("page", String(historyPage));
      params.append("limit", "100");
      if (historyTypeFilter) params.append("type", historyTypeFilter);
      if (historyConfirmFilter) params.append("customer_confirm_status", historyConfirmFilter);
      if (historyCompanyFilter && historyCompanyFilter !== "ALL") params.append("company_code", historyCompanyFilter);
      if (historySearch) params.append("search", historySearch);

      const res = await axios.get(`${API_URL}/api/billing-notes?${params.toString()}`);
      if (res.data.success) {
        setHistoryNotes(res.data.data || []);
        setHistoryTotal(res.data.total || 0);
      }
    } catch (err) {
      console.error("Error fetching history:", err);
    } finally {
      setHistoryLoading(false);
    }
  }, [historyPage, historyTypeFilter, historyConfirmFilter, historyCompanyFilter, historySearch]);

  useEffect(() => {
    if (activeTab === "all") {
      fetchHistory();
    }
  }, [activeTab, fetchHistory]);

  // Quick toggle customer confirm status directly
  const handleToggleConfirm = async (note: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canEditBillingNotes) return;
    const nextStatus = note.customer_confirm_status === "confirmed" ? "unconfirmed" : "confirmed";
    
    // Generate date DD/MM/YYYY (e.g. 28/10/2026) when confirming
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const confirmDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;

    try {
      const res = await axios.put(`${API_URL}/api/billing-notes/${note.id}/confirm-status`, {
        status: nextStatus,
        confirm_date: nextStatus === "confirmed" ? confirmDate : null,
      });
      if (res.data.success) {
        fetchHistory();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการอัปเดตสถานะ: " + (err.response?.data?.message || err.message));
    }
  };

  // Open Edit Modal and load full details
  const handleOpenEdit = async (note: any) => {
    if (!canEditBillingNotes) return;
    try {
      setEditLoading(true);
      const res = await axios.get(`${API_URL}/api/billing-notes/${note.id}`);
      if (res.data.success) {
        const fullNote = res.data.data;
        setEditingNote(fullNote);
        setEditForm({
          id: fullNote.id,
          billing_no: fullNote.billing_no,
          type: fullNote.type,
          company_code: fullNote.company_code,
          customer_code: fullNote.customer_code,
          customer_name: fullNote.customer_name,
          billing_date: fullNote.billing_date,
          credit_term: fullNote.credit_term || "",
          period_text: fullNote.period_text || "",
          payment_due_date: fullNote.payment_due_date || "",
          confirm_text: fullNote.confirm_text || "",
          receipt_due_date: fullNote.receipt_due_date || "",
          receipt_delivery_date: fullNote.receipt_delivery_date || "",
          receipt_receiver: fullNote.receipt_receiver || "",
          contact_person: fullNote.contact_person || "",
          contact_phone: fullNote.contact_phone || "",
          contact_email: fullNote.contact_email || "",
          notes: fullNote.notes || "",
          customer_confirm_status: fullNote.customer_confirm_status || "unconfirmed",
          customer_confirm_date: fullNote.customer_confirm_date || "",
          customer_confirm_remark: fullNote.customer_confirm_remark || "",
          amount: Number(fullNote.amount) || 0,
          vat: Number(fullNote.vat) || 0,
          total: Number(fullNote.total) || 0,
        });

        let items: any[] = [];
        if (Array.isArray(fullNote.items)) {
          items = fullNote.items;
        } else if (typeof fullNote.items === "string") {
          try {
            items = JSON.parse(fullNote.items);
          } catch {
            items = [];
          }
        }
        setEditItems(
          items.map((it: any, idx: number) => ({
            item_no: it.item_no || idx + 1,
            invoice_id: it.invoice_id,
            invoice_no: it.invoice_no || "",
            invoice_date: it.invoice_date || "",
            amount: Number(it.amount || 0),
            vat: Number(it.vat || 0),
            total: Number(it.total || 0),
            po_no: it.po_no || "",
          }))
        );
      }
    } catch (err: any) {
      alert("ไม่สามารถโหลดข้อมูลใบวางบิลได้: " + (err.response?.data?.message || err.message));
    } finally {
      setEditLoading(false);
    }
  };

  const handleEditItemChange = (index: number, field: string, value: any) => {
    const updated = [...editItems];
    updated[index] = { ...updated[index], [field]: value };

    if (field === "amount") {
      const amt = parseFloat(value) || 0;
      const vat = Math.round(amt * 0.07 * 100) / 100;
      const total = Math.round((amt + vat) * 100) / 100;
      updated[index].vat = vat;
      updated[index].total = total;
    } else if (field === "vat") {
      const amt = Number(updated[index].amount) || 0;
      const vat = parseFloat(value) || 0;
      updated[index].total = Math.round((amt + vat) * 100) / 100;
    }

    setEditItems(updated);

    const sumAmt = updated.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const sumVat = updated.reduce((s, it) => s + (Number(it.vat) || 0), 0);
    const sumTot = updated.reduce((s, it) => s + (Number(it.total) || 0), 0);
    setEditForm((prev: any) => ({
      ...prev,
      amount: Math.round(sumAmt * 100) / 100,
      vat: Math.round(sumVat * 100) / 100,
      total: Math.round(sumTot * 100) / 100,
    }));
  };

  const handleAddEditItem = () => {
    const newItem = {
      item_no: editItems.length + 1,
      invoice_no: "",
      invoice_date: new Date().toISOString().split("T")[0],
      amount: 0,
      vat: 0,
      total: 0,
      po_no: "",
    };
    const updated = [...editItems, newItem];
    setEditItems(updated);
  };

  const handleRemoveEditItem = (index: number) => {
    const updated = editItems.filter((_, idx) => idx !== index);
    setEditItems(updated);
    const sumAmt = updated.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const sumVat = updated.reduce((s, it) => s + (Number(it.vat) || 0), 0);
    const sumTot = updated.reduce((s, it) => s + (Number(it.total) || 0), 0);
    setEditForm((prev: any) => ({
      ...prev,
      amount: Math.round(sumAmt * 100) / 100,
      vat: Math.round(sumVat * 100) / 100,
      total: Math.round(sumTot * 100) / 100,
    }));
  };

  const handleSaveEdit = async () => {
    if (!editingNote) return;
    try {
      setEditSaving(true);
      const payload = {
        ...editForm,
        items: editForm.type === "itemized" ? editItems : editingNote.items,
      };
      const res = await axios.put(`${API_URL}/api/billing-notes/${editingNote.id}`, payload);
      if (res.data.success) {
        alert("บันทึกการแก้ไขใบวางบิลเรียบร้อยแล้ว");
        setEditingNote(null);
        fetchHistory();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการบันทึก: " + (err.response?.data?.message || err.message));
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteHistory = async (id: number, no: string) => {
    if (!canEditBillingNotes) return;
    const reason = window.prompt(`กรุณาระบุเหตุผลในการยกเลิก/ลบใบวางบิลเลขที่ "${no}" (Void Reason):`);
    if (reason === null) return;
    if (!reason.trim()) {
      alert("จำเป็นต้องระบุเหตุผลในการยกเลิก/ลบใบวางบิล");
      return;
    }

    try {
      const res = await axios.delete(`${API_URL}/api/billing-notes/${id}?reason=${encodeURIComponent(reason.trim())}`);
      if (res.data.success) {
        fetchHistory();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการลบ: " + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <ClipboardList className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-bold text-slate-800">ระบบสร้างและออกใบวางบิล (Billing Note)</h1>
            {user && !canEditBillingNotes && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                ดูและพิมพ์อย่างเดียว (Read-only)
              </span>
            )}
          </div>
          <p className="text-slate-500 text-sm mt-1">
            นำเข้าข้อมูล Invoice จาก QAD เพื่อคำนวณและสร้างใบวางบิลทั้งแบบ <strong>รวมยอด</strong> และแบบ <strong>แยกรายการ</strong> พร้อมพิมพ์ A4
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canEditBillingNotes && (
            <Link
              href="/invoices"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition text-sm font-medium"
            >
              <FileSpreadsheet className="w-4 h-4 text-slate-500" />
              ดู Invoice ดิบ QAD
            </Link>
          )}
          <Link
            href="/receipts"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition text-sm font-medium"
          >
            ไปที่ใบเสร็จรับเงิน
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
        </div>
      </div>

      {/* 3 Main Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          onClick={() => handleTabChange("all")}
          className={`flex items-center gap-2 px-5 py-3 font-bold text-sm rounded-t-xl transition-all cursor-pointer ${
            activeTab === "all"
              ? "bg-white text-blue-600 border-t-2 border-l border-r border-t-blue-600 border-slate-200 shadow-xs"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
          }`}
        >
          <ClipboardList className="w-4 h-4 text-blue-600" />
          รายการวางบิลรวม (รวมทุกบิล)
        </button>

        {canEditBillingNotes && (
          <>
            <button
              onClick={() => handleTabChange("summary")}
              className={`flex items-center gap-2 px-5 py-3 font-bold text-sm rounded-t-xl transition-all cursor-pointer ${
                activeTab === "summary"
                  ? "bg-white text-blue-600 border-t-2 border-l border-r border-t-blue-600 border-slate-200 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs">
                1
              </span>
              สร้างใบวางบิล แบบรวมยอด (Summary)
            </button>

            <button
              onClick={() => handleTabChange("itemized")}
              className={`flex items-center gap-2 px-5 py-3 font-bold text-sm rounded-t-xl transition-all cursor-pointer ${
                activeTab === "itemized"
                  ? "bg-white text-blue-600 border-t-2 border-l border-r border-t-blue-600 border-slate-200 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs">
                2
              </span>
              สร้างใบวางบิล แบบแยกรายการ (Itemized)
            </button>
          </>
        )}
      </div>

      {/* ========================================================== */}
      {/* TAB 1: แบบรวมยอด (Summary) */}
      {/* ========================================================== */}
      {activeTab === "summary" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Query Filter Box */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
              <Sparkles className="w-5 h-5 text-amber-500" />
              ดึงข้อมูล Invoice จาก QAD เพื่อสรุปรวมยอด (เช่น ISUZU)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  1. เลือกบริษัทผู้ออกบิล (Company) *
                </label>
                <select
                  value={selectedCompany}
                  onChange={(e) => setSelectedCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-medium focus:ring-2 focus:ring-blue-500/20"
                >
                  {companies.length > 0 ? (
                    companies.map((c: any) => (
                      <option key={c.company_code} value={c.company_code}>
                        {c.company_code} - {c.company_name_th || c.company_name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="TRM">TRM - บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด</option>
                      <option value="TCI">TCI - บริษัท ทองไชยอุตสาหกรรม จำกัด</option>
                      <option value="TCM">TCM - บริษัท ทองไชยแมนูแฟคเจอริ่ง จำกัด</option>
                      <option value="TMC">TMC - บริษัท ทองไชยมิโตโย จำกัด</option>
                      <option value="AGS">AGS - บริษัท เอจีเอส ออโตพาร์ทส์ จำกัด</option>
                      <option value="TRA">TRA - บริษัท ทีอาร์ เอเซีย จำกัด</option>
                      <option value="TTC">TTC - บริษัท ทีอาร์เทคนิคัลเซ็นเตอร์ จำกัด</option>
                    </>
                  )}
                </select>
              </div>

              <div className="relative">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  2. เลือกลูกค้า (พิมพ์รหัส หรือ ชื่อลูกค้าเพื่อค้นหา) *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={customerSearchText}
                    onFocus={() => setIsCustomerDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setIsCustomerDropdownOpen(false), 180)}
                    onChange={(e) => {
                      setCustomerSearchText(e.target.value);
                      setIsCustomerDropdownOpen(true);
                      if (!e.target.value.trim()) setSelectedCustomer("");
                    }}
                    placeholder="พิมพ์รหัส หรือ ชื่อลูกค้า (เช่น CLO01, ISUZU)..."
                    className="w-full pl-3 pr-8 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {customerSearchText && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setCustomerSearchText("");
                        setSelectedCustomer("");
                        setIsCustomerDropdownOpen(true);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                      title="ล้างการค้นหา"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {isCustomerDropdownOpen && (
                  <div className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl divide-y divide-slate-100">
                    {customers
                      .filter((c: any) => {
                        const q = customerSearchText.trim().toLowerCase();
                        if (!q) return true;
                        const label = `${c.customer_code} - ${c.customer_name}`.toLowerCase();
                        return (
                          String(c.customer_code || "").toLowerCase().includes(q) ||
                          String(c.customer_name || "").toLowerCase().includes(q) ||
                          label.includes(q)
                        );
                      })
                      .slice(0, 60)
                      .map((c: any) => (
                        <button
                          key={c.customer_code}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedCustomer(c.customer_code);
                            setCustomerSearchText(`${c.customer_code} - ${c.customer_name}`);
                            setIsCustomerDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs hover:bg-blue-50 transition flex items-center gap-2 cursor-pointer ${
                            selectedCustomer === c.customer_code ? "bg-blue-50 font-bold text-blue-800" : "text-slate-700"
                          }`}
                        >
                          <span className="font-mono font-bold text-blue-700 shrink-0">{c.customer_code}</span>
                          <span className="truncate">{c.customer_name}</span>
                        </button>
                      ))}
                    {customers.filter((c: any) => {
                      const q = customerSearchText.trim().toLowerCase();
                      if (!q) return true;
                      const label = `${c.customer_code} - ${c.customer_name}`.toLowerCase();
                      return (
                        String(c.customer_code || "").toLowerCase().includes(q) ||
                        String(c.customer_name || "").toLowerCase().includes(q) ||
                        label.includes(q)
                      );
                    }).length === 0 && (
                      <div className="px-3 py-4 text-center text-xs text-slate-400">
                        ไม่พบลูกค้าที่ตรงกับ &ldquo;{customerSearchText}&rdquo;
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    3. เลือกรอบเดือน (ว่าง = ทุกเดือน)
                  </label>
                  {selectedMonth && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonth("")}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      ดูทุกเดือน
                    </button>
                  )}
                </div>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-medium focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!selectedCustomer || fetchingInvoices}
                  onClick={fetchInvoicesForBilling}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-sm shadow-blue-200 disabled:opacity-50 cursor-pointer"
                >
                  {fetchingInvoices ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  คำนวณยอดจาก QAD
                </button>
              </div>
            </div>
          </div>

          {/* Aggregated Totals Card */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
              <span className="text-xs text-slate-500 font-semibold">จำนวน Invoice ที่รวม</span>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                {fetchedInvoices.length.toLocaleString()} ใบ
              </div>
              <div className="text-xs text-blue-600 mt-1">ดึงตรงจากฐานข้อมูล QAD</div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
              <span className="text-xs text-slate-500 font-semibold">Amount (ยอดก่อนภาษี)</span>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                ฿{formatNumber(summaryAmount)}
              </div>
              <div className="text-xs text-slate-400 mt-1">Base Amount รวม</div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
              <span className="text-xs text-slate-500 font-semibold">Vat (ภาษีมูลค่าเพิ่ม 7%)</span>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                ฿{formatNumber(summaryVat)}
              </div>
              <div className="text-xs text-slate-400 mt-1">ภาษีขาย</div>
            </div>

            <div className="bg-linear-to-br from-blue-600 to-indigo-700 text-white p-5 rounded-2xl shadow-md">
              <span className="text-xs text-blue-100 font-semibold">Total (ยอดรวมสุทธิ)</span>
              <div className="text-2xl font-extrabold mt-1">฿{formatNumber(summaryTotal)}</div>
              <div className="text-xs text-blue-200 mt-1">ยอดที่จะระบุในใบวางบิล</div>
            </div>
          </div>

          {/* Printable Preview & Editor for Summary Billing Note */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-md space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  ปรับแต่งรายละเอียดที่จะแสดงในใบวางบิล (แบบรวมยอด)
                </h3>
                <p className="text-xs text-slate-500">
                  ตรวจสอบและแก้ไขข้อความให้ตรงตามแบบฟอร์ม ISUZU ก่อนพิมพ์หรือบันทึก
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={savingLoading || summaryTotal === 0}
                  onClick={handleSaveSummaryNote}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-200 transition cursor-pointer disabled:opacity-50"
                >
                  {savingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  บันทึก & สั่งพิมพ์ A4
                </button>
              </div>
            </div>

            {/* In-Place Edit Form Matching ISUZU Document */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/70 p-4 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เลขที่ใบวางบิล (Billing No.):
                </label>
                <input
                  type="text"
                  value={summaryBillingNo}
                  onChange={(e) => setSummaryBillingNo(e.target.value)}
                  placeholder="เช่น 202608014"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-bold text-blue-600 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  วันที่ในใบวางบิล:
                </label>
                <input
                  type="date"
                  value={summaryBillingDate}
                  onChange={(e) => setSummaryBillingDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Credit Term:
                </label>
                <input
                  type="text"
                  value={summaryCreditTerm}
                  onChange={(e) => setSummaryCreditTerm(e.target.value)}
                  placeholder="เช่น Credit Term : 60 Days"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ข้อความสรุปหัวเรื่อง (Period Text):
                </label>
                <input
                  type="text"
                  value={summaryPeriodText}
                  onChange={(e) => setSummaryPeriodText(e.target.value)}
                  placeholder="เช่น สรุปยอดวางบิล invoice เดือน 8/2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ข้อความ Cust.Confirm ในบิล:
                </label>
                <textarea
                  rows={2}
                  value={summaryConfirmText}
                  onChange={(e) => setSummaryConfirmText(e.target.value)}
                  placeholder="เช่น ระบุข้อความยืนยันเพิ่มเติม (จะแสดงใต้บรรทัด Cust.Confirm e.)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  * ข้อความนี้จะแสดงใต้บรรทัด &quot;Cust.Confirm e. วันที่&quot; ในหน้า PDF เมื่อลูกค้า Confirm แล้ว (กรณี Statement Invoice หากเว้นว่างจะแสดงข้อความยืนยัน Statement ให้อัตโนมัติ)
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ใบเสร็จรับเงินกำหนดชำระเงินวันที่:
                </label>
                <input
                  type="text"
                  value={summaryReceiptDueDate}
                  onChange={(e) => setSummaryReceiptDueDate(e.target.value)}
                  placeholder="เช่น 30.10.2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ขอให้นำส่ง ใบเสร็จรับเงิน ภายในวันที่:
                </label>
                <input
                  type="text"
                  value={summaryReceiptDeliveryDate}
                  onChange={(e) => setSummaryReceiptDeliveryDate(e.target.value)}
                  placeholder="เช่น 22.09.2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ระบุผู้รับใบเสร็จ:
                </label>
                <input
                  type="text"
                  value={summaryReceiptReceiver}
                  onChange={(e) => setSummaryReceiptReceiver(e.target.value)}
                  placeholder="เช่น ฝ่ายบัญชี หรือ คุณกมลรัตน์"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ผู้ติดต่อผู้ออกบิล / แผนก:
                </label>
                <input
                  type="text"
                  value={summaryContactPerson}
                  onChange={(e) => setSummaryContactPerson(e.target.value)}
                  placeholder="เช่น ชื่อผู้ติดต่อ หรือ บัญชี"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เบอร์โทรศัพท์ติดต่อ:
                </label>
                <input
                  type="text"
                  value={summaryContactPhone}
                  onChange={(e) => setSummaryContactPhone(e.target.value)}
                  placeholder="เช่น 02-xxx-xxxx หรือ 08x-xxx-xxxx"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  อีเมลติดต่อ (E-mail):
                </label>
                <input
                  type="email"
                  value={summaryContactEmail}
                  onChange={(e) => setSummaryContactEmail(e.target.value)}
                  placeholder="เช่น example@company.co.th"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            {/* Visual Live Document Preview (Page 2 Style) */}
            <div className="border border-slate-300 rounded-2xl p-8 bg-white max-w-3xl mx-auto shadow-inner text-slate-900 font-sans space-y-6">
              {/* Header */}
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold">{previewCompanyNameTh}</h2>
                <h3 className="text-sm font-semibold">{previewCompanyNameEn}</h3>
                <p className="text-xs text-slate-600">
                  {previewCompanyAddress}
                </p>
                <p className="text-xs text-slate-600">
                  เลขประจำตัวผู้เสียภาษี {previewCompanyTaxId}
                </p>
              </div>

              <div className="text-center font-bold text-xl pt-2">ใบวางบิล</div>

              {/* Document Meta Right */}
              <div className="flex justify-between items-start text-xs pt-2">
                <div className="space-y-1 max-w-md">
                  <div>
                    <span className="font-bold">ถึงบริษัท : </span>
                    <span>{customerDetail?.customer_name || selectedCustomer || "-"}</span>
                  </div>
                  <div>
                    <span className="font-bold">ที่อยู่ : </span>
                    <span>{customerDetail?.address || "38 Ko., Moo 9, Poo Chao Saming Phrai Rd., Samrong Tai, Phra Pradaeng, Samut Prakan 10130"}</span>
                  </div>
                  <div>
                    <span>สำนักงานใหญ่ เลขประจำตัวผู้เสียภาษี {customerDetail?.tax_id || "0105509001223"}</span>
                  </div>
                </div>

                <div className="w-36 text-right space-y-0.5">
                  <div className="font-bold">{summaryCreditTerm}</div>
                  <div className="flex justify-between">
                    <span>เลขที่</span>
                    <span className="font-bold">{summaryBillingNo || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Code</span>
                    <span className="font-bold">{selectedCustomer || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>วันที่</span>
                    <span>{formatDateThai(summaryBillingDate)}</span>
                  </div>
                </div>
              </div>

              {/* Summary Table Box */}
              <div className="border border-slate-300 rounded-lg p-6 my-6 bg-slate-50/40">
                <div className="flex justify-between items-center mb-4">
                  <div className="font-bold text-base">{summaryPeriodText}</div>
                  <div className="w-44 space-y-1.5 text-right">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-600">Amount</span>
                      <span className="font-mono font-bold">{formatNumber(summaryAmount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-600">Vat</span>
                      <span className="font-mono font-bold">{formatNumber(summaryVat)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-300 text-base">
                      <span className="font-bold">Total</span>
                      <span className="font-mono font-bold text-blue-700">
                        {formatNumber(summaryTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex justify-between items-end text-xs pt-6">
                <div className="space-y-1.5 text-slate-700 max-w-md">
                  <div className="font-mono text-[11px] whitespace-pre-wrap">{summaryConfirmText}</div>
                  <div>ใบเสร็จรับเงินกำหนดชำระเงินวันที่ {summaryReceiptDueDate}</div>
                  <div>
                    ขอให้นำส่ง ใบเสร็จรับเงิน ภายในวันที่ {summaryReceiptDeliveryDate} ระบุผู้รับ {summaryReceiptReceiver}
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div className="font-bold">{previewCompanyNameTh}</div>
                  <div className="text-slate-800">{summaryContactPerson}</div>
                  <div className="text-slate-600">{summaryContactPhone}</div>
                  {summaryContactEmail && <div className="text-slate-600">E-mail : {summaryContactEmail}</div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 2: แบบแยกรายการ (Itemized) */}
      {/* ========================================================== */}
      {activeTab === "itemized" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Query Filter Box */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
              <FileText className="w-5 h-5 text-blue-600" />
              ดึงข้อมูล Invoice จาก QAD เพื่อทำใบวางบิลแบบแยกรายการ (เช่น ARB)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  1. เลือกบริษัทผู้ออกบิล (Company) *
                </label>
                <select
                  value={selectedCompany}
                  onChange={(e) => setSelectedCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-medium focus:ring-2 focus:ring-blue-500/20"
                >
                  {companies.length > 0 ? (
                    companies.map((c: any) => (
                      <option key={c.company_code} value={c.company_code}>
                        {c.company_code} - {c.company_name_th || c.company_name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="TRM">TRM - บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด</option>
                      <option value="TCI">TCI - บริษัท ทองไชยอุตสาหกรรม จำกัด</option>
                      <option value="TCM">TCM - บริษัท ทองไชยแมนูแฟคเจอริ่ง จำกัด</option>
                      <option value="TMC">TMC - บริษัท ทองไชยมิโตโย จำกัด</option>
                      <option value="AGS">AGS - บริษัท เอจีเอส ออโตพาร์ทส์ จำกัด</option>
                      <option value="TRA">TRA - บริษัท ทีอาร์ เอเซีย จำกัด</option>
                      <option value="TTC">TTC - บริษัท ทีอาร์เทคนิคัลเซ็นเตอร์ จำกัด</option>
                    </>
                  )}
                </select>
              </div>

              <div className="relative">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  2. เลือกลูกค้า (พิมพ์รหัส หรือ ชื่อลูกค้าเพื่อค้นหา) *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={customerSearchText}
                    onFocus={() => setIsCustomerDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setIsCustomerDropdownOpen(false), 180)}
                    onChange={(e) => {
                      setCustomerSearchText(e.target.value);
                      setIsCustomerDropdownOpen(true);
                      if (!e.target.value.trim()) setSelectedCustomer("");
                    }}
                    placeholder="พิมพ์รหัส หรือ ชื่อลูกค้า (เช่น CLO01, ISUZU)..."
                    className="w-full pl-3 pr-8 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {customerSearchText && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setCustomerSearchText("");
                        setSelectedCustomer("");
                        setIsCustomerDropdownOpen(true);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                      title="ล้างการค้นหา"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {isCustomerDropdownOpen && (
                  <div className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl divide-y divide-slate-100">
                    {customers
                      .filter((c: any) => {
                        const q = customerSearchText.trim().toLowerCase();
                        if (!q) return true;
                        const label = `${c.customer_code} - ${c.customer_name}`.toLowerCase();
                        return (
                          String(c.customer_code || "").toLowerCase().includes(q) ||
                          String(c.customer_name || "").toLowerCase().includes(q) ||
                          label.includes(q)
                        );
                      })
                      .slice(0, 60)
                      .map((c: any) => (
                        <button
                          key={c.customer_code}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedCustomer(c.customer_code);
                            setCustomerSearchText(`${c.customer_code} - ${c.customer_name}`);
                            setIsCustomerDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs hover:bg-blue-50 transition flex items-center gap-2 cursor-pointer ${
                            selectedCustomer === c.customer_code ? "bg-blue-50 font-bold text-blue-800" : "text-slate-700"
                          }`}
                        >
                          <span className="font-mono font-bold text-blue-700 shrink-0">{c.customer_code}</span>
                          <span className="truncate">{c.customer_name}</span>
                        </button>
                      ))}
                    {customers.filter((c: any) => {
                      const q = customerSearchText.trim().toLowerCase();
                      if (!q) return true;
                      const label = `${c.customer_code} - ${c.customer_name}`.toLowerCase();
                      return (
                        String(c.customer_code || "").toLowerCase().includes(q) ||
                        String(c.customer_name || "").toLowerCase().includes(q) ||
                        label.includes(q)
                      );
                    }).length === 0 && (
                      <div className="px-3 py-4 text-center text-xs text-slate-400">
                        ไม่พบลูกค้าที่ตรงกับ &ldquo;{customerSearchText}&rdquo;
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    3. เลือกรอบเดือน (ว่าง = ทุกเดือน)
                  </label>
                  {selectedMonth && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonth("")}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      ดูทุกเดือน
                    </button>
                  )}
                </div>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 font-medium focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!selectedCustomer || fetchingInvoices}
                  onClick={fetchInvoicesForBilling}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-sm shadow-blue-200 disabled:opacity-50 cursor-pointer"
                >
                  {fetchingInvoices ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  ดึงรายการ Invoices
                </button>
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800">
                  รายการ Invoice สำหรับวางบิล (เลือก {selectedInvoiceIds.length} จาก {fetchedInvoices.length} ใบ)
                </h3>
                <p className="text-xs text-slate-500">
                  ติ๊กถูกหน้า Invoice ที่ต้องการระบุลงในใบวางบิล
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceIds(fetchedInvoices.map((i) => i.id))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                >
                  เลือกทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceIds([])}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                >
                  ล้างการเลือก
                </button>
              </div>
            </div>

            <TableScrollWrapper>
              <table className="w-full text-left border-collapse text-sm min-w-[950px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3 px-3 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={
                          fetchedInvoices.length > 0 &&
                          fetchedInvoices.every((i) => selectedInvoiceIds.includes(i.id))
                        }
                        onChange={handleSelectAllInvoices}
                        className="cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4 w-14 text-center">Item</th>
                    <th className="py-3 px-4">Invoice No.</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Value (ยอดก่อนภาษี)</th>
                    <th className="py-3 px-4 text-right">Vat (ภาษี)</th>
                    <th className="py-3 px-4 text-right">Total (ยอดรวม)</th>
                    <th className="py-3 px-4">PO.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fetchingInvoices ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-blue-600" />
                        กำลังโหลดข้อมูล Invoices...
                      </td>
                    </tr>
                  ) : fetchedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        {selectedCustomer
                          ? "ไม่พบข้อมูล Invoice ของลูกค้ารายนี้ในรอบเดือนที่เลือก"
                          : "กรุณาเลือกลูกค้าด้านบนเพื่อดึงข้อมูล"}
                      </td>
                    </tr>
                  ) : (
                    fetchedInvoices.map((inv, idx) => (
                      <tr
                        key={inv.id}
                        className={`hover:bg-slate-50 cursor-pointer ${
                          selectedInvoiceIds.includes(inv.id) ? "bg-blue-50/30" : ""
                        }`}
                        onClick={() => handleToggleSelectInvoice(inv.id)}
                      >
                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedInvoiceIds.includes(inv.id)}
                            onChange={() => handleToggleSelectInvoice(inv.id)}
                            className="cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 text-center text-slate-500 font-bold text-xs">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-600">
                          {inv.invoice_no}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-xs whitespace-nowrap">
                          {formatDateDDMMYYYY(inv.invoice_date)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700">
                          {formatNumber(inv.amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700">
                          {formatNumber(inv.vat)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          {formatNumber(inv.total)}
                        </td>
                        <td className="py-2 px-3 text-slate-500 font-mono text-xs" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={inv.po_no || ""}
                            placeholder="ระบุ PO."
                            onChange={(e) => {
                              const val = e.target.value;
                              setFetchedInvoices((prev) =>
                                prev.map((item) => (item.id === inv.id ? { ...item, po_no: val } : item))
                              );
                            }}
                            className="w-28 px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {selectedItemizedInvoices.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100/80 font-bold border-t-2 border-slate-200">
                      <td colSpan={4} className="py-3 px-4 text-right text-slate-800">
                        Total รวมทั้งหมด ({selectedItemizedInvoices.length} รายการ):
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-900">
                        {formatNumber(itemizedValueSum)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-900">
                        {formatNumber(itemizedVatSum)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-blue-700 text-base">
                        {formatNumber(itemizedTotalSum)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </TableScrollWrapper>
          </div>

          {/* Printable Editor & Preview for Itemized */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-md space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  ปรับแต่งรายละเอียดที่จะแสดงในใบวางบิล (แบบแยกรายการ)
                </h3>
                <p className="text-xs text-slate-500">
                  ตรวจสอบและแก้ไขข้อมูลให้ตรงตามแบบฟอร์ม ARB ก่อนพิมพ์หรือบันทึก
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={savingLoading || selectedItemizedInvoices.length === 0}
                  onClick={handleSaveItemizedNote}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-200 transition cursor-pointer disabled:opacity-50"
                >
                  {savingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  บันทึก & สั่งพิมพ์ A4
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/70 p-4 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เลขที่ใบวางบิล (Billing No.):
                </label>
                <input
                  type="text"
                  value={itemizedBillingNo}
                  onChange={(e) => setItemizedBillingNo(e.target.value)}
                  placeholder="เช่น 202608005"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-bold text-blue-600 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  วันที่ในใบวางบิล:
                </label>
                <input
                  type="date"
                  value={itemizedBillingDate}
                  onChange={(e) => setItemizedBillingDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  นัดชำระเงินวันที่:
                </label>
                <input
                  type="text"
                  value={itemizedPaymentDueDate}
                  onChange={(e) => setItemizedPaymentDueDate(e.target.value)}
                  placeholder="เช่น ........................................... หรือระบุวันที่"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ผู้ติดต่อผู้ออกบิล / แผนก:
                </label>
                <input
                  type="text"
                  value={itemizedContactPerson}
                  onChange={(e) => setItemizedContactPerson(e.target.value)}
                  placeholder="เช่น ชื่อผู้ติดต่อ หรือ บัญชี"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เบอร์โทรศัพท์:
                </label>
                <input
                  type="text"
                  value={itemizedContactPhone}
                  onChange={(e) => setItemizedContactPhone(e.target.value)}
                  placeholder="เช่น 02-xxx-xxxx หรือ 08x-xxx-xxxx"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  E-mail:
                </label>
                <input
                  type="text"
                  value={itemizedContactEmail}
                  onChange={(e) => setItemizedContactEmail(e.target.value)}
                  placeholder="เช่น email@example.com"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            {/* Visual Live Document Preview (Page 1 Style) */}
            <div className="border border-slate-300 rounded-2xl p-8 bg-white max-w-3xl mx-auto shadow-inner text-slate-900 font-sans space-y-6">
              {/* Header */}
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold">{previewCompanyNameTh}</h2>
                <h3 className="text-sm font-semibold">{previewCompanyNameEn}</h3>
                <p className="text-xs text-slate-600">
                  {previewCompanyAddress}
                </p>
                <p className="text-xs text-slate-600">
                  เลขประจำตัวผู้เสียภาษี {previewCompanyTaxId}
                </p>
              </div>

              <div className="text-center font-bold text-xl pt-2">ใบวางบิล</div>

              {/* Document Meta */}
              <div className="flex justify-between items-start text-xs pt-2">
                <div className="space-y-1 max-w-md">
                  <div>
                    <span className="font-bold">ถึงบริษัท : </span>
                    <span>{customerDetail?.customer_name || selectedCustomer || "-"}</span>
                  </div>
                  <div>
                    <span className="font-bold">ที่อยู่ : </span>
                    <span>{customerDetail?.address || "300/152 Moo 1 T.Tasit A.Pluakdaeng Rayong 21140"}</span>
                  </div>
                  <div>
                    <span>สำนักงานใหญ่ เลขประจำตัวผู้เสียภาษี {customerDetail?.tax_id || "0215548002846"}</span>
                  </div>
                </div>

                <div className="w-36 text-right space-y-0.5">
                  <div className="flex justify-between">
                    <span>เลขที่</span>
                    <span className="font-bold">{itemizedBillingNo || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>วันที่</span>
                    <span>{formatDateThai(itemizedBillingDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Code</span>
                    <span className="font-bold">{selectedCustomer || "-"}</span>
                  </div>
                </div>
              </div>

              <div className="text-xs font-semibold text-slate-700 pt-2">
                โปรดชำระเงินตามใบส่งของต่าง ๆ ดังนี้:-
              </div>

              {/* Table */}
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <TableScrollWrapper>
                  <table className="w-full text-xs text-left border-collapse min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800">
                      <th className="py-2 px-2 text-center w-10 border-r border-slate-300">Item</th>
                      <th className="py-2 px-3 border-r border-slate-300">Invoice</th>
                      <th className="py-2 px-3 border-r border-slate-300">Date</th>
                      <th className="py-2 px-3 text-right border-r border-slate-300">Value</th>
                      <th className="py-2 px-3 text-right border-r border-slate-300">Vat</th>
                      <th className="py-2 px-3 text-right border-r border-slate-300">Total</th>
                      <th className="py-2 px-3 text-center">PO.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {selectedItemizedInvoices.map((inv, idx) => (
                      <tr key={inv.id}>
                        <td className="py-1.5 px-2 text-center border-r border-slate-300 font-sans">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-3 border-r border-slate-300 font-bold">
                          {inv.invoice_no}
                        </td>
                        <td className="py-1.5 px-3 border-r border-slate-300">
                          {inv.invoice_date?.split("-").reverse().join("/")}
                        </td>
                        <td className="py-1.5 px-3 text-right border-r border-slate-300">
                          {formatNumber(inv.amount)}
                        </td>
                        <td className="py-1.5 px-3 text-right border-r border-slate-300">
                          {formatNumber(inv.vat)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-bold border-r border-slate-300">
                          {formatNumber(inv.total)}
                        </td>
                        <td className="py-1.5 px-3 text-center font-sans">
                          {inv.po_no || ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-300 font-bold">
                      <td colSpan={3} className="py-2 px-3 text-right font-sans border-r border-slate-300">
                        Total
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-300">
                        {formatNumber(itemizedValueSum)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-300">
                        {formatNumber(itemizedVatSum)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-blue-700 border-r border-slate-300">
                        {formatNumber(itemizedTotalSum)}
                      </td>
                      <td className="py-2 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
                </TableScrollWrapper>
              </div>

              {/* Footer */}
              <div className="flex justify-between items-end text-xs pt-8">
                <div className="space-y-4">
                  <div>นัดชำระเงินวันที่ {itemizedPaymentDueDate || "..........................................."}</div>
                  <div>ลงชื่อ..............................................................</div>
                </div>

                <div className="text-right space-y-1">
                  <div className="font-bold">{itemizedContactPerson}</div>
                  <div>{itemizedContactPhone}</div>
                  <div>E-mail : {itemizedContactEmail}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 1: รายการวางบิลรวม (All Billing Notes) */}
      {/* ========================================================== */}
      {activeTab === "all" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  รวมทุกใบวางบิล (ทั้งบิลแยก และบิลรวม)
                </p>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="text-2xl font-extrabold text-slate-900">
                    {historyNotes.length}
                  </span>
                  <span className="text-xs text-slate-400">ใบ</span>
                </div>
                <p className="text-xs font-mono font-bold text-blue-600 mt-1">
                  ยอดรวม {formatNumber(historyNotes.reduce((s, n) => s + Number(n.total || 0), 0))} บาท
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <ClipboardList className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  ลูกค้า Confirm แล้ว
                </p>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="text-2xl font-extrabold text-emerald-700">
                    {historyNotes.filter((n) => n.customer_confirm_status === "confirmed").length}
                  </span>
                  <span className="text-xs text-slate-400">ใบ</span>
                </div>
                <p className="text-xs font-mono font-bold text-emerald-600 mt-1">
                  ยอดรวม {formatNumber(
                    historyNotes
                      .filter((n) => n.customer_confirm_status === "confirmed")
                      .reduce((s, n) => s + Number(n.total || 0), 0)
                  )} บาท
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  ลูกค้ายังไม่ Confirm
                </p>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="text-2xl font-extrabold text-amber-700">
                    {historyNotes.filter((n) => n.customer_confirm_status !== "confirmed").length}
                  </span>
                  <span className="text-xs text-slate-400">ใบ</span>
                </div>
                <p className="text-xs font-mono font-bold text-amber-600 mt-1">
                  ยอดรวม {formatNumber(
                    historyNotes
                      .filter((n) => n.customer_confirm_status !== "confirmed")
                      .reduce((s, n) => s + Number(n.total || 0), 0)
                  )} บาท
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-wrap gap-3 items-center justify-between">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="text"
                placeholder="ค้นหาเลขที่ใบวางบิล, รหัส/ชื่อลูกค้า, รอบบิล..."
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Filter Company */}
              <select
                value={historyCompanyFilter}
                onChange={(e) => {
                  setHistoryCompanyFilter(e.target.value);
                  setHistoryPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">ทุกบริษัท</option>
                {companies.map((c) => (
                  <option key={c.company_code} value={c.company_code}>
                    {c.company_code} - {c.company_name}
                  </option>
                ))}
              </select>

              {/* Filter Type */}
              <select
                value={historyTypeFilter}
                onChange={(e) => {
                  setHistoryTypeFilter(e.target.value);
                  setHistoryPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">ทุกรูปแบบบิล (รวมยอด & แยกรายการ)</option>
                <option value="summary">แบบรวมยอด (Summary)</option>
                <option value="itemized">แบบแยกรายการ (Itemized)</option>
              </select>

              {/* Filter Confirm Status */}
              <select
                value={historyConfirmFilter}
                onChange={(e) => {
                  setHistoryConfirmFilter(e.target.value);
                  setHistoryPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">สถานะ Confirm ทั้งหมด</option>
                <option value="confirmed">🟢 ลูกค้า Confirm แล้ว</option>
                <option value="unconfirmed">🟡 ลูกค้ายังไม่ Confirm</option>
              </select>

              <button
                onClick={fetchHistory}
                className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
                title="รีเฟรช"
              >
                <RefreshCw className={`w-4 h-4 ${historyLoading ? "animate-spin text-blue-600" : ""}`} />
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
            <TableScrollWrapper>
              <table className="w-full text-left border-collapse text-sm min-w-[950px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3.5 px-4">เลขที่ใบวางบิล</th>
                    <th className="py-3.5 px-4">รูปแบบบิล</th>
                    <th className="py-3.5 px-4">บริษัท</th>
                    <th className="py-3.5 px-4">ลูกค้า</th>
                    <th className="py-3.5 px-4">วันที่วางบิล</th>
                    <th className="py-3.5 px-4">ผู้จัดทำ</th>
                    <th className="py-3.5 px-4 text-center">สถานะลูกค้า Confirm</th>
                    <th className="py-3.5 px-4 text-right">ยอดก่อนภาษี</th>
                    <th className="py-3.5 px-4 text-right">ภาษี 7%</th>
                    <th className="py-3.5 px-4 text-right">ยอดรวมสุทธิ</th>
                    <th className="py-3.5 px-4 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyLoading ? (
                    <tr>
                      <td colSpan={11} className="py-16 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังโหลดรายการใบวางบิลรวม...
                      </td>
                    </tr>
                  ) : historyNotes.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-16 text-center text-slate-400">
                        ยังไม่มีรายการใบวางบิลในเงื่อนไขที่เลือก (สามารถกดแท็บสร้างใบวางบิลด้านบนได้)
                      </td>
                    </tr>
                  ) : (
                    historyNotes.map((note) => {
                      const isConfirmed = note.customer_confirm_status === "confirmed";
                      return (
                        <tr key={note.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                            {note.billing_no}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {note.type === "summary" ? (
                              <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                รวมยอด
                              </span>
                            ) : (
                              <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                แยกรายการ
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap">
                            {note.company_code}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-800">{note.customer_code}</div>
                            <div className="text-xs text-slate-500 truncate max-w-[200px]" title={note.customer_name}>
                              {note.customer_name}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 font-mono text-xs whitespace-nowrap">
                            {formatDateDDMMYYYY(note.billing_date)}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 text-xs whitespace-nowrap">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium"
                              title={note.created_by || undefined}
                            >
                              {note.prepared_by || note.contact_person || note.created_by || "-"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {canEditBillingNotes ? (
                              <button
                                type="button"
                                onClick={(e) => handleToggleConfirm(note, e)}
                                className={`inline-flex items-center whitespace-nowrap gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                                  isConfirmed
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                    : "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                                }`}
                                title="คลิกเพื่อเปลี่ยนสถานะ ยืนยัน / ยังไม่ยืนยัน"
                              >
                                {isConfirmed ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Confirm แล้ว</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                                    <span>ยังไม่ Confirm</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center whitespace-nowrap gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                                  isConfirmed
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {isConfirmed ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Confirm แล้ว</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                                    <span>ยังไม่ Confirm</span>
                                  </>
                                )}
                              </span>
                            )}
                            {isConfirmed && (
                              <div className="mt-1 flex flex-col items-center gap-1">
                                {note.customer_confirm_date && (
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    {note.customer_confirm_date}
                                  </div>
                                )}
                                {note.receipt_no ? (
                                  <Link
                                    href={`/receipts?searchTerm=${note.receipt_no}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition"
                                    title="คลิกเพื่อไปดูใบเสร็จรับเงิน"
                                  >
                                    <Receipt className="w-3 h-3 text-emerald-600" />
                                    <span>ออกใบเสร็จแล้ว ({note.receipt_no})</span>
                                  </Link>
                                ) : (
                                  <Link
                                    href={`/receipts?searchTerm=${encodeURIComponent(note.billing_no)}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 hover:bg-blue-100 transition shadow-2xs"
                                    title="คลิกเพื่อไปดูหน้ารายการใบเสร็จรับเงิน"
                                  >
                                    <span>ดูในรายการใบเสร็จ</span>
                                    <ArrowRight className="w-3 h-3 text-blue-600" />
                                  </Link>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-slate-700">
                            {formatNumber(note.amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-slate-700">
                            {formatNumber(note.vat)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                            {formatNumber(note.total)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Edit Button (เฉพาะ ADMIN และ AR) */}
                              {canEditBillingNotes && (
                                <button
                                  onClick={() => handleOpenEdit(note)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition cursor-pointer"
                                  title="แก้ไขยอดเงิน / รายการ Invoice"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  แก้ไข
                                </button>
                              )}

                              {/* Print A4 */}
                              <Link
                                href={`/billing-notes/${note.id}/print`}
                                target="_blank"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition"
                                title="พิมพ์เอกสาร A4"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                พิมพ์
                              </Link>

                              {/* Delete Button (เฉพาะ ADMIN และ AR) */}
                              {canEditBillingNotes && (
                                <button
                                  onClick={() => handleDeleteHistory(note.id, note.billing_no)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                  title="ลบใบวางบิล"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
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
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: แก้ไขใบวางบิล (Edit Billing Note Modal) */}
      {/* ========================================================== */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-3">
                <span className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                  <Pencil className="w-5 h-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-800">
                      แก้ไขใบวางบิล: {editingNote.billing_no}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        editingNote.type === "summary"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {editingNote.type === "summary" ? "แบบรวมยอด (Summary)" : "แบบแยกรายการ (Itemized)"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingNote.customer_code} - {editingNote.customer_name} (บริษัท {editingNote.company_code})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setEditingNote(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm text-slate-700">
              {/* Section 1: Customer Confirm Status */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  สถานะการ Confirm ของลูกค้า
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const pad = (n: number) => String(n).padStart(2, "0");
                      const nowFormatted = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
                      setEditForm((prev: any) => ({
                        ...prev,
                        customer_confirm_status: "confirmed",
                        customer_confirm_date: prev.customer_confirm_date || nowFormatted,
                      }));
                    }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
                      editForm.customer_confirm_status === "confirmed"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    ลูกค้า Confirm แล้ว
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        customer_confirm_status: "unconfirmed",
                        customer_confirm_date: "",
                      }))
                    }
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
                      editForm.customer_confirm_status === "unconfirmed"
                        ? "bg-amber-600 text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    ลูกค้ายังไม่ Confirm
                  </button>

                  {editForm.customer_confirm_status === "confirmed" && (
                    <div className="flex items-center gap-2 ml-auto">
                      <span className="text-xs text-slate-500 font-medium">วันที่ยืนยัน:</span>
                      <input
                        type="date"
                        value={editForm.customer_confirm_date || ""}
                        onChange={(e) =>
                          setEditForm((prev: any) => ({
                            ...prev,
                            customer_confirm_date: e.target.value,
                          }))
                        }
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-slate-500 mb-1">หมายเหตุการยืนยัน (ถ้ามี):</label>
                  <input
                    type="text"
                    placeholder="เช่น Cust.Confirm e. 01/09/2026 10:25 หรือ ผ่านอีเมลฝ่ายบัญชี"
                    value={editForm.customer_confirm_remark || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        customer_confirm_remark: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Section 2: ข้อมูลเอกสารหลัก */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">วันที่วางบิล</label>
                  <input
                    type="date"
                    value={editForm.billing_date || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        billing_date: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {editForm.type === "summary" ? "กำหนดชำระเงินตามใบเสร็จ" : "นัดชำระเงินวันที่"}
                  </label>
                  <input
                    type="text"
                    value={
                      editForm.type === "summary"
                        ? editForm.receipt_due_date || ""
                        : editForm.payment_due_date || ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditForm((prev: any) =>
                        editForm.type === "summary"
                          ? { ...prev, receipt_due_date: val }
                          : { ...prev, payment_due_date: val }
                      );
                    }}
                    placeholder="เช่น 30.10.2026"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Credit Term</label>
                  <input
                    type="text"
                    value={editForm.credit_term || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        credit_term: e.target.value,
                      }))
                    }
                    placeholder="เช่น Credit Term : 60 Days"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
              </div>

              {/* Section 3: แก้ยอดเงิน & แก้ Invoice */}
              {editForm.type === "summary" ? (
                /* Edit Summary Fields */
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800 text-sm">
                      แก้ไขยอดเงินรวม และข้อความสรุปบิล
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Number(editForm.amount) || 0;
                        const vat = Math.round(amt * 0.07 * 100) / 100;
                        const tot = Math.round((amt + vat) * 100) / 100;
                        setEditForm((prev: any) => ({
                          ...prev,
                          vat,
                          total: tot,
                        }));
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200 transition cursor-pointer"
                    >
                      คำนวณ VAT 7% & Total อัตโนมัติ
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ยอดก่อนภาษี (Amount / Value) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.amount ?? 0}
                        onChange={(e) => {
                          const amt = parseFloat(e.target.value) || 0;
                          const vat = Math.round(amt * 0.07 * 100) / 100;
                          const tot = Math.round((amt + vat) * 100) / 100;
                          setEditForm((prev: any) => ({
                            ...prev,
                            amount: amt,
                            vat,
                            total: tot,
                          }));
                        }}
                        className="w-full px-3 py-2 font-mono font-bold text-sm border border-slate-300 rounded-xl bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ภาษี 7% (VAT) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.vat ?? 0}
                        onChange={(e) => {
                          const vat = parseFloat(e.target.value) || 0;
                          const amt = Number(editForm.amount) || 0;
                          setEditForm((prev: any) => ({
                            ...prev,
                            vat,
                            total: Math.round((amt + vat) * 100) / 100,
                          }));
                        }}
                        className="w-full px-3 py-2 font-mono font-bold text-sm border border-slate-300 rounded-xl bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ยอดรวมสุทธิ (Total Net) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.total ?? 0}
                        onChange={(e) =>
                          setEditForm((prev: any) => ({
                            ...prev,
                            total: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="w-full px-3 py-2 font-mono font-bold text-sm border border-blue-300 rounded-xl bg-blue-50/50 text-blue-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      ข้อความสรุปยอด (Period Text)
                    </label>
                    <input
                      type="text"
                      value={editForm.period_text || ""}
                      onChange={(e) =>
                        setEditForm((prev: any) => ({
                          ...prev,
                          period_text: e.target.value,
                        }))
                      }
                      placeholder="เช่น สรุปยอดวางบิล invoice เดือน 8/2026"
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      ข้อความ Cust.Confirm ในบิล
                    </label>
                    <textarea
                      rows={2}
                      value={editForm.confirm_text || ""}
                      onChange={(e) =>
                        setEditForm((prev: any) => ({
                          ...prev,
                          confirm_text: e.target.value,
                        }))
                      }
                      placeholder="เช่น ระบุข้อความยืนยันเพิ่มเติม (จะแสดงใต้บรรทัด Cust.Confirm e.)"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-mono"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      * ข้อความนี้จะแสดงใต้บรรทัด &quot;Cust.Confirm e. วันที่&quot; ในหน้าใบวางบิลแบบ PDF เมื่อลูกค้า Confirm แล้ว (กรณี Statement Invoice หากเว้นว่างจะแสดงข้อความยืนยัน Statement ให้อัตโนมัติ)
                    </p>
                  </div>
                </div>
              ) : (
                /* Edit Itemized Invoices Table */
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">
                        รายการ Invoice ในใบวางบิล (แก้ไขเลขที่บิลและยอดเงินได้)
                      </h4>
                      <p className="text-xs text-slate-500">
                        แก้ไขเลขที่ใบแจ้งหนี้ (Invoice No.), ยอดก่อนภาษี, VAT หรือเพิ่ม/ลดรายการ
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddEditItem}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มรายการ Invoice
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <TableScrollWrapper>
                      <table className="w-full text-xs text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                          <th className="py-2 px-2 text-center w-10">#</th>
                          <th className="py-2 px-3 min-w-[150px]">เลขที่ Invoice (แก้ได้)</th>
                          <th className="py-2 px-3 w-32">วันที่</th>
                          <th className="py-2 px-3 text-right w-28">ยอดก่อนภาษี</th>
                          <th className="py-2 px-3 text-right w-24">ภาษี 7%</th>
                          <th className="py-2 px-3 text-right w-28">ยอดรวมสุทธิ</th>
                          <th className="py-2 px-2 text-center w-24">PO.</th>
                          <th className="py-2 px-2 text-center w-10">ลบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {editItems.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/60">
                            <td className="py-2 px-2 text-center font-sans text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="text"
                                value={item.invoice_no}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "invoice_no", e.target.value)
                                }
                                placeholder="เลขที่ Invoice"
                                className="w-full px-2 py-1 text-xs font-bold border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="date"
                                value={item.invoice_date || ""}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "invoice_date", e.target.value)
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-200 rounded-md bg-white focus:outline-none"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                step="0.01"
                                value={item.amount}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "amount", e.target.value)
                                }
                                className="w-full px-2 py-1 text-xs text-right border border-slate-200 rounded-md bg-white focus:outline-none font-mono"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                step="0.01"
                                value={item.vat}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "vat", e.target.value)
                                }
                                className="w-full px-2 py-1 text-xs text-right border border-slate-200 rounded-md bg-white focus:outline-none font-mono"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                step="0.01"
                                value={item.total}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "total", e.target.value)
                                }
                                className="w-full px-2 py-1 text-xs text-right font-bold border border-slate-200 rounded-md bg-blue-50/30 text-blue-700 focus:outline-none font-mono"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="text"
                                value={item.po_no || ""}
                                onChange={(e) =>
                                  handleEditItemChange(idx, "po_no", e.target.value)
                                }
                                placeholder="PO No."
                                className="w-full px-2 py-1 text-xs border border-slate-200 rounded-md bg-white focus:outline-none"
                              />
                            </td>
                            <td className="py-1 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveEditItem(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition cursor-pointer"
                                title="ลบรายการนี้"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-50 border-t-2 border-slate-300 font-bold">
                          <td colSpan={3} className="py-2.5 px-3 text-right font-sans">
                            รวมยอดทั้งหมด ({editItems.length} รายการ):
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatNumber(editForm.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatNumber(editForm.vat)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                            {formatNumber(editForm.total)}
                          </td>
                          <td colSpan={2}></td>
                        </tr>
                      </tfoot>
                    </table>
                    </TableScrollWrapper>
                  </div>
                </div>
              )}

              {/* Section 4: ข้อมูลติดต่อ & หมายเหตุ */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ผู้ติดต่อ / ฝ่ายบัญชี
                  </label>
                  <input
                    type="text"
                    value={editForm.contact_person || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        contact_person: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">เบอร์โทรศัพท์</label>
                  <input
                    type="text"
                    value={editForm.contact_phone || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        contact_phone: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">อีเมลติดต่อ</label>
                  <input
                    type="text"
                    value={editForm.contact_email || ""}
                    onChange={(e) =>
                      setEditForm((prev: any) => ({
                        ...prev,
                        contact_email: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">หมายเหตุเพิ่มเติม</label>
                <textarea
                  rows={2}
                  value={editForm.notes || ""}
                  onChange={(e) =>
                    setEditForm((prev: any) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
                  placeholder="ระบุหมายเหตุเพิ่มเติม (ถ้ามี)..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setEditingNote(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition font-medium text-xs cursor-pointer"
              >
                ยกเลิก
              </button>

              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {editSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    กำลังบันทึก...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    บันทึกการแก้ไข
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BillingNotesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
          กำลังโหลดหน้าระบบใบวางบิล...
        </div>
      }
    >
      <BillingNotesContent />
    </Suspense>
  );
}
