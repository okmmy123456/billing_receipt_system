"use client";

import { useState, useRef, useCallback } from "react";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import TableScrollWrapper from "@/components/TableScrollWrapper";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [details, setDetails] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const isExcelFile = (f: File): boolean => {
    return (
      f.type ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      f.type === "application/vnd.ms-excel" ||
      f.name.endsWith(".xlsx") ||
      f.name.endsWith(".xls")
    );
  };

  const handleFileSelect = (f: File) => {
    if (isExcelFile(f)) {
      setFile(f);
      setStatus("idle");
      setMessage("");
      setDetails([]);
    } else {
      setFile(null);
      setStatus("error");
      setMessage("กรุณาอัปโหลดไฟล์ Excel (.xlsx หรือ .xls) เท่านั้น");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleUpload = async () => {
    if (!file) return;

    setLoading(true);
    setStatus("idle");
    setMessage("");
    setDetails([]);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await axios.post(
        `${API_URL}/api/receipts/upload`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        }
      );

      setStatus("success");
      setMessage(res.data.message || `สร้างบิลใบเสร็จสำเร็จจำนวน ${res.data.count} รายการ`);
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error: any) {
      console.error("Upload error:", error);
      setStatus("error");
      setMessage(
        error.response?.data?.error ||
          "เกิดข้อผิดพลาดในการอัปโหลดไฟล์ โปรดตรวจสอบว่าคอลัมน์ถูกต้อง"
      );
      setDetails(error.response?.data?.details || []);
    } finally {
      setLoading(false);
    }
  };

  const clearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    setStatus("idle");
    setMessage("");
    setDetails([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="p-8">
      <Link
        href="/"
        className="inline-flex items-center text-gray-500 hover:text-gray-900 mb-6 transition-colors text-sm"
      >
        <ArrowLeft size={16} className="mr-1" />
        กลับไปหน้าหลัก
      </Link>

      <div className="max-w-2xl">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            อัปโหลดไฟล์ Excel
          </h1>
          <p className="text-gray-500 mb-1">
            ระบบจะอ่านข้อมูลจากไฟล์ Excel เพื่อสร้างบิลใบเสร็จอัตโนมัติ
          </p>
          <p className="text-xs text-gray-400 mb-8">
            ไฟล์ต้องมีคอลัมน์:{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
              company_code
            </code>{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
              Customer_Code
            </code>{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
              No.Invoice
            </code>{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
              Date
            </code>{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
              Total
            </code>
          </p>

          {/* Drag & Drop Zone */}
          <div
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-all cursor-pointer
              ${
                isDragging
                  ? "border-blue-500 bg-blue-50 scale-[1.02]"
                  : file
                  ? "border-blue-400 bg-blue-50/50"
                  : "border-gray-300 hover:border-gray-400 bg-gray-50"
              }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              accept=".xlsx,.xls"
            />

            {file ? (
              <div className="flex flex-col items-center">
                <FileSpreadsheet size={48} className="text-blue-500 mb-4" />
                <p className="text-lg font-medium text-gray-900">{file.name}</p>
                <p className="text-sm text-gray-500 mt-1">
                  {(file.size / 1024).toFixed(2)} KB
                </p>
                <button
                  onClick={clearFile}
                  className="mt-4 text-sm text-red-500 hover:text-red-700 flex items-center gap-1 transition-colors"
                >
                  <X size={14} />
                  ลบไฟล์
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <Upload
                  size={48}
                  className={`mb-4 ${
                    isDragging ? "text-blue-500" : "text-gray-400"
                  }`}
                />
                <p className="text-lg font-medium text-gray-900">
                  {isDragging
                    ? "ปล่อยไฟล์ที่นี่"
                    : "ลากและวางไฟล์ที่นี่"}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  หรือคลิกเพื่อเลือกไฟล์
                </p>
                <p className="text-xs text-gray-400 mt-4">
                  รองรับไฟล์ .xlsx, .xls (ขนาดไม่เกิน 10MB)
                </p>
              </div>
            )}
          </div>

          {/* Error Alert */}
          {status === "error" && (
            <div className="mt-6 bg-red-50 text-red-700 p-4 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 shrink-0" size={18} />
                <div>
                  <p className="font-medium">{message}</p>
                  {details.length > 0 && (
                    <ul className="mt-2 text-sm list-disc list-inside space-y-1">
                      {details.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Success Alert */}
          {status === "success" && (
            <div className="mt-6 bg-green-50 border border-green-200 text-green-800 p-5 rounded-xl shadow-sm">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 shrink-0 text-green-600" size={20} />
                <div className="flex-1">
                  <p className="font-semibold text-base text-green-900">อัปโหลดสำเร็จเรียบร้อยแล้ว</p>
                  <p className="text-sm text-green-700 mt-1">{message}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      href="/receipts"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
                    >
                      ดูรายการใบเสร็จทั้งหมด
                    </Link>
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-green-300 hover:bg-green-100 text-green-800 text-xs font-medium rounded-lg transition-colors"
                    >
                      ไปที่หน้าแดชบอร์ด
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setStatus("idle");
                        setMessage("");
                        setDetails([]);
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-green-300 hover:bg-green-100 text-green-800 text-xs font-medium rounded-lg transition-colors"
                    >
                      อัปโหลดไฟล์อื่นต่อ
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="mt-8 flex justify-between items-center">
            <button
              onClick={async (e) => {
                e.preventDefault();
                try {
                  // Fetch companies to generate template sheets
                  const res = await axios.get(`${API_URL}/api/companies`);
                  const companies = res.data.data || [];

                  const xlsx = await import("xlsx");
                  const workbook = xlsx.utils.book_new();

                  if (companies.length === 0) {
                    // Fallback sheet if no companies exist
                    const templateData = [
                      ["COMPANY NAME (A1)", "", "", "", "", "", ""],
                      ["TAX ID / DETAILS", "", "", "", "", "", ""],
                      ["Item", "Code", "Customer Name", "No.Invoice", "Date", "Total", "PO.No."],
                      ["1", "CUST01", "John Doe Co.", "INV-001", "2024-01-15", 15000, "PO-001"],
                      ["2", "CUST02", "Jane Smith Ltd.", "INV-002", "2024-01-16", 20000, "PO-002"],
                      ["", "", "", "", "", 35000, ""]
                    ];
                    
                    const worksheet = xlsx.utils.aoa_to_sheet(templateData);
                    xlsx.utils.book_append_sheet(workbook, worksheet, "COMP01");
                  } else {
                    // Generate one sheet per company
                    companies.forEach((company: any, index: number) => {
                      const templateData = [
                        [company.company_name, "", "", "", "", "", ""],
                        ["TAX ID / DETAILS", "", "", "", "", "", ""],
                        ["Item", "Code", "Customer Name", "No.Invoice", "Date", "Total", "PO.No."]
                      ];
                      
                      // ใส่ข้อมูลตัวอย่างเฉพาะชีตแรก
                      if (index === 0) {
                        templateData.push(
                          ["1", "CLO01", "ARB (THAILAND) CO.,LTD.", "26TRMLI00005691", "6/8/2026", 24569.88, ""],
                          ["2", "CLO01", "ARB (THAILAND) CO.,LTD.", "26TRMLI00005692", "6/8/2026", 1891.01, ""],
                          ["", "", "", "", "", 26460.89, ""],
                          ["", "", "", "", "", "", ""],
                          ["1", "CLT30", "TRI PETCH ISUZU SALES CO.,LTD.", "26TRMLI00005574", "3/8/2026", 59268.24, ""],
                          ["2", "CLT30", "TRI PETCH ISUZU SALES CO.,LTD.", "26TRMLI00005687", "6/8/2026", 7309.38, ""],
                          ["", "", "", "", "", 66577.62, ""]
                        );
                      }
                      
                      const worksheet = xlsx.utils.aoa_to_sheet(templateData);
                      
                      // Sheet name must be max 31 chars and avoid illegal characters
                      let sheetName = company.company_code.substring(0, 31).replace(/[\\/?*\[\]]/g, '') || "Sheet";
                      
                      // Avoid duplicate sheet names (xlsx library throws error if duplicate)
                      if (workbook.SheetNames.includes(sheetName)) {
                         let idx = 1;
                         while (workbook.SheetNames.includes(`${sheetName}_${idx}`)) { idx++; }
                         sheetName = `${sheetName}_${idx}`;
                      }

                      xlsx.utils.book_append_sheet(workbook, worksheet, sheetName);
                    });
                  }

                  xlsx.writeFile(workbook, "Receipts_Template.xlsx");
                } catch (err) {
                  console.error("Template error:", err);
                  alert("เกิดข้อผิดพลาดในการสร้างไฟล์ต้นแบบ");
                }
              }}
              className="text-blue-600 hover:text-blue-800 text-sm font-medium underline flex items-center gap-1"
            >
              <FileSpreadsheet size={16} /> โหลดไฟล์ต้นแบบ (Excel Template)
            </button>
            <div className="flex gap-3">
              <Link
                href="/"
                className="px-6 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors text-sm"
              >
                ยกเลิก
              </Link>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpload();
                }}
                disabled={!file || loading || status === "success"}
                className="px-6 py-2.5 bg-blue-600 rounded-lg text-white font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm shadow-sm"
              >
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading ? "กำลังอัปโหลด..." : "ยืนยันการอัปโหลด"}
              </button>
            </div>
          </div>
        </div>

        {/* Sample Table */}
        <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-100 p-8">
          <h2 className="text-lg font-bold text-gray-900 mb-4">ตัวอย่างโครงสร้างไฟล์ (สำหรับ 1 Sheet = 1 บริษัท)</h2>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <TableScrollWrapper>
              <table className="w-full text-left text-sm whitespace-nowrap min-w-[700px]">
              <tbody className="divide-y divide-gray-200">
                <tr className="bg-gray-100 font-medium">
                  <td className="px-4 py-2 border-r border-gray-200">COMPANY A</td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 text-gray-400"></td>
                </tr>
                <tr className="bg-gray-100 text-gray-600">
                  <td className="px-4 py-2 border-r border-gray-200">TAX ID: 123456789</td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-gray-400"></td>
                  <td className="px-4 py-2 text-gray-400"></td>
                </tr>
                <tr className="bg-blue-50 text-blue-800 font-bold">
                  <td className="px-4 py-2 border-r border-blue-200">Item</td>
                  <td className="px-4 py-2 border-r border-blue-200">Code</td>
                  <td className="px-4 py-2 border-r border-blue-200">Customer Name</td>
                  <td className="px-4 py-2 border-r border-blue-200">No.Invoice</td>
                  <td className="px-4 py-2 border-r border-blue-200">Date</td>
                  <td className="px-4 py-2 border-r border-blue-200">Total</td>
                  <td className="px-4 py-2">PO.No.</td>
                </tr>
                <tr className="hover:bg-gray-50 text-gray-700">
                  <td className="px-4 py-2 border-r border-gray-100">1</td>
                  <td className="px-4 py-2 border-r border-gray-100">CUST01</td>
                  <td className="px-4 py-2 border-r border-gray-100">John Doe Co.</td>
                  <td className="px-4 py-2 border-r border-gray-100">INV-001</td>
                  <td className="px-4 py-2 border-r border-gray-100">2024-01-15</td>
                  <td className="px-4 py-2 border-r border-gray-100">15,000.00</td>
                  <td className="px-4 py-2">PO-001</td>
                </tr>
                <tr className="hover:bg-gray-50 text-gray-700">
                  <td className="px-4 py-2 border-r border-gray-100">2</td>
                  <td className="px-4 py-2 border-r border-gray-100">CUST02</td>
                  <td className="px-4 py-2 border-r border-gray-100">Jane Smith Ltd.</td>
                  <td className="px-4 py-2 border-r border-gray-100">INV-002</td>
                  <td className="px-4 py-2 border-r border-gray-100">2024-01-16</td>
                  <td className="px-4 py-2 border-r border-gray-100">20,000.00</td>
                  <td className="px-4 py-2">PO-002</td>
                </tr>
                <tr className="bg-gray-50 font-bold text-gray-900 border-t-2 border-gray-300">
                  <td className="px-4 py-2 border-r border-gray-200"></td>
                  <td className="px-4 py-2 border-r border-gray-200"></td>
                  <td className="px-4 py-2 border-r border-gray-200"></td>
                  <td className="px-4 py-2 border-r border-gray-200"></td>
                  <td className="px-4 py-2 border-r border-gray-200 text-right">ยอดรวม</td>
                  <td className="px-4 py-2 border-r border-gray-200 text-blue-600">35,000.00</td>
                  <td className="px-4 py-2"></td>
                </tr>
              </tbody>
            </table>
            </TableScrollWrapper>
          </div>
          <p className="text-sm text-gray-500 mt-4 leading-relaxed">
            * <strong>แถวที่ 1:</strong> ชื่อบริษัท (Company Name) จะถูกดึงไปใช้สร้างเป็นบริษัทโดยอัตโนมัติ<br/>
            * <strong>แถวที่ 2:</strong> ไม่บังคับ (มักจะเป็นรายละเอียดเช่น Tax ID)<br/>
            * <strong>แถวที่ 3:</strong> หัวตาราง (ต้องมีคำว่า <code>Code</code>, <code>Customer Name</code>, <code>No.Invoice</code>, <code>Date</code>, <code>Total</code>)<br/>
            * <strong>แถวสุดท้าย:</strong> ถ้าระบุ <code>Item</code> เป็นช่องว่าง ระบบจะมองว่าเป็นแถวผลรวมและจะถูกข้ามไปอัตโนมัติ<br/>
            * <strong>หมายเหตุ:</strong> คุณสามารถมีหลาย Sheet ในไฟล์เดียวได้ ระบบจะอ่านและบันทึกแยกตามชื่อบริษัทในแต่ละ Sheet ให้
          </p>
        </div>
      </div>
    </div>
  );
}
