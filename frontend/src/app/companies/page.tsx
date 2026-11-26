"use client";

import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { Loader2, Building2, Search, Plus, Edit, Trash2, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Upload } from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

interface CompanyData {
  id: number;
  company_code: string;
  company_name: string;
  company_name_th: string | null;
  address: string | null;
  address_line2: string | null;
  tax_id: string | null;
  phone: string | null;
  fax: string | null;
  logo_url: string | null;
  bank_name?: string | null;
  branch?: string | null;
  bank_account_no?: string | null;
  bank_accounts?: Array<{
    id?: number;
    bank_name: string;
    branch?: string | null;
    bank_account_no: string;
    is_default?: boolean;
  }>;
  createdAt: string;
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<CompanyData[]>([]);
  const [banks, setBanks] = useState<{ bank_code: string; bank_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Sorting
  const [sortConfig, setSortConfig] = useState<{ key: keyof CompanyData, direction: "asc" | "desc" } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const itemsPerPage = 20;

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<CompanyData>>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchCompanies();
    fetchBanks();
  }, []);

  const fetchBanks = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/banks`);
      setBanks(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch banks:", error);
    }
  };

  const fetchCompanies = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/companies`);
      setCompanies(res.data.data || []);
    } catch (error) {
      console.error("Failed to fetch companies:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("คุณต้องการลบบริษัทนี้ใช่หรือไม่?")) return;
    try {
      await axios.delete(`${API_URL}/api/companies/${id}`);
      fetchCompanies();
    } catch (error) {
      console.error("Delete error:", error);
      alert("เกิดข้อผิดพลาดในการลบบริษัท");
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setFormData({ company_code: "", company_name: "", company_name_th: "", address: "", address_line2: "", tax_id: "", phone: "", fax: "", bank_name: "", branch: "", bank_account_no: "", bank_accounts: [] });
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsModalOpen(true);
  };

  const openEditModal = (company: CompanyData) => {
    setEditingId(company.id);
    const existingAccounts =
      company.bank_accounts && company.bank_accounts.length > 0
        ? company.bank_accounts.map((a) => ({
            bank_name: a.bank_name || "",
            branch: a.branch || "",
            bank_account_no: a.bank_account_no || "",
            is_default: Boolean(a.is_default),
          }))
        : company.bank_name || company.bank_account_no
        ? [{ bank_name: company.bank_name || "", branch: company.branch || "", bank_account_no: company.bank_account_no || "", is_default: true }]
        : [];
    setFormData({ ...company, bank_accounts: existingAccounts });
    setSelectedFile(null);
    setPreviewUrl(company.logo_url ? `${API_URL}${company.logo_url}` : null);
    setIsModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.company_code || !formData.company_name) {
      alert("กรุณากรอกรหัสบริษัทและชื่อบริษัท");
      return;
    }

    setIsSubmitting(true);
    
    const submitData = new FormData();
    submitData.append("company_code", formData.company_code || "");
    submitData.append("company_name", formData.company_name || "");
    submitData.append("company_name_th", formData.company_name_th || "");
    submitData.append("address", formData.address || "");
    submitData.append("address_line2", formData.address_line2 || "");
    submitData.append("tax_id", formData.tax_id || "");
    submitData.append("phone", formData.phone || "");
    submitData.append("fax", formData.fax || "");
    submitData.append("bank_name", formData.bank_name || "");
    submitData.append("branch", formData.branch || "");
    submitData.append("bank_account_no", formData.bank_account_no || "");
    submitData.append("bank_accounts", JSON.stringify(formData.bank_accounts || []));
    if (selectedFile) {
      submitData.append("logo", selectedFile);
    }

    try {
      if (editingId) {
        await axios.put(`${API_URL}/api/companies/${editingId}`, submitData, {
          headers: { "Content-Type": "multipart/form-data" }
        });
        alert("อัปเดตข้อมูลสำเร็จ");
      } else {
        await axios.post(`${API_URL}/api/companies`, submitData, {
          headers: { "Content-Type": "multipart/form-data" }
        });
        alert("เพิ่มข้อมูลสำเร็จ");
      }
      setIsModalOpen(false);
      fetchCompanies();
    } catch (error: any) {
      console.error("Save error:", error);
      alert(error.response?.data?.error || "เกิดข้อผิดพลาดในการบันทึกข้อมูล");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSort = (key: keyof CompanyData) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof CompanyData) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ChevronUp size={14} className="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />;
    }
    return sortConfig.direction === "asc" 
      ? <ChevronUp size={14} className="text-blue-600" /> 
      : <ChevronDown size={14} className="text-blue-600" />;
  };

  // Filter Data
  const filtered = companies.filter((c) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.company_code.toLowerCase().includes(term) ||
      c.company_name.toLowerCase().includes(term)
    );
  });

  // Sort Data
  const sortedAndFiltered = [...filtered].sort((a, b) => {
    if (!sortConfig) return 0;
    
    const aValue = String(a[sortConfig.key] || "").toLowerCase();
    const bValue = String(b[sortConfig.key] || "").toLowerCase();

    if (aValue < bValue) return sortConfig.direction === "asc" ? -1 : 1;
    if (aValue > bValue) return sortConfig.direction === "asc" ? 1 : -1;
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
          <h1 className="text-2xl font-bold text-gray-900">รายชื่อบริษัท</h1>
          <p className="text-gray-500 text-sm mt-1">
            ค้นพบ {sortedAndFiltered.length} รายการ จากทั้งหมด {companies.length} รายการ
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
          >
            <Plus size={16} />
            เพิ่มบริษัท
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหารหัสบริษัท, ชื่อบริษัท..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
          />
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
            <Building2 size={48} className="mb-4 text-gray-200" />
            <p className="text-lg font-medium text-gray-500">
              {searchTerm ? "ไม่พบข้อมูลที่ค้นหา" : "ยังไม่มีข้อมูลบริษัท"}
            </p>
          </div>
        ) : (
          <>
            <TableScrollWrapper className="flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap min-w-[900px]">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-100 select-none">
                  <tr>
                    <th className="px-6 py-3 font-medium w-16 text-center">#</th>
                    <th className="px-6 py-3 font-medium">โลโก้</th>
                    <th 
                      className="px-6 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('company_code')}
                    >
                      <div className="flex items-center gap-1">
                        รหัสบริษัท (Code) {getSortIcon('company_code')}
                      </div>
                    </th>
                    <th 
                      className="px-6 py-3 font-medium cursor-pointer group hover:bg-gray-100 transition-colors"
                      onClick={() => handleSort('company_name')}
                    >
                      <div className="flex items-center gap-1">
                        ชื่อบริษัท (EN/TH) {getSortIcon('company_name')}
                      </div>
                    </th>
                    <th className="px-6 py-3 font-medium">เลขเสียภาษี (Tax ID)</th>
                    <th className="px-6 py-3 font-medium">บัญชีรับเงินโอน</th>
                    <th className="px-6 py-3 font-medium text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {currentData.map((company, index) => (
                    <tr key={company.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-3.5 text-gray-400 text-xs text-center align-middle">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-6 py-3.5 align-middle">
                        {company.logo_url ? (
                          <div className="relative flex items-center group">
                            <div className="w-10 h-10 rounded-md bg-white border border-gray-200 flex items-center justify-center overflow-hidden cursor-pointer">
                              <img src={`${API_URL}${company.logo_url}`} alt={company.company_name} className="w-full h-full object-contain" />
                            </div>
                            
                            {/* Hover Popup */}
                            <div className="absolute left-12 top-1/2 -translate-y-1/2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-[100] bg-white p-3 rounded-xl shadow-2xl border border-gray-100 pointer-events-none" style={{ width: '200px', height: '200px' }}>
                              <img src={`${API_URL}${company.logo_url}`} alt={company.company_name} className="w-full h-full object-contain" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-300">
                            <Building2 size={20} />
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-blue-600 align-middle">
                        {company.company_code}
                      </td>
                      <td className="px-6 py-3.5 text-gray-700 align-middle">
                        <div>{company.company_name}</div>
                        {company.company_name_th && <div className="text-xs text-gray-500 mt-0.5">{company.company_name_th}</div>}
                      </td>
                      <td className="px-6 py-3.5 text-gray-600 align-middle">
                        {company.tax_id || '-'}
                      </td>
                      <td className="px-6 py-3.5 text-gray-600 align-middle text-xs">
                        {company.bank_accounts && company.bank_accounts.length > 0 ? (
                          <div className="space-y-1.5">
                            {company.bank_accounts.map((acc, idx) => (
                              <div key={acc.id || idx} className="leading-snug">
                                <div className="font-medium text-gray-800 flex items-center gap-1.5">
                                  <span>{acc.bank_name || '-'}</span>
                                  {acc.is_default && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold">
                                      หลัก
                                    </span>
                                  )}
                                </div>
                                <div className="text-gray-500">
                                  {[acc.branch ? `สาขา ${acc.branch}` : null, acc.bank_account_no].filter(Boolean).join(' • ')}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : company.bank_name || company.bank_account_no ? (
                          <div>
                            <div className="font-medium text-gray-800">{company.bank_name || '-'}</div>
                            <div className="text-gray-500">
                              {[company.branch ? `สาขา ${company.branch}` : null, company.bank_account_no].filter(Boolean).join(' • ')}
                            </div>
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-center align-middle">
                        <div className="flex justify-center gap-2">
                          <button 
                            onClick={() => openEditModal(company)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors"
                            title="แก้ไข"
                          >
                            <Edit size={16} />
                          </button>
                          <button 
                            onClick={() => handleDelete(company.id)}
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
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">
                {editingId ? "แก้ไขข้อมูลบริษัท" : "เพิ่มบริษัทใหม่"}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <form id="companyForm" onSubmit={handleSave} className="space-y-4">
                
                {/* Logo Upload Section */}
                <div className="flex flex-col items-center justify-center mb-6">
                  <div className="relative w-24 h-24 mb-3 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden hover:bg-gray-100 transition-colors group">
                    {previewUrl ? (
                      <img src={previewUrl} alt="Preview" className="w-full h-full object-contain" />
                    ) : (
                      <div className="text-center text-gray-400">
                        <Building2 size={32} className="mx-auto mb-1 opacity-50" />
                      </div>
                    )}
                    <div 
                      className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={20} className="text-white mb-1" />
                      <span className="text-white text-xs font-medium">เปลี่ยนโลโก้</span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                  />
                  <p className="text-xs text-gray-500">รองรับไฟล์ JPG, PNG (ขนาดไม่เกิน 2MB)</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">รหัสบริษัท (Code) *</label>
                  <input
                    required
                    disabled={!!editingId}
                    type="text"
                    value={formData.company_code || ""}
                    onChange={e => setFormData({...formData, company_code: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อบริษัท (English) *</label>
                  <input
                    required
                    type="text"
                    value={formData.company_name || ""}
                    onChange={e => setFormData({...formData, company_name: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อบริษัท (Thai)</label>
                  <input
                    type="text"
                    value={formData.company_name_th || ""}
                    onChange={e => setFormData({...formData, company_name_th: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">เลขประจำตัวผู้เสียภาษีอากร (Tax ID)</label>
                  <input
                    type="text"
                    value={formData.tax_id || ""}
                    onChange={e => setFormData({...formData, tax_id: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ที่อยู่ บรรทัดที่ 1 (Address Line 1)</label>
                  <textarea
                    rows={2}
                    value={formData.address || ""}
                    onChange={e => setFormData({...formData, address: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ที่อยู่ บรรทัดที่ 2 (Address Line 2)</label>
                  <textarea
                    rows={2}
                    value={formData.address_line2 || ""}
                    onChange={e => setFormData({...formData, address_line2: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">เบอร์ติดต่อ (Phone)</label>
                  <input
                    type="text"
                    value={formData.phone || ""}
                    onChange={e => setFormData({...formData, phone: e.target.value})}
                    placeholder="เช่น 02-123-4567, 081-xxx-xxxx"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">แฟกซ์ (Fax)</label>
                  <input
                    type="text"
                    value={formData.fax || ""}
                    onChange={e => setFormData({...formData, fax: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-semibold text-gray-800">
                      ข้อมูลบัญชีธนาคารสำหรับรับเงินโอน ({(formData.bank_accounts || []).length} บัญชี)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const list = [...(formData.bank_accounts || [])];
                        list.push({ bank_name: "", branch: "", bank_account_no: "", is_default: list.length === 0 });
                        setFormData({ ...formData, bank_accounts: list });
                      }}
                      className="text-xs px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold rounded-lg border border-blue-200 transition-colors"
                    >
                      + เพิ่มบัญชี
                    </button>
                  </div>

                  <datalist id="company-bank-list">
                    {banks.map(b => (
                      <option key={b.bank_code} value={b.bank_name}>{b.bank_name}</option>
                    ))}
                  </datalist>

                  {(formData.bank_accounts || []).length === 0 ? (
                    <div className="text-xs text-gray-400 text-center py-4 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                      ยังไม่มีบัญชีธนาคาร — กด &quot;+ เพิ่มบัญชี&quot; เพื่อเพิ่มบัญชีรับเงินโอน
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(formData.bank_accounts || []).map((acc, idx) => (
                        <div key={idx} className="p-3 rounded-lg border border-gray-200 bg-gray-50/60 space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 cursor-pointer">
                              <input
                                type="radio"
                                name="default_bank_account"
                                checked={Boolean(acc.is_default)}
                                onChange={() => {
                                  const next = (formData.bank_accounts || []).map((item, i) => ({
                                    ...item,
                                    is_default: i === idx,
                                  }));
                                  setFormData({ ...formData, bank_accounts: next });
                                }}
                              />
                              <span>บัญชีหลัก #{idx + 1}</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (formData.bank_accounts || []).filter((_, i) => i !== idx);
                                if (next.length > 0 && !next.some((item) => item.is_default)) {
                                  next[0].is_default = true;
                                }
                                setFormData({ ...formData, bank_accounts: next });
                              }}
                              className="text-xs text-red-600 hover:underline"
                            >
                              ลบ
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              list="company-bank-list"
                              placeholder="ธนาคาร..."
                              value={acc.bank_name}
                              onChange={e => {
                                const next = [...(formData.bank_accounts || [])];
                                next[idx] = { ...next[idx], bank_name: e.target.value };
                                setFormData({ ...formData, bank_accounts: next });
                              }}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
                            />
                            <input
                              type="text"
                              placeholder="สาขา..."
                              value={acc.branch || ""}
                              onChange={e => {
                                const next = [...(formData.bank_accounts || [])];
                                next[idx] = { ...next[idx], branch: e.target.value };
                                setFormData({ ...formData, bank_accounts: next });
                              }}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
                            />
                            <input
                              type="text"
                              placeholder="เลขที่บัญชี..."
                              value={acc.bank_account_no}
                              onChange={e => {
                                const next = [...(formData.bank_accounts || [])];
                                next[idx] = { ...next[idx], bank_account_no: e.target.value };
                                setFormData({ ...formData, bank_accounts: next });
                              }}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white font-mono"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                form="companyForm"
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
