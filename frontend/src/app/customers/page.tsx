"use client";

import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { Loader2, Users, Search, Download, Upload, Plus, Edit, Trash2, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Receipt, DollarSign, Calendar, FileSpreadsheet, FileText, CheckCircle2, Mail, Building2, Star } from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface EnvelopeAddressItem {
  id?: number;
  item_no?: number | null;
  customer_code: string;
  customer_name: string;
  address_line1: string | null;
  address_line2: string | null;
  contact_person: string | null;
  doc_type: string | null;
  extra_note: string | null;
  is_default: boolean;
}

interface CustomerData {
  id: number;
  customer_code: string;
  customer_name: string;
  address_street1: string | null;
  address_street2: string | null;
  address_street3?: string | null;
  zip_code: string | null;
  city: string | null;
  county: string | null;
  group_name: string | null;
  act: boolean;
  address: string | null;
  state_tax: string | null;
  tax_id: string | null;
  customer_branch?: string | null;
  bank_name: string | null;
  branch: string | null;
  bank_account_no: string | null;
  payment_due_day: number | null;
  payment_month_offset: number | null;
  payment_weekend_rule: string | null;
  credit_terms_code?: string | null;
  receipt_date_rule?: string | null;
  receipt_fixed_day?: number | null;
  receipt_weekend_rule?: string | null;
  payment_terms_mode?: string | null;
  cutoff_day_1?: number | null;
  payment_due_day_2?: number | null;
  payment_month_offset_2?: number | null;
  bi_monthly_company_code?: string | null;
  billing_receiver?: string | null;
  contact_person?: string | null;
  shipping_address?: string | null;
  envelope_remark?: string | null;
  billing_method?: string;
  receipt_layout?: 'itemized' | 'summary';
  needs_envelope?: boolean;
  createdAt: string;
}

const hasMethod = (methodStr: string | undefined | null, target: string): boolean => {
  if (!methodStr) return target === "billing_note_summary";
  if (methodStr === "both") return target === "statement" || target === "billing_note_summary";
  return methodStr.split(",").map((s) => s.trim()).includes(target);
};

