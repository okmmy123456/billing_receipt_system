"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import {
  Percent,
  Plus,
  Edit2,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

type TaxRateCategory = "wht" | "tax";
type TaxCalcBase = "total" | "before_vat";

interface TaxRateItem {
  id: number;
  category: TaxRateCategory;
  label: string;
  rate: number | string;
  calc_base: TaxCalcBase;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

export default function TaxRatesPage() {
  const [items, setItems] = useState<TaxRateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | TaxRateCategory>("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TaxRateItem | null>(null);
  const [category, setCategory] = useState<TaxRateCategory>("wht");
  const [rate, setRate] = useState<string>("");
  const [label, setLabel] = useState<string>("");
  const [calcBase, setCalcBase] = useState<TaxCalcBase>("total");
  const [description, setDescription] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<string>("0");
  const [isActive, setIsActive] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  const fetchRates = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await axios.get(`${API_URL}/api/tax-rates?_t=${Date.now()}`);
      setItems(res.data?.data || []);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || "ไม่สามารถโหลดข้อมูลอัตราภาษีได้");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
  }, []);

  const openCreateModal = (defaultCat: TaxRateCategory = "wht") => {
    setEditingItem(null);
    setCategory(defaultCat);
    setRate("");
    setLabel("");
    setCalcBase("total");
    setDescription("");
    setSortOrder(String(items.filter((i) => i.category === defaultCat).length + 1));
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: TaxRateItem) => {
    setEditingItem(item);
    setCategory(item.category);
    setRate(String(Number(item.rate)));
    setLabel(item.label);
    setCalcBase(item.calc_base);
    setDescription(item.description || "");
    setSortOrder(String(item.sort_order ?? 0));
    setIsActive(Boolean(item.is_active));
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numRate = Number(rate);
    if (!Number.isFinite(numRate) || numRate <= 0 || numRate > 100) {
      setErrorMsg("กรุณาระบุอัตราเปอร์เซ็นต์ระหว่าง 0.01 ถึง 100");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        category,
        rate: numRate,
        label: label.trim() || `${numRate}%`,
        calc_base: calcBase,
        description: description.trim() || null,
        sort_order: Number(sortOrder) || 0,
        is_active: isActive,
      };

      if (editingItem) {
        await axios.put(`${API_URL}/api/tax-rates/${editingItem.id}`, payload);
        setSuccessMsg("แก้ไขอัตราภาษีเรียบร้อยแล้ว");
      } else {
        await axios.post(`${API_URL}/api/tax-rates`, payload);
        setSuccessMsg("เพิ่มอัตราภาษีเรียบร้อยแล้ว");
      }

      setIsModalOpen(false);
      await fetchRates();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || "เกิดข้อผิดพลาดในการบันทึกข้อมูล");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: TaxRateItem) => {
    try {
      await axios.put(`${API_URL}/api/tax-rates/${item.id}`, {
        is_active: !item.is_active,
      });
      await fetchRates();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || "ไม่สามารถอัปเดตสถานะได้");
    }
  };

  const handleDelete = async (item: TaxRateItem) => {
    const ok = window.confirm(`ยืนยันลบอัตรา "${item.label}" (${item.category === "wht" ? "WHT" : "ภาษี"}) ?`);
    if (!ok) return;
    try {
      await axios.delete(`${API_URL}/api/tax-rates/${item.id}`);
      setSuccessMsg(`ลบอัตรา ${item.label} เรียบร้อยแล้ว`);
      await fetchRates();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || "ไม่สามารถลบข้อมูลได้");
    }
  };

  const filteredItems = items.filter((item) =>
    activeTab === "all" ? true : item.category === activeTab
  );

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 bg-purple-100 text-purple-700 rounded-lg">
              <Percent className="w-5 h-5" />
            </span>
            ตั้งค่าอัตราภาษี / หัก ณ ที่จ่าย (WHT & Tax)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            จัดการปุ่มเปอร์เซ็นต์สำหรับใช้ในเมนู รายการรับเงินจริง & กระทบยอด
          </p>
        </div>

        <button
          onClick={() => openCreateModal(activeTab === "tax" ? "tax" : "wht")}
          className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          เพิ่มอัตราภาษี
        </button>
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-red-500">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="inline-flex bg-gray-100 p-1 rounded-xl border border-gray-200">
        {[
          { key: "all", label: `ทั้งหมด (${items.length})` },
          { key: "wht", label: `หัก ณ ที่จ่าย WHT (${items.filter((i) => i.category === "wht").length})` },
          { key: "tax", label: `ภาษี Tax / VAT (${items.filter((i) => i.category === "tax").length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tab.key
                ? "bg-white text-purple-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-purple-600" />
            กำลังโหลดข้อมูล...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-sm">
            ยังไม่มีข้อมูลอัตราภาษีในหมวดหมู่นี้
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase border-b border-gray-200">
                <tr>
                  <th className="px-5 py-3">หมวดหมู่</th>
                  <th className="px-5 py-3">ป้ายปุ่ม</th>
                  <th className="px-5 py-3 text-right">อัตรา (%)</th>
                  <th className="px-5 py-3">ฐานคำนวณ</th>
                  <th className="px-5 py-3">คำอธิบาย</th>
                  <th className="px-5 py-3 text-center">ลำดับ</th>
                  <th className="px-5 py-3 text-center">สถานะ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      {item.category === "wht" ? (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800">
                          หัก ณ ที่จ่าย (WHT)
                        </span>
                      ) : (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                          ภาษี (Tax / VAT)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-bold text-gray-900">{item.label}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-gray-800">
                      {Number(item.rate)}%
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-600">
                      {item.calc_base === "before_vat"
                        ? "ฐานก่อน VAT (ยอดรวม / 1.07)"
                        : "ยอดรวมบิล (Total)"}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{item.description || "-"}</td>
                    <td className="px-5 py-3 text-center font-mono text-gray-500">
                      {item.sort_order}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button
                        onClick={() => handleToggleActive(item)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                          item.is_active
                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                      >
                        {item.is_active ? "ใช้งาน" : "ปิดใช้งาน"}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> แก้ไข
                      </button>
                      <button
                        onClick={() => handleDelete(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> ลบ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">
                {editingItem ? "แก้ไขอัตราภาษี" : "เพิ่มอัตราภาษีใหม่"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  หมวดหมู่ *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaxRateCategory)}
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-purple-500"
                >
                  <option value="wht">หัก ณ ที่จ่าย (WHT)</option>
                  <option value="tax">ภาษี (Tax / VAT)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    อัตรา (%) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    required
                    value={rate}
                    onChange={(e) => {
                      setRate(e.target.value);
                      if (!editingItem && e.target.value) {
                        setLabel(`${e.target.value}%`);
                      }
                    }}
                    placeholder="เช่น 3"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    ป้ายแสดงบนปุ่ม *
                  </label>
                  <input
                    type="text"
                    required
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="เช่น 3%"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ฐานคำนวณ
                </label>
                <select
                  value={calcBase}
                  onChange={(e) => setCalcBase(e.target.value as TaxCalcBase)}
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-purple-500"
                >
                  <option value="total">คำนวณจากยอดรวมบิล (Total × %)</option>
                  <option value="before_vat">คำนวณจากฐานก่อน VAT ((Total ÷ 1.07) × %)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    คำอธิบาย
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="เช่น ค่าบริการ / ค่าเช่า"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    ลำดับ
                  </label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                />
                <span>เปิดใช้งาน (แสดงปุ่มในหน้ารายการรับเงินจริง)</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:bg-gray-300 rounded-lg"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
