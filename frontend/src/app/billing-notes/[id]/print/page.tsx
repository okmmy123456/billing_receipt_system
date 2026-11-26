"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { Printer, ArrowLeft, Loader2, FileText, CheckCircle2 } from "lucide-react";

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

function formatConfirmDateOnly(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const clean = dateStr.trim();
    const [dPart] = clean.split(" ");
    if (dPart.includes("/")) {
      return dPart;
    }
    if (dPart.includes("-")) {
      const [y, m, d] = dPart.split("-");
      if (y && m && d) {
        return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
      }
    }
    return dPart;
  } catch {
    return dateStr || "";
  }
}

function cleanConfirmMessage(text?: string | null): string {
  if (!text) return "";
  return text
    .replace(/^Cust\.Confirm\s+e\.\s*[\d/:\s\w\-.]*\n?/i, "")
    .trim();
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

export default function BillingNotePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [note, setNote] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`${API_URL}/api/billing-notes/${id}`);
        if (res.data.success) {
          setNote(res.data.data);
          setCompany(res.data.company);
          setCustomer(res.data.customer);
        }
      } catch (err: any) {
        console.error("Error fetching billing note:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id]);

  const handlePrint = async () => {
    window.print();

    // Record Audit Log for Printing Billing Note
    try {
      await axios.post(`${API_URL}/api/logs/record`, {
        action: 'PRINT_BILLING_NOTE',
        entityType: 'BillingNote',
        entityId: note?.billing_no || String(id),
        details: `สั่งพิมพ์ใบวางบิลเลขที่ ${note?.billing_no || id} (${note?.type === 'summary' ? 'แบบรวมยอด' : 'แบบแยกรายการ'}, จำนวน ${items.length} รายการ, ยอดรวม ฿${Number(note?.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })})`
      });
    } catch (e) {
      console.error("Failed to record print log", e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
          กำลังจัดเตรียมเอกสารใบวางบิลสำหรับพิมพ์...
        </div>
      </div>
    );
  }

  if (!note) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center p-8 bg-white rounded-2xl shadow-sm border border-slate-200">
          <p className="text-red-500 font-bold mb-4">ไม่พบข้อมูลใบวางบิล</p>
          <button
            onClick={() => {
              window.close();
              setTimeout(() => { if (!window.closed) router.back(); }, 100);
            }}
            className="px-4 py-2 bg-slate-800 text-white rounded-xl text-sm"
          >
            ย้อนกลับ
          </button>
        </div>
      </div>
    );
  }

  const isSummary = note.type === "summary";
  let items: any[] = [];
  if (Array.isArray(note.items)) {
    items = note.items;
  } else if (typeof note.items === "string") {
    try {
      items = JSON.parse(note.items);
    } catch {
      items = [];
    }
  }

  const companyNameTh =
    company?.company_name_th || "บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด";
  const companyNameEn =
    company?.company_name || "THAI RADIATOR MANUFACTURING CO.,LTD.";
  const companyAddress =
    company?.address ||
    "เลขที่ 1091/244-245 ถนนเพชรบุรีตัดใหม่ แขวงมักกะสัน เขตราชเทวี กรุงเทพฯ 10400";
  const companyTaxId = company?.tax_id || "0105525001658";

  const customerName = note.customer_name || customer?.customer_name || "-";
  const customerAddress =
    note.customer_address || customer?.address || customer?.address_street1 || "-";
  const customerTaxId = note.customer_tax_id || customer?.tax_id || "-";

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:py-0 print:bg-white text-slate-900 font-sans">
      {/* Top Floating Control Bar (Hidden on print) */}
      <div className="max-w-[210mm] mx-auto mb-4 px-4 flex items-center justify-between print:hidden">
        <button
          onClick={() => {
            window.close();
            setTimeout(() => { if (!window.closed) router.back(); }, 100);
          }}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 transition shadow-xs cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          ย้อนกลับ
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-medium">
            ใบวางบิลแบบ: <strong>{isSummary ? "รวมยอด (Summary)" : "แยกรายการ (Itemized)"}</strong>
          </span>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md shadow-blue-200 transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            พิมพ์เอกสาร (Print A4)
          </button>
        </div>
      </div>

      {/* A4 Printable Sheet */}
      <div
        className={`billing-print-sheet w-[210mm] min-h-[297mm] mx-auto bg-white p-[8mm] sm:p-[10mm] shadow-lg print:shadow-none print:p-0 print:m-0 print:w-full ${!isSummary ? 'print:min-h-[272mm]' : 'print:min-h-[277mm]'} flex flex-col justify-between print:flex print:flex-col print:justify-between box-border`}
        style={{ fontFamily: "'Angsana New', 'AngsanaUPC', 'Cordia New', sans-serif", fontSize: "14pt" }}
      >
        <div>
          {!isSummary && (
            <div className="text-right text-[14pt] text-slate-700 leading-none mb-1 print:hidden">
              Page 1 / {Math.max(1, Math.ceil(items.length / 28))}
            </div>
          )}
          {/* Header Top: Company Logo and Titles */}
          <div className="text-center space-y-0.5 mb-2">
            <h1 className="text-[24px] font-bold text-slate-900 leading-tight">
              {companyNameTh}
            </h1>
            <h2 className="text-[21px] font-semibold text-slate-800 tracking-wide">
              {companyNameEn}
            </h2>
            <p className="text-[18px] text-slate-600 leading-normal">
              {companyAddress}
            </p>
            <p className="text-[18px] text-slate-600">
              เลขประจำตัวผู้เสียภาษี {companyTaxId}
            </p>
          </div>

          {/* Title */}
          <div className="text-center my-4">
            <h3 className="text-[25.5px] font-bold tracking-wider inline-block pb-0.5">
              ใบวางบิล
            </h3>
          </div>

          {/* Header Metadata Section (Left: Customer, Right: Bill Info) */}
          <div className="flex justify-between items-start text-[18px] leading-normal mb-3">
            {/* Customer Box */}
            <div className="max-w-[120mm] space-y-1">
              <div>
                <span className="font-bold">ถึงบริษัท : </span>
                <span className="font-semibold">{customerName}</span>
              </div>
              <div className="flex items-start">
                <span className="font-bold shrink-0">ที่อยู่ : </span>
                <span className="ml-1 text-slate-800">{customerAddress}</span>
              </div>
              <div>
                <span className="text-slate-800">
                  {customer?.customer_branch && customer.customer_branch !== "00000" ? `สาขาที่ ${customer.customer_branch}` : "สำนักงานใหญ่"} เลขประจำตัวผู้เสียภาษี {customerTaxId}
                </span>
              </div>
            </div>

            {/* Billing Note Details Right Box */}
            <div className="shrink-0 text-right space-y-0.5 text-[14pt]">
              {isSummary && note.credit_term && (
                <div className="font-bold text-[14pt]">{note.credit_term}</div>
              )}
              <div className="flex justify-end items-baseline gap-2.5">
                <span className="w-12 text-left">เลขที่</span>
                <span className="font-bold min-w-[22mm] text-right">{note.billing_no}</span>
              </div>
              {!isSummary && (
                <div className="flex justify-end items-baseline gap-2.5">
                  <span className="w-12 text-left">วันที่</span>
                  <span className="min-w-[22mm] text-right">{formatDateThai(note.billing_date)}</span>
                </div>
              )}
              <div className="flex justify-end items-baseline gap-2.5">
                <span className="w-12 text-left">Code</span>
                <span className="font-bold min-w-[22mm] text-right">{note.customer_code}</span>
              </div>
              {isSummary && (
                <div className="flex justify-end items-baseline gap-2.5">
                  <span className="w-12 text-left">วันที่</span>
                  <span className="min-w-[22mm] text-right">{formatDateThai(note.billing_date)}</span>
                </div>
              )}
            </div>
          </div>

          {/* ============================================================== */}
          {/* BODY 1: แบบรวมยอด (Summary Style matching ISUZU Page 2) */}
          {/* ============================================================== */}
          {isSummary ? (
            <div className="my-8">
              <div className="border-t border-b border-slate-300 py-6 px-4">
                <div className="flex justify-between items-center">
                  <div className="font-bold pl-2 text-[24px]">{note.period_text || "สรุปยอดวางบิล"}</div>
                  <div className="w-[60mm] space-y-2 text-right pr-2 text-[18px]">
                    <div className="flex justify-between">
                      <span className="text-slate-700">Amount</span>
                      <span className="font-mono font-bold">{formatNumber(note.amount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-700">Vat</span>
                      <span className="font-mono font-bold">{formatNumber(note.vat)}</span>
                    </div>
                    <div className="flex justify-between font-bold pt-2 border-t border-slate-300">
                      <span>Total</span>
                      <span className="font-mono">{formatNumber(note.total)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ============================================================== */
            /* BODY 2: แบบแยกรายการ (Itemized Style matching ARB Page 1) */
            /* ============================================================== */
            <div className="my-3">
              <div className="text-[18px] font-semibold mb-2">
                โปรดชำระเงินตามใบส่งของต่าง ๆ ดังนี้:-
              </div>

              <table className="w-full table-fixed border-collapse border border-slate-800">
                <thead className="print:table-header-group">
                  <tr className="border-b border-slate-800 font-bold text-center text-[14pt] leading-tight">
                    <th className="py-0.5 px-1.5 border-r border-slate-800 text-center w-[6%]">Item</th>
                    <th className="py-0.5 px-3 border-r border-slate-800 text-center w-[22%]">Invoice</th>
                    <th className="py-0.5 px-2 border-r border-slate-800 text-center w-[13%]">Date</th>
                    <th className="py-0.5 px-2.5 border-r border-slate-800 text-center w-[15%]">Value</th>
                    <th className="py-0.5 px-2.5 border-r border-slate-800 text-center w-[12%]">Vat</th>
                    <th className="py-0.5 px-2.5 border-r border-slate-800 text-center w-[16%]">Total</th>
                    <th className="py-0.5 px-2 text-center w-[16%]">PO.</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400 text-[14pt]">
                        ไม่พบรายการ Invoice ในใบวางบิลนี้
                      </td>
                    </tr>
                  ) : (
                    items.map((it, idx) => (
                      <tr key={idx} className="border-b border-slate-300 print:break-inside-avoid text-[14pt] leading-[1.15]">
                        <td className="py-[1px] px-1 text-center border-r border-slate-800 text-[14pt]">
                          {it.item_no || idx + 1}
                        </td>
                        <td className="py-[1px] px-3 border-r border-slate-800 font-normal text-[14pt]">
                          {it.invoice_no}
                        </td>
                        <td className="py-[1px] px-2 border-r border-slate-800 text-center text-[14pt]">
                          {it.invoice_date?.split("-").reverse().join("/")}
                        </td>
                        <td className="py-[1px] px-2 border-r border-slate-800 text-right text-[14pt]">
                          {formatNumber(it.amount)}
                        </td>
                        <td className="py-[1px] px-2 border-r border-slate-800 text-right text-[14pt]">
                          {formatNumber(it.vat)}
                        </td>
                        <td className="py-[1px] px-2 border-r border-slate-800 text-right font-normal text-[14pt]">
                          {formatNumber(it.total)}
                        </td>
                        <td className="py-[1px] px-2 text-center text-[14pt]">
                          {it.po_no || ""}
                        </td>
                      </tr>
                    ))
                  )}
                  {/* Empty rows filler if few items */}
                  {items.length > 0 && items.length < 5 &&
                    Array.from({ length: 5 - items.length }).map((_, i) => (
                      <tr key={`filler-${i}`} className="border-b border-slate-300 h-5 print:break-inside-avoid">
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td></td>
                      </tr>
                    ))}
                  {/* Total Row (แสดงเฉพาะหน้าสุดท้าย ต่อท้ายรายการทั้งหมด) */}
                  <tr
                    className="border-t-2 border-slate-800 text-[14pt] leading-tight print:break-inside-avoid print-avoid-break bg-slate-50/20"
                    style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
                  >
                    <td colSpan={3} className="py-1 px-3 text-center font-bold border-r border-slate-800 text-[14pt]">
                      Total
                    </td>
                    <td className="py-1 px-2 text-right font-normal border-r border-slate-800 text-[14pt]">
                      {formatNumber(note.amount)}
                    </td>
                    <td className="py-1 px-2 text-right font-normal border-r border-slate-800 text-[14pt]">
                      {formatNumber(note.vat)}
                    </td>
                    <td className="py-1 px-2 text-right font-bold border-r border-slate-800 text-[14pt]">
                      {formatNumber(note.total)}
                    </td>
                    <td className="py-1 px-2"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Section (แสดงหน้าสุดท้ายและไม่ถูกตัดครึ่งหน้า) */}
        <div
          className="pt-6 print:pt-4 print:break-inside-avoid print-avoid-break"
          style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
        >
          {isSummary ? (
            /* Summary Footer (ISUZU) */
            <div className="flex justify-between items-end text-[18px] leading-relaxed">
              <div className="space-y-1.5 max-w-[120mm] text-slate-800">
                {(note.customer_confirm_status === "confirmed" || Boolean(note.confirm_text?.trim())) && (() => {
                  const rawConfirmText = (note.confirm_text || "").trim();
                  if (note.customer_confirm_status !== "confirmed" && rawConfirmText) {
                    return (
                      <div className="font-mono leading-tight whitespace-pre-wrap">
                        {rawConfirmText}
                      </div>
                    );
                  }

                  const confirmDate =
                    formatConfirmDateOnly(note.customer_confirm_date) ||
                    formatConfirmDateOnly(new Date().toISOString().split("T")[0]);

                  const isFromStatement = Boolean(
                    customer?.billing_method === "statement" ||
                    note.period_text?.toLowerCase().includes("statement") ||
                    note.notes?.toLowerCase().includes("statement") ||
                    note.billing_no?.startsWith("STMT")
                  );

                  let customMessage =
                    cleanConfirmMessage(note.confirm_text) ||
                    note.customer_confirm_remark ||
                    "";

                  const isStatementText =
                    customMessage.toLowerCase().includes("confirm statement") ||
                    customMessage.includes("ยอดเงินถูกต้องตรงกัน");

                  // ถ้าบิลไม่ได้มาจาก statement invoice ไม่ให้ใช้ข้อความ confirm statement
                  if (isStatementText && !isFromStatement) {
                    customMessage = "";
                  }

                  // ถ้ามาจาก statement invoice และไม่มีข้อความอื่น ให้แสดงข้อความยืนยัน statement
                  if (!customMessage && isFromStatement) {
                    customMessage = "ขอ Confirm Statement ยอดเงินถูกต้องตรงกันค่ะ";
                  }

                  return (
                    <div className="font-mono leading-tight whitespace-pre-wrap">
                      <div>Cust.Confirm e. {confirmDate}</div>
                      {customMessage ? <div>{customMessage}</div> : null}
                    </div>
                  );
                })()}
                {note.receipt_due_date && (
                  <div>ใบเสร็จรับเงินกำหนดชำระเงินวันที่ {note.receipt_due_date}</div>
                )}
                {(note.receipt_delivery_date || note.receipt_receiver) && (
                  <div>
                    ขอให้นำส่ง ใบเสร็จรับเงิน ภายในวันที่ {note.receipt_delivery_date || "-"} ระบุผู้รับ{" "}
                    {note.receipt_receiver || "-"}
                  </div>
                )}
              </div>

              <div className="text-right space-y-0.5 text-slate-900">
                <div className="font-bold text-[18px]">{companyNameTh}</div>
                <div>{note.contact_person || "อรทัย / บัญชี"}</div>
                <div className="text-slate-700">{note.contact_phone || "Tel.02-6517717-8 # 229"}</div>
                {note.contact_email && <div className="text-slate-700">E-mail : {note.contact_email}</div>}
              </div>
            </div>
          ) : (
            /* Itemized Footer (ARB) */
            <div className="flex justify-between items-end text-[18px] leading-relaxed">
              <div className="space-y-6">
                <div>
                  นัดชำระเงินวันที่ {note.payment_due_date || "..........................................."}
                </div>
                <div>ลงชื่อ..............................................................</div>
              </div>

              <div className="text-right space-y-0.5 text-slate-900">
                <div className="font-bold text-[18px]">{note.contact_person || "อรวรรณ / บัญชี"}</div>
                <div>{note.contact_phone || "Tel.02-6517717-8 # 230"}</div>
                {note.contact_email && <div>E-mail : {note.contact_email}</div>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Print Specific CSS */}
      <style dangerouslySetInnerHTML={{ __html: `
        .billing-print-sheet,
        .billing-print-sheet * {
          font-family: 'Angsana New', 'AngsanaUPC', 'Cordia New', sans-serif !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: ${!isSummary ? '13mm 6mm 10mm 6mm' : '8mm 6mm 10mm 6mm'};
            ${!isSummary ? `
            @top-right {
              content: "Page " counter(page) " / " counter(pages);
              font-family: 'Angsana New', 'AngsanaUPC', 'Cordia New', sans-serif;
              font-size: 14pt;
              font-weight: normal;
              color: #1e293b;
              vertical-align: bottom;
              padding-bottom: 3mm;
            }
            ` : ''}
          }
          thead {
            display: table-header-group !important;
          }
          tfoot {
            display: table-row-group !important;
          }
          tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .print-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}} />
    </div>
  );
}
