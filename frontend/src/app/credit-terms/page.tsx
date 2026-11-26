"use client";

import { useEffect, useState, useMemo } from "react";
import axios from "axios";
import {
  Clock,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calculator,
  Calendar,
  Layers,
  ArrowUpDown,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

export interface CreditTermData {
  id: number;
  code: string;
  description: string;
  term_type: "EOM" | "AFTER_INV" | "IMMEDIATE" | "LC" | "TR" | "TT" | "OTHER";
  days: number;
  calculation_rule?: string | null;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export default function CreditTermsPage() {
  const [terms, setTerms] = useState<CreditTermData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Sorting
  const [sortKey, setSortKey] = useState<keyof CreditTermData>("code");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<CreditTermData | null>(null);
  const [formData, setFormData] = useState({
    code: "",
    description: "",
    term_type: "EOM" as CreditTermData["term_type"],
    days: "30",
    calculation_rule: "",
    is_active: true,
  });
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Live Calculator state
  const [showCalculator, setShowCalculator] = useState(false);
  const [calcDate, setCalcDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [calcTermCode, setCalcTermCode] = useState<string>("60EOM");
  const [calcWeekendRule, setCalcWeekendRule] = useState<string>("shift_friday");
  const [calcResult, setCalcResult] = useState<any | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const authHeaders = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);

  useEffect(() => {
    fetchTerms();
  }, []);

  const fetchTerms = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_URL}/api/credit-terms`, { headers: authHeaders });
      if (res.data.success) {
        setTerms(res.data.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch credit terms:", err);
    } finally {
      setLoading(false);
    }
  };

  // Open Add Modal
  const handleOpenAddModal = () => {
    setEditingTerm(null);
    setFormData({
      code: "",
      description: "",
      term_type: "EOM",
      days: "30",
      calculation_rule: "",
      is_active: true,
    });
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (term: CreditTermData) => {
    setEditingTerm(term);
    setFormData({
      code: term.code,
      description: term.description,
      term_type: term.term_type,
      days: String(term.days),
      calculation_rule: term.calculation_rule || "",
      is_active: term.is_active,
    });
    setIsModalOpen(true);
  };

  // Save (Create or Update)
  const handleSaveTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.code.trim() || !formData.description.trim()) {
      alert("กรุณากรอกรหัส Credit Term และคำอธิบาย");
      return;
    }

    try {
      setFormSubmitting(true);
      const payload = {
        code: formData.code.trim().toUpperCase(),
        description: formData.description.trim(),
        term_type: formData.term_type,
        days: parseInt(formData.days, 10) || 0,
        calculation_rule: formData.calculation_rule.trim() || null,
        is_active: formData.is_active,
      };

      if (editingTerm) {
        // Update
        const res = await axios.put(`${API_URL}/api/credit-terms/${editingTerm.id}`, payload, {
          headers: authHeaders,
        });
        if (res.data.success) {
          alert("อัปเดตข้อมูล Credit Term เรียบร้อยแล้ว");
          setIsModalOpen(false);
          fetchTerms();
        }
      } else {
        // Create
        const res = await axios.post(`${API_URL}/api/credit-terms`, payload, {
          headers: authHeaders,
        });
        if (res.data.success) {
          alert("เพิ่ม Credit Term ใหม่เรียบร้อยแล้ว");
          setIsModalOpen(false);
          fetchTerms();
        }
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาด: " + (err.response?.data?.message || err.message));
    } finally {
      setFormSubmitting(false);
    }
  };

  // Delete Term
  const handleDeleteTerm = async (term: CreditTermData) => {
    if (!confirm(`คุณต้องการลบ Credit Term รหัส "${term.code}" ใช่หรือไม่?`)) return;
    try {
      const res = await axios.delete(`${API_URL}/api/credit-terms/${term.id}`, {
        headers: authHeaders,
      });
      if (res.data.success) {
        alert(res.data.message || `ลบรหัส "${term.code}" เรียบร้อยแล้ว`);
        fetchTerms();
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการลบ: " + (err.response?.data?.message || err.message));
    }
  };

  // Run Live Calculator
  const handleRunCalculation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!calcDate || !calcTermCode) return;
    try {
      setCalcLoading(true);
      const res = await axios.post(
        `${API_URL}/api/credit-terms/preview-calculation`,
        {
          invoice_date: calcDate,
          term_code: calcTermCode,
          weekend_rule: calcWeekendRule,
        },
        { headers: authHeaders }
      );
      if (res.data.success) {
        setCalcResult(res.data.data);
      }
    } catch (err: any) {
      alert("เกิดข้อผิดพลาดในการทดสอบคำนวณ: " + (err.response?.data?.message || err.message));
    } finally {
      setCalcLoading(false);
    }
  };

  // Auto-fill calculation rule description when term_type or days changes in form
  const handleTermTypeOrDaysChange = (newType: CreditTermData["term_type"], newDays: string) => {
    const d = parseInt(newDays, 10) || 0;
    let autoRule = "";
    if (newType === "EOM") {
      autoRule = `วันสิ้นเดือนของ Invoice + ${d} วัน`;
    } else if (newType === "AFTER_INV") {
      autoRule = `วันที่ออก Invoice + ${d} วัน`;
    } else if (newType === "IMMEDIATE") {
      autoRule = "ครบกำหนดทันทีตามวันที่ออก Invoice";
    } else if (newType === "TT") {
      autoRule = `โอน T/T ภายใน ${d} วันจากวันที่ออกบิล`;
    } else if (newType === "LC") {
      autoRule = `L/C ครบกำหนด ${d} วันหลังจากเปิด L/C หรือรับเอกสาร`;
    } else if (newType === "TR") {
      autoRule = `Trust Receipt ครบกำหนด ${d} วันหลังจากรับเอกสาร`;
    }
    setFormData((prev) => ({
      ...prev,
      term_type: newType,
      days: newDays,
      calculation_rule: autoRule,
    }));
  };

  // Sorting helper
  const handleSort = (key: keyof CreditTermData) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortOrder("asc");
    }
  };

  // Filter & Sorted Terms
  const filteredTerms = useMemo(() => {
    return terms
      .filter((t) => {
        const matchesSearch =
          t.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (t.calculation_rule && t.calculation_rule.toLowerCase().includes(searchTerm.toLowerCase()));

        const matchesType = selectedType === "ALL" || t.term_type === selectedType;
        const matchesStatus =
          selectedStatus === "ALL" ||
          (selectedStatus === "ACTIVE" && t.is_active) ||
          (selectedStatus === "INACTIVE" && !t.is_active);

        return matchesSearch && matchesType && matchesStatus;
      })
      .sort((a, b) => {
        let valA = a[sortKey] ?? "";
        let valB = b[sortKey] ?? "";
        if (typeof valA === "string") valA = valA.toLowerCase();
        if (typeof valB === "string") valB = valB.toLowerCase();
        if (valA < valB) return sortOrder === "asc" ? -1 : 1;
        if (valA > valB) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
  }, [terms, searchTerm, selectedType, selectedStatus, sortKey, sortOrder]);

  // Statistics
  const stats = useMemo(() => {
    const total = terms.length;
    const eomCount = terms.filter((t) => t.term_type === "EOM").length;
    const invCount = terms.filter((t) => t.term_type === "AFTER_INV").length;
    const immediateCount = terms.filter((t) => t.term_type === "IMMEDIATE").length;
    const otherCount = terms.filter((t) => ["LC", "TR", "TT", "OTHER"].includes(t.term_type)).length;
    return { total, eomCount, invCount, immediateCount, otherCount };
  }, [terms]);

  // Badge Color helper
  const getTermTypeBadge = (type: CreditTermData["term_type"]) => {
    switch (type) {
      case "EOM":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200">สิ้นเดือน (EOM)</span>;
      case "AFTER_INV":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200">นับจากบิล (After Inv)</span>;
      case "IMMEDIATE":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">ทันที (Cash)</span>;
      case "TT":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-100 text-teal-700 border border-teal-200">T/T โอนเงิน</span>;
      case "LC":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200">L/C</span>;
      case "TR":
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-100 text-sky-700 border border-sky-200">T/R</span>;
      default:
        return <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700">อื่นๆ</span>;
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-purple-100 text-purple-700 rounded-2xl border border-purple-200">
              <Clock className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">
                จัดการ Credit Terms (เครดิตเทอม)
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                ข้อมูลหลักเงื่อนไขการชำระเงินจาก QAD สำหรับใช้คำนวณวันครบกำหนดและนัดชำระเงินอัตโนมัติ
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowCalculator(!showCalculator);
              if (!showCalculator && !calcResult) handleRunCalculation();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
              showCalculator
                ? "bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-200"
                : "bg-white text-slate-700 hover:bg-slate-50 border-slate-200"
            }`}
          >
            <Calculator className="w-4 h-4" />
            {showCalculator ? "ซ่อนเครื่องคิดคำนวณ" : "ทดสอบคำนวณวันจ่ายเงิน"}
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-blue-200 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่ม Credit Term ใหม่
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">ทั้งหมดในระบบ</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{stats.total} <span className="text-xs font-normal text-slate-400">รายการ</span></div>
          <div className="text-[10px] text-slate-400 mt-1">จากระบบ QAD</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-purple-600 uppercase">สิ้นเดือน (EOM)</div>
          <div className="text-2xl font-black text-purple-700 mt-1">{stats.eomCount} <span className="text-xs font-normal text-purple-400">รหัส</span></div>
          <div className="text-[10px] text-purple-500 mt-1">นับจากวันสิ้นเดือนบิล</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-blue-600 uppercase">นับจากบิล (After Inv)</div>
          <div className="text-2xl font-black text-blue-700 mt-1">{stats.invCount} <span className="text-xs font-normal text-blue-400">รหัส</span></div>
          <div className="text-[10px] text-blue-500 mt-1">นับจากวันที่ออก Invoice</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-600 uppercase">จ่ายทันที (Cash/Adv)</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats.immediateCount} <span className="text-xs font-normal text-emerald-400">รหัส</span></div>
          <div className="text-[10px] text-emerald-500 mt-1">CASH, TTADV</div>
        </div>

        <div className="col-span-2 sm:col-span-1 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-amber-600 uppercase">L/C, T/R, T/T</div>
          <div className="text-2xl font-black text-amber-700 mt-1">{stats.otherCount} <span className="text-xs font-normal text-amber-400">รหัส</span></div>
          <div className="text-[10px] text-amber-500 mt-1">การค้าต่างประเทศ/โอน</div>
        </div>
      </div>

      {/* Collapsible Interactive Calculator */}
      {showCalculator && (
        <div className="p-5 bg-gradient-to-br from-purple-50/70 via-white to-blue-50/50 rounded-3xl border border-purple-200/80 shadow-md animate-in fade-in slide-in-from-top-3 duration-200 space-y-4">
          <div className="flex items-center justify-between border-b border-purple-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-purple-600 text-white rounded-lg">
                <Calculator className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-800">เครื่องมือจำลองคำนวณวันจ่ายเงิน (Live Due Date Calculator)</h3>
                <p className="text-xs text-slate-500">ทดสอบวันที่ Invoice กับ Credit Term รหัสต่างๆ เพื่อตรวจเช็คผลลัพธ์การคำนวณ</p>
              </div>
            </div>
            <button
              onClick={() => setShowCalculator(false)}
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleRunCalculation} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">วันที่ออก Invoice</label>
              <input
                type="date"
                required
                value={calcDate}
                onChange={(e) => setCalcDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">เลือกรหัส Credit Term</label>
              <select
                value={calcTermCode}
                onChange={(e) => setCalcTermCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono font-semibold"
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.code} - {t.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">เงื่อนไขวันหยุดลูกค้า</label>
              <select
                value={calcWeekendRule}
                onChange={(e) => setCalcWeekendRule(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="shift_friday">ถอยหลังเป็นวันศุกร์ (Shift Friday) [นิยม]</option>
                <option value="shift_monday">เลื่อนเป็นวันจันทร์ (Shift Monday)</option>
              </select>
            </div>

            <div>
              <button
                type="submit"
                disabled={calcLoading}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {calcLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                กดคำนวณผลลัพธ์
              </button>
            </div>
          </form>

          {/* Calculator Result Box */}
          {calcResult && (
            <div className="p-4 bg-white rounded-2xl border border-purple-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-purple-600" />
                  สูตร: <span className="font-semibold text-slate-700">{calcResult.explanation}</span>
                </div>
                <div className="text-xs text-slate-500">
                  วันคำนวณดิบ: <span className="font-mono text-slate-700">{calcResult.raw_due_date}</span>
                  {calcResult.weekend_shifted && (
                    <span className="ml-2 text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold">
                      ⚡ มีการปัดวันหยุดเสาร์-อาทิตย์
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[11px] text-slate-400 block">วันคาดว่าจะได้รับเงินจริง (Final Due Date)</span>
                <span className="text-xl font-mono font-black text-purple-700 bg-purple-50 px-3 py-1 rounded-xl border border-purple-200 inline-block mt-0.5">
                  {calcResult.final_due_date}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาตามรหัส, คำอธิบาย, หรือสูตร..."
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-slate-50/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Term Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 text-slate-700"
          >
            <option value="ALL">ทุกประเภท (All Types)</option>
            <option value="EOM">สิ้นเดือน (EOM)</option>
            <option value="AFTER_INV">นับจากบิล (After Inv)</option>
            <option value="IMMEDIATE">จ่ายทันที (Immediate)</option>
            <option value="TT">T/T โอนเงิน</option>
            <option value="LC">L/C</option>
            <option value="TR">T/R</option>
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 text-slate-700"
          >
            <option value="ALL">ทุกสถานะ</option>
            <option value="ACTIVE">เปิดใช้งาน (Active)</option>
            <option value="INACTIVE">ปิดใช้งาน (Inactive)</option>
          </select>

          <button
            type="button"
            onClick={fetchTerms}
            className="p-2 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-xl border border-slate-200 transition cursor-pointer"
            title="รีเฟรชข้อมูล"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Credit Terms Table */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <TableScrollWrapper>
          <table className="w-full text-left text-xs border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold select-none">
                <th className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition" onClick={() => handleSort("code")}>
                  <div className="flex items-center gap-1">
                    <span>Credit Terms Code</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </th>
                <th className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition" onClick={() => handleSort("description")}>
                  <div className="flex items-center gap-1">
                    <span>Description (คำอธิบายจาก QAD)</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </th>
                <th className="py-3.5 px-4">ประเภทเงื่อนไข</th>
                <th className="py-3.5 px-4 text-center cursor-pointer hover:bg-slate-100 transition" onClick={() => handleSort("days")}>
                  <div className="flex items-center justify-center gap-1">
                    <span>จำนวนวัน</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </th>
                <th className="py-3.5 px-4">สูตรการคำนวณวันจ่ายเงิน</th>
                <th className="py-3.5 px-4 text-center">สถานะ</th>
                <th className="py-3.5 px-4 text-center">การดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-purple-600 mb-2" />
                    กำลังโหลดข้อมูล Credit Terms...
                  </td>
                </tr>
              ) : filteredTerms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    ไม่พบรายการ Credit Terms ตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              ) : (
                filteredTerms.map((term) => (
                  <tr key={term.id} className="hover:bg-slate-50/70 transition group">
                    <td className="py-3 px-4 font-mono font-bold text-purple-700 text-sm whitespace-nowrap">
                      {term.code}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {term.description}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getTermTypeBadge(term.term_type)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700 whitespace-nowrap">
                      {term.days} วัน
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {term.calculation_rule || "-"}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      {term.is_active ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          ใช้งาน
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">
                          ปิดใช้งาน
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCalcTermCode(term.code);
                            setShowCalculator(true);
                          }}
                          title="ทดสอบคำนวณวันจ่ายเงินของรหัสนี้"
                          className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer"
                        >
                          <Calculator className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(term)}
                          title="แก้ไข Credit Term นี้"
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTerm(term)}
                          title="ลบรายการนี้"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableScrollWrapper>

        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 bg-slate-50/50">
          <div>
            แสดง <span className="font-semibold text-slate-700">{filteredTerms.length}</span> จากทั้งหมด{" "}
            <span className="font-semibold text-slate-700">{terms.length}</span> รายการ
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-purple-100 text-purple-700 rounded-2xl border border-purple-200">
                  <Clock className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    {editingTerm ? `แก้ไข Credit Term (${editingTerm.code})` : "เพิ่ม Credit Term ใหม่"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    กำหนดรหัส คำอธิบาย และสูตรการคำนวณวันครบกำหนด
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSaveTerm} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Credit Terms Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono text-sm uppercase font-bold"
                  placeholder="เช่น 60EOM, 30INV, CASH"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Description (คำอธิบาย) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
                  placeholder="เช่น 60 days after end of month"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    ประเภทเงื่อนไข
                  </label>
                  <select
                    value={formData.term_type}
                    onChange={(e) => handleTermTypeOrDaysChange(e.target.value as any, formData.days)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm bg-white"
                  >
                    <option value="EOM">สิ้นเดือน (EOM)</option>
                    <option value="AFTER_INV">นับจากบิล (After Inv)</option>
                    <option value="IMMEDIATE">จ่ายทันที (Immediate / Cash)</option>
                    <option value="TT">T/T โอนเงิน</option>
                    <option value="LC">L/C</option>
                    <option value="TR">T/R</option>
                    <option value="OTHER">อื่นๆ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    จำนวนวัน (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.days}
                    onChange={(e) => handleTermTypeOrDaysChange(formData.term_type, e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm font-mono font-bold"
                    placeholder="เช่น 30, 60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  คำอธิบายสูตรคำนวณ (Calculation Rule)
                </label>
                <input
                  type="text"
                  value={formData.calculation_rule}
                  onChange={(e) => setFormData({ ...formData, calculation_rule: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
                  placeholder="เช่น วันสิ้นเดือนของ Invoice + 60 วัน"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 w-4 h-4"
                  />
                  <span className="text-xs font-semibold text-slate-700">เปิดใช้งานรหัส Credit Term นี้ในระบบ</span>
                </label>
              </div>

              <button type="submit" className="hidden" />
            </form>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3 sticky bottom-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition text-sm font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={formSubmitting}
                onClick={handleSaveTerm}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-md shadow-purple-500/20 transition cursor-pointer disabled:opacity-50"
              >
                {formSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    กำลังบันทึก...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {editingTerm ? "บันทึกการแก้ไข" : "บันทึกข้อมูล"}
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
