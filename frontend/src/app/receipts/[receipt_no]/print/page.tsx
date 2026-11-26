"use client";

import { useEffect, useState, use } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import axios from "axios";
import { 
  Printer, Mail, ArrowLeft, Check, CheckSquare, Square, 
  Settings, Edit3, ChevronDown, Building, User, MapPin 
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://172.10.3.106:5006";

function convertIntegerToThaiWords(num: number): string {
  if (num === 0) return "ศูนย์";
  const digits = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

  const numStr = Math.floor(num).toString();
  const len = numStr.length;
  let result = "";

  for (let i = 0; i < len; i++) {
    const d = parseInt(numStr[i], 10);
    const pos = (len - 1 - i) % 6;

    if (d !== 0) {
      if (pos === 0 && d === 1) {
        // Check if there is any non-zero digit in the current 6-digit group before this unit position
        const groupStart = Math.max(0, i - 5);
        const hasHigherInGroup = numStr
          .slice(groupStart, i)
          .split("")
          .some((ch) => ch !== "0");
        result += hasHigherInGroup ? "เอ็ด" : "หนึ่ง";
      } else if (pos === 1 && d === 2) {
        result += "ยี่สิบ";
      } else if (pos === 1 && d === 1) {
        result += "สิบ";
      } else {
        result += digits[d] + units[pos];
      }
    }

    if (pos === 0 && i < len - 1) {
      result += "ล้าน";
    }
  }

  return result;
}

function numberToThaiBahtText(amount: number): string {
  if (amount === null || amount === undefined || isNaN(amount)) return "";
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const totalSatang = Math.round(absAmount * 100);
  const baht = Math.floor(totalSatang / 100);
  const satang = totalSatang % 100;

  const prefix = isNegative ? "ลบ" : "";
  const bahtText = convertIntegerToThaiWords(baht) + "บาท";
  if (satang === 0) {
    return `${prefix}${bahtText}ถ้วน`;
  }
  const satangText = convertIntegerToThaiWords(satang) + "สตางค์";
  return `${prefix}${bahtText}${satangText}`;
}

export default function ReceiptPrintPage({ params }: { params: Promise<{ receipt_no: string }> }) {
  const { receipt_no } = use(params);
  const searchParams = useSearchParams();
  const router = useRouter();

  // Mode: 'both' (receipt + envelope), 'receipt_only', or 'envelope_only'
  const modeParam = searchParams.get('mode');
  const companyCodeParam = searchParams.get('company_code') || "";
  const initialMode: 'both' | 'receipt_only' | 'envelope_only' = 
    modeParam === 'envelope_only' ? 'envelope_only' : (modeParam === 'receipt_only' ? 'receipt_only' : 'both');
  const [printMode, setPrintMode] = useState<'both' | 'receipt_only' | 'envelope_only'>(initialMode);
  const [includeEnvelope, setIncludeEnvelope] = useState<boolean>(initialMode !== 'receipt_only');
  const [envelopeSize, setEnvelopeSize] = useState<'a4' | 'dl'>('a4');

  // Receipt Layout: 'itemized' (แบบแยกรายการ) vs 'summary' (แบบรวมยอด)
  const layoutParam = searchParams.get('layout');
  const [receiptLayout, setReceiptLayout] = useState<'itemized' | 'summary'>(
    layoutParam === 'summary' ? 'summary' : 'itemized'
  );
  const [summaryDateFormat, setSummaryDateFormat] = useState<'dd/mm/yyyy' | 'mm/yyyy'>('dd/mm/yyyy');
  const [customSummaryDate, setCustomSummaryDate] = useState<string | null>(null);
  const [customSummaryTitle, setCustomSummaryTitle] = useState<string>("ยอดขายประจำเดือน");
  const [customSummarySubtitle, setCustomSummarySubtitle] = useState<string | null>(null);

  const [data, setData] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Envelope addresses
  const [envelopeAddresses, setEnvelopeAddresses] = useState<any[]>([]);
  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState<string>('default');

  // Editable Envelope state
  const [envelopeData, setEnvelopeData] = useState({
    senderName: "",
    senderNameEn: "",
    senderAddress: "",
    senderContact: "",
    senderPhone: "",
    recipientName: "",
    recipientAddress1: "",
    recipientAddress2: "",
    recipientContact: "",
    docRemark: "",
    extraNote: "",
  });

  const [isEditingEnvelope, setIsEditingEnvelope] = useState(false);

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const datePart = dateString.split('T')[0];
    const parts = datePart.split('-');
    if (parts.length === 2) {
      return `${parts[1]}/${parts[0]}`;
    }
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return datePart;
  };

  const formatMonthYear = (dateString: string) => {
    if (!dateString) return "";
    const datePart = dateString.split('T')[0];
    if (datePart.includes('-')) {
      const parts = datePart.split('-');
      if (parts.length >= 2) {
        return `${parts[1]}/${parts[0]}`;
      }
    }
    if (datePart.includes('/')) {
      const parts = datePart.split('/');
      if (parts.length === 3) {
        return `${parts[1]}/${parts[2]}`;
      }
    }
    return datePart;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const compQs = companyCodeParam ? `?company_code=${encodeURIComponent(companyCodeParam)}` : "";
        const res = await axios.get(`${API_URL}/api/receipts/${receipt_no}${compQs}`);
        const items = res.data.data;
        if (items && items.length > 0) {
          setData(items);
          const currentItem = items[0];
          
          // Fetch company and customer details
          const [compRes, custRes] = await Promise.all([
            axios.get(`${API_URL}/api/companies`),
            axios.get(`${API_URL}/api/customers`),
          ]);

          const comp = compRes.data.data.find((c: any) => c.company_code === currentItem.company_code);
          setCompany(comp);
          
          const cleanItemCode = (currentItem.customer_code || "").trim().toUpperCase();
          const cleanItemName = (currentItem.customer_name || "").trim().toLowerCase();
          const cust = custRes.data.data.find((c: any) => 
            (cleanItemCode && (c.customer_code || "").trim().toUpperCase() === cleanItemCode) ||
            (cleanItemName && (c.customer_name || "").trim().toLowerCase() === cleanItemName)
          );
          setCustomer(cust);
          if (!layoutParam && cust?.receipt_layout) {
            setReceiptLayout(cust.receipt_layout === 'summary' ? 'summary' : 'itemized');
          }
          if (!modeParam && cust?.needs_envelope === false) {
            setPrintMode('receipt_only');
            setIncludeEnvelope(false);
          }

          const resolvedCustomerCode = cust?.customer_code || currentItem.customer_code || "";
          const envRes = await axios.get(`${API_URL}/api/envelopes`, {
            params: {
              customer_code: resolvedCustomerCode,
              customer_name: currentItem.customer_name
            }
          }).catch(() => ({ data: { data: [] } }));

          const matchedEnvelopes = envRes.data?.data || [];
          setEnvelopeAddresses(matchedEnvelopes);

          const receiptDateFormatted = formatDate(currentItem.receipt_date || currentItem.date);

          // Prepare default envelope data
          const chosenEnv = matchedEnvelopes.find((e: any) => e.is_default) || matchedEnvelopes[0] || null;
          if (chosenEnv) {
            setSelectedEnvelopeId(String(chosenEnv.id));
          } else {
            setSelectedEnvelopeId('customer_master');
          }

          const defaultSenderTh = comp?.company_name_th || comp?.company_name || "บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด";
          const defaultSenderEn = comp?.company_name || "";
          const defaultSenderAddr = [comp?.address, comp?.address_line2].filter(Boolean).join(' ') || 
            "1091/244-245 ซ.เพชรบุรี 35 ถ.เพชรบุรีตัดใหม่ แขวงมักกะสัน เขตราชเทวี กทม. 10400";
          const defaultSenderContact = comp?.contact_person || "คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)";
          const defaultSenderPhone = comp?.phone ? `โทร. ${comp.phone}` : "โทร. (662) 6517717-8 ต่อ 245";

          let defaultRecipName = cust?.customer_name || currentItem.customer_name;
          let defaultRecipAddr1 = cust?.address_street1 || cust?.address || "";
          let defaultRecipAddr2 = [cust?.address_street2, cust?.address_street3, cust?.city, cust?.zip_code].filter(Boolean).join(' ');
          let defaultContact = cust?.contact_person || "";
          let defaultDocRemark = `(ใบเสร็จรับเงินต้นฉบับ เลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`;
          let defaultExtra = cust?.envelope_remark || "";

          if (chosenEnv) {
            defaultRecipName = chosenEnv.customer_name || defaultRecipName;
            defaultRecipAddr1 = chosenEnv.address_line1 || "";
            defaultRecipAddr2 = chosenEnv.address_line2 || "";
            defaultContact = chosenEnv.contact_person || defaultContact;
            if (chosenEnv.doc_type && !chosenEnv.doc_type.includes('ใบเสร็จรับเงินต้นฉบับ)')) {
              defaultDocRemark = `${chosenEnv.doc_type} (ใบเสร็จเลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`;
            }
            defaultExtra = chosenEnv.extra_note || "";
          }

          setEnvelopeData({
            senderName: defaultSenderTh,
            senderNameEn: defaultSenderEn,
            senderAddress: defaultSenderAddr,
            senderContact: defaultSenderContact,
            senderPhone: defaultSenderPhone,
            recipientName: defaultRecipName,
            recipientAddress1: defaultRecipAddr1,
            recipientAddress2: defaultRecipAddr2,
            recipientContact: defaultContact,
            docRemark: defaultDocRemark,
            extraNote: defaultExtra,
          });
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [receipt_no]);

  // When user switches address from dropdown
  const handleEnvelopeAddressChange = (envId: string) => {
    setSelectedEnvelopeId(envId);
    const receiptDateFormatted = formatDate(data?.[0]?.receipt_date || data?.[0]?.date);

    if (envId === 'customer_master' || envId === 'default') {
      setEnvelopeData(prev => ({
        ...prev,
        recipientName: customer?.customer_name || data?.[0]?.customer_name || prev.recipientName,
        recipientAddress1: customer?.address_street1 || customer?.address || "",
        recipientAddress2: [customer?.address_street2, customer?.address_street3, customer?.city, customer?.zip_code].filter(Boolean).join(' '),
        recipientContact: customer?.contact_person || "",
        docRemark: `(ใบเสร็จรับเงินต้นฉบับ เลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`,
        extraNote: customer?.envelope_remark || ""
      }));
      return;
    }

    const chosen = envelopeAddresses.find(e => String(e.id) === envId);
    if (!chosen) return;

    const customDocRemark = chosen.doc_type && !chosen.doc_type.includes('ใบเสร็จรับเงินต้นฉบับ)')
      ? `${chosen.doc_type} (ใบเสร็จเลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`
      : `(ใบเสร็จรับเงินต้นฉบับ เลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`;

    setEnvelopeData(prev => ({
      ...prev,
      recipientName: chosen.customer_name || prev.recipientName,
      recipientAddress1: chosen.address_line1 || "",
      recipientAddress2: chosen.address_line2 || "",
      recipientContact: chosen.contact_person || "",
      docRemark: customDocRemark,
      extraNote: chosen.extra_note || ""
    }));
  };

  const [isSavingEnvelopePreset, setIsSavingEnvelopePreset] = useState(false);

  const handleApplyBankEnvelopePreset = () => {
    const receiptDateFormatted = formatDate(data?.[0]?.receipt_date || data?.[0]?.date);
    const custName = customer?.customer_name || data?.[0]?.customer_name || "";
    setSelectedEnvelopeId('custom_bank');
    setEnvelopeData(prev => ({
      ...prev,
      recipientName: "E-Channal Transactional Section (CMB Fl.30 ใบเสร็จ)",
      recipientAddress1: company?.bank_name || "ธนาคารกรุงศรีอยุธยา จำกัด (มหาชน)",
      recipientAddress2: "1222 ถนนพระรามที่ 3 แขวงบางโพงพาง เขตยานนาวา",
      recipientContact: "กรุงเทพฯ 10120 โทร.02-2663011 ต่อ 25017,25191",
      docRemark: `(ใบเสร็จรับเงินต้นฉบับ ${custName} เลขที่ ${receipt_no} ลวท. ${receiptDateFormatted})`,
    }));
    setIsEditingEnvelope(true);
  };

  const handleSaveCurrentEnvelopeToCustomer = async () => {
    const code = (customer?.customer_code || data?.[0]?.customer_code || "").trim().toUpperCase();
    if (!code) {
      alert("ไม่พบรหัสลูกค้าสำหรับบันทึกที่อยู่ซองจดหมาย");
      return;
    }
    if (!envelopeData.recipientName?.trim()) {
      alert("กรุณาระบุชื่อผู้รับบนหน้าซองก่อนบันทึก");
      return;
    }

    setIsSavingEnvelopePreset(true);
    try {
      const res = await axios.post(`${API_URL}/api/envelopes`, {
        customer_code: code,
        customer_name: envelopeData.recipientName.trim(),
        address_line1: envelopeData.recipientAddress1?.trim() || null,
        address_line2: envelopeData.recipientAddress2?.trim() || null,
        contact_person: envelopeData.recipientContact?.trim() || null,
        doc_type: "(ใบเสร็จรับเงินต้นฉบับ)",
        extra_note: envelopeData.extraNote?.trim() || null,
        is_default: true,
      });
      const created = res.data?.data;
      // Refresh envelope addresses list
      const envRes = await axios.get(`${API_URL}/api/envelopes`, {
        params: { customer_code: code }
      });
      const list = envRes.data?.data || [];
      setEnvelopeAddresses(list);
      if (created?.id) {
        setSelectedEnvelopeId(String(created.id));
      }
      alert(`บันทึกที่อยู่ซองจดหมายของลูกค้า ${code} เป็นค่าเริ่มต้นเรียบร้อยแล้ว`);
    } catch (err: any) {
      console.error("Failed to save envelope address:", err);
      alert(err.response?.data?.error || "เกิดข้อผิดพลาดในการบันทึกที่อยู่ซองจดหมาย");
    } finally {
      setIsSavingEnvelopePreset(false);
    }
  };

  const totalAmount = data ? data.reduce((sum: number, item: any) => sum + Number(item.total), 0) : 0;
  const autoBahtText = `(${numberToThaiBahtText(totalAmount)})`;
  const [customBahtText, setCustomBahtText] = useState<string | null>(null);
  const displayBahtText = customBahtText !== null ? customBahtText : autoBahtText;

  const formatCurrency = (val: number) =>
    val.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handlePrint = async () => {
    window.print();
    
    // Automatically set status to closed
    try {
      await axios.patch(`${API_URL}/api/receipts/${receipt_no}/toggle-close`, {
        is_closed: true,
        company_code: companyCodeParam || company?.company_code || data?.company_code || undefined,
      });
    } catch (e) {
      console.error("Failed to update status", e);
    }

    // Record Audit Log for Printing
    try {
      await axios.post(`${API_URL}/api/logs/record`, {
        action: 'PRINT_RECEIPT',
        entityType: 'Receipt',
        entityId: receipt_no,
        details: `สั่งพิมพ์ใบเสร็จรับเงินเลขที่ ${receipt_no} (โหมด: ${printMode === 'both' ? 'ใบเสร็จ+หน้าซอง' : printMode === 'receipt_only' ? 'ใบเสร็จอย่างเดียว' : 'หน้าซองอย่างเดียว'}, รูปแบบ: ${receiptLayout === 'summary' ? 'รวมยอด' : 'แยกรายการ'}, ขนาดซอง: ${envelopeSize.toUpperCase()})`
      });
    } catch (e) {
      console.error("Failed to record print log", e);
    }
  };

  if (loading) {
    return (
      <div className="p-16 text-center font-bold text-gray-500 flex flex-col items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3"></div>
        กำลังจัดเตรียมข้อมูลพิมพ์ใบเสร็จและซองจดหมาย...
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="p-16 text-center text-red-500 font-bold min-h-screen">
        ไม่พบข้อมูลใบเสร็จรับเงินเลขที่ {receipt_no}
      </div>
    );
  }

  return (
    <div className={`bg-gray-100 min-h-screen py-8 print:bg-white print:py-0 ${envelopeSize === 'dl' && printMode === 'envelope_only' ? 'print-dl-mode' : ''}`}>
      {/* Top Controller Bar (Hidden in Print) */}
      <div className="max-w-[210mm] mx-auto mb-6 bg-white p-4 rounded-xl shadow-md border border-gray-200 print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                window.close();
                setTimeout(() => { if (!window.closed) router.push("/receipts"); }, 100);
              }}
              className="text-gray-500 hover:text-gray-800 p-1.5 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-1 text-xs font-medium"
            >
              <ArrowLeft size={16} /> กลับหน้ารายการ
            </button>
            <div className="h-4 w-px bg-gray-200" />
            <h2 className="font-bold text-gray-800 text-sm flex items-center gap-2">
              <span>พิมพ์ใบเสร็จ:</span>
              <span className="text-blue-600 font-mono">{receipt_no}</span>
            </h2>
          </div>

          {/* Print action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsEditingEnvelope(!isEditingEnvelope)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                isEditingEnvelope 
                  ? "bg-amber-50 text-amber-700 border-amber-300" 
                  : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
              }`}
            >
              <Edit3 size={14} /> {isEditingEnvelope ? "เสร็จสิ้นการแก้ไขซอง" : "แก้ไขข้อความหน้าซอง"}
            </button>

            <button 
              onClick={handlePrint}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg shadow-sm font-bold text-sm transition-all flex items-center gap-2"
            >
              <Printer size={16} /> สั่งพิมพ์ (Print)
            </button>
          </div>
        </div>

        {/* Options & Envelope Checkbox Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {/* Mode selection */}
            <div className="flex items-center bg-gray-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => { setPrintMode('both'); setIncludeEnvelope(true); }}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  printMode === 'both' ? "bg-white text-blue-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                🖨️ ทั้งชุด (ใบเสร็จ + ซอง)
              </button>
              <button
                type="button"
                onClick={() => { setPrintMode('receipt_only'); setIncludeEnvelope(false); }}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  printMode === 'receipt_only' ? "bg-white text-blue-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                📄 เฉพาะใบเสร็จ
              </button>
              <button
                type="button"
                onClick={() => { setPrintMode('envelope_only'); setIncludeEnvelope(true); }}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  printMode === 'envelope_only' ? "bg-white text-blue-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                ✉️ เฉพาะซองจดหมาย
              </button>
            </div>

            {/* Receipt Format: Itemized vs Summary */}
            {printMode !== 'envelope_only' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-blue-50/70 p-1 rounded-lg border border-blue-200/70">
                  <span className="text-[11px] font-bold text-blue-900 px-2 flex items-center gap-1">
                    รูปแบบใบเสร็จ:
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptLayout('itemized')}
                    className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                      receiptLayout === 'itemized'
                        ? "bg-white text-blue-700 shadow-sm border border-blue-200"
                        : "text-blue-800/70 hover:text-blue-900 hover:bg-white/40"
                    }`}
                    title="แสดงตารางแจกแจงทุกบรรทัด Invoice"
                  >
                    <span>📋 พิมพ์แบบแยกรายการ (Itemized)</span>
                    {customer?.receipt_layout === 'itemized' && (
                      <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-medium">
                        ค่าตั้งต้น
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptLayout('summary')}
                    className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                      receiptLayout === 'summary'
                        ? "bg-white text-blue-700 shadow-sm border border-blue-200"
                        : "text-blue-800/70 hover:text-blue-900 hover:bg-white/40"
                    }`}
                    title="แสดงแถวสรุปยอดรวมก้อนเดียว ไม่แสดงรายการ Invoice"
                  >
                    <span>📑 พิมพ์แบบรวมยอด (Summary)</span>
                    {customer?.receipt_layout === 'summary' && (
                      <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-medium">
                        ค่าตั้งต้น
                      </span>
                    )}
                  </button>
                </div>

                {/* Date Format Toggle when in Summary mode */}
                {receiptLayout === 'summary' && (
                  <div className="flex items-center bg-amber-50/80 p-1 rounded-lg border border-amber-200">
                    <span className="text-[11px] font-bold text-amber-900 px-2">
                      รูปแบบวันที่ในตาราง:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryDateFormat('dd/mm/yyyy');
                        setCustomSummaryDate(null);
                      }}
                      className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all cursor-pointer ${
                        summaryDateFormat === 'dd/mm/yyyy' && customSummaryDate === null
                          ? "bg-white text-amber-800 shadow-sm border border-amber-300"
                          : "text-amber-800/70 hover:text-amber-900"
                      }`}
                    >
                      DD/MM/YYYY ({formatDate(data[0]?.receipt_date || data[0]?.date)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryDateFormat('mm/yyyy');
                        setCustomSummaryDate(null);
                      }}
                      className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all cursor-pointer ${
                        summaryDateFormat === 'mm/yyyy' && customSummaryDate === null
                          ? "bg-white text-amber-800 shadow-sm border border-amber-300"
                          : "text-amber-800/70 hover:text-amber-900"
                      }`}
                    >
                      MM/YYYY ({formatMonthYear(data[0]?.date || data[0]?.receipt_date)})
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Checkbox toggle when in 'both' mode */}
            {printMode === 'both' && (
              <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700 select-none">
                <input
                  type="checkbox"
                  checked={includeEnvelope}
                  onChange={(e) => setIncludeEnvelope(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                />
                <span>ติ๊กพิมพ์ซองจดหมายแนบท้ายด้วย</span>
              </label>
            )}
          </div>
        </div>

        {/* Always-Visible Envelope Address Selector Bar (when envelope is included) */}
        {(printMode === 'envelope_only' || (printMode === 'both' && includeEnvelope)) && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-3 border-t border-gray-100 text-xs">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 min-w-0">
              <span className="text-gray-700 font-bold whitespace-nowrap shrink-0 flex items-center gap-1">
                ✉️ เลือกที่อยู่จ่าหน้าซอง:
              </span>
              <select
                value={selectedEnvelopeId}
                onChange={(e) => {
                  if (e.target.value === 'custom_bank') {
                    handleApplyBankEnvelopePreset();
                  } else {
                    handleEnvelopeAddressChange(e.target.value);
                  }
                }}
                className="w-full min-w-0 flex-1 px-3 py-1.5 bg-blue-50/90 border border-blue-300 rounded-lg text-xs font-semibold text-blue-950 focus:ring-2 focus:ring-blue-500 truncate cursor-pointer shadow-2xs"
              >
                {envelopeAddresses.map((env, idx) => {
                  const isBank = /ธนาคาร|bank/i.test(`${env.customer_name} ${env.address_line1} ${env.address_line2}`);
                  return (
                    <option key={env.id} value={String(env.id)}>
                      {env.is_default ? "⭐ " : ""}{isBank ? "🏦 [ส่งธนาคาร] " : `✉️ [ที่อยู่ซอง #${idx + 1}] `}
                      {env.customer_name} — {env.address_line1?.slice(0, 35) || ""} {env.contact_person ? `(${env.contact_person})` : ''}
                    </option>
                  );
                })}
                <option value="customer_master">
                  🏢 ตามที่อยู่ลูกค้าหลัก ({customer?.customer_name || data?.[0]?.customer_name})
                </option>
                <option value="custom_bank">
                  🏦 + กรอกรูปแบบส่งซองไปธนาคาร (เช่น ธ.กรุงศรี / E-Channel)...
                </option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleApplyBankEnvelopePreset}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 transition-colors cursor-pointer whitespace-nowrap"
                title="สลับเป็นที่อยู่ส่งธนาคารและเปิดช่องแก้ไข"
              >
                🏦 ตั้งค่าส่งธนาคาร
              </button>
              <button
                type="button"
                disabled={isSavingEnvelopePreset}
                onClick={handleSaveCurrentEnvelopeToCustomer}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                title="บันทึกข้อความผู้รับหน้าซองปัจจุบันเก็บไว้ในข้อมูลลูกค้า เพื่อใช้เป็นค่าเริ่มต้นในครั้งถัดไป"
              >
                {isSavingEnvelopePreset ? "กำลังบันทึก..." : "💾 บันทึกที่อยู่ซองนี้ไว้ใช้ประจำ"}
              </button>
            </div>
          </div>
        )}

        {/* Envelope editing drawer if toggled */}
        {isEditingEnvelope && (
          <div className="mt-4 p-4 bg-amber-50/60 border border-amber-200 rounded-xl space-y-3 text-xs">
            <h4 className="font-bold text-amber-900 flex items-center gap-1.5">
              <Edit3 size={14} /> แก้ไขข้อความที่จะพิมพ์ลงบนซองจดหมาย (In-Place Edit)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">ผู้ส่ง (ชื่อบริษัท/ผู้ติดต่อ/โทร):</label>
                <input
                  type="text"
                  value={envelopeData.senderName}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, senderName: e.target.value })}
                  placeholder="ชื่อบริษัทผู้ส่ง"
                  className="w-full mb-1.5 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                />
                <input
                  type="text"
                  value={envelopeData.senderAddress}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, senderAddress: e.target.value })}
                  placeholder="ที่อยู่ผู้ส่ง"
                  className="w-full mb-1.5 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={envelopeData.senderContact}
                    onChange={(e) => setEnvelopeData({ ...envelopeData, senderContact: e.target.value })}
                    placeholder="ผู้ติดต่อผู้ส่ง"
                    className="w-1/2 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={envelopeData.senderPhone}
                    onChange={(e) => setEnvelopeData({ ...envelopeData, senderPhone: e.target.value })}
                    placeholder="เบอร์โทรผู้ส่ง"
                    className="w-1/2 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">ผู้รับ (ชื่อลูกค้า / ที่อยู่ / ผู้ติดต่อ):</label>
                <input
                  type="text"
                  value={envelopeData.recipientName}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, recipientName: e.target.value })}
                  placeholder="ชื่อบริษัทผู้รับ"
                  className="w-full mb-1.5 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs font-bold"
                />
                <input
                  type="text"
                  value={envelopeData.recipientAddress1}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, recipientAddress1: e.target.value })}
                  placeholder="ที่อยู่บรรทัดที่ 1"
                  className="w-full mb-1.5 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                />
                <input
                  type="text"
                  value={envelopeData.recipientAddress2}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, recipientAddress2: e.target.value })}
                  placeholder="ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="w-full mb-1.5 px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
                />
                <input
                  type="text"
                  value={envelopeData.recipientContact}
                  onChange={(e) => setEnvelopeData({ ...envelopeData, recipientContact: e.target.value })}
                  placeholder="เรียน: คุณ... (แผนกบัญชี)"
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs font-semibold text-blue-900"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-gray-700 block mb-1">หมายเหตุเอกสารหน้าซอง:</label>
              <input
                type="text"
                value={envelopeData.docRemark}
                onChange={(e) => setEnvelopeData({ ...envelopeData, docRemark: e.target.value })}
                placeholder="(ใบเสร็จรับเงินต้นฉบับ เลขที่...)"
                className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* 1. RECEIPT PAGES (ORIGINAL & COPY) */}
      {printMode !== 'envelope_only' && ['ต้นฉบับ (ORIGINAL)', 'สำเนา (COPY)'].map((copyText, pageIndex) => (
        <div 
          key={pageIndex} 
          className="receipt-page w-full max-w-[210mm] min-h-[297mm] p-6 sm:p-10 bg-white mx-auto shadow-md print:shadow-none print:min-h-0 text-sm box-border mb-8 print:mb-0" 
          style={{ fontFamily: 'sans-serif', pageBreakAfter: (pageIndex === 0 || includeEnvelope) ? 'always' : 'auto' }}
        >
          {/* Header */}
          <div className="flex justify-between items-start mb-6">
            <div className="flex gap-4 flex-1 pr-4 min-w-0">
              {company?.logo_url && (
                <div className="w-18 h-18 shrink-0">
                  <img src={`${API_URL}${company.logo_url}`} alt="Company Logo" className="w-full h-full object-contain" />
                </div>
              )}
              <div className="min-w-0">
                {company?.company_name_th ? (
                  <>
                    <h1 className="text-[15px] font-bold text-gray-900 whitespace-nowrap leading-snug">
                      {company.company_name_th}
                    </h1>
                    {company.company_name && (
                      <h2 className="text-sm font-semibold text-gray-800 whitespace-nowrap leading-snug mb-1">
                        {company.company_name}
                      </h2>
                    )}
                  </>
                ) : (
                  <h1 className="text-[15px] font-bold text-gray-900 whitespace-nowrap leading-snug mb-1">
                    {company?.company_name || ""}
                  </h1>
                )}
                <p className="text-xs mb-1 whitespace-pre-wrap">{company?.address || ""}</p>
                {company?.address_line2 && (
                  <p className="text-xs mb-1 whitespace-pre-wrap">{company.address_line2}</p>
                )}
                <p className="text-xs mb-1">Tel : {company?.phone || '-'}</p>
                <p className="text-xs">เลขประจำตัวผู้เสียภาษีอากร  {company?.tax_id || '-'}</p>
              </div>
            </div>
            <div className="text-right shrink-0 pt-2">
              <div className="text-black mb-4 flex flex-col items-end gap-1">
                <div className="text-base font-bold">{copyText}</div>
                <div className="text-lg font-bold">ใบเสร็จรับเงิน / RECEIPT</div>
              </div>
              
              <div className="flex flex-col items-end text-sm">
                <div className="flex w-56 justify-between mb-1 text-left">
                  <span>เลขที่ :</span>
                  <span className="text-right font-medium">{receipt_no}</span>
                </div>
                <div className="flex w-56 justify-between text-left">
                  <span>วันที่ DATE :</span>
                  <span className="text-right font-medium">{formatDate(data[0]?.receipt_date || data[0]?.date)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Customer Info */}
          <div className="flex border border-gray-800 mb-6 min-h-[100px]">
            <div className="flex-1 min-w-0 p-3 pr-4 border-r border-gray-800">
              <div className="font-bold mb-1 text-xs">TO:</div>
              <div className="font-bold mb-1 text-xs">{customer?.customer_name}</div>
              <div className="text-xs mb-1 whitespace-pre-wrap">
                {[customer?.address_street1, customer?.address_street2].filter(Boolean).join(" ") || customer?.address || ""}
              </div>
              <div className="text-xs mb-2 whitespace-pre-wrap">
                {[customer?.address_street3, customer?.city, customer?.zip_code].filter(Boolean).join(" ")}
              </div>
              <div className="text-xs mb-1">
                เลขประจำตัวผู้เสียภาษีอากร {customer?.tax_id || '-'}
                {customer?.customer_branch
                  ? ` (${customer.customer_branch === '00000' ? 'สำนักงานใหญ่' : `สาขาที่ ${customer.customer_branch}`})`
                  : ''}
              </div>
              <div className="text-xs">{customer?.customer_code}</div>
            </div>
            
            <div className="w-[19rem] shrink-0 p-3 pl-4 text-xs">
              <div className="flex flex-wrap gap-2 mb-3">
                <span className="font-bold mr-1">ชำระโดย</span>
                <label className="flex items-center gap-1"><input type="checkbox" checked={data[0]?.payment_method === 'cash'} readOnly className="w-3 h-3" /> เงินสด</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={data[0]?.payment_method === 'cheque'} readOnly className="w-3 h-3" /> เช็ค</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={data[0]?.payment_method === 'transfer'} readOnly className="w-3 h-3" /> โอนเข้าบัญชี</label>
              </div>
              
              <div className="grid grid-cols-[70px_1fr] gap-y-2 mb-2">
                <span>ธนาคาร</span><span className="border-b border-dotted border-gray-500">{data[0]?.bank_name || ''}</span>
                <span>สาขา</span><span className="border-b border-dotted border-gray-500">{data[0]?.branch || ''}</span>
                <span>{data[0]?.payment_method === 'transfer' ? 'เลขที่บัญชี' : 'เลขที่เช็ค'}</span><span className="border-b border-dotted border-gray-500">{(data[0]?.payment_method === 'transfer' ? (data[0]?.bank_account_no || data[0]?.cheque_no) : (data[0]?.cheque_no || data[0]?.bank_account_no)) || ''}</span>
                <span>ลงวันที่</span><span className="border-b border-dotted border-gray-500">{formatDate(data[0]?.cheque_date)}</span>
              </div>
            </div>
          </div>

          {/* Table */}
          <table className="w-full table-fixed border-collapse border border-gray-800 text-sm mb-6">
            <thead className="print:table-header-group">
              <tr className="leading-tight">
                <th className="border border-gray-800 py-1 px-2 w-16 text-center font-normal">
                  ลำดับ<br/>ITEM
                </th>
                <th className="border border-gray-800 py-1 px-2 font-normal text-left">
                  รายละเอียดใบส่งของ (DETAILS OF INVOICE)<br/><span className="pl-4">NO.เลขที่</span>
                </th>
                <th className="border border-gray-800 py-1 px-2 w-36 text-center font-normal">
                  วัน / เดือน / ปี<br/>DATE
                </th>
                <th className="border border-gray-800 py-1 px-2 w-40 text-right font-normal">
                  จำนวนเงิน<br/>AMOUNT
                </th>
              </tr>
            </thead>
            <tbody>
              {receiptLayout === 'itemized' ? (
                <>
                  {data.map((item: any, idx: number) => (
                    <tr key={idx} className="border-b border-gray-300 print:break-inside-avoid text-[12px] leading-[1.18]">
                      <td className="border-x border-gray-800 text-center py-[1.5px] px-2">{idx + 1}</td>
                      <td className="border-r border-gray-800 py-[1.5px] px-2">{item.invoice_no}</td>
                      <td className="border-r border-gray-800 text-center py-[1.5px] px-2">{formatDate(item.date)}</td>
                      <td className="border-r border-gray-800 text-right py-[1.5px] px-2 font-medium">{formatCurrency(Number(item.total))}</td>
                    </tr>
                  ))}
                  
                  {/* Fill empty rows up to 8 rows for clean formatting */}
                  {Array.from({ length: Math.max(0, 8 - data.length) }).map((_, idx) => (
                    <tr key={`empty-${idx}`} className="h-5 border-b border-gray-300">
                      <td className="border-x border-gray-800 text-center py-[1.5px] px-2"></td>
                      <td className="border-r border-gray-800 py-[1.5px] px-2"></td>
                      <td className="border-r border-gray-800 text-center py-[1.5px] px-2"></td>
                      <td className="border-r border-gray-800 text-right py-[1.5px] px-2"></td>
                    </tr>
                  ))}
                </>
              ) : (
                <>
                  {/* Summary row: Single line showing grouped total without invoice list */}
                  <tr className="h-10">
                    <td className="border border-gray-800 text-center py-2 px-2">1</td>
                    <td className="border border-gray-800 py-2 px-3 font-medium">
                      {(() => {
                        const isoDates = (data || [])
                          .map((d: any) => String(d.date || '').split('T')[0])
                          .filter((s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s))
                          .sort();
                        let defaultSub = `(รวมทั้งสิ้น ${data.length} รายการ Invoice)`;
                        if (isoDates.length > 0) {
                          const [y1, m1, d1] = isoDates[0].split('-');
                          const [y2, m2, d2] = isoDates[isoDates.length - 1].split('-');
                          if (y1 === y2 && m1 === m2) {
                            const dayRange = Number(d1) === Number(d2) ? `${Number(d1)}` : `${Number(d1)}-${Number(d2)}`;
                            defaultSub = `(${dayRange}/${Number(m1)}/${y1})`;
                          } else {
                            defaultSub = `(${Number(d1)}/${Number(m1)}/${y1} - ${Number(d2)}/${Number(m2)}/${y2})`;
                          }
                        }
                        const shownTitle = customSummaryTitle;
                        const shownSubtitle = customSummarySubtitle !== null ? customSummarySubtitle : defaultSub;
                        return (
                          <>
                            <input
                              type="text"
                              value={shownTitle}
                              onChange={(e) => setCustomSummaryTitle(e.target.value)}
                              title="คลิกเพื่อแก้ไขข้อความหัวข้อได้โดยตรง"
                              className="w-full font-medium text-gray-900 bg-transparent border border-transparent hover:border-blue-300 focus:border-blue-500 focus:bg-white rounded px-1 py-0.5 outline-none transition print:hidden"
                            />
                            <span className="hidden print:block">{shownTitle}</span>

                            <input
                              type="text"
                              value={shownSubtitle}
                              onChange={(e) => setCustomSummarySubtitle(e.target.value)}
                              title="คลิกเพื่อแก้ไขช่วงวันที่/ข้อความในวงเล็บได้โดยตรง"
                              className="w-full text-xs text-gray-600 mt-0.5 bg-transparent border border-transparent hover:border-blue-300 focus:border-blue-500 focus:bg-white rounded px-1 py-0.5 outline-none transition print:hidden"
                            />
                            <span className="hidden print:block text-xs text-gray-600 mt-0.5">{shownSubtitle}</span>
                          </>
                        );
                      })()}
                    </td>
                    <td className="border border-gray-800 text-center py-2 px-2">
                      {(() => {
                        const defaultSummaryDate =
                          summaryDateFormat === 'mm/yyyy'
                            ? formatMonthYear(data[0]?.date || data[0]?.receipt_date)
                            : formatDate(data[0]?.receipt_date || data[0]?.date);
                        const shownDate = customSummaryDate !== null ? customSummaryDate : defaultSummaryDate;
                        return (
                          <>
                            <input
                              type="text"
                              value={shownDate}
                              onChange={(e) => setCustomSummaryDate(e.target.value)}
                              title="คลิกเพื่อแก้ไขวันที่ในตารางได้โดยตรง"
                              className="w-full text-center bg-transparent border border-transparent hover:border-blue-300 focus:border-blue-500 focus:bg-white rounded px-1 py-0.5 outline-none transition print:hidden"
                            />
                            <span className="hidden print:inline">{shownDate}</span>
                          </>
                        );
                      })()}
                    </td>
                    <td className="border border-gray-800 text-right py-2 px-2 font-semibold">
                      {formatCurrency(totalAmount)}
                    </td>
                  </tr>

                  {/* Fill empty rows for summary format */}
                  {Array.from({ length: 7 }).map((_, idx) => (
                    <tr key={`empty-summary-${idx}`} className="h-8">
                      <td className="border border-gray-800 text-center py-1 px-2"></td>
                      <td className="border border-gray-800 py-1 px-2"></td>
                      <td className="border border-gray-800 text-center py-1 px-2"></td>
                      <td className="border border-gray-800 text-right py-1 px-2"></td>
                    </tr>
                  ))}
                </>
              )}

              <tr className="h-10 font-bold bg-gray-50/50">
                <td className="border border-gray-800 text-center py-1 px-2 font-bold text-gray-900">
                  BAHT
                </td>
                <td colSpan={2} className="border border-gray-800 px-3 py-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input
                      type="text"
                      value={displayBahtText}
                      onChange={(e) => setCustomBahtText(e.target.value)}
                      title="คำอ่านจำนวนเงินภาษาไทย (สร้างอัตโนมัติ และคลิกแก้ไขได้)"
                      className="w-full font-bold text-gray-800 bg-transparent border border-transparent hover:border-blue-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-0.5 outline-none transition print:hidden"
                    />
                    <span className="hidden print:inline font-bold text-gray-800">
                      {displayBahtText}
                    </span>
                  </div>
                </td>
                <td className="border border-gray-800 text-right py-1 px-2 font-bold text-gray-900">
                  {formatCurrency(totalAmount)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Footer Notes */}
          <div className="flex justify-between items-end mt-12 text-xs">
            <div className="space-y-1 text-gray-600">
              <div className="whitespace-nowrap">ในกรณีชำระเงินด้วยเช็คหรือโอนเงินเข้าบัญชี ใบเสร็จรับเงิน ฉบับนี้จะสมบูรณ์ต่อเมื่อบริษัทฯ</div>
              <div className="whitespace-nowrap">ได้รับการชำระเงินตามเช็คหรือโอนเงินเข้าบัญชีเรียบร้อยแล้ว และใบเสร็จรับเงินนี้ต้องมีลายเซ็น</div>
              <div className="whitespace-nowrap">ของเจ้าหน้าที่ผู้ได้รับแต่งตั้ง หรือพนักงานรักษาเงิน หรือพนักงานเก็บเงินของบริษัทฯ จึงถูกต้อง</div>
            </div>
            
            <div className="text-center shrink-0 pb-1">
              <div className="border-b border-black w-32 mb-2 mx-auto"></div>
              <div className="text-sm">ผู้รับเงิน</div>
            </div>
          </div>
        </div>
      ))}

      {/* 2. ENVELOPE PRINT PAGE */}
      {(printMode === 'envelope_only' || (printMode === 'both' && includeEnvelope)) && (
        <div 
          className="envelope-page w-full max-w-[210mm] min-h-[297mm] p-8 sm:p-12 bg-white mx-auto shadow-md print:shadow-none print:min-h-0 text-sm box-border flex flex-col justify-between"
          style={{ 
            fontFamily: 'sans-serif',
            pageBreakBefore: printMode === 'both' ? 'always' : 'auto' 
          }}
        >
          {/* Outer dashed border simulating standard envelope boundary */}
          <div className="w-full h-[135mm] border-2 border-dashed border-gray-300 print:border-none p-6 sm:p-8 rounded-2xl flex flex-col justify-between relative bg-white">
            
            {/* Top Left: SENDER (ผู้ส่ง) */}
            <div className="max-w-[420px] text-xs leading-relaxed text-gray-800">
              <div className="font-bold text-[14px] text-gray-900 border-b border-gray-300 pb-1 mb-1.5 flex items-center gap-2">
                <Building size={16} className="text-blue-700 shrink-0 print:hidden" />
                <span>{envelopeData.senderName}</span>
              </div>
              {envelopeData.senderNameEn && (
                <div className="font-semibold text-gray-700 text-[11px] mb-1">
                  {envelopeData.senderNameEn}
                </div>
              )}
              <div className="text-gray-600 text-[11px] leading-normal whitespace-pre-wrap mb-1">
                {envelopeData.senderAddress}
              </div>
              <div className="font-medium text-gray-800 text-[11px]">
                {envelopeData.senderContact}
              </div>
              <div className="text-gray-600 text-[11px]">
                {envelopeData.senderPhone}
              </div>
            </div>

            {/* Center / Right: RECIPIENT (ผู้รับ) */}
            <div className="self-end w-[60%] sm:w-[55%] my-auto pl-4">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <MapPin size={14} className="text-red-500 shrink-0 print:hidden" />
                <span>กรุณาส่ง / กรุณานำส่ง :</span>
              </div>

              <div className="bg-white/80 p-3 sm:p-4 rounded-xl border border-gray-200 print:border-none print:p-0 space-y-1.5">
                <h3 className="text-base sm:text-lg font-extrabold text-gray-950 leading-snug">
                  {envelopeData.recipientName}
                </h3>
                
                <p className="text-sm font-medium text-gray-800 leading-normal whitespace-pre-wrap">
                  {envelopeData.recipientAddress1}
                </p>
                {envelopeData.recipientAddress2 && (
                  <p className="text-sm font-medium text-gray-800 leading-normal whitespace-pre-wrap">
                    {envelopeData.recipientAddress2}
                  </p>
                )}

                {envelopeData.recipientContact && (
                  <div className="pt-2 text-sm font-bold text-blue-950 border-t border-gray-100 print:border-t-0">
                    {envelopeData.recipientContact.startsWith('เรียน') 
                      ? envelopeData.recipientContact 
                      : `เรียน: ${envelopeData.recipientContact}`}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Left: DOCUMENT REMARK (หมายเหตุเอกสารหน้าซอง) */}
            <div className="flex items-end justify-between text-xs pt-4 border-t border-gray-100 print:border-none">
              <div className="font-semibold text-gray-700 text-xs tracking-tight">
                {envelopeData.docRemark}
              </div>
              {envelopeData.extraNote && (
                <div className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded print:bg-transparent print:p-0">
                  {envelopeData.extraNote}
                </div>
              )}
            </div>
          </div>

          <div className="text-center text-[10px] text-gray-400 mt-4 print:hidden">
            (กรอบเส้นประแสดงขอบเขตซองจดหมายมาตรฐาน - เมื่อพิมพ์ใส่กระดาษ A4 สามารถตัดหรือพับตามแนวได้ทันที)
          </div>
        </div>
      )}

      {/* Print only CSS to hide browser UI and ensure A4 size */}
      <style dangerouslySetInnerHTML={{__html: `
        /* Hide sidebar and reset margin */
        aside { display: none !important; }
        main { 
          margin-left: 0 !important; 
          width: 100% !important; 
          max-width: 100% !important;
          padding: 0 !important;
        }
        
        @media print {
          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
            background-color: white !important;
          }
          @page {
            size: A4 portrait;
            margin: 0;
          }
          .receipt-page {
            box-shadow: none !important;
            padding: 10mm !important;
          }
          .envelope-page {
            box-shadow: none !important;
            padding: 15mm 10mm !important;
          }
        }
      `}} />
    </div>
  );
}
