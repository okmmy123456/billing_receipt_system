import { Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ApiUsage } from '../models/ApiUsage';
import { Customer } from '../models/Customer';
import { Company } from '../models/Company';

interface CachedModels {
  timestamp: number;
  models: string[];
}

let cachedModels: CachedModels | null = null;
const CACHE_TTL = 60 * 60 * 1000; // 1 hour cache

/**
 * Dynamically queries Google Generative AI to get real-time active models
 * that support generateContent, filtered and sorted by performance/capability.
 */
export const getAvailableGeminiModels = async (apiKey: string, forceRefresh = false): Promise<string[]> => {
  const now = Date.now();
  if (!forceRefresh && cachedModels && (now - cachedModels.timestamp < CACHE_TTL)) {
    return cachedModels.models;
  }

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if (res.ok) {
      const data = await res.json();
      if (data.models && Array.isArray(data.models)) {
        const ignoredKeywords = [
          'embedding', 'tts', 'transcribe', 'clip', 'imagen', 'customtools', 
          'robotics', 'computer-use'
        ];

        const eligible: string[] = data.models
          .filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
          .map((m: any) => m.name.replace(/^models\//, ''))
          .filter((name: string) => !ignoredKeywords.some(kw => name.toLowerCase().includes(kw)))
          .filter((name: string) => name.startsWith('gemini'));

        // Scoring algorithm:
        // Prioritizes newest Flash models (speed + high accuracy for document OCR)
        // Then Pro models as higher tier fallbacks
        eligible.sort((a: string, b: string) => {
          const score = (name: string) => {
            let s = 0;
            if (name.includes('flash')) s += 50;
            if (name.includes('lite')) s += 10;
            if (name.includes('latest')) s += 30;
            if (name.includes('preview')) s += 20;
            const match = name.match(/gemini-(\d+(\.\d+)?)/);
            if (match) s += parseFloat(match[1]) * 10;
            if (name.includes('-image')) s -= 40;
            return s;
          };
          return score(b) - score(a);
        });

        if (eligible.length > 0) {
          cachedModels = { timestamp: now, models: eligible };
          console.log(`[Gemini Discovery] Loaded ${eligible.length} active models from Google API.`);
          return eligible;
        }
      }
    }
  } catch (err: any) {
    console.error('[Gemini Discovery Error]:', err.message);
  }

  const safeFallbacks = [
    'gemini-3.1-flash-lite-preview',
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-pro-latest'
  ];
  return cachedModels?.models || safeFallbacks;
};

export const getOcrModels = async (req: Request, res: Response): Promise<void> => {
  try {
    const apiKey = process.env.GEMINI_API_KEY || '';
    const activeModels = apiKey ? await getAvailableGeminiModels(apiKey) : [];
    
    res.status(200).json({
      success: true,
      data: {
        recommended: 'auto',
        availableGeminiModels: activeModels,
        options: [
          { id: 'auto', name: '✨ อัตโนมัติ (AI เลือกโมเดลที่ดีที่สุดให้เอง - แนะนำ)', isRecommended: true },
          ...activeModels.slice(0, 5).map(m => ({ id: m, name: `Google ${m}`, isRecommended: false })),
          { id: 'iapp', name: 'iApp Technology (OCR คนไทย)', isRecommended: false }
        ]
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Helper function to parse a single billing document buffer using Gemini or iApp,
 * matching Customer and Company against database.
 */
export const processBillingFileBuffer = async (
  buffer: Buffer,
  mimeType: string,
  originalname: string,
  selectedModel = 'auto'
): Promise<{ data: any; usedModel: string }> => {
  const parseThaiDate = (dateStr: string | null) => {
    if (!dateStr) return new Date().toISOString().split('T')[0];
    try {
      const parts = dateStr.trim().split(/[\s/-]+/);
      if (parts.length >= 3) {
        let d = parseInt(parts[0]);
        let mStr = parts[1];
        let y = parseInt(parts[2]);
        
        let m = parseInt(mStr);
        if (isNaN(m)) {
          const thaiMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
                              "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
          const idx = thaiMonths.findIndex(tm => mStr.includes(tm));
          m = idx !== -1 ? (idx % 12) + 1 : 1;
        }
        
        if (!isNaN(y)) {
            if (y < 100) y += 2500;
            if (y > 2400) y -= 543;
        }
        
        if (isNaN(d) || isNaN(y) || isNaN(m)) {
            return new Date().toISOString().split('T')[0];
        }
        
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      
      if (dateStr.includes('.')) {
          const dotParts = dateStr.trim().split('.');
          if (dotParts.length === 3) {
             let d = parseInt(dotParts[0]);
             let m = parseInt(dotParts[1]);
             let y = parseInt(dotParts[2]);
             if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
                if (y < 100) y += 2000;
                return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
             }
          }
      }
      
      const parsed = Date.parse(dateStr);
      if (!isNaN(parsed)) {
          return new Date(parsed).toISOString().split('T')[0];
      }
    } catch(e) {}
    return new Date().toISOString().split('T')[0];
  };

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('ไม่มี GEMINI_API_KEY ในระบบ');
  }

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const modelToUse = (selectedModel || 'auto').trim();

  let data: any = null;
  let usedModelName = "";

  if (modelToUse === 'iapp') {
    usedModelName = "iapp";
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), originalname || 'document.jpg');
    
    const iappRes = await fetch('https://api.iapp.co.th/ocr/v3/receipt/file', {
      method: 'POST',
      headers: {
        'apikey': 'iapp_live_0ecd051a5bc6077d536416111e204f1911e3939941268913db0ca2b06c8295cd'
      },
      body: formData
    });
    
    if (!iappRes.ok) {
       throw new Error(`iApp API failed: ${iappRes.statusText}`);
    }
    
    const iappData = await iappRes.json();
    const processed = iappData.docs && iappData.docs[0] && iappData.docs[0].processed;
    
    if (!processed) {
       throw new Error('ไม่พบข้อมูลจาก iApp API');
    }

    data = {
      vendor_name: processed.issuerName || "-",
      document_no: processed.invoiceID || "-",
      date: parseThaiDate(processed.invoiceDate),
      customer_code: "-",
      customer_name: processed.customerName || "-",
      grand_total: processed.grandTotal || 0,
      items: processed.items && processed.items.length > 0 ? processed.items.map((item: any, i: number) => ({
        item: item.itemNo || i + 1,
        invoice_no: item.itemCode || item.itemName || processed.invoiceID || "-",
        date: parseThaiDate(processed.invoiceDate),
        value: item.itemTotalCost || item.totalCost || item.totalPrice || item.price || 0,
        vat: (item.itemNetAmount || 0) - (item.itemTotalCost || 0) > 0 ? parseFloat((item.itemNetAmount - item.itemTotalCost).toFixed(2)) : 0,
        total: item.itemNetAmount || item.itemTotalCost || item.totalCost || item.totalPrice || item.price || 0,
        po: ""
      })) : []
    };
  } else {
    const liveModels = await getAvailableGeminiModels(process.env.GEMINI_API_KEY);
    
    let candidateModels: string[] = [];
    if (modelToUse && modelToUse !== 'auto') {
      candidateModels = [modelToUse, ...liveModels];
    } else {
      candidateModels = [...liveModels];
    }
    
    const modelsToTry = [...new Set(candidateModels)];
    const base64Data = buffer.toString('base64');
    
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      throw new Error('รองรับเฉพาะไฟล์ PDF, JPG, PNG หรือ WEBP เท่านั้น');
    }

    const prompt = `
Please analyze this billing document/invoice and extract the following information into a strict JSON object.
This document may be in Thai or English. Preserve Thai characters accurately for company names, customer names, item descriptions, and document numbers. Do not transliterate Thai or corrupt UTF-8 text.
Ensure keys are exactly as requested. Do not return any other text or markdown formatting except the JSON.

Expected JSON format:
{
  "vendor_name": "string (ชื่อบริษัทที่ออกบิล ทั้งภาษาไทยหรือภาษาอังกฤษ)",
  "document_no": "string (เลขที่ใบวางบิล/ใบแจ้งหนี้)",
  "date": "string (วันที่บนเอกสาร ให้แปลงเป็นรูปแบบ YYYY-MM-DD เสมอ เช่น 2026-09-01 โดยใช้ปี ค.ศ.)",
  "customer_code": "string (รหัสลูกค้า/Customer Code ถ้ามีระบุบนบิล, ถ้าไม่มีให้เว้นว่างหรือ -)",
  "customer_name": "string (ถึงบริษัท / ชื่อลูกค้า ทั้งภาษาไทยหรือภาษาอังกฤษ)",
  "items": [
    {
      "item": "number (ลำดับ)",
      "invoice_no": "string (เลขที่ Invoice/ใบส่งของ)",
      "date": "string (วันที่ของรายการนี้ แปลงเป็น YYYY-MM-DD เสมอ เช่น 2026-09-01)",
      "value": "number (มูลค่าก่อนภาษี ไม่ใส่ลูกน้ำ)",
      "vat": "number (ภาษี/VAT ไม่ใส่ลูกน้ำ)",
      "total": "number (รวมสุทธิ ไม่ใส่ลูกน้ำ)",
      "po": "string (เลข PO ถ้ามี)"
    }
  ],
  "grand_total": "number (ยอดรวมสุทธิทั้งบิล ไม่ใส่ลูกน้ำ)"
}
`;

    let result = null;
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        console.log(`Trying Gemini model: ${modelName} for ${originalname}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        
        result = await model.generateContent([
          prompt,
          {
            inlineData: {
              data: base64Data,
              mimeType
            }
          }
        ]);
        
        usedModelName = modelName;
        console.log(`Successfully used model: ${modelName} for ${originalname}`);
        break;
      } catch (err: any) {
        console.error(`Model ${modelName} failed for ${originalname}:`, err.message);
        lastError = err;
        if (err.message && (err.message.includes('404') || err.message.toLowerCase().includes('not found'))) {
          cachedModels = null;
        }
      }
    }

    if (!result) {
      throw lastError || new Error("All fallback models failed.");
    }

    const text = result.response.text();
    const jsonStr = text.replace(/```json/gi, '').replace(/```/gi, '').trim();
    data = JSON.parse(jsonStr);
  }

  // Match customer with DB
  if (data.customer_code && data.customer_code !== "-" && data.customer_code.trim() !== "") {
    const customer = await Customer.findOne({ where: { customer_code: data.customer_code.trim() } });
    if (customer) {
      data.customer_name = customer.customer_name;
      data.customer_matched_in_db = true;
    }
  }

  if (!data.customer_matched_in_db && data.customer_name && data.customer_name !== "-" && data.customer_name.trim() !== "") {
    const cleanCust = data.customer_name.toLowerCase()
      .replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '')
      .replace(/[^a-z0-9ก-๙]/gi, '')
      .trim();
      
    if (cleanCust.length >= 3) {
      const allCustomers = await Customer.findAll({
        attributes: ['customer_code', 'customer_name']
      });
      
      for (const cust of allCustomers) {
        const dbClean = cust.customer_name.toLowerCase()
          .replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '')
          .replace(/[^a-z0-9ก-๙]/gi, '')
          .trim();
          
        if (dbClean && (dbClean.includes(cleanCust) || cleanCust.includes(dbClean))) {
          data.customer_code = cust.customer_code;
          data.customer_name = cust.customer_name;
          data.customer_matched_in_db = true;
          break;
        }
      }
    }
  }

  // Match vendor_name with DB
  if (data.vendor_name && data.vendor_name !== "-") {
    const allCompanies = await Company.findAll();
    const vendorText = data.vendor_name.toLowerCase().replace(/\s+/g, '');
    
    for (const comp of allCompanies) {
      const compNameEn = comp.company_name.toLowerCase().replace(/\s+/g, '');
      const compNameTh = (comp.company_name_th || '').toLowerCase().replace(/\s+/g, '');
      
      if (
        (compNameEn && vendorText.includes(compNameEn)) || 
        (compNameEn && compNameEn.includes(vendorText)) ||
        (compNameTh && vendorText.includes(compNameTh)) ||
        (compNameTh && compNameTh.includes(vendorText))
      ) {
        data.vendor_name = comp.company_name;
        data.company_code = comp.company_code;
        data.company_matched_in_db = true;
        break;
      }
    }
  }

  // Normalization
  const todayStr = new Date().toISOString().split('T')[0];
  data.scanned_date = data.date;
  data.date = todayStr; // วันที่ออกบิลวันปัจจุบัน

  if (!data.items || data.items.length === 0) {
    data.items = [{
      item: 1,
      invoice_no: data.document_no || "-",
      date: data.scanned_date ? data.scanned_date.split('T')[0] : todayStr,
      total: Number(data.grand_total) || 0,
      po: ""
    }];
  } else {
    data.items = data.items.map((it: any, idx: number) => ({
      item: it.item || idx + 1,
      invoice_no: it.invoice_no || data.document_no || "-",
      date: it.date ? it.date.split('T')[0] : (data.scanned_date ? data.scanned_date.split('T')[0] : todayStr),
      total: Number(it.total) || Number(it.value) || 0,
      po: ""
    }));
  }

  // Log usage
  try {
    await ApiUsage.create({ model_name: usedModelName, status: 'success' });
  } catch (e) {
    console.error("Failed to log API usage:", e);
  }

  return { data, usedModel: usedModelName };
};

const decodeFilename = (name: string): string => {
  if (!name) return '';
  // If busboy/multer interpreted UTF-8 bytes as ISO-8859-1 (Latin-1)
  if (/[\u00C0-\u00FF]/.test(name) && !/[\u0E00-\u0E7F]/.test(name)) {
    try {
      return Buffer.from(name, 'latin1').toString('utf8');
    } catch {
      return name;
    }
  }
  return name;
};

export const processBillingDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, error: 'กรุณาอัปโหลดไฟล์ (PDF หรือรูปภาพ)' });
      return;
    }

    const cleanFilename = decodeFilename(file.originalname);
    const { data, usedModel } = await processBillingFileBuffer(file.buffer, file.mimetype, cleanFilename, req.body.model);
    res.status(200).json({ success: true, file_name: cleanFilename, data, usedModel });
  } catch (error: any) {
    console.error("OCR Error:", error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการประมวลผล OCR' });
  }
};

export const processBillingBatchDocuments = async (req: Request, res: Response): Promise<void> => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, error: 'กรุณาเลือกไฟล์อย่างน้อย 1 ไฟล์ (สูงสุดไม่เกิน 10 ไฟล์)' });
      return;
    }

    if (files.length > 10) {
      res.status(400).json({ success: false, error: 'รองรับการอัปโหลดสูงสุดไม่เกิน 10 ไฟล์ต่อครั้ง' });
      return;
    }

    const selectedModel = req.body.model || 'auto';
    const results = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const cleanFilename = decodeFilename(file.originalname);
      try {
        const { data, usedModel } = await processBillingFileBuffer(file.buffer, file.mimetype, cleanFilename, selectedModel);
        results.push({
          file_name: cleanFilename,
          file_size: file.size,
          success: true,
          data,
          usedModel
        });
      } catch (err: any) {
        console.error(`Batch OCR Error for file ${cleanFilename}:`, err);
        results.push({
          file_name: cleanFilename,
          file_size: file.size,
          success: false,
          error: err.message || 'เกิดข้อผิดพลาดในการอ่านไฟล์นี้'
        });
      }
    }

    res.status(200).json({
      success: true,
      total: files.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      data: results
    });
  } catch (error: any) {
    console.error("Batch OCR Error:", error);
    res.status(500).json({ success: false, error: error.message || 'เกิดข้อผิดพลาดในการประมวลผล OCR แบบกลุ่ม' });
  }
};

export const getOcrStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const { Op } = require('sequelize');
    const { date, month, year } = req.query;
    let whereClause: any = {};

    if (date) {
      const start = new Date(`${date}T00:00:00.000Z`);
      const end = new Date(`${date}T23:59:59.999Z`);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (month) {
      const [y, m] = (month as string).split('-');
      const start = new Date(Number(y), Number(m) - 1, 1);
      const end = new Date(Number(y), Number(m), 0, 23, 59, 59, 999);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (year) {
      const start = new Date(Number(year), 0, 1);
      const end = new Date(Number(year), 11, 31, 23, 59, 59, 999);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else {
      // Default: today
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      whereClause.createdAt = { [Op.gte]: today };
    }

    const usages = await ApiUsage.findAll({
      where: whereClause
    });

    const stats = usages.reduce((acc: any, usage: any) => {
      acc[usage.model_name] = (acc[usage.model_name] || 0) + 1;
      return acc;
    }, {});

    res.status(200).json({ success: true, data: stats, total: usages.length });
  } catch (error: any) {
    console.error("Stats Error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};
