"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import {
  Loader2,
  Landmark,
  Search,
  Plus,
  Edit,
  Trash2,
  X,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface BankData {
  id: number;
  bank_code: string;
  bank_name: string;
}

export default function BanksPage() {
  const [banks, setBanks] = useState<BankData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Sorting
  const [sortConfig, setSortConfig] = useState<{ key: keyof BankData; direction: "asc" | "desc" } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const itemsPerPage = 20;

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState<{ bank_code: string; bank_name: string }>({
    bank_code: "",
    bank_name: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchBanks();
  }, []);

  const fetchBanks = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/banks`);
      setBanks(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch banks:", error);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setFormData({ bank_code: "", bank_name: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (bank: BankData) => {
    setEditingId(bank.id);
    setFormData({ bank_code: bank.bank_code, bank_name: bank.bank_name });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const bank_code = formData.bank_code.trim().toUpperCase();
    const bank_name = formData.bank_name.trim();
    if (!bank_code || !bank_name) {
      alert("กรุณากรอกรหัสธนาคารและชื่อธนาคาร");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingId) {
        await axios.put(`${API_URL}/api/banks/${editingId}`, { bank_code, bank_name });
      } else {
        await axios.post(`${API_URL}/api/banks`, { bank_code, bank_name });
      }
      setIsModalOpen(false);
      fetchBanks();
    } catch (error: any) {
      console.error("Save error:", error);
      alert(error.response?.data?.error || "เกิดข้อผิดพลาดในการบันทึกข้อมูลธนาคาร");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (bank: BankData) => {
    if (!confirm(`คุณต้องการลบธนาคาร "${bank.bank_name} (${bank.bank_code})" ใช่หรือไม่?`)) return;
    try {
      await axios.delete(`${API_URL}/api/banks/${bank.id}`);
      fetchBanks();
    } catch (error: any) {
      console.error("Delete error:", error);
      alert(error.response?.data?.error || "เกิดข้อผิดพลาดในการลบธนาคาร");
    }
  };

  const handleSort = (key: keyof BankData) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof BankData) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ChevronUp size={14} className="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />;
    }
    return sortConfig.direction === "asc" ? (
      <ChevronUp size={14} className="text-blue-600" />
    ) : (
      <ChevronDown size={14} className="text-blue-600" />
    );
  };

  const filtered = banks.filter(
    (b) =>
      b.bank_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.bank_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const sortedAndFiltered = [...filtered].sort((a, b) => {
    if (!sortConfig) return 0;
    const { key, direction } = sortConfig;
    const valA = String(a[key] ?? "");
    const valB = String(b[key] ?? "");
    return direction === "asc" ? valA.localeCompare(valB, "th") : valB.localeCompare(valA, "th");
  });

  const totalPages = Math.max(1, Math.ceil(sortedAndFiltered.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentData = sortedAndFiltered.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
    setPageInput("1");
  }, [searchTerm]);

  const goToPage = (page: number) => {
    const target = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(target);
    setPageInput(String(target));
  };

  const handlePageInputSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const pageNum = parseInt(pageInput, 10);
      if (!isNaN(pageNum)) goToPage(pageNum);
      else setPageInput(String(currentPage));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Landmark className="text-blue-600" size={26} />
            จัดการข้อมูลธนาคาร (Banks)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            รายชื่อธนาคารหลักในระบบ สำหรับเลือกใช้งานในข้อมูลบริษัทและใบเสร็จรับเงิน
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium shadow-sm transition-colors text-sm"
        >
          <Plus size={18} />
          เพิ่มธนาคารใหม่
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="ค้นหาด้วยรหัสธนาคาร หรือชื่อธนาคาร..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>
        <div className="text-sm text-gray-500">
          ทั้งหมด <span className="font-semibold text-gray-800">{sortedAndFiltered.length}</span> รายการ
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-400">
            <Loader2 className="animate-spin mb-3 text-blue-600" size={32} />
            <p className="text-sm">กำลังโหลดข้อมูลธนาคาร...</p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-400">
            <Landmark size={48} className="mb-4 text-gray-200" />
            <p className="text-lg font-medium text-gray-500">
              {searchTerm ? "ไม่พบข้อมูลที่ค้นหา" : "ยังไม่มีข้อมูลธนาคาร"}
            </p>
          </div>
        ) : (
          <>
            <TableScrollWrapper className="flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-100 select-none">
                  <tr>
                    <th className="px-6 py-3 font-medium w-16 text-center">#</th>
                    <th
                      className="px-6 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors w-48"
                      onClick={() => handleSort("bank_code")}
                    >
                      <div className="flex items-center gap-1">
                        รหัสธนาคาร (Code) {getSortIcon("bank_code")}
                      </div>
                    </th>
                    <th
                      className="px-6 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort("bank_name")}
                    >
                      <div className="flex items-center gap-1">
                        ชื่อธนาคาร (Bank Name) {getSortIcon("bank_name")}
                      </div>
                    </th>
                    <th className="px-6 py-3 font-medium text-center w-32">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {currentData.map((bank, index) => (
                    <tr key={bank.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-3.5 text-gray-400 text-xs text-center align-middle">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-blue-600 align-middle">
                        {bank.bank_code}
                      </td>
                      <td className="px-6 py-3.5 text-gray-800 align-middle">
                        {bank.bank_name}
                      </td>
                      <td className="px-6 py-3.5 text-center align-middle">
                        <div className="flex justify-center gap-2">
                          <button
                            onClick={() => openEditModal(bank)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors"
                            title="แก้ไข"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(bank)}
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

            {/* Pagination */}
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

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">
                {editingId ? "แก้ไขข้อมูลธนาคาร" : "เพิ่มธนาคารใหม่"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form id="bankForm" onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  รหัสธนาคาร (Bank Code) *
                </label>
                <input
                  required
                  type="text"
                  placeholder="เช่น KBANK, SCB, BBL"
                  value={formData.bank_code}
                  onChange={(e) => setFormData({ ...formData, bank_code: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 uppercase"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  ชื่อธนาคาร (Bank Name) *
                </label>
                <input
                  required
                  type="text"
                  placeholder="เช่น ธนาคารกสิกรไทย"
                  value={formData.bank_name}
                  onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </form>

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
                form="bankForm"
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
