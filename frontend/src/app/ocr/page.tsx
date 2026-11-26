"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { 
  Upload, FileText, Loader2, CheckCircle2, Plus, Trash2, Edit3, 
  Building, User, Calendar, Hash, AlertTriangle, Layers, X, 
  Save, Check, ExternalLink, ArrowRight, RotateCcw
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";
const MAX_FILES = 10;

interface BillItem {
  invoice_no: string;
  date: string;
  total: number;
  po: string;
}

interface ScannedBill {
  id: string;
  fileName: string;
  fileSize: number;
  success: boolean;
  error?: string;
  usedModel?: string;
  saved?: boolean;
  savedReceiptNo?: string;
  saving?: boolean;
  saveError?: string;
  // Form fields
  company_code: string;
  vendor_name: string;
  customer_code: string;
  customer_name: string;
  document_no: string;
  date: string; // receipt date (default today)
  scanned_date?: string; // original scanned date
  items: BillItem[];
}

export default function OCRPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // File state (up to 10 files)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [bills, setBills] = useState<ScannedBill[]>([]);
  const [activeBillIndex, setActiveBillIndex] = useState<number>(0);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Model selection
  const [selectedModel, setSelectedModel] = useState("auto");
  const [modelOptions, setModelOptions] = useState<any[]>([]);

  // Metadata
  const [companies, setCompanies] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);

  // Saving states
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);

  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return [];
    const q = customerSearch.toLowerCase().trim();
    return customers.filter((c: any) => 
      (c.customer_code && c.customer_code.toLowerCase().includes(q)) ||
      (c.customer_name && c.customer_name.toLowerCase().includes(q))
    ).slice(0, 30);
  }, [customerSearch, customers]);

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [compRes, custRes, modelsRes] = await Promise.all([
          axios.get(`${API_URL}/api/companies`).catch(() => ({ data: { data: [] } })),
          axios.get(`${API_URL}/api/customers`).catch(() => ({ data: { data: [] } })),
          axios.get(`${API_URL}/api/ocr/models`).catch(() => ({ data: { data: null } }))
        ]);
        setCompanies(compRes.data.data || []);
        setCustomers(custRes.data.data || []);
        if (modelsRes.data?.data?.options && modelsRes.data.data.options.length > 0) {
          setModelOptions(modelsRes.data.data.options);
        }
      } catch (e) {
        console.error("Failed to load metadata", e);
      }
    };
    fetchMetadata();
  }, []);

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Handle file addition
  const handleFilesChosen = (incomingFiles: FileList | File[]) => {
    setGlobalError(null);
    const newFiles = Array.from(incomingFiles);
    
    // Check total limit
    const combined = [...selectedFiles, ...newFiles];
    if (combined.length > MAX_FILES) {
      alert(`สามารถเลือกได้สูงสุดไม่เกิน ${MAX_FILES} ไฟล์ต่อครั้ง (ระบบเลือกให้เฉพาะ 10 ไฟล์แรก)`);
      setSelectedFiles(combined.slice(0, MAX_FILES));
    } else {
      setSelectedFiles(combined);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesChosen(e.target.files);
      // Reset input value so re-selecting same file triggers event
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeSelectedFile = (idx: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const clearAllSelectedFiles = () => {
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Handle OCR batch process
  const handleUploadBatch = async () => {
    if (selectedFiles.length === 0) return;

    setLoading(true);
    setGlobalError(null);
    setBills([]);
    setActiveBillIndex(0);

    const formData = new FormData();
    selectedFiles.forEach((file) => {
      formData.append("files", file);
    });
    formData.append("model", selectedModel);

    try {
      const res = await axios.post(`${API_URL}/api/ocr/billing-batch`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      const todayStr = new Date().toISOString().split('T')[0];
      const batchData = res.data.data || [];

      const decodeMojibake = (s: string) => {
        if (!s) return "";
        if (/[\u00C0-\u00FF]/.test(s) && !/[\u0E00-\u0E7F]/.test(s)) {
          try {
            return decodeURIComponent(escape(s));
          } catch {}
        }
        return s;
      };

      const parsedBills: ScannedBill[] = batchData.map((item: any, index: number) => {
        const safeFileName = selectedFiles[index]?.name || decodeMojibake(item.file_name) || `เอกสารที่ ${index + 1}`;

        if (!item.success) {
          return {
            id: `bill-${index}-${Date.now()}`,
            fileName: safeFileName,
            fileSize: item.file_size || selectedFiles[index]?.size || 0,
            success: false,
            error: item.error || "ไม่สามารถอ่านข้อมูลจากไฟล์นี้ได้",
            company_code: "",
            vendor_name: "",
            customer_code: "",
            customer_name: "",
            document_no: "",
            date: todayStr,
            items: []
          };
        }

        const data = item.data || {};
        const scannedDate = data.scanned_date || data.date;
        
        let items: BillItem[] = [];
        if (!data.items || data.items.length === 0) {
          items = [{
            invoice_no: data.document_no || "-",
            date: scannedDate ? String(scannedDate).split('T')[0] : todayStr,
            total: Number(data.grand_total) || 0,
            po: ""
          }];
        } else {
          items = data.items.map((it: any) => ({
            invoice_no: it.invoice_no || data.document_no || "-",
            date: it.date ? String(it.date).split('T')[0] : (scannedDate ? String(scannedDate).split('T')[0] : todayStr),
            total: Number(it.total) || Number(it.value) || 0,
            po: ""
          }));
        }

        return {
          id: `bill-${index}-${Date.now()}`,
          fileName: safeFileName,
          fileSize: item.file_size || selectedFiles[index]?.size || 0,
          success: true,
          usedModel: item.usedModel,
          company_code: data.company_code || "",
          vendor_name: data.vendor_name || "",
          customer_code: data.customer_code || "",
          customer_name: data.customer_name || "",
          document_no: data.document_no || "",
          date: todayStr, // วันที่ออกบิลใช้วันปัจจุบัน
          scanned_date: scannedDate ? String(scannedDate).split('T')[0] : undefined,
          items
        };
      });

      setBills(parsedBills);

      // Find first successful bill to focus on
      const firstSuccess = parsedBills.findIndex(b => b.success);
      if (firstSuccess !== -1) {
        setActiveBillIndex(firstSuccess);
      } else {
        setActiveBillIndex(0);
      }

    } catch (err: any) {
      console.error("Batch OCR Error:", err);
      setGlobalError(err.response?.data?.error || "เกิดข้อผิดพลาดในการประมวลผล OCR");
    } finally {
      setLoading(false);
    }
  };

  // Field editing for active bill
  const updateActiveBillField = (field: keyof ScannedBill, val: any) => {
    setBills(prev => {
      const copy = [...prev];
      if (!copy[activeBillIndex]) return prev;
      copy[activeBillIndex] = { ...copy[activeBillIndex], [field]: val };
      return copy;
    });
  };

  const updateActiveBillItem = (itemIndex: number, field: keyof BillItem, val: any) => {
    setBills(prev => {
      const copy = [...prev];
      const cur = copy[activeBillIndex];
      if (!cur) return prev;
      const newItems = [...cur.items];
      newItems[itemIndex] = { ...newItems[itemIndex], [field]: val };
      copy[activeBillIndex] = { ...cur, items: newItems };
      return copy;
    });
  };

  const addActiveBillItem = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    setBills(prev => {
      const copy = [...prev];
      const cur = copy[activeBillIndex];
      if (!cur) return prev;
      copy[activeBillIndex] = {
        ...cur,
        items: [
          ...cur.items,
          {
            invoice_no: "",
            date: todayStr,
            total: 0,
            po: ""
          }
        ]
      };
      return copy;
    });
  };

  const removeActiveBillItem = (itemIndex: number) => {
    setBills(prev => {
      const copy = [...prev];
      const cur = copy[activeBillIndex];
      if (!cur) return prev;
      const newItems = [...cur.items];
      newItems.splice(itemIndex, 1);
      copy[activeBillIndex] = { ...cur, items: newItems };
      return copy;
    });
  };

  const removeBill = (idx: number) => {
    if (confirm("ต้องการนำบิลนี้ออกจากรายการตรวจทานหรือไม่?")) {
      setBills(prev => {
        const nextBills = prev.filter((_, i) => i !== idx);
        if (activeBillIndex >= nextBills.length) {
          setActiveBillIndex(Math.max(0, nextBills.length - 1));
        }
        return nextBills;
      });
    }
  };

  // Active bill summary
  const activeBill = bills[activeBillIndex] || null;
  const activeBillGrandTotal = activeBill?.items?.reduce((sum, it) => sum + (Number(it.total) || 0), 0) || 0;

  // Global totals
  const successfulBills = bills.filter(b => b.success);
  const totalAllBillsAmount = successfulBills.reduce((sum, b) => {
    return sum + b.items.reduce((itemSum, it) => itemSum + (Number(it.total) || 0), 0);
  }, 0);
  const savedBillsCount = bills.filter(b => b.saved).length;
  const unsavedValidBills = bills.filter(b => b.success && !b.saved);

  // Save single bill
  const handleSaveSingleReceipt = async (index: number) => {
    const b = bills[index];
    if (!b || !b.success) return;

    if (!b.vendor_name || !b.customer_name) {
      alert("กรุณากรอกชื่อบริษัทและชื่อลูกค้าในบิลนี้");
      return;
    }
    if (!b.items || b.items.length === 0) {
      alert("ต้องมีรายการ Invoice อย่างน้อย 1 รายการ");
      return;
    }

    setBills(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], saving: true, saveError: undefined };
      return copy;
    });

    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const payload = {
        company_name: b.vendor_name || "-",
        company_code: b.company_code || "-",
        customer_name: b.customer_name || "-",
        customer_code: b.customer_code || "-",
        receipt_date: b.date || todayStr,
        items: b.items.map((item) => ({
          invoice_no: item.invoice_no || b.document_no || "-",
          date: item.date ? item.date.split('T')[0] : todayStr,
          total: Number(item.total) || 0,
          po_no: "" // ละเว้นเลข PO
        }))
      };

      const res = await axios.post(`${API_URL}/api/receipts`, payload);
      const createdItems = res.data.data;
      const receiptNo = Array.isArray(createdItems) && createdItems.length > 0 
        ? createdItems[0].receipt_no 
        : "สำเร็จ";

      setBills(prev => {
        const copy = [...prev];
        copy[index] = { 
          ...copy[index], 
          saving: false, 
          saved: true, 
          savedReceiptNo: receiptNo 
        };
        return copy;
      });

    } catch (err: any) {
      console.error("Save Single Receipt Error:", err);
      const errMsg = err.response?.data?.error || err.message || "เกิดข้อผิดพลาดในการบันทึก";
      setBills(prev => {
        const copy = [...prev];
        copy[index] = { 
          ...copy[index], 
          saving: false, 
          saveError: errMsg 
        };
        return copy;
      });
      alert(`บันทึกบิล ${b.fileName} ไม่สำเร็จ: ${errMsg}`);
    }
  };

  // Batch Save all valid unsaved bills
  const handleSaveAllReceipts = async () => {
    if (unsavedValidBills.length === 0) {
      alert("ไม่มีบิลที่รอการบันทึก");
      return;
    }

    // Quick pre-validation
    const invalidBill = unsavedValidBills.find(b => !b.vendor_name || !b.customer_name || b.items.length === 0);
    if (invalidBill) {
      alert(`บิล "${invalidBill.fileName}" ยังกรอกข้อมูลไม่ครบ (ต้องมีชื่อบริษัท, ชื่อลูกค้า และรายการ Invoice)`);
      const targetIdx = bills.findIndex(b => b.id === invalidBill.id);
      if (targetIdx !== -1) setActiveBillIndex(targetIdx);
      return;
    }

    if (!confirm(`ยืนยันการบันทึกสร้างใบเสร็จทั้งหมด ${unsavedValidBills.length} บิล เข้าระบบพร้อมกันหรือไม่?`)) {
      return;
    }

    setBatchSaving(true);
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < unsavedValidBills.length; i++) {
      const b = unsavedValidBills[i];
      const targetIdx = bills.findIndex(x => x.id === b.id);
      if (targetIdx === -1) continue;

      setBatchProgress({ current: i + 1, total: unsavedValidBills.length });

      try {
        const todayStr = new Date().toISOString().split('T')[0];
        const payload = {
          company_name: b.vendor_name || "-",
          company_code: b.company_code || "-",
          customer_name: b.customer_name || "-",
          customer_code: b.customer_code || "-",
          receipt_date: b.date || todayStr,
          items: b.items.map((item) => ({
            invoice_no: item.invoice_no || b.document_no || "-",
            date: item.date ? item.date.split('T')[0] : todayStr,
            total: Number(item.total) || 0,
            po_no: ""
          }))
        };

        const res = await axios.post(`${API_URL}/api/receipts`, payload);
        const createdItems = res.data.data;
        const receiptNo = Array.isArray(createdItems) && createdItems.length > 0 
          ? createdItems[0].receipt_no 
          : "สำเร็จ";

        setBills(prev => {
          const copy = [...prev];
          copy[targetIdx] = {
            ...copy[targetIdx],
            saved: true,
            savedReceiptNo: receiptNo,
            saveError: undefined
          };
          return copy;
        });
        successCount++;
      } catch (err: any) {
        console.error(`Batch save error for ${b.fileName}:`, err);
        const errMsg = err.response?.data?.error || err.message || "บันทึกล้มเหลว";
        setBills(prev => {
          const copy = [...prev];
          copy[targetIdx] = {
            ...copy[targetIdx],
            saveError: errMsg
          };
          return copy;
        });
        failCount++;
      }
    }

    setBatchSaving(false);
    setBatchProgress(null);

    if (failCount === 0) {
      alert(`🎉 บันทึกสร้างใบเสร็จสำเร็จทั้งหมด ${successCount} บิลเรียบร้อยแล้ว!`);
    } else {
      alert(`บันทึกเสร็จสิ้น: สำเร็จ ${successCount} บิล, ล้มเหลว ${failCount} บิล (โปรดตรวจสอบบิลที่มีข้อผิดพลาด)`);
    }
  };

  const resetAll = () => {
    if (confirm("ต้องการล้างข้อมูลทั้งหมดและเริ่มใหม่หรือไม่?")) {
      setSelectedFiles([]);
      setBills([]);
      setActiveBillIndex(0);
      setGlobalError(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="p-6 md:p-8 pb-24 max-w-7xl mx-auto min-h-screen">
      {/* Header */}
      <header className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight flex items-center gap-3">
              <span className="p-2 bg-blue-600 text-white rounded-xl shadow-sm">
                <FileText size={28} />
              </span>
              วางบิล OCR แบบหลายไฟล์ (Batch AI)
            </h1>
            <p className="text-gray-500 mt-2 text-sm max-w-3xl leading-relaxed">
              รองรับการอัปโหลดใบวางบิลหลายไฟล์พร้อมกัน (สูงสุด 10 ไฟล์ต่อครั้ง) โดย AI จะแยกดึงข้อมูลออกมาเป็นแต่ละบิล 
              ท่านสามารถตรวจสอบ แก้ไขรายละเอียด และกดยืนยันบันทึกสร้างใบเสร็จทีละบิลหรือพร้อมกันทั้งหมดได้ทันที
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/receipts")}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 shadow-sm flex items-center gap-1.5 transition-colors"
            >
              หน้ารายการใบเสร็จ <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Grid: Upload & File management */}
      <div className="space-y-8">
        {/* Upload Box Card */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Upload size={20} className="text-blue-600" />
              <h2 className="text-lg font-bold text-gray-800">
                เลือกไฟล์เอกสาร (PDF หรือรูปภาพ)
              </h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full border border-blue-200">
              เลือกแล้ว {selectedFiles.length} / {MAX_FILES} ไฟล์
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Dropzone area */}
            <div className="md:col-span-2">
              <div 
                className="border-2 border-dashed border-gray-300 hover:border-blue-400 bg-gray-50 hover:bg-blue-50/30 transition-all rounded-xl p-6 text-center cursor-pointer relative"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleFilesChosen(e.dataTransfer.files);
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  id="multi-file-upload"
                  type="file"
                  multiple
                  accept=".pdf,image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <div className="flex flex-col items-center justify-center">
                  <div className="w-14 h-14 bg-white shadow-sm border border-gray-200 rounded-full flex items-center justify-center mb-3 text-blue-600">
                    <Upload size={24} />
                  </div>
                  <p className="text-sm font-semibold text-gray-700">
                    คลิกเพื่อเลือกไฟล์ หรือ ลากไฟล์มาวางที่นี่
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    รองรับไฟล์ PDF, JPG, PNG ขนาดไม่เกิน 20MB ต่อไฟล์ (เลือกได้พร้อมกันสูงสุด 10 ไฟล์)
                  </p>
                </div>
              </div>

              {/* Selected Files Chips / List */}
              {selectedFiles.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-600">รายการไฟล์ที่เลือกเตรียมประมวลผล:</span>
                    <button
                      type="button"
                      onClick={clearAllSelectedFiles}
                      className="text-xs text-red-600 hover:text-red-700 font-medium transition-colors"
                    >
                      ล้างไฟล์ทั้งหมด
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {selectedFiles.map((f, i) => (
                      <div 
                        key={i} 
                        className="flex items-center justify-between p-2.5 bg-blue-50/60 border border-blue-200/80 rounded-lg text-xs"
                      >
                        <div className="flex items-center gap-2 truncate mr-2">
                          <span className="w-5 h-5 bg-blue-600 text-white font-bold rounded flex items-center justify-center text-[10px] shrink-0">
                            {i + 1}
                          </span>
                          <span className="font-medium text-gray-800 truncate" title={f.name}>
                            {f.name}
                          </span>
                          <span className="text-gray-400 shrink-0">({formatFileSize(f.size)})</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSelectedFile(i);
                          }}
                          className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-white transition-colors"
                          title="ลบไฟล์นี้"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* AI Model & Action Column */}
            <div className="flex flex-col justify-between space-y-4 bg-gray-50/70 p-4 rounded-xl border border-gray-200">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5 flex items-center justify-between">
                  <span>เลือกโมเดล AI</span>
                  <span className="text-[10px] text-blue-600 font-medium">Auto-Discovery</span>
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs font-medium bg-white"
                >
                  {modelOptions.length > 0 ? (
                    modelOptions.map((opt: any) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="auto">✨ อัตโนมัติ (AI เลือกโมเดลที่ดีที่สุดให้เอง - แนะนำ)</option>
                      <option value="gemini-3-flash-preview">Google Gemini 3 Flash (ฉลาดและแม่นยำสูง)</option>
                      <option value="gemini-3.5-flash-lite">Google Gemini 3.5 Flash-Lite (ประมวลผลเร็ว)</option>
                      <option value="gemini-flash-lite-latest">Google Gemini Flash-Lite Latest (รุ่นล่าสุด)</option>
                      <option value="iapp">iApp Technology (OCR คนไทย)</option>
                    </>
                  )}
                </select>
                <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
                  ⚡ ระบบเชื่อมต่อ Google Gemini API อัตโนมัติ ดึงเลขที่ใบแจ้งหนี้ วันที่ และยอดเงินได้อย่างแม่นยำ
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleUploadBatch}
                  disabled={selectedFiles.length === 0 || loading}
                  className="w-full flex justify-center items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" size={18} />
                      กำลังดึงข้อมูล ({selectedFiles.length} ไฟล์)...
                    </>
                  ) : (
                    <>
                      <Layers size={18} />
                      เริ่มดึงข้อมูล ({selectedFiles.length} ไฟล์)
                    </>
                  )}
                </button>
                {selectedFiles.length > 0 && !loading && (
                  <p className="text-center text-[11px] text-gray-400 mt-2">
                    พร้อมประมวลผล {selectedFiles.length} ไฟล์
                  </p>
                )}
              </div>
            </div>
          </div>

          {globalError && (
            <div className="mt-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200 flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{globalError}</span>
            </div>
          )}
        </div>

        {/* Loading Spinner Screen */}
        {loading && (
          <div className="bg-white p-12 rounded-2xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-gray-500 min-h-[350px]">
            <Loader2 className="animate-spin h-12 w-12 text-blue-600 mb-4" />
            <h3 className="text-lg font-bold text-gray-800">
              AI กำลังประมวลผลเอกสารทั้ง {selectedFiles.length} ไฟล์พร้อมกัน...
            </h3>
            <p className="text-xs mt-2 text-gray-400 text-center max-w-md">
              ระบบกำลังอ่านและสกัดเลขที่บิล วันที่ ยอดเงิน พร้อมจับคู่รหัสลูกค้าและบริษัทในระบบให้อัตโนมัติ กรุณารอสักครู่
            </p>
          </div>
        )}

        {/* Batch Saving Progress Overlay / Notification */}
        {batchSaving && batchProgress && (
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Loader2 className="animate-spin text-blue-600" size={24} />
              <div>
                <p className="text-sm font-bold text-blue-900">
                  กำลังสร้างใบเสร็จอัตโนมัติ: บิลที่ {batchProgress.current} จาก {batchProgress.total} บิล...
                </p>
                <p className="text-xs text-blue-700">กรุณาอย่าปิดหน้านี้จนกว่าจะเสร็จสิ้น</p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-blue-800 bg-white px-3 py-1 rounded-full border border-blue-200">
              {Math.round((batchProgress.current / batchProgress.total) * 100)}%
            </span>
          </div>
        )}

        {/* OCR Result View (Multi-Bill) */}
        {!loading && bills.length > 0 && (
          <div className="space-y-6">
            {/* Global Results Summary Bar */}
            <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-white/10 rounded-xl">
                  <CheckCircle2 size={32} className="text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    ประมวลผลสำเร็จ {successfulBills.length} จาก {bills.length} บิล
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-blue-200">
                    <span>
                      ยอดรวมทุกบิล: <strong className="text-white text-sm">฿{totalAllBillsAmount.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      สถานะบันทึกแล้ว: <strong className="text-white">{savedBillsCount}</strong> / {successfulBills.length} บิล
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-3.5 py-2 text-xs font-medium text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <RotateCcw size={14} /> เริ่มใหม่
                </button>

                <button
                  type="button"
                  onClick={handleSaveAllReceipts}
                  disabled={batchSaving || unsavedValidBills.length === 0}
                  className="px-5 py-2.5 text-sm font-bold text-blue-900 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-lg transition-all flex items-center gap-2"
                >
                  {batchSaving ? (
                    <>
                      <Loader2 className="animate-spin" size={16} /> กำลังบันทึกทั้งหมด...
                    </>
                  ) : (
                    <>
                      <Save size={16} /> บันทึกสร้างใบเสร็จทั้งหมด ({unsavedValidBills.length} บิล)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Split Screen: Left Tabs & Right Form */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Bill Tabs / List (4 cols) */}
              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    รายการบิลทั้งหมด ({bills.length})
                  </span>
                  <span className="text-[11px] text-gray-400">
                    คลิกเพื่อดูและแก้ไข
                  </span>
                </div>

                <div className="space-y-2 max-h-[700px] overflow-y-auto pr-1">
                  {bills.map((b, idx) => {
                    const isActive = idx === activeBillIndex;
                    const billTotal = b.items?.reduce((s, it) => s + (Number(it.total) || 0), 0) || 0;

                    return (
                      <div
                        key={b.id}
                        onClick={() => setActiveBillIndex(idx)}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all relative ${
                          isActive
                            ? "bg-blue-50/80 border-blue-500 shadow-sm ring-1 ring-blue-500"
                            : "bg-white border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 truncate">
                            <span className={`w-6 h-6 rounded-md font-bold text-xs flex items-center justify-center shrink-0 ${
                              b.saved 
                                ? "bg-emerald-500 text-white" 
                                : b.success 
                                ? "bg-blue-600 text-white" 
                                : "bg-red-500 text-white"
                            }`}>
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-xs text-gray-900 truncate" title={b.fileName}>
                              {b.fileName}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {b.saved && (
                              <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                <Check size={11} /> บันทึกแล้ว
                              </span>
                            )}
                            {!b.saved && b.success && (
                              <span className="text-[10px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                                รอการบันทึก
                              </span>
                            )}
                            {!b.success && (
                              <span className="text-[10px] font-semibold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                                อ่านล้มเหลว
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeBill(idx);
                              }}
                              className="text-gray-300 hover:text-red-500 p-0.5 rounded transition-colors ml-1"
                              title="นำบิลนี้ออก"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>

                        {b.success ? (
                          <div className="mt-2.5 flex items-center justify-between text-xs border-t border-gray-100 pt-2">
                            <div className="truncate mr-2">
                              <p className="font-medium text-gray-700 truncate">
                                {b.customer_name || <span className="text-amber-600 italic">ยังไม่ได้ระบุลูกค้า</span>}
                              </p>
                              <p className="text-[11px] text-gray-400">
                                {b.items.length} รายการ Invoice
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-bold text-blue-700">
                                ฿{billTotal.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </p>
                              {b.savedReceiptNo && (
                                <p className="text-[10px] font-mono text-emerald-700 font-medium">
                                  {b.savedReceiptNo}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="mt-2 text-[11px] text-red-600 truncate">
                            {b.error || "เกิดข้อผิดพลาดในการประมวลผล"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Active Bill Form (8 cols) */}
              <div className="lg:col-span-8">
                {activeBill ? (
                  <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6">
                    {/* Active Bill Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg bg-blue-100 text-blue-800 font-extrabold flex items-center justify-center text-sm">
                          {activeBillIndex + 1}
                        </span>
                        <div>
                          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                            {activeBill.fileName}
                            <span className="text-xs font-normal text-gray-400">
                              ({formatFileSize(activeBill.fileSize)})
                            </span>
                          </h3>
                          <p className="text-xs text-gray-500">
                            ตรวจสอบและปรับปรุงข้อมูลของบิลนี้ก่อนสร้างใบเสร็จ
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {activeBill.usedModel && (
                          <span className="text-xs px-2.5 py-1 bg-purple-50 text-purple-700 font-medium rounded-full border border-purple-100">
                            ⚡ โมเดล: {activeBill.usedModel}
                          </span>
                        )}
                        {activeBill.saved ? (
                          <span className="text-xs px-3 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-full flex items-center gap-1">
                            <CheckCircle2 size={14} /> บันทึกสำเร็จ ({activeBill.savedReceiptNo})
                          </span>
                        ) : (
                          <span className="text-xs px-2.5 py-1 bg-blue-50 text-blue-700 font-medium rounded-full flex items-center gap-1">
                            <Edit3 size={13} /> แก้ไขได้
                          </span>
                        )}
                      </div>
                    </div>

                    {/* If failed OCR for this specific file */}
                    {!activeBill.success ? (
                      <div className="p-8 text-center bg-red-50 rounded-xl border border-red-200">
                        <AlertTriangle size={36} className="text-red-500 mx-auto mb-2" />
                        <h4 className="font-bold text-red-800">ไม่สามารถอ่านข้อมูลจากไฟล์นี้ได้</h4>
                        <p className="text-xs text-red-600 mt-1 max-w-md mx-auto">
                          {activeBill.error || "รูปแบบไฟล์อาจไม่รองรับหรือไม่ชัดเจน"}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeBill(activeBillIndex)}
                          className="mt-4 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition-colors"
                        >
                          ลบบิลนี้ออกจากรายการ
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Header Fields Form */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Company / Vendor */}
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1 flex items-center gap-1">
                              <Building size={14} className="text-blue-600" />
                              บริษัทที่ออกบิล (Vendor) *
                            </label>
                            <div className="space-y-1.5">
                              <select
                                value={activeBill.company_code || ""}
                                onChange={(e) => {
                                  const code = e.target.value;
                                  const c = companies.find((x: any) => x.company_code === code);
                                  setBills(prev => {
                                    const copy = [...prev];
                                    copy[activeBillIndex] = {
                                      ...copy[activeBillIndex],
                                      company_code: code,
                                      vendor_name: c ? c.company_name : copy[activeBillIndex].vendor_name
                                    };
                                    return copy;
                                  });
                                }}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:ring-1 focus:ring-blue-500"
                              >
                                <option value="">-- เลือกบริษัทในระบบ (Auto-fill) --</option>
                                {companies.map((c: any) => (
                                  <option key={c.company_code} value={c.company_code}>
                                    {c.company_code} - {c.company_name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                placeholder="ชื่อบริษัทที่ออกบิล"
                                value={activeBill.vendor_name || ""}
                                onChange={(e) => updateActiveBillField("vendor_name", e.target.value)}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          </div>

                          {/* Customer */}
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1 flex items-center justify-between">
                              <span className="flex items-center gap-1">
                                <User size={14} className="text-blue-600" />
                                ลูกค้า (Customer) *
                              </span>
                              {customers.length > 0 && (
                                <span className="text-[11px] text-gray-400 font-normal">
                                  ({customers.length.toLocaleString()} รายการ)
                                </span>
                              )}
                            </label>
                            <div className="space-y-1.5">
                              <select
                                value={activeBill.customer_code || ""}
                                onChange={(e) => {
                                  const code = e.target.value;
                                  const c = customers.find((x: any) => x.customer_code === code);
                                  setBills(prev => {
                                    const copy = [...prev];
                                    copy[activeBillIndex] = {
                                      ...copy[activeBillIndex],
                                      customer_code: code,
                                      customer_name: c ? c.customer_name : copy[activeBillIndex].customer_name
                                    };
                                    return copy;
                                  });
                                }}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                              >
                                <option value="">-- เลือกลูกค้าในระบบ (Auto-fill) --</option>
                                {customers.map((c: any) => (
                                  <option key={c.customer_code} value={c.customer_code}>
                                    {c.customer_code} - {c.customer_name}
                                  </option>
                                ))}
                              </select>

                              {/* Search autocomplete */}
                              <div className="relative">
                                <input
                                  type="text"
                                  placeholder="🔍 หรือพิมพ์ค้นหารหัส / ชื่อลูกค้าเพื่อเลือกเร็ว..."
                                  value={customerSearch}
                                  onChange={(e) => {
                                    setCustomerSearch(e.target.value);
                                    setShowCustomerSearch(true);
                                  }}
                                  onFocus={() => setShowCustomerSearch(true)}
                                  onBlur={() => setTimeout(() => setShowCustomerSearch(false), 250)}
                                  className="w-full px-3 py-1.5 border border-dashed border-gray-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-blue-500 text-gray-700"
                                />
                                {showCustomerSearch && customerSearch.trim().length > 0 && (
                                  <div className="absolute z-30 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl">
                                    {filteredCustomers.length > 0 ? (
                                      filteredCustomers.map((c: any) => (
                                        <button
                                          key={c.customer_code}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            setBills(prev => {
                                              const copy = [...prev];
                                              copy[activeBillIndex] = {
                                                ...copy[activeBillIndex],
                                                customer_code: c.customer_code,
                                                customer_name: c.customer_name
                                              };
                                              return copy;
                                            });
                                            setCustomerSearch(`${c.customer_code} - ${c.customer_name}`);
                                            setShowCustomerSearch(false);
                                          }}
                                          className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b border-gray-50 flex justify-between items-center transition-colors"
                                        >
                                          <span className="font-medium text-gray-800 truncate mr-2">{c.customer_name}</span>
                                          <span className="font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded text-[10px] shrink-0 font-semibold">{c.customer_code}</span>
                                        </button>
                                      ))
                                    ) : (
                                      <div className="p-3 text-xs text-gray-400 text-center">ไม่พบลูกค้าที่ตรงกับ "{customerSearch}"</div>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Direct Code and Name input */}
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="รหัสลูกค้า"
                                  value={activeBill.customer_code || ""}
                                  onChange={(e) => updateActiveBillField("customer_code", e.target.value)}
                                  className="w-1/3 px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-mono focus:ring-1 focus:ring-blue-500"
                                />
                                <input
                                  type="text"
                                  placeholder="ชื่อลูกค้า"
                                  value={activeBill.customer_name || ""}
                                  onChange={(e) => updateActiveBillField("customer_name", e.target.value)}
                                  className="w-2/3 px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Document No */}
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1 flex items-center gap-1">
                              <Hash size={14} className="text-blue-600" />
                              เลขที่เอกสาร / ใบแจ้งหนี้
                            </label>
                            <input
                              type="text"
                              value={activeBill.document_no || ""}
                              onChange={(e) => updateActiveBillField("document_no", e.target.value)}
                              className="w-full px-3 py-1.5 border border-blue-300 bg-blue-50/20 rounded-lg text-sm font-medium text-blue-800 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>

                          {/* Date */}
                          <div>
                            <div className="flex justify-between items-center mb-1">
                              <label className="block text-xs font-semibold text-gray-700 uppercase flex items-center gap-1">
                                <Calendar size={14} className="text-blue-600" />
                                วันที่ออกบิล (วันปัจจุบัน) *
                              </label>
                              {activeBill.scanned_date && (
                                <span className="text-[10px] text-gray-400" title="วันที่ที่ระบุบนเอกสารแนบ">
                                  (เอกสารแนบ: {activeBill.scanned_date})
                                </span>
                              )}
                            </div>
                            <input
                              type="date"
                              value={activeBill.date ? activeBill.date.split('T')[0] : new Date().toISOString().split('T')[0]}
                              onChange={(e) => updateActiveBillField("date", e.target.value)}
                              className="w-full px-3 py-1.5 border border-blue-300 bg-blue-50/20 rounded-lg text-sm font-semibold text-blue-900 focus:ring-1 focus:ring-blue-500"
                            />
                            <p className="text-[11px] text-gray-500 mt-1">
                              ⚡ ระบบใช้วันที่ออกบิลวันปัจจุบันในการสร้างใบเสร็จ (ไม่ใช้วันที่แนบเอกสาร)
                            </p>
                          </div>
                        </div>

                        {/* Items Table Section */}
                        <div>
                          <div className="flex justify-between items-center mb-3">
                            <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                              <span>รายการ Invoice</span>
                              <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                                {activeBill.items?.length || 0} รายการ
                              </span>
                            </h4>
                            <button
                              type="button"
                              onClick={addActiveBillItem}
                              className="text-xs bg-blue-50 text-blue-600 hover:bg-blue-100 px-2.5 py-1.5 rounded-md flex items-center gap-1 font-medium transition-colors"
                            >
                              <Plus size={14} /> เพิ่มรายการ
                            </button>
                          </div>

                          <div className="border border-gray-200 rounded-lg overflow-hidden">
                            <TableScrollWrapper>
                              <table className="min-w-full divide-y divide-gray-200 text-sm min-w-[750px]">
                              <thead className="bg-gray-50 text-gray-600">
                                <tr>
                                  <th className="px-3 py-2 text-center w-12 font-medium">#</th>
                                  <th className="px-3 py-2 text-left font-medium">เลขที่ Invoice *</th>
                                  <th className="px-3 py-2 text-left font-medium min-w-[210px]">วัน / เดือน / ปี (ตามเอกสาร PDF)</th>
                                  <th className="px-3 py-2 text-right font-medium w-44">จำนวนเงิน (฿) *</th>
                                  <th className="px-3 py-2 text-center w-12 font-medium">ลบ</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 bg-white">
                                {activeBill.items && activeBill.items.length > 0 ? (
                                  activeBill.items.map((item, i) => (
                                    <tr key={i} className="hover:bg-gray-50/50">
                                      <td className="px-3 py-2 text-center text-xs text-gray-400 font-mono">
                                        {i + 1}
                                      </td>
                                      <td className="px-3 py-2">
                                        <input
                                          required
                                          type="text"
                                          placeholder="เลข Invoice"
                                          value={item.invoice_no || ""}
                                          onChange={(e) => updateActiveBillItem(i, "invoice_no", e.target.value)}
                                          className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 text-sm font-medium"
                                        />
                                      </td>
                                      <td className="px-3 py-2">
                                        <div className="flex items-center gap-1.5">
                                          {item.date && item.date.length === 7 ? (
                                            <input
                                              required
                                              type="month"
                                              value={item.date}
                                              onChange={(e) => updateActiveBillItem(i, "date", e.target.value)}
                                              className="w-full px-2 py-1.5 border border-blue-400 bg-blue-50/20 rounded focus:ring-1 focus:ring-blue-500 text-sm font-medium"
                                            />
                                          ) : (
                                            <input
                                              required
                                              type="date"
                                              value={item.date ? item.date.split('T')[0] : ""}
                                              onChange={(e) => updateActiveBillItem(i, "date", e.target.value)}
                                              className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 text-sm"
                                            />
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (item.date && item.date.length === 7) {
                                                updateActiveBillItem(i, "date", `${item.date}-01`);
                                              } else {
                                                const val = item.date ? item.date.slice(0, 7) : new Date().toISOString().slice(0, 7);
                                                updateActiveBillItem(i, "date", val);
                                              }
                                            }}
                                            className={`px-2 py-1 text-xs font-medium rounded border transition-colors shrink-0 ${
                                              item.date && item.date.length === 7
                                                ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700"
                                                : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                                            }`}
                                            title={item.date && item.date.length === 7 ? "โหมด: เดือน/ปี (คลิกเพื่อสลับเป็น วัน/เดือน/ปี)" : "โหมด: วัน/เดือน/ปี (คลิกเพื่อสลับเป็น เดือน/ปี)"}
                                          >
                                            {item.date && item.date.length === 7 ? "เดือน/ปี" : "วัน/ด/ป"}
                                          </button>
                                        </div>
                                      </td>
                                      <td className="px-3 py-2">
                                        <input
                                          required
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={item.total !== undefined ? item.total : ""}
                                          onChange={(e) => updateActiveBillItem(i, "total", e.target.value)}
                                          className="w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 text-sm text-right font-medium"
                                        />
                                      </td>
                                      <td className="px-3 py-2 text-center">
                                        <button
                                          type="button"
                                          onClick={() => removeActiveBillItem(i)}
                                          disabled={activeBill.items.length <= 1}
                                          className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-400"
                                          title="ลบรายการนี้"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                                      ยังไม่มีรายการ Invoice (คลิก "เพิ่มรายการ" เพื่อเพิ่ม)
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                              <tfoot className="bg-gray-50 font-bold border-t border-gray-200">
                                <tr>
                                  <td colSpan={3} className="px-4 py-3 text-right text-gray-800">
                                    ยอดรวมสุทธิของบิลนี้:
                                  </td>
                                  <td className="px-4 py-3 text-right text-blue-700 text-base font-bold">
                                    ฿{activeBillGrandTotal.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </td>
                                  <td></td>
                                </tr>
                              </tfoot>
                            </table>
                            </TableScrollWrapper>
                          </div>
                        </div>

                        {/* Active Bill Bottom Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => removeBill(activeBillIndex)}
                            className="px-3.5 py-2 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors flex items-center gap-1.5"
                          >
                            <Trash2 size={14} /> ลบบิลนี้ออกจากชุด
                          </button>

                          <div className="flex items-center gap-3">
                            {activeBill.saved ? (
                              <div className="flex items-center gap-2 text-sm text-emerald-700 font-semibold bg-emerald-50 px-4 py-2 rounded-lg border border-emerald-200">
                                <CheckCircle2 size={18} /> บันทึกแล้ว ({activeBill.savedReceiptNo})
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSaveSingleReceipt(activeBillIndex)}
                                disabled={activeBill.saving || batchSaving}
                                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-md flex items-center gap-2 disabled:opacity-50 transition-all"
                              >
                                {activeBill.saving ? (
                                  <>
                                    <Loader2 className="animate-spin" size={16} /> กำลังบันทึก...
                                  </>
                                ) : (
                                  <>
                                    <Save size={16} /> 💾 บันทึกเฉพาะบิลนี้
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="bg-white p-12 rounded-2xl border border-gray-200 text-center text-gray-400">
                    <FileText size={48} className="mx-auto mb-3 opacity-30 text-gray-400" />
                    <p className="font-semibold text-gray-600">กรุณาเลือกบิลจากเมนูด้านซ้ายเพื่อตรวจสอบ</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
