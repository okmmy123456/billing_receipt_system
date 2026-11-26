"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { formatDateDDMMYYYY } from "@/utils/dateFormat";
import { Loader2, Search, Edit, FileText, CheckCircle2, Calendar, Settings } from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface TaxRateOption {
  id: number;
  category: "wht" | "tax";
  label: string;
  rate: number | string;
  calc_base: "total" | "before_vat";
  description: string | null;
}

interface ActualPayment {
  id: number;
  receipt_no: string;
  actual_amount: number;
  wht_amount: number;
  bank_fee: number;
  tax_amount: number;
  other_deductions: number;
  remark: string | null;
  payment_date: string | null;
}

interface ReceiptData {
  id: number;
  company_name: string;
  company_code: string;
  customer_code: string;
  customer_name: string;
  invoice_no: string;
  date: string;
  total: number;
  subtotal_before_vat?: number;
  vat_amount?: number;
  receipt_no: string;
  is_closed?: boolean;
  expected_date?: string;
  actualPayment?: ActualPayment | null;
}

export default function PaymentsPage() {
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptData | null>(null);
  
  const [subtotalAmount, setSubtotalAmount] = useState<string>("0");
  const [actualAmount, setActualAmount] = useState<string>("0");
  const [whtAmount, setWhtAmount] = useState<string>("0");
  const [bankFee, setBankFee] = useState<string>("0");
  const [taxAmount, setTaxAmount] = useState<string>("0");
  const [otherDeductions, setOtherDeductions] = useState<string>("0");
  const [remark, setRemark] = useState<string>("");
  const [paymentDate, setPaymentDate] = useState<string>("");
  const [taxRates, setTaxRates] = useState<TaxRateOption[]>([]);

  useEffect(() => {
    fetchReceipts();
    fetchTaxRates();
  }, []);

  const fetchTaxRates = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/tax-rates?active_only=true&_t=${Date.now()}`);
      setTaxRates(res.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch tax rates:", error);
    }
  };

  const fetchReceipts = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/receipts?_t=${Date.now()}`);
      setReceipts(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch receipts:", error);
    } finally {
      setLoading(false);
    }
  };

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  const openPaymentModal = (receipt: ReceiptData) => {
    setSelectedReceipt(receipt);
    const totalNum = Number(receipt.total) || 0;
    const subNum =
      receipt.subtotal_before_vat !== undefined && receipt.subtotal_before_vat !== null
        ? Number(receipt.subtotal_before_vat)
        : round2(totalNum / 1.07);
    const vatNum =
      receipt.vat_amount !== undefined && receipt.vat_amount !== null
        ? Number(receipt.vat_amount)
        : round2(totalNum - subNum);

    setSubtotalAmount(String(round2(subNum)));

    if (receipt.actualPayment) {
      const savedVat =
        Number(receipt.actualPayment.tax_amount) > 0
          ? Number(receipt.actualPayment.tax_amount)
          : vatNum;
      setActualAmount(String(receipt.actualPayment.actual_amount || 0));
      setWhtAmount(String(receipt.actualPayment.wht_amount || 0));
      setBankFee(String(receipt.actualPayment.bank_fee || 0));
      setTaxAmount(String(round2(savedVat)));
      setOtherDeductions(String(receipt.actualPayment.other_deductions || 0));
      setRemark(receipt.actualPayment.remark || "");
      setPaymentDate(receipt.actualPayment.payment_date ? receipt.actualPayment.payment_date.split('T')[0] : "");
    } else {
      setTaxAmount(String(round2(vatNum)));
      setWhtAmount("0");
      setBankFee("0");
      setOtherDeductions("0");
      setActualAmount(String(round2(subNum + vatNum)));
      setRemark("");
      setPaymentDate(new Date().toISOString().split('T')[0]);
    }
    
    setIsModalOpen(true);
  };

  // สูตรคำนวณ: ยอดก่อน VAT + VAT - WHT - ค่าธรรมเนียมธนาคาร - หักอื่นๆ
  const calculateNetActualAmount = (
    sub: string | number,
    vat: string | number,
    wht: string | number,
    fee: string | number,
    other: string | number
  ) => {
    const subNum = Number(sub) || 0;
    const vatNum = Number(vat) || 0;
    const totalDeduct = (Number(wht) || 0) + (Number(fee) || 0) + (Number(other) || 0);
    const net = Math.max(0, subNum + vatNum - totalDeduct);
    setActualAmount(String(round2(net)));
  };

  const handleSubtotalChange = (val: string) => {
    setSubtotalAmount(val);
    calculateNetActualAmount(val, taxAmount, whtAmount, bankFee, otherDeductions);
  };

  const handleWhtChange = (val: string) => {
    setWhtAmount(val);
    calculateNetActualAmount(subtotalAmount, taxAmount, val, bankFee, otherDeductions);
  };

  const handleBankFeeChange = (val: string) => {
    setBankFee(val);
    calculateNetActualAmount(subtotalAmount, taxAmount, whtAmount, val, otherDeductions);
  };

  const handleTaxAmountChange = (val: string) => {
    setTaxAmount(val);
    calculateNetActualAmount(subtotalAmount, val, whtAmount, bankFee, otherDeductions);
  };

  const handleOtherDeductionsChange = (val: string) => {
    setOtherDeductions(val);
    calculateNetActualAmount(subtotalAmount, taxAmount, whtAmount, bankFee, val);
  };

  const whtRates = taxRates.filter((r) => r.category === "wht");
  const vatTaxRates = taxRates.filter((r) => r.category === "tax");

  const computeAmountByRate = (rateObj: TaxRateOption) => {
    const pct = Number(rateObj.rate) || 0;
    const subNum = Number(subtotalAmount) || 0;
    const totalNum = subNum + (Number(taxAmount) || 0);
    const base = rateObj.calc_base === "total" ? totalNum : subNum;
    return round2(base * (pct / 100));
  };

  const handleApplyWhtRate = (rateObj: TaxRateOption) => {
    if (!selectedReceipt) return;
    const calculated = computeAmountByRate(rateObj);
    setWhtAmount(String(calculated));
    calculateNetActualAmount(subtotalAmount, taxAmount, calculated, bankFee, otherDeductions);
  };

  const handleApplyTaxRate = (rateObj: TaxRateOption) => {
    if (!selectedReceipt) return;
    const subNum = Number(subtotalAmount) || 0;
    const pct = Number(rateObj.rate) || 0;
    const calculated = round2(subNum * (pct / 100));
    setTaxAmount(String(calculated));
    calculateNetActualAmount(subtotalAmount, calculated, whtAmount, bankFee, otherDeductions);
  };

  const handleAutoSyncActualAmount = () => {
    if (!selectedReceipt) return;
    calculateNetActualAmount(subtotalAmount, taxAmount, whtAmount, bankFee, otherDeductions);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReceipt) return;
    
    setSaving(true);
    try {
      const payload = {
        company_code: selectedReceipt.company_code,
        actual_amount: Number(actualAmount) || 0,
        wht_amount: Number(whtAmount) || 0,
        bank_fee: Number(bankFee) || 0,
        tax_amount: Number(taxAmount) || 0,
        other_deductions: Number(otherDeductions) || 0,
        remark: remark,
        payment_date: paymentDate || null
      };
      
      await axios.post(`${API_URL}/api/actual-payments/${selectedReceipt.receipt_no}`, payload);
      setIsModalOpen(false);
      fetchReceipts();
    } catch (error) {
      console.error("Failed to save payment:", error);
      alert("เกิดข้อผิดพลาดในการบันทึกยอดรับเงิน");
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (val: number) =>
    val.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const formatDate = (dateStr: string) => formatDateDDMMYYYY(dateStr, "-");

  const filtered = receipts.filter((r) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.receipt_no.toLowerCase().includes(term) ||
      r.customer_code.toLowerCase().includes(term) ||
      r.customer_name.toLowerCase().includes(term) ||
      r.invoice_no.toLowerCase().includes(term)
    );
  });

  // คำนวณยอดรวมตามสูตร: ยอดก่อน VAT + VAT - (WHT + ค่าธรรมเนียม + หักอื่นๆ)
  const totalDeductions = (Number(whtAmount) || 0) + (Number(bankFee) || 0) + (Number(otherDeductions) || 0);
  const grossWithVat = (Number(subtotalAmount) || 0) + (Number(taxAmount) || 0);
  const expectedActualAmount = selectedReceipt ? Math.max(0, round2(grossWithVat - totalDeductions)) : 0;
  const isMatch = Math.abs(expectedActualAmount - (Number(actualAmount) || 0)) < 0.01;

  return (
    <div className="p-8">
      <div className="flex justify-between items-end mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">รายการรับเงินจริง</h1>
          <p className="text-gray-500 text-sm mt-1">กระทบยอด (Reconcile) บิลใบเสร็จที่ได้รับชำระแล้ว</p>
        </div>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหาเลขที่ใบเสร็จ, ลูกค้า..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-500">
            <Loader2 className="animate-spin mb-2" size={32} />
            <p>กำลังโหลดข้อมูล...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-400">
            <FileText size={48} className="mb-4 text-gray-200" />
            <p className="text-lg font-medium text-gray-500">ยังไม่มีข้อมูล</p>
          </div>
        ) : (
          <TableScrollWrapper>
            <table className="w-full text-left text-sm min-w-[950px]">
              <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 font-medium">#</th>
                  <th className="px-4 py-3 font-medium">เลขที่ใบเสร็จ</th>
                  <th className="px-4 py-3 font-medium">ลูกค้า</th>
                  <th className="px-4 py-3 font-medium text-right">ยอดตามบิล (฿)</th>
                  <th className="px-4 py-3 font-medium text-right text-blue-700">ยอดรับจริง (฿)</th>
                  <th className="px-4 py-3 font-medium">วันที่รับเงิน</th>
                  <th className="px-4 py-3 font-medium text-center">สถานะ</th>
                  <th className="px-4 py-3 font-medium text-center">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((r, index) => {
                  const hasPayment = !!r.actualPayment && Number(r.actualPayment.actual_amount) > 0;
                  return (
                    <tr key={r.receipt_no} className="hover:bg-blue-50 transition-colors">
                      <td className="px-4 py-3 text-gray-400 text-xs">{index + 1}</td>
                      <td className="px-4 py-3 font-medium">
                        <a 
                          href={`/receipts/${r.receipt_no}/print`} 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1"
                          title="คลิกเพื่อดูใบเสร็จ"
                        >
                          {r.receipt_no}
                        </a>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        <div><span className="bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded">{r.customer_code}</span></div>
                        <div className="text-xs text-gray-500 mt-0.5 truncate max-w-[200px]">{r.customer_name}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-900">
                        ฿{formatCurrency(Number(r.total))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {hasPayment ? (
                          <div>
                            <span className="font-bold text-blue-700">฿{formatCurrency(Number(r.actualPayment!.actual_amount))}</span>
                            {(() => {
                              const p = r.actualPayment!;
                              const deduct = (Number(p.wht_amount) || 0) + (Number(p.bank_fee) || 0) + (Number(p.other_deductions) || 0);
                              return deduct > 0 ? (
                                <div className="text-[11px] text-red-500 font-normal">
                                  หัก: -฿{formatCurrency(deduct)}
                                </div>
                              ) : null;
                            })()}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {hasPayment && r.actualPayment!.payment_date ? formatDate(r.actualPayment!.payment_date) : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {hasPayment ? (
                          <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 px-2 py-1 rounded-md text-xs font-medium">
                            <CheckCircle2 size={14} /> บันทึกแล้ว
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-yellow-50 text-yellow-700 px-2 py-1 rounded-md text-xs font-medium">
                            รอรับเงิน
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => openPaymentModal(r)}
                          className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shadow-sm"
                        >
                          {hasPayment ? "แก้ไขยอด" : "กรอกยอดรับเงิน"}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableScrollWrapper>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && selectedReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">บันทึกยอดรับเงินจริง</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <Search size={20} className="hidden" /> {/* Temp hidden icon to satisfy linter if X is missing */}
                <span className="text-xl leading-none">&times;</span>
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto">
              {/* Receipt Summary */}
              <div className="mb-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-xs font-semibold uppercase text-slate-500">เลขที่ใบเสร็จ</span>
                  <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{selectedReceipt.receipt_no}</span>
                </div>
                <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-200">
                  <span className="text-sm text-slate-600">ยอดตามบิล (Invoice Total):</span>
                  <span className="text-lg font-bold text-slate-900">฿{formatCurrency(Number(selectedReceipt.total))}</span>
                </div>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                {/* ฐานคำนวณ: ยอดก่อน VAT + VAT */}
                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-200/80 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold uppercase tracking-wider text-blue-900">
                      ➕ ยอดก่อน VAT + ภาษีมูลค่าเพิ่ม (VAT)
                    </label>
                    <span className="text-xs font-semibold text-blue-800 bg-blue-100/70 px-2 py-0.5 rounded-full">
                      รวม VAT: ฿{formatCurrency(grossWithVat)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">ยอดก่อน VAT (ฐานคำนวณ)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={subtotalAmount}
                        onChange={e => handleSubtotalChange(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
                        <label className="text-xs font-medium text-gray-700">บวก VAT (+)</label>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => handleTaxAmountChange("0")}
                            className="text-[10px] bg-white border border-gray-200 hover:bg-blue-100 px-1.5 py-0.5 rounded text-gray-700 transition-colors"
                            title="VAT 0% (ส่งออก/ยกเว้น)"
                          >
                            0%
                          </button>
                          {vatTaxRates.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => handleApplyTaxRate(r)}
                              className="text-[10px] bg-white border border-gray-200 hover:bg-blue-100 px-1.5 py-0.5 rounded text-gray-700 transition-colors"
                              title={`${r.description || `คิด ${r.rate}%`} (จากยอดก่อน VAT)`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        value={taxAmount}
                        onChange={e => handleTaxAmountChange(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Deductions Section */}
                <div className="bg-orange-50/50 p-4 rounded-xl border border-orange-200/80 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold uppercase tracking-wider text-orange-900 flex items-center gap-1.5">
                      <span>➖ รายการหัก / ค่าใช้จ่าย (Deductions)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/tax-rates"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-700 hover:text-purple-900 hover:underline"
                        title="ตั้งค่าอัตรา WHT / ภาษี"
                      >
                        <Settings className="w-3 h-3" />
                        ตั้งค่าอัตรา %
                      </Link>
                      <span className="text-xs font-semibold text-orange-800 bg-orange-100/70 px-2 py-0.5 rounded-full">
                        รวมหัก: -฿{formatCurrency(totalDeductions)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
                        <label className="text-xs font-medium text-gray-700">หัก ณ ที่จ่าย (WHT)</label>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => handleWhtChange("0")}
                            className="text-[10px] bg-white border border-gray-200 hover:bg-orange-100 px-1.5 py-0.5 rounded text-gray-700 transition-colors"
                            title="ไม่หัก WHT"
                          >
                            0%
                          </button>
                          {whtRates.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => handleApplyWhtRate(r)}
                              className="text-[10px] bg-white border border-gray-200 hover:bg-orange-100 px-1.5 py-0.5 rounded text-gray-700 transition-colors"
                              title={`${r.description || `คิด ${r.rate}%`} (${r.calc_base === "before_vat" ? "จากยอดก่อน VAT" : "จากยอดรวมบิล"})`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        value={whtAmount}
                        onChange={e => handleWhtChange(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">ค่าธรรมเนียมธนาคาร</label>
                        <input
                          type="number"
                          step="0.01"
                          value={bankFee}
                          onChange={e => handleBankFeeChange(e.target.value)}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">หักอื่นๆ / ค่าบริการ</label>
                        <input
                          type="number"
                          step="0.01"
                          value={otherDeductions}
                          onChange={e => handleOtherDeductionsChange(e.target.value)}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actual Amount Received */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-sm font-bold text-blue-800 flex items-center gap-1.5">
                      <span>ยอดเงินที่ได้รับโอนจริง (฿) *</span>
                      <span className="text-[10px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                        คำนวณอัตโนมัติ
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoSyncActualAmount}
                      className="text-xs text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 font-medium"
                      title="คำนวณใหม่จาก: ยอดตามบิล - รายการหัก"
                    >
                      🔄 คำนวณใหม่
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={actualAmount}
                    onChange={e => setActualAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 border-2 border-blue-400 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xl font-bold text-blue-900 bg-blue-50/60"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    สูตร: ยอดบิล (฿{formatCurrency(Number(selectedReceipt.total))}) - รายการหัก (฿{formatCurrency(totalDeductions)}) = <strong>฿{formatCurrency(expectedActualAmount)}</strong>
                  </p>
                </div>

                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5">
                    <label className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                      <Calendar size={17} className="text-blue-600" />
                      <span>วันที่รับเงินจริง *</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedReceipt.expected_date && (
                        <button
                          type="button"
                          onClick={() => setPaymentDate(selectedReceipt.expected_date!.split('T')[0])}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all border ${
                            paymentDate === selectedReceipt.expected_date.split('T')[0]
                              ? "bg-blue-600 text-white border-blue-600 ring-2 ring-blue-300"
                              : "bg-white text-blue-700 border-blue-300 hover:bg-blue-100/60"
                          }`}
                          title="ใช้วันที่ตามแผนรับเงิน"
                        >
                          <span>📅 ตามแผน:</span>
                          <span className="underline decoration-blue-400">
                            {formatDate(selectedReceipt.expected_date)}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPaymentDate(new Date().toISOString().split('T')[0])}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all border ${
                          paymentDate === new Date().toISOString().split('T')[0]
                            ? "bg-slate-800 text-white border-slate-800 ring-2 ring-slate-300"
                            : "bg-white text-slate-700 border-gray-300 hover:bg-gray-100"
                        }`}
                        title="ใช้วันที่ปัจจุบัน"
                      >
                        <span>⏰ วันนี้</span>
                        <span className="text-[11px] font-normal opacity-90">
                          ({formatDateDDMMYYYY(new Date())})
                        </span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={e => setPaymentDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-base font-semibold text-gray-800 bg-white shadow-sm"
                  />
                  <p className="text-[11px] text-gray-500 mt-1.5 flex items-center gap-1">
                    <span>💡 วันที่นี้จะกำหนดว่ายอดรับเงินจริงจะไปแสดงใน <strong>Dashboard เดือนใด</strong></span>
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">หมายเหตุการหักเงิน (ถ้ามี)</label>
                  <textarea
                    rows={2}
                    value={remark}
                    onChange={e => setRemark(e.target.value)}
                    placeholder="เช่น หักค่าบริการจัดส่ง ฯลฯ"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {!isMatch && (
                  <div className="p-3 bg-amber-50 text-amber-900 text-xs rounded-xl border border-amber-200 flex justify-between items-center gap-2">
                    <div>
                      <span className="font-bold">⚠️ ยอดระบุไม่ตรงกับผลการคำนวณ:</span>
                      <div className="mt-0.5">ยอดบิลหักลบค่าใช้จ่ายควรได้ <strong>฿{formatCurrency(expectedActualAmount)}</strong> แต่ในช่องระบุ <strong>฿{formatCurrency(Number(actualAmount))}</strong> (ผลต่าง ฿{formatCurrency(Math.abs(Number(actualAmount) - expectedActualAmount))})</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoSyncActualAmount}
                      className="shrink-0 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors"
                    >
                      ปรับให้ตรง
                    </button>
                  </div>
                )}
                
                {isMatch && (
                  <div className="p-2.5 bg-green-50 text-green-800 text-xs rounded-xl border border-green-200 font-medium flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-green-600 shrink-0" />
                    <span>ยอดเงินที่ได้รับโอนจริง คำนวณตรงกับรายการหักพอดี (100%)</span>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-3 border-t border-gray-100 mt-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2 disabled:opacity-50"
                  >
                    {saving && <Loader2 size={16} className="animate-spin" />}
                    บันทึกยอดรับเงิน
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