const toggleMethod = (currentStr: string | undefined | null, target: string): string => {
  let list = currentStr ? currentStr.split(",").map((s) => s.trim()).filter(Boolean) : ["billing_note_summary"];
  if (currentStr === "both") {
    list = ["statement", "billing_note_summary"];
  }
  if (list.includes(target)) {
    const next = list.filter((item) => item !== target);
    return next.length > 0 ? next.join(",") : target;
  } else {
    return [...list, target].join(",");
  }
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterBillingMethod, setFilterBillingMethod] = useState<string>("all");
  
  // Sorting
  const [sortConfig, setSortConfig] = useState<{ key: keyof CustomerData, direction: "asc" | "desc" } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const itemsPerPage = 100;

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<CustomerData>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [banks, setBanks] = useState<any[]>([]);

  // Envelope Address states
  const [allEnvelopes, setAllEnvelopes] = useState<EnvelopeAddressItem[]>([]);
  const [customerEnvelopes, setCustomerEnvelopes] = useState<EnvelopeAddressItem[]>([]);
  const [isEnvelopeFormOpen, setIsEnvelopeFormOpen] = useState(false);
  const [editingEnvelopeId, setEditingEnvelopeId] = useState<number | null>(null);
  const [isSavingEnvelope, setIsSavingEnvelope] = useState(false);
  const [envelopeForm, setEnvelopeForm] = useState<EnvelopeAddressItem>({
    customer_code: "",
    customer_name: "",
    address_line1: "",
    address_line2: "",
    contact_person: "",
    doc_type: "(ใบเสร็จรับเงินต้นฉบับ)",
    extra_note: "",
    is_default: true,
  });
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchCustomers();
    fetchBanks();
    fetchAllEnvelopes();
  }, []);

  const fetchAllEnvelopes = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/envelopes`);
      setAllEnvelopes(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch envelopes:", error);
    }
  };

  const fetchCustomerEnvelopes = async (customerCode: string) => {
    if (!customerCode) {
      setCustomerEnvelopes([]);
      return;
    }
    try {
      const res = await axios.get(`${API_URL}/api/envelopes`, {
        params: { customer_code: customerCode, exact: "true" }
      });
      setCustomerEnvelopes(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch customer envelopes:", error);
    }
  };

  const getCustomerEnvelopesFromCache = (customerCode: string): EnvelopeAddressItem[] => {
    const code = (customerCode || "").trim().toUpperCase();
    if (!code) return [];
    return allEnvelopes.filter(e => {
      const envCode = (e.customer_code || "").trim().toUpperCase();
      return envCode === code || envCode.startsWith(`${code} `);
    });
  };

  const fetchBanks = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/banks`);
      setBanks(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch banks:", error);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/customers`);
      setCustomers(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch customers:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const envRes = await axios
        .get(`${API_URL}/api/envelopes`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        .catch(() => ({ data: { data: [] } }));
      const allEnvelopes: EnvelopeAddressItem[] = envRes.data?.data || [];

      const defaultEnvByCustomer = new Map<string, EnvelopeAddressItem>();
      for (const env of allEnvelopes) {
        const key = String(env.customer_code || "").trim().toUpperCase();
        if (!key) continue;
        if (!defaultEnvByCustomer.has(key) || env.is_default) {
          defaultEnvByCustomer.set(key, env);
        }
      }

      const formatBillingMethodLabel = (m?: string) => {
        const parts: string[] = [];
        if (hasMethod(m, "statement")) parts.push("Statement");
        if (hasMethod(m, "billing_note_summary")) parts.push("วางบิลรวมยอด");
        if (hasMethod(m, "billing_note_itemized")) parts.push("วางบิลแยกรายการ");
        return parts.join(", ") || (m || "");
      };

      const exportData = customers.map((c) => {
        const env = defaultEnvByCustomer.get(String(c.customer_code || "").trim().toUpperCase());
        const envSummary = env
          ? [env.customer_name, env.address_line1, env.address_line2, env.contact_person].filter(Boolean).join(" | ")
          : "";

        return {
          "Customer_Code": c.customer_code,
          "Customer_Name": c.customer_name,
          "Group_Name": c.group_name || "",
          "Act": c.act ? "Yes" : "No",
          "AddressStreet1": c.address_street1 || "",
          "AddressStreet2": c.address_street2 || "",
          "AddressStreet3": c.address_street3 || "",
          "Zip_Code": c.zip_code || "",
          "City": c.city || "",
          "Country": c.county || "",
          "Address": c.address || "",
          "State_Tax": c.state_tax || "",
          "Tax_ID": c.tax_id || "",
          "Customer_Branch": c.customer_branch || "",
          "Billing_Receiver": c.billing_receiver || "",
          "Contact_Person": c.contact_person || "",
          "Billing_Method": formatBillingMethodLabel(c.billing_method),
          "Receipt_Layout": c.receipt_layout === "summary" ? "รวมยอด (Summary)" : "แยกรายการ (Itemized)",
          "Payment_Terms_Mode": c.payment_terms_mode === "bi_monthly" ? "แบ่ง 2 งวด" : "รอบเดียว",
          "Credit_Term_Code": c.credit_terms_code || "",
          "Payment_Due_Day": c.payment_due_day ?? "",
          "Payment_Month_Offset": c.payment_month_offset ?? "",
          "Payment_Weekend_Rule": c.payment_weekend_rule || "",
          "Cutoff_Day_1": c.cutoff_day_1 ?? "",
          "Payment_Due_Day_2": c.payment_due_day_2 ?? "",
          "Payment_Month_Offset_2": c.payment_month_offset_2 ?? "",
          "Bi_Monthly_Company_Code": c.bi_monthly_company_code || "",
          "Receipt_Date_Rule": c.receipt_date_rule || "",
          "Receipt_Fixed_Day": c.receipt_fixed_day ?? "",
          "Receipt_Weekend_Rule": c.receipt_weekend_rule || "",
          "Shipping_Address": c.shipping_address || "",
          "Envelope_Remark": c.envelope_remark || "",
          "Needs_Envelope": c.needs_envelope === false ? "No" : "Yes",
          "Default_Envelope_Address": envSummary,
        };
      });

      const envelopeExportData = allEnvelopes.map((e) => ({
        "Customer_Code": e.customer_code,
        "Recipient_Name": e.customer_name,
        "Address_Line1": e.address_line1 || "",
        "Address_Line2": e.address_line2 || "",
        "Contact_Person": e.contact_person || "",
        "Doc_Type": e.doc_type || "",
        "Extra_Note": e.extra_note || "",
        "Is_Default": e.is_default ? "Yes" : "No",
      }));

      const xlsx = await import("xlsx");
      const workbook = xlsx.utils.book_new();
      const worksheet = xlsx.utils.json_to_sheet(exportData);
      xlsx.utils.book_append_sheet(workbook, worksheet, "Customers");

      if (envelopeExportData.length > 0) {
        const envSheet = xlsx.utils.json_to_sheet(envelopeExportData);
        xlsx.utils.book_append_sheet(workbook, envSheet, "Envelope_Addresses");
      }

      xlsx.writeFile(workbook, "Customers_Export.xlsx");
    } catch (err) {
      console.error("Export error:", err);
      alert("เกิดข้อผิดพลาดในการส่งออกไฟล์ Excel");
    }
  };

  const handleDownloadTemplate = async () => {
    const templateData = [{
      "Customer_Code": "CUST-001",
      "Customer_Name": "บริษัท ตัวอย่าง จำกัด",
      "Group_Name": "VIP",
      "Act": "Yes",
      "AddressStreet1": "123 ซอย สุขุมวิท 1",
      "AddressStreet2": "แขวงคลองเตยเหนือ",
      "AddressStreet3": "เขตวัฒนา กรุงเทพฯ",
      "Zip_Code": "10110",
      "City": "วัฒนา",
      "Country": "TH",
      "Address": "123 ซอย สุขุมวิท 1 แขวงคลองเตยเหนือ เขตวัฒนา กรุงเทพฯ 10110",
      "State_Tax": "00000",
      "Tax_ID": "0105555555555",
      "Customer_Branch": "00000",
      "Billing_Receiver": "แผนกบัญชี",
      "Contact_Person": "คุณสมชาย",
      "Billing_Method": "วางบิลรวมยอด",
      "Receipt_Layout": "แยกรายการ (Itemized)",
      "Payment_Terms_Mode": "รอบเดียว",
      "Credit_Term_Code": "30EOM",
      "Payment_Due_Day": 30,
      "Payment_Month_Offset": 1,
      "Payment_Weekend_Rule": "shift_friday",
      "Cutoff_Day_1": 15,
      "Payment_Due_Day_2": 30,
      "Payment_Month_Offset_2": 1,
      "Bi_Monthly_Company_Code": "",
      "Receipt_Date_Rule": "today",
      "Receipt_Fixed_Day": 30,
      "Receipt_Weekend_Rule": "shift_friday",
      "Shipping_Address": "",
      "Envelope_Remark": "",
      "Needs_Envelope": "Yes"
    }];

    const guideData = [
      { "คอลัมน์ (Column)": "Customer_Code", "คำอธิบาย": "รหัสลูกค้า (จำเป็นต้องกรอก ใช้จับคู่เพิ่มใหม่/อัปเดต)", "ตัวอย่างค่า": "CLH02" },
      { "คอลัมน์ (Column)": "Customer_Name", "คำอธิบาย": "ชื่อบริษัท/ลูกค้า", "ตัวอย่างค่า": "บริษัท ตัวอย่าง จำกัด" },
      { "คอลัมน์ (Column)": "Act", "คำอธิบาย": "สถานะใช้งาน", "ตัวอย่างค่า": "Yes หรือ No" },
      { "คอลัมน์ (Column)": "State_Tax", "คำอธิบาย": "รหัสสาขา (เช่น สำนักงานใหญ่ = 00000)", "ตัวอย่างค่า": "00000" },
      { "คอลัมน์ (Column)": "Billing_Method", "คำอธิบาย": "รูปแบบวางบิล (ใส่ได้หลายค่าคั่นด้วยจุลภาค)", "ตัวอย่างค่า": "Statement, วางบิลรวมยอด, วางบิลแยกรายการ" },
      { "คอลัมน์ (Column)": "Receipt_Layout", "คำอธิบาย": "รูปแบบพิมพ์ PDF ใบเสร็จ", "ตัวอย่างค่า": "แยกรายการ (Itemized) หรือ รวมยอด (Summary)" },
      { "คอลัมน์ (Column)": "Payment_Terms_Mode", "คำอธิบาย": "รอบการจ่ายเงิน", "ตัวอย่างค่า": "รอบเดียว หรือ แบ่ง 2 งวด" },
      { "คอลัมน์ (Column)": "Needs_Envelope", "คำอธิบาย": "รับซองจดหมายตอนพิมพ์ PDF ใบเสร็จหรือไม่", "ตัวอย่างค่า": "Yes (รับซอง) หรือ No (เฉพาะใบเสร็จ)" },
    ];

    try {
      const xlsx = await import("xlsx");
      const worksheet = xlsx.utils.json_to_sheet(templateData);
      const guideSheet = xlsx.utils.json_to_sheet(guideData);
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, worksheet, "Customers");
      xlsx.utils.book_append_sheet(workbook, guideSheet, "Instructions");
      xlsx.writeFile(workbook, "Customer_Template.xlsx");
    } catch (err) {
      console.error("Template error:", err);
      alert("เกิดข้อผิดพลาดในการโหลดไฟล์แม่แบบ");
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    setIsUploading(true);
    try {
      const res = await axios.post(`${API_URL}/api/customers/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      alert(res.data.message);
      fetchCustomers();
    } catch (error: any) {
      console.error("Upload error:", error);
      alert(error.response?.data?.error || "เกิดข้อผิดพลาดในการอัปโหลดไฟล์");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("คุณต้องการลบลูกค้านี้ใช่หรือไม่?")) return;
    try {
      await axios.delete(`${API_URL}/api/customers/${id}`);
      fetchCustomers();
    } catch (error) {
      console.error("Delete error:", error);
      alert("เกิดข้อผิดพลาดในการลบลูกค้า");
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setCustomerEnvelopes([]);
    setIsEnvelopeFormOpen(false);
    setEditingEnvelopeId(null);
    setFormData({
      customer_code: "", customer_name: "", address_street1: "", address_street2: "", address_street3: "", zip_code: "",
      city: "", county: "", group_name: "", act: false, address: "", state_tax: "",
      tax_id: "", customer_branch: "", bank_name: "", branch: "", bank_account_no: "",
      billing_receiver: "", contact_person: "",
      billing_method: "billing_note_summary",
      receipt_layout: "itemized",
      needs_envelope: true,
      payment_due_day: null, payment_month_offset: 1, payment_weekend_rule: "shift_friday", credit_terms_code: "",
      receipt_date_rule: "today", receipt_fixed_day: 30, receipt_weekend_rule: "shift_friday",
      payment_terms_mode: "single", cutoff_day_1: 15, payment_due_day_2: 30, payment_month_offset_2: 1
    });
    setIsModalOpen(true);
  };

  const openEditModal = (customer: CustomerData) => {
    setEditingId(customer.id);
    setIsEnvelopeFormOpen(false);
    setEditingEnvelopeId(null);
    setFormData({ 
      ...customer,
      billing_receiver: customer.billing_receiver || "",
      contact_person: customer.contact_person || "",
      billing_method: customer.billing_method || "billing_note_summary",
      receipt_layout: customer.receipt_layout || "itemized",
      needs_envelope: customer.needs_envelope !== false,
      receipt_date_rule: customer.receipt_date_rule || "today",
      receipt_fixed_day: customer.receipt_fixed_day || 30,
      receipt_weekend_rule: customer.receipt_weekend_rule || "shift_friday",
      payment_terms_mode: customer.payment_terms_mode || "single",
      cutoff_day_1: customer.cutoff_day_1 || 15,
      payment_due_day_2: customer.payment_due_day_2 || 30,
      payment_month_offset_2: customer.payment_month_offset_2 !== null && customer.payment_month_offset_2 !== undefined ? customer.payment_month_offset_2 : 1
    });
    fetchCustomerEnvelopes(customer.customer_code);
    setIsModalOpen(true);
  };

  const buildEnvelopePreset = (presetType?: "customer" | "bank", isFirst = false): EnvelopeAddressItem => {
    const code = (formData.customer_code || "").trim().toUpperCase();
    if (presetType === "bank") {
      return {
        customer_code: code,
        customer_name: "E-Channal Transactional Section (CMB Fl.30 ใบเสร็จ)",
        address_line1: "ธนาคารกรุงศรีอยุธยา จำกัด (มหาชน)",
        address_line2: "1222 ถนนพระรามที่ 3 แขวงบางโพงพาง เขตยานนาวา",
        contact_person: "กรุงเทพฯ 10120 โทร.02-2663011 ต่อ 25017,25191",
        doc_type: `(ใบเสร็จรับเงินต้นฉบับ ${formData.customer_name || ""})`.trim(),
        extra_note: "",
        is_default: isFirst,
      };
    }
    if (presetType === "customer") {
      return {
        customer_code: code,
        customer_name: formData.customer_name || "",
        address_line1: formData.address_street1 || formData.address || "",
        address_line2: [formData.address_street2, formData.city, formData.county, formData.zip_code].filter(Boolean).join(" "),
        contact_person: formData.contact_person || formData.billing_receiver || "แผนกบัญชีและการเงิน",
        doc_type: "(ใบเสร็จรับเงินต้นฉบับ)",
        extra_note: "",
        is_default: isFirst,
      };
    }
    return {
      customer_code: code,
      customer_name: formData.customer_name || "",
      address_line1: "",
      address_line2: "",
      contact_person: formData.contact_person || "แผนกบัญชีและการเงิน",
      doc_type: "(ใบเสร็จรับเงินต้นฉบับ)",
      extra_note: "",
      is_default: isFirst,
    };
  };

  // กดปุ่ม + เพิ่มที่อยู่ซอง แล้วเด้งการ์ดกรอกเพิ่มทันที (เพิ่มได้หลายรายการพร้อมกันแล้วกดบันทึกทีเดียว)
  const handleOpenAddEnvelopeForm = (presetType?: "customer" | "bank") => {
    setFormData((prev) => ({ ...prev, needs_envelope: true }));
    setCustomerEnvelopes((prev) => [
      ...prev,
      buildEnvelopePreset(presetType, prev.length === 0),
    ]);
  };

  const handleUpdateEnvelopeCard = (idx: number, patch: Partial<EnvelopeAddressItem>) => {
    setCustomerEnvelopes((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleApplyPresetToCard = (idx: number, presetType: "customer" | "bank") => {
    setCustomerEnvelopes((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...buildEnvelopePreset(presetType, item.is_default),
              id: item.id,
              customer_code: item.customer_code || (formData.customer_code || "").trim().toUpperCase(),
            }
          : item
      )
    );
  };

  const handleSetDefaultEnvelopeIdx = (idx: number) => {
    setCustomerEnvelopes((prev) =>
      prev.map((item, i) => ({ ...item, is_default: i === idx }))
    );
  };

  const handleRemoveEnvelopeIdx = (idx: number) => {
    setCustomerEnvelopes((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((e) => e.is_default)) {
        next[0] = { ...next[0], is_default: true };
      }
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customer_code || !formData.customer_name) {
      alert("กรุณากรอกรหัสลูกค้าและชื่อลูกค้า");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingId) {
        await axios.put(`${API_URL}/api/customers/${editingId}`, formData);
      } else {
        await axios.post(`${API_URL}/api/customers`, formData);
      }

      // บันทึกที่อยู่หน้าซองทั้งหมดของลูกค้ารายนี้พร้อมกันในครั้งเดียว
      const code = (formData.customer_code || "").trim().toUpperCase();
      if (code) {
        await axios.put(`${API_URL}/api/envelopes/sync/${encodeURIComponent(code)}`, {
          envelopes: customerEnvelopes.map((env) => ({
            ...env,
            customer_code: (env.customer_code || code).trim().toUpperCase(),
          })),
        });
      }

      alert(editingId ? "อัปเดตข้อมูลสำเร็จ" : "เพิ่มข้อมูลสำเร็จ");
      setIsModalOpen(false);
      fetchCustomers();
      fetchAllEnvelopes();
    } catch (error: any) {
      console.error("Save error:", error);
      alert(error.response?.data?.error || "เกิดข้อผิดพลาดในการบันทึกข้อมูล");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSort = (key: keyof CustomerData) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof CustomerData) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ChevronUp size={14} className="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />;
    }
    return sortConfig.direction === "asc" 
      ? <ChevronUp size={14} className="text-blue-600" /> 
      : <ChevronDown size={14} className="text-blue-600" />;
  };

  // Filter Data
  const filtered = customers.filter((c) => {
    if (filterBillingMethod !== "all") {
      if (filterBillingMethod === "both") {
        const hasStmt = hasMethod(c.billing_method, "statement");
        const hasBn = hasMethod(c.billing_method, "billing_note_summary") || hasMethod(c.billing_method, "billing_note_itemized");
        if (!hasStmt || !hasBn) return false;
      } else {
        if (!hasMethod(c.billing_method, filterBillingMethod)) return false;
      }
    }
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.customer_code.toLowerCase().includes(term) ||
      c.customer_name.toLowerCase().includes(term) ||
      (c.group_name && c.group_name.toLowerCase().includes(term))
    );
  });

  // Sort Data
  const sortedAndFiltered = [...filtered].sort((a, b) => {
    // 1. Sort by Act (Yes first) if not explicitly sorting by something else that overrides it
    // Actually, let's always prioritize 'act' if sortConfig is null, or prioritize 'act' first.
    if (!sortConfig) {
      if (a.act && !b.act) return -1;
      if (!a.act && b.act) return 1;
      return 0;
    }
    
    // If they explicitly click a column, sort by that column
    const aValue = String(a[sortConfig.key] || "").toLowerCase();
    const bValue = String(b[sortConfig.key] || "").toLowerCase();

    if (aValue < bValue) return sortConfig.direction === "asc" ? -1 : 1;
    if (aValue > bValue) return sortConfig.direction === "asc" ? 1 : -1;
    
    // Fallback to Act sorting
    if (a.act && !b.act) return -1;
    if (!a.act && b.act) return 1;
    
    return 0;
  });

  // Pagination Data
  const totalPages = Math.ceil(sortedAndFiltered.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentData = sortedAndFiltered.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const goToPage = (page: number) => {
    const validPage = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(validPage);
  };

  const handlePageInputSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const pageNum = parseInt(pageInput, 10);
      if (!isNaN(pageNum)) {
        goToPage(pageNum);
      } else {
        setPageInput(String(currentPage));
      }
    }
  };

  return (
    <div className="p-8">
      {/* Header & Actions */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">รายชื่อลูกค้า</h1>
          <p className="text-gray-500 text-sm mt-1">
            ค้นพบ {sortedAndFiltered.length} รายการ จากทั้งหมด {customers.length} รายการ
          </p>
        </div>
        <div className="flex gap-3">
          <input 
            type="file" 
            accept=".xlsx, .xls, .csv" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleImport}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg font-medium transition-colors"
          >
            {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {isUploading ? "กำลังนำเข้า..." : "นำเข้า Excel"}
          </button>
          
          <button
            onClick={handleDownloadTemplate}
            className="flex items-center gap-2 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 px-4 py-2 rounded-lg font-medium transition-colors border border-yellow-200"
          >
            <Download size={16} />
            ฟอร์มตัวอย่าง
          </button>

          <button
            onClick={handleExport}
            className="flex items-center gap-2 bg-green-50 hover:bg-green-100 text-green-700 px-4 py-2 rounded-lg font-medium transition-colors border border-green-200"
          >
            <Download size={16} />
            ส่งออก Excel
          </button>
          
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
          >
            <Plus size={16} />
            เพิ่มลูกค้า
          </button>
        </div>
      </div>

      {/* Search & Billing Method Filter */}
      <div className="mb-6 flex flex-wrap gap-3 items-center justify-between">
        <div className="relative max-w-md w-full">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหารหัสลูกค้า, ชื่อลูกค้า, กลุ่ม..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1); // Reset page on search
            }}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">รูปแบบการวางบิล:</span>
          <select
            value={filterBillingMethod}
            onChange={(e) => {
              setFilterBillingMethod(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-700 font-medium cursor-pointer shadow-xs"
          >
            <option value="all">ทั้งหมดทุกรูปแบบ</option>
            <option value="statement">📄 มี Statement Invoice</option>
            <option value="billing_note_summary">📑 มี ใบวางบิลรวม (Summary)</option>
            <option value="billing_note_itemized">📋 มี ใบวางบิลแยก (Itemized)</option>
            <option value="both">📑+📄 รับทั้ง 2 แบบ (Statement + วางบิล)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-500">
            <Loader2 className="animate-spin mb-2" size={32} />
            <p>กำลังโหลดข้อมูล...</p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-400">
            <Users size={48} className="mb-4 text-gray-200" />
            <p className="text-lg font-medium text-gray-500">
              {searchTerm ? "ไม่พบข้อมูลที่ค้นหา" : "ยังไม่มีข้อมูลลูกค้า"}
            </p>
          </div>
        ) : (
          <>
            <TableScrollWrapper className="flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap min-w-[1100px]">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-100 select-none">
                  <tr>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('customer_code')}
                    >
                      <div className="flex items-center gap-1">
                        รหัสลูกค้า {getSortIcon('customer_code')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('customer_name')}
                    >
                      <div className="flex items-center gap-1">
                        ชื่อลูกค้า {getSortIcon('customer_name')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('act')}
                    >
                      <div className="flex items-center justify-center gap-1">
                        สถานะ {getSortIcon('act')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('group_name')}
                    >
                      <div className="flex items-center gap-1">
                        กลุ่ม (Group) {getSortIcon('group_name')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('city')}
                    >
                      <div className="flex items-center gap-1">
                        เมือง/เขต {getSortIcon('city')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('county')}
                    >
                      <div className="flex items-center gap-1">
                        ประเทศ {getSortIcon('county')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('tax_id')}
                    >
                      <div className="flex items-center gap-1">
                        เลขประจำตัวผู้เสียภาษี {getSortIcon('tax_id')}
                      </div>
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('billing_receiver')}
                    >
                      <div className="flex items-center gap-1">
                        ผู้รับใบวางบิล/ใบเสร็จ {getSortIcon('billing_receiver')}
                      </div>
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-700">
                      ที่อยู่ซองจดหมาย (Envelope)
                    </th>
                    <th 
                      className="px-4 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('billing_method')}
                    >
                      <div className="flex items-center gap-1">
                        รูปแบบการวางบิล {getSortIcon('billing_method')}
                      </div>
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-700">
                      วันออกใบเสร็จ
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-700">
                      เงื่อนไขชำระเงิน
                    </th>
                    <th className="px-4 py-3 font-medium text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {currentData.map((customer) => (
                    <tr key={customer.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-blue-600">{customer.customer_code}</td>
                      <td className="px-4 py-3 text-gray-700 truncate max-w-[250px]" title={customer.customer_name}>
                        {customer.customer_name}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${customer.act ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                          {customer.act ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500">{customer.group_name || "-"}</td>
                      <td className="px-4 py-3 text-gray-500">{customer.city || "-"}</td>
                      <td className="px-4 py-3 text-gray-500">{customer.county || "-"}</td>
                      <td className="px-4 py-3 text-gray-500">{customer.tax_id || "-"}</td>
                      <td className="px-4 py-3 text-xs">
                        {customer.billing_receiver || customer.contact_person ? (
                          <div className="flex flex-col">
                            {customer.billing_receiver && (
                              <span className="font-semibold text-gray-800">{customer.billing_receiver}</span>
                            )}
                            {customer.contact_person && (
                              <span className="text-[11px] text-gray-500">ติดต่อ: {customer.contact_person}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs max-w-[240px]">
                        {(() => {
                          const custEnvs = getCustomerEnvelopesFromCache(customer.customer_code);
                          if (custEnvs.length === 0) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px] font-medium">
                                🏢 ตามที่อยู่ลูกค้าหลัก
                              </span>
                            );
                          }
                          const primary = custEnvs.find(e => e.is_default) || custEnvs[0];
                          const isBank = /ธนาคาร|bank/i.test(`${primary.customer_name} ${primary.address_line1} ${primary.address_line2}`);
                          return (
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  isBank
                                    ? "bg-amber-50 text-amber-800 border-amber-300"
                                    : "bg-sky-50 text-sky-800 border-sky-200"
                                }`}>
                                  {isBank ? "🏦 ส่งไปที่ธนาคาร" : "✉️ ที่อยู่ซองเฉพาะ"}
                                </span>
                                {custEnvs.length > 1 && (
                                  <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-semibold">
                                    {custEnvs.length} ที่อยู่
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-gray-700 font-medium truncate" title={`${primary.customer_name} ${primary.address_line1 || ""}`}>
                                {primary.address_line1 || primary.customer_name}
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {hasMethod(customer.billing_method, "statement") && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200 shadow-2xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-600"></span>
                              Statement
                            </span>
                          )}
                          {hasMethod(customer.billing_method, "billing_note_summary") && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                              วางบิลรวม
                            </span>
                          )}
                          {hasMethod(customer.billing_method, "billing_note_itemized") && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-800 border border-teal-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-teal-600"></span>
                              วางบิลแยก
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex flex-col gap-1 items-start">
                          {customer.receipt_date_rule === 'fixed_day' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium border border-blue-200">
                              Fix วันที่ {customer.receipt_fixed_day || 30}
                            </span>
                          ) : customer.receipt_date_rule === 'end_of_month' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-200">
                              วันสิ้นเดือน
                            </span>
                          ) : customer.receipt_date_rule === 'today' ? (
                            <span className="text-gray-600 font-medium">วันปัจจุบัน</span>
                          ) : (
                            <span className="text-gray-400">ตามวันวางบิล</span>
                          )}
                          <span className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                            customer.receipt_layout === 'summary'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {customer.receipt_layout === 'summary' ? '📑 พิมพ์รวมยอด' : '📋 พิมพ์แยกรายการ'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {customer.payment_terms_mode === 'bi_monthly' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-medium border border-emerald-200">
                            <span>2 งวด ({customer.payment_due_day || 15}, {customer.payment_due_day_2 || 30})</span>
                            {customer.bi_monthly_company_code ? (
                              <span className="flex items-center gap-1">
                                {customer.bi_monthly_company_code.split(',').map((c) => (
                                  <span key={c.trim()} className="bg-emerald-200 text-emerald-900 px-1 py-0.2 rounded text-[10px] font-bold">
                                    {c.trim()}
                                  </span>
                                ))}
                              </span>
                            ) : (
                              <span className="bg-emerald-100 text-emerald-700 px-1 py-0.2 rounded text-[10px] font-bold">
                                ทุกบริษัท
                              </span>
                            )}
                          </span>
                        ) : customer.credit_terms_code || customer.payment_due_day ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {customer.credit_terms_code && (
                              <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-200">
                                {customer.credit_terms_code}
                              </span>
                            )}
                            {customer.payment_due_day ? (
                              <span className="text-gray-600">
                                วันที่ {customer.payment_due_day} {customer.payment_month_offset === 0 ? '(เดือนนี้)' : `(+${customer.payment_month_offset || 1} ด.)`}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex justify-center gap-2">
                          <button 
                            onClick={() => openEditModal(customer)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors"
                            title="แก้ไข"
                          >
                            <Edit size={16} />
                          </button>
                          <button 
                            onClick={() => handleDelete(customer.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                            title="ลบ"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScrollWrapper>

            {/* Pagination Controls */}
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between bg-white text-sm text-gray-500">
              <div>
                แสดง {startIndex + 1} ถึง {Math.min(startIndex + itemsPerPage, sortedAndFiltered.length)} จากทั้งหมด {sortedAndFiltered.length} รายการ
              </div>
              
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span>หน้า</span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onKeyDown={handlePageInputSubmit}
                    onBlur={() => {
                      const pageNum = parseInt(pageInput, 10);
                      if (!isNaN(pageNum)) goToPage(pageNum);
                      else setPageInput(String(currentPage));
                    }}
                    className="w-16 px-2 py-1 text-center border border-gray-200 rounded-md focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                  <span>จาก {totalPages}</span>
                </div>
                
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal Add/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">
                {editingId ? "แก้ไขข้อมูลลูกค้า" : "เพิ่มลูกค้าใหม่"}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto">
              <form id="customerForm" onSubmit={handleSave} className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">รหัสลูกค้า *</label>
                  <input
                    required
                    disabled={!!editingId}
                    type="text"
                    value={formData.customer_code || ""}
                    onChange={e => setFormData({...formData, customer_code: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                  />
                </div>
                
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อลูกค้า *</label>
                  <input
                    required
                    type="text"
                    value={formData.customer_name || ""}
                    onChange={e => setFormData({...formData, customer_name: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">กลุ่ม (Group Name)</label>
                  <input
                    type="text"
                    value={formData.group_name || ""}
                    onChange={e => setFormData({...formData, group_name: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ที่อยู่บรรทัดที่ 1</label>
                  <textarea
                    rows={2}
                    value={formData.address_street1 || ""}
                    onChange={e => setFormData({...formData, address_street1: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ที่อยู่บรรทัดที่ 2 (Address 2)</label>
                  <textarea
                    rows={2}
                    value={formData.address_street2 || ""}
                    onChange={e => setFormData({...formData, address_street2: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ที่อยู่บรรทัดที่ 3 (Address 3)</label>
                  <textarea
                    rows={2}
                    value={formData.address_street3 || ""}
                    onChange={e => setFormData({...formData, address_street3: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>



                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">รหัสไปรษณีย์</label>
                  <input
                    type="text"
                    value={formData.zip_code || ""}
                    onChange={e => setFormData({...formData, zip_code: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">เมือง (City)</label>
                  <input
                    type="text"
                    value={formData.city || ""}
                    onChange={e => setFormData({...formData, city: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ประเทศ (Country/County)</label>
                  <input
                    type="text"
                    value={formData.county || ""}
                    onChange={e => setFormData({...formData, county: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-2">สถานะ (Act)</label>
                  <label className="inline-flex items-center cursor-pointer">
                    <div className="relative">
                      <input 
                        type="checkbox" 
                        className="sr-only"
                        checked={!!formData.act}
                        onChange={e => setFormData({...formData, act: e.target.checked})}
                      />
                      <div className={`block w-10 h-6 rounded-full transition-colors ${formData.act ? 'bg-blue-600' : 'bg-gray-300'}`}></div>
                      <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${formData.act ? 'transform translate-x-4' : ''}`}></div>
                    </div>
                    <span className="ml-3 text-sm font-medium text-gray-700">
                      {formData.act ? 'Active' : 'Inactive'}
                    </span>
                  </label>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">ภาษีแห่งรัฐ (State Tax)</label>
                  <input
                    type="text"
                    value={formData.state_tax || ""}
                    onChange={e => setFormData({...formData, state_tax: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">เลขประจำตัวผู้เสียภาษี (Tax ID)</label>
                  <input
                    type="text"
                    value={formData.tax_id || ""}
                    onChange={e => setFormData({...formData, tax_id: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">สาขาของลูกค้า (Branch)</label>
                  <input
                    type="text"
                    placeholder="เช่น 00000 หรือ 00001"
                    value={formData.customer_branch || ""}
                    onChange={e => setFormData({...formData, customer_branch: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    ผู้รับใบวางบิล / ใบเสร็จรับเงิน
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น ฝ่ายบัญชี, คุณกมลรัตน์"
                    value={formData.billing_receiver || ""}
                    onChange={e => setFormData({...formData, billing_receiver: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-[11px] text-gray-400 mt-0.5">ใช้ตั้งต้นในช่อง "ระบุผู้รับใบเสร็จ" เวลาสร้างใบวางบิล</p>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    ผู้ติดต่อลูกค้า (Contact Person)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น คุณสมศรี (ฝ่ายจัดซื้อ)"
                    value={formData.contact_person || ""}
                    onChange={e => setFormData({...formData, contact_person: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* --- Section: รูปแบบการวางบิล / ออก Statement (Billing Method) --- */}
                <div className="col-span-2 border-t border-gray-100 pt-4 mt-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2 text-indigo-900 font-bold text-sm">
                      <FileSpreadsheet size={18} className="text-indigo-600" />
                      <span>รูปแบบการวางบิล / ออก Statement (เลือกได้มากกว่า 1 รูปแบบ) *</span>
                    </div>
                    <span className="text-[11px] text-indigo-700 bg-indigo-100/80 px-2.5 py-0.5 rounded-full font-semibold border border-indigo-200">
                      ☑️ เลือกได้หลายแบบ (Checkbox)
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">
                    กำหนดว่าลูกค้าเจ้านี้ต้องการรับเอกสารแบบใดบ้าง (สามารถติ๊กเลือกได้ทั้ง <strong>Statement</strong> และ <strong>ใบวางบิล</strong> ควบคู่กัน)
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100">
                    {/* Checkbox 1: Statement Invoice */}
                    <div
                      onClick={() => setFormData({ ...formData, billing_method: toggleMethod(formData.billing_method, "statement") })}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer select-none transition-all ${
                        hasMethod(formData.billing_method, "statement")
                          ? "bg-purple-50 border-purple-400 ring-2 ring-purple-200 shadow-xs"
                          : "bg-white border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={hasMethod(formData.billing_method, "statement")}
                        onChange={() => {}}
                        className="mt-0.5 w-4 h-4 text-purple-600 rounded focus:ring-purple-500 cursor-pointer pointer-events-none"
                      />
                      <div>
                        <span className="block text-xs font-bold text-purple-900">📄 Statement Invoice</span>
                        <span className="block text-[11px] text-gray-500 mt-1 leading-snug">
                          ส่งสรุปยอดประจำเดือน (เช่น ISUZU) ยืนยันยอดรับเงิน
                        </span>
                      </div>
                    </div>

                    {/* Checkbox 2: Summary Billing Note */}
                    <div
                      onClick={() => setFormData({ ...formData, billing_method: toggleMethod(formData.billing_method, "billing_note_summary") })}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer select-none transition-all ${
                        hasMethod(formData.billing_method, "billing_note_summary")
                          ? "bg-blue-50 border-blue-400 ring-2 ring-blue-200 shadow-xs"
                          : "bg-white border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={hasMethod(formData.billing_method, "billing_note_summary")}
                        onChange={() => {}}
                        className="mt-0.5 w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer pointer-events-none"
                      />
                      <div>
                        <span className="block text-xs font-bold text-blue-900">📑 ใบวางบิลรวม (Summary)</span>
                        <span className="block text-[11px] text-gray-500 mt-1 leading-snug">
                          วางบิลสรุปยอดรวมตามบริษัทในเครือ / ประจำงวด
                        </span>
                      </div>
                    </div>

                    {/* Checkbox 3: Itemized Billing Note */}
                    <div
                      onClick={() => setFormData({ ...formData, billing_method: toggleMethod(formData.billing_method, "billing_note_itemized") })}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer select-none transition-all ${
                        hasMethod(formData.billing_method, "billing_note_itemized")
                          ? "bg-teal-50 border-teal-400 ring-2 ring-teal-200 shadow-xs"
                          : "bg-white border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={hasMethod(formData.billing_method, "billing_note_itemized")}
                        onChange={() => {}}
                        className="mt-0.5 w-4 h-4 text-teal-600 rounded focus:ring-teal-500 cursor-pointer pointer-events-none"
                      />
                      <div>
                        <span className="block text-xs font-bold text-teal-900">📋 ใบวางบิลแยกรายการ</span>
                        <span className="block text-[11px] text-gray-500 mt-1 leading-snug">
                          วางบิลแจกแจงแยกทุกบรรทัด Invoice
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* --- Section: เงื่อนไขวันที่ออกใบเสร็จ --- */}
                <div className="col-span-2 border-t border-gray-100 pt-4 mt-1">
                  <div className="flex items-center gap-2 mb-3 text-blue-800 font-semibold text-sm">
                    <Receipt size={17} className="text-blue-600" />
                    <span>1. เงื่อนไขวันที่ออกใบเสร็จ (Receipt Date Settings)</span>
                  </div>
                  <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-100 grid grid-cols-2 gap-3.5">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-xs font-medium text-gray-700 mb-1">รูปแบบวันที่ในใบเสร็จ</label>
                      <select
                        value={formData.receipt_date_rule || "today"}
                        onChange={e => setFormData({...formData, receipt_date_rule: e.target.value})}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium text-gray-800"
                      >
                        <option value="today">ตามวันที่ปัจจุบันตอนออกบิล (Today - ค่าเริ่มต้น)</option>
                        <option value="billing_date">ตามวันวางบิล / บิลแรก (Billing Date)</option>
                        <option value="fixed_day">กำหนดวันที่แน่นอนของเดือน (Fixed Day เช่น 30)</option>
                        <option value="end_of_month">วันสิ้นเดือนอัตโนมัติ (End of Month)</option>
                      </select>
                    </div>

                    {formData.receipt_date_rule === "fixed_day" && (
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-xs font-medium text-gray-700 mb-1">วันที่ต้องการออกใบเสร็จ (1-31)</label>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          placeholder="เช่น 30 หรือ 31"
                          value={formData.receipt_fixed_day || 30}
                          onChange={e => setFormData({...formData, receipt_fixed_day: Number(e.target.value)})}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                    )}

                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-xs font-medium text-gray-700 mb-1">ถ้าวันที่ออกใบเสร็จตรงเสาร์-อาทิตย์</label>
                      <select
                        value={formData.receipt_weekend_rule || "shift_friday"}
                        onChange={e => setFormData({...formData, receipt_weekend_rule: e.target.value})}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="shift_friday">ถอยหลังเป็นวันศุกร์ (ไม่ข้ามเดือน - แนะนำ เช่น Isuzu)</option>
                        <option value="shift_monday">เลื่อนไปวันจันทร์</option>
                        <option value="exact">ตรงวันเดิม (ไม่ออกก่อน/หลัง)</option>
                      </select>
                    </div>

                    {/* รูปแบบการพิมพ์ใบเสร็จ (Layout) */}
                    <div className="col-span-2 pt-3 border-t border-blue-200/60">
                      <label className="block text-xs font-bold text-blue-950 mb-1.5 flex items-center gap-1.5">
                        <FileText size={14} className="text-blue-600" />
                        <span>รูปแบบการพิมพ์ใบเสร็จรับเงิน (Default Receipt Format):</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition-all ${
                          (!formData.receipt_layout || formData.receipt_layout === 'itemized')
                            ? 'bg-white border-blue-500 ring-2 ring-blue-200 shadow-xs'
                            : 'bg-white/60 border-gray-200 hover:border-gray-300'
                        }`}>
                          <input
                            type="radio"
                            name="receipt_layout"
                            value="itemized"
                            checked={!formData.receipt_layout || formData.receipt_layout === 'itemized'}
                            onChange={() => setFormData({ ...formData, receipt_layout: 'itemized' })}
                            className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-blue-900">📋 แบบแยกรายการ (Itemized) - ค่าเริ่มต้น</span>
                            <span className="block text-[11px] text-gray-500 mt-0.5">มีตารางแจกแจงแยกทุกบรรทัด Invoice, วันที่, PO และยอดเงิน</span>
                          </div>
                        </label>

                        <label className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition-all ${
                          formData.receipt_layout === 'summary'
                            ? 'bg-white border-blue-500 ring-2 ring-blue-200 shadow-xs'
                            : 'bg-white/60 border-gray-200 hover:border-gray-300'
                        }`}>
                          <input
                            type="radio"
                            name="receipt_layout"
                            value="summary"
                            checked={formData.receipt_layout === 'summary'}
                            onChange={() => setFormData({ ...formData, receipt_layout: 'summary' })}
                            className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-blue-900">📑 แบบรวมยอด (Summary)</span>
                            <span className="block text-[11px] text-gray-500 mt-0.5">พิมพ์รวมยอดก้อนเดียว ไม่แสดงรายการ Invoice ในตาราง</span>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* --- Section: เงื่อนไขการชำระเงิน & งวดจ่าย --- */}
                <div className="col-span-2 border-t border-gray-100 pt-4 mt-1">
                  <div className="flex items-center gap-2 mb-3 text-emerald-800 font-semibold text-sm">
                    <DollarSign size={17} className="text-emerald-600" />
                    <span>2. เงื่อนไขการชำระเงิน & งวดที่จ่าย (Payment Terms & Installments)</span>
                  </div>

                  <div className="bg-emerald-50/50 p-3.5 rounded-xl border border-emerald-100 space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">จำนวนงวดการจ่ายใน 1 เดือน</label>
                      <div className="flex flex-wrap gap-4 pt-1">
                        <label className="flex items-center gap-2 cursor-pointer text-sm">
                          <input
                            type="radio"
                            name="payment_terms_mode"
                            value="single"
                            checked={!formData.payment_terms_mode || formData.payment_terms_mode === "single"}
                            onChange={() => setFormData({...formData, payment_terms_mode: "single"})}
                            className="text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>1 งวดต่อเดือน (ปกติ)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer text-sm">
                          <input
                            type="radio"
                            name="payment_terms_mode"
                            value="bi_monthly"
                            checked={formData.payment_terms_mode === "bi_monthly"}
                            onChange={() => setFormData({...formData, payment_terms_mode: "bi_monthly"})}
                            className="text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="font-semibold text-emerald-900">แบ่งจ่าย 2 งวดต่อเดือน (เช่น TMC, Nissan)</span>
                        </label>
                      </div>
                    </div>

                    {formData.payment_terms_mode === "bi_monthly" ? (
                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-emerald-200/60">
                        {/* เลือกบริษัทที่ใช้เงื่อนไข 2 งวดนี้ */}
                        <div className="col-span-2 p-3 bg-white rounded-lg border border-emerald-200 shadow-xs space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-xs font-bold text-gray-800">
                              🏢 บริษัทในเครือที่ใช้เงื่อนไขแบ่งจ่าย 2 งวดนี้:
                            </label>
                            <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold border border-emerald-200">
                              ☑️ เลือกได้หลายบริษัท (Multi-select)
                            </span>
                          </div>

                          {/* โหมด: ทุกบริษัท VS เฉพาะบริษัทที่ติ๊ก */}
                          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-gray-700 bg-emerald-50/40 p-2 rounded-lg border border-emerald-100">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="bi_monthly_mode_type"
                                checked={!formData.bi_monthly_company_code || formData.bi_monthly_company_code === ""}
                                onChange={() => setFormData({ ...formData, bi_monthly_company_code: null })}
                                className="text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <span>ทุกบริษัทในเครือ (All Companies)</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="bi_monthly_mode_type"
                                checked={!!formData.bi_monthly_company_code && formData.bi_monthly_company_code !== ""}
                                onChange={() => {
                                  if (!formData.bi_monthly_company_code) {
                                    setFormData({ ...formData, bi_monthly_company_code: "TMC" });
                                  }
                                }}
                                className="text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <span className="font-semibold text-emerald-900">กำหนดเฉพาะบางบริษัท (Custom)</span>
                            </label>
                          </div>

                          {/* Checkboxes เมื่อเลือกกำหนดเฉพาะบางบริษัท */}
                          {!!formData.bi_monthly_company_code && formData.bi_monthly_company_code !== "" && (
                            <div className="pt-1.5">
                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                {[
                                  { code: "TMC", name: "TMC (Mitoyo)" },
                                  { code: "TCI", name: "TCI (Industries)" },
                                  { code: "TRA", name: "TRA (TR Asia)" },
                                  { code: "TRM", name: "TRM (Radiator)" },
                                  { code: "AGS", name: "AGS (Auto Parts)" },
                                  { code: "TCM", name: "TCM (Manufacturing)" },
                                  { code: "TTC", name: "TTC (Tech Center)" },
                                ].map((comp) => {
                                  const selectedList = formData.bi_monthly_company_code
                                    ? formData.bi_monthly_company_code.split(",").map((s) => s.trim().toUpperCase())
                                    : [];
                                  const isChecked = selectedList.includes(comp.code);

                                  return (
                                    <div
                                      key={comp.code}
                                      onClick={() => {
                                        let next = [...selectedList];
                                        if (isChecked) {
                                          next = next.filter((c) => c !== comp.code);
                                        } else {
                                          next.push(comp.code);
                                        }
                                        setFormData({
                                          ...formData,
                                          bi_monthly_company_code: next.length > 0 ? next.join(",") : null,
                                        });
                                      }}
                                      className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-all ${
                                        isChecked
                                          ? "bg-emerald-50 border-emerald-400 font-bold text-emerald-900 ring-1 ring-emerald-300 shadow-2xs"
                                          : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {}}
                                        className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer pointer-events-none"
                                      />
                                      <span>{comp.name}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <p className="text-[11px] text-gray-500 mt-1">
                            💡 หากเลือกเฉพาะบางบริษัท: บิลที่ออกในนามบริษัทที่ติ๊กจะถูกแบ่งเป็น 2 งวดตามรอบ ส่วนบริษัทอื่นๆ ในเครือที่ไม่ได้ติ๊ก จะคิดเป็นจ่ายก้อนเดียวกำหนดสิ้นเดือน (งวดที่ 2)
                          </p>
                        </div>

                        {/* งวดที่ 1 */}
                        <div className="col-span-2 sm:col-span-1 p-3 bg-white rounded-lg border border-emerald-200 shadow-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-700">งวดที่ 1 (ครึ่งเดือนแรก)</span>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-medium">งวด 1</span>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-0.5">ตัดรอบบิลถึงวันที่</label>
                            <input
                              type="number"
                              min="1"
                              max="28"
                              value={formData.cutoff_day_1 || 15}
                              onChange={e => setFormData({...formData, cutoff_day_1: Number(e.target.value)})}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-emerald-500"
                              placeholder="15"
                            />
                            <p className="text-[10px] text-gray-400 mt-0.5">บิลวันที่ 1 ถึง {formData.cutoff_day_1 || 15}</p>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-0.5">จ่ายเงินวันที่ (Due Day 1)</label>
                            <input
                              type="number"
                              min="1"
                              max="31"
                              value={formData.payment_due_day || 15}
                              onChange={e => setFormData({...formData, payment_due_day: Number(e.target.value)})}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-emerald-500"
                              placeholder="เช่น 15 หรือ 30"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-0.5">รอบเดือนที่จ่าย (Month Offset)</label>
                            <select
                              value={formData.payment_month_offset !== null && formData.payment_month_offset !== undefined ? String(formData.payment_month_offset) : "0"}
                              onChange={e => setFormData({...formData, payment_month_offset: Number(e.target.value)})}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded bg-white"
                            >
                              <option value="0">เดือนปัจจุบัน (บิลเดือนนี้ จ่ายเดือนนี้)</option>
                              <option value="1">เดือนถัดไป (Next Month)</option>
                            </select>
                          </div>
                        </div>

                        {/* งวดที่ 2 */}
                        <div className="col-span-2 sm:col-span-1 p-3 bg-white rounded-lg border border-emerald-200 shadow-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-700">งวดที่ 2 (ครึ่งเดือนหลัง)</span>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-medium">งวด 2</span>
                          </div>
                          <div className="text-xs text-gray-500 py-1">
                            ตัดรอบบิลตั้งแต่วันที่ {(formData.cutoff_day_1 || 15) + 1} ถึงสิ้นเดือน
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-0.5">จ่ายเงินวันที่ (Due Day 2)</label>
                            <input
                              type="number"
                              min="1"
                              max="31"
                              value={formData.payment_due_day_2 || 30}
                              onChange={e => setFormData({...formData, payment_due_day_2: Number(e.target.value)})}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-emerald-500"
                              placeholder="เช่น 30 หรือ 31"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-0.5">รอบเดือนที่จ่าย (Month Offset)</label>
                            <select
                              value={formData.payment_month_offset_2 !== null && formData.payment_month_offset_2 !== undefined ? String(formData.payment_month_offset_2) : "0"}
                              onChange={e => setFormData({...formData, payment_month_offset_2: Number(e.target.value)})}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded bg-white"
                            >
                              <option value="0">เดือนปัจจุบัน (บิลเดือนนี้ จ่ายเดือนนี้)</option>
                              <option value="1">เดือนถัดไป (Next Month)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="col-span-2">
                          <label className="block text-xs font-medium text-gray-700 mb-1">รหัส Credit Term (Credit Term Code)</label>
                          <select
                            value={formData.credit_terms_code || ""}
                            onChange={e => setFormData({...formData, credit_terms_code: e.target.value || null})}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          >
                            <option value="">-- ไม่ระบุ --</option>
                            <option value="CASH">CASH - จ่ายเงินสด</option>
                            <option value="25EOM">25EOM - 25วันไม่นับเดือนส่งของจ่ายทุกวันที่25</option>
                            <option value="30EOM">30EOM - 30วันไม่นับเดือนส่งของจ่ายทุกสิ้นเดือน</option>
                            <option value="30T/T">30T/T - 30วัน นับจากวันที่ในB/L</option>
                            <option value="45EOM">45EOM - 45วันไม่นับเดือนส่งของจ่ายทุกวันที่15-20</option>
                            <option value="60EOM">60EOM - 60วันไม่นับเดือนส่งของจ่ายทุกสิ้นเดือน</option>
                            <option value="60INV">60INV - 60วัน นับจากวันที่ในinvoice</option>
                            <option value="90EOM">90EOM - 90วันไม่นับเดือนส่งของจ่ายทุกสิ้นเดือน</option>
                            <option value="180EOM">180EOM - 180วันไม่นับเดือนส่งของจ่ายทุกสิ้นเดือน</option>
                          </select>
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-xs font-medium text-gray-700 mb-1">จ่ายทุกวันที่ (Payment Due Day)</label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            placeholder="เช่น 15, 30 (เว้นว่างถ้าไม่มี)"
                            value={formData.payment_due_day || ""}
                            onChange={e => setFormData({...formData, payment_due_day: e.target.value ? Number(e.target.value) : null})}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-xs font-medium text-gray-700 mb-1">รอบเดือนที่จ่าย (Month Offset)</label>
                          <select
                            value={formData.payment_month_offset !== null && formData.payment_month_offset !== undefined ? String(formData.payment_month_offset) : "1"}
                            onChange={e => setFormData({...formData, payment_month_offset: Number(e.target.value)})}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          >
                            <option value="0">เดือนปัจจุบัน (Same month)</option>
                            <option value="1">เดือนถัดไป (Next month)</option>
                            <option value="2">อีก 2 เดือน (2 months later)</option>
                            <option value="3">อีก 3 เดือน (3 months later)</option>
                            <option value="6">อีก 6 เดือน (6 months later)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">ถ้าวันจ่ายเงินตรงเสาร์-อาทิตย์ (Weekend Rule)</label>
                      <select
                        value={formData.payment_weekend_rule || "shift_friday"}
                        onChange={e => setFormData({...formData, payment_weekend_rule: e.target.value})}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      >
                        <option value="shift_friday">เลื่อนเข้ามาวันศุกร์ (Shift to Friday)</option>
                        <option value="shift_monday">เลื่อนไปวันจันทร์ (Shift to Monday)</option>
                        <option value="next_month">เลื่อนไปเดือนถัดไป (Next Month)</option>
                        <option value="none">ไม่เลื่อน (จ่ายตรงวันหยุด)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* --- Section 3: ที่อยู่จ่าหน้าซองจดหมาย (Envelope / Mailing Address) --- */}
                <div className="col-span-2 border-t border-gray-100 pt-4 mt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                      <Mail size={17} className="text-amber-600" />
                      <span>3. ที่อยู่จ่าหน้าซองจดหมาย (Envelope / Mailing Address)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenAddEnvelopeForm("bank")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 transition-colors cursor-pointer"
                      >
                        🏦 + ตั้งค่าส่งซองไปธนาคาร
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAddEnvelopeForm("customer")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 transition-colors cursor-pointer"
                      >
                        ✉️ + เพิ่มที่อยู่ซองเฉพาะ (ตู้ ปณ./สาขา)
                      </button>
                    </div>
                  </div>

                  <div className="bg-amber-50/40 p-3.5 rounded-xl border border-amber-200/80 space-y-3">
                    {/* เลือกรับ / ไม่รับซองจดหมาย */}
                    <div className="bg-white p-3 rounded-lg border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-gray-800">ความต้องการซองจดหมายเมื่อพิมพ์ PDF ใบเสร็จ</div>
                        <div className="text-[11px] text-gray-500">
                          {formData.needs_envelope === false
                            ? "ไม่รับซอง — เวลาเปิดพิมพ์ PDF ใบเสร็จ ระบบจะเลือกโหมด 'เฉพาะใบเสร็จ' ให้อัตโนมัติ"
                            : "รับซอง — เวลาเปิดพิมพ์ PDF ใบเสร็จ ระบบจะเลือกโหมด 'ทั้งชุด (ใบเสร็จ + ซอง)' ให้อัตโนมัติ"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, needs_envelope: true })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            formData.needs_envelope !== false
                              ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                              : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          ✉️ รับซองจดหมาย
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, needs_envelope: false })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            formData.needs_envelope === false
                              ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                              : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          🚫 ไม่รับซอง
                        </button>
                      </div>
                    </div>

                    {formData.needs_envelope === false ? (
                      <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-200 text-xs text-rose-800">
                        ลูกค้ารายนี้ตั้งค่าเป็น <strong>ไม่รับซองจดหมาย</strong> — เมื่อเปิดพิมพ์ PDF ใบเสร็จ ระบบจะเด้งไปที่แท็บ <strong>เฉพาะใบเสร็จ</strong> ให้อัตโนมัติ (สามารถสลับกลับมาพิมพ์ซองในหน้าพิมพ์ได้หากจำเป็น)
                      </div>
                    ) : customerEnvelopes.length === 0 ? (
                      <div className="flex items-start justify-between gap-3 bg-white p-3 rounded-lg border border-gray-200">
                        <div className="text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-gray-800">
                            <span>🏢 สถานะปัจจุบัน: ส่งซองตามที่อยู่หลักของลูกค้าอัตโนมัติ</span>
                          </div>
                          <p className="text-gray-600">
                            ชื่อผู้รับ: <span className="font-semibold">{formData.customer_name || "-"}</span>
                          </p>
                          <p className="text-gray-500">
                            ที่อยู่: {[formData.address_street1 || formData.address, formData.address_street2, formData.city, formData.county, formData.zip_code].filter(Boolean).join(" ") || "-"}
                          </p>
                          {formData.contact_person && (
                            <p className="text-blue-700 font-medium">เรียน: {formData.contact_person}</p>
                          )}
                          <p className="text-[11px] text-amber-700 pt-1">
                            💡 หากลูกค้าเจ้านี้ต้องส่งซองใบเสร็จไปที่ <strong>ธนาคาร</strong> (เช่น ธ.กรุงศรีอยุธยา แผนก E-Channel) หรือส่งไป <strong>ตู้ ปณ. / สำนักงานใหญ่</strong> ที่ต่างจากที่อยู่ใบกำกับภาษี ให้กดปุ่มด้านบนเพื่อกำหนดที่อยู่ซองเฉพาะ
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="text-xs text-amber-900 font-medium flex items-center justify-between">
                          <span>รายการที่อยู่สำหรับพิมพ์ซองจดหมาย ({customerEnvelopes.length} ที่อยู่) — แก้ไข/เพิ่มหลายรายการแล้วกด &quot;บันทึกข้อมูล&quot; ด้านล่างทีเดียว</span>
                        </div>
                        {customerEnvelopes.map((env, idx) => {
                          const isBank = /ธนาคาร|bank/i.test(`${env.customer_name} ${env.address_line1} ${env.address_line2}`);
                          return (
                            <div
                              key={env.id ? `env-${env.id}` : `new-${idx}`}
                              className={`p-3.5 rounded-xl border text-xs space-y-2.5 transition-all ${
                                env.is_default
                                  ? "bg-white border-amber-400 ring-1 ring-amber-200 shadow-2xs"
                                  : "bg-white border-gray-200"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-amber-900">
                                    <input
                                      type="radio"
                                      name="default_customer_envelope"
                                      checked={!!env.is_default}
                                      onChange={() => handleSetDefaultEnvelopeIdx(idx)}
                                      className="w-3.5 h-3.5 text-amber-600 focus:ring-amber-500"
                                    />
                                    <span>{env.is_default ? "⭐ ที่อยู่หลัก (Default)" : "ตั้งเป็นที่อยู่หลัก"}</span>
                                  </label>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                                    isBank ? "bg-purple-100 text-purple-800" : "bg-sky-100 text-sky-800"
                                  }`}>
                                    {isBank ? `🏦 ส่งธนาคาร #${idx + 1}` : `✉️ ที่อยู่ซอง #${idx + 1}`}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleApplyPresetToCard(idx, "bank")}
                                    className="px-2 py-0.5 text-[11px] rounded bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-medium cursor-pointer"
                                  >
                                    🏦 แบบส่งธนาคาร
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyPresetToCard(idx, "customer")}
                                    className="px-2 py-0.5 text-[11px] rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium cursor-pointer"
                                  >
                                    📋 ดึงจากลูกค้าหลัก
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEnvelopeIdx(idx)}
                                    className="px-2 py-0.5 text-[11px] font-medium bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded cursor-pointer"
                                    title="ลบที่อยู่ซองนี้"
                                  >
                                    ลบ
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="sm:col-span-2">
                                  <label className="block font-semibold text-gray-600 mb-0.5">
                                    บรรทัดที่ 1: ชื่อผู้รับหน้าซอง (ชื่อบริษัทลูกค้า หรือ แผนกธนาคาร) *
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="เช่น บริษัท ... จำกัด หรือ E-Channal Transactional Section"
                                    value={env.customer_name || ""}
                                    onChange={(e) => handleUpdateEnvelopeCard(idx, { customer_name: e.target.value })}
                                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-amber-500 font-semibold"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block font-semibold text-gray-600 mb-0.5">
                                    บรรทัดที่ 2: ชื่อธนาคาร / อาคาร / ที่อยู่บรรทัดที่ 1
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="เช่น ตู้ ปณ.11 ต.บ้านเก่า อ.พานทอง"
                                    value={env.address_line1 || ""}
                                    onChange={(e) => handleUpdateEnvelopeCard(idx, { address_line1: e.target.value })}
                                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-amber-500"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block font-semibold text-gray-600 mb-0.5">
                                    บรรทัดที่ 3: ถนน / แขวง / เขต / จังหวัด / รหัสไปรษณีย์ (ที่อยู่บรรทัดที่ 2)
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="เช่น จ.ชลบุรี 20160"
                                    value={env.address_line2 || ""}
                                    onChange={(e) => handleUpdateEnvelopeCard(idx, { address_line2: e.target.value })}
                                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-amber-500"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-gray-600 mb-0.5">
                                    บรรทัดที่ 4 (เรียน / ผู้ติดต่อ / เบอร์โทร)
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="เช่น แผนกบัญชีและการเงิน"
                                    value={env.contact_person || ""}
                                    onChange={(e) => handleUpdateEnvelopeCard(idx, { contact_person: e.target.value })}
                                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-amber-500"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-gray-600 mb-0.5">
                                    หมายเหตุประเภทเอกสารมุมซอง
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="เช่น (ใบเสร็จรับเงินต้นฉบับ)"
                                    value={env.doc_type || ""}
                                    onChange={(e) => handleUpdateEnvelopeCard(idx, { doc_type: e.target.value })}
                                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-amber-500"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => handleOpenAddEnvelopeForm()}
                          className="w-full py-2 rounded-lg border-2 border-dashed border-sky-300 bg-sky-50/60 hover:bg-sky-100/80 text-sky-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          + เพิ่มที่อยู่หน้าซองอีก 1 รายการ
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">รายละเอียดที่อยู่ (Address)</label>
                  <textarea
                    rows={2}
                    value={formData.address || ""}
                    onChange={e => setFormData({...formData, address: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </form>
            </div>
            
            <div className="p-5 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="customerForm"
                disabled={isSubmitting}
                className="flex items-center gap-2 px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
                บันทึกข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
