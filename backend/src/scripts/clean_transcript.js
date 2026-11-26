const fs = require('fs');

const content = fs.readFileSync('C:/Users/Jakraphan/.gemini/antigravity/brain/f5fed486-ca15-46aa-8734-515cb9c40f23/scratch/meeting_transcript.txt', 'utf8');

// The transcript is broken into lines with words/sentences. Let's group lines into paragraphs.
const lines = content.split('\n').map(l => l.trim()).filter(Boolean);

// Let's join into a clean text flow
const fullText = lines.join(' ');

// Save cleaned text
fs.writeFileSync('C:/Users/Jakraphan/.gemini/antigravity/brain/f5fed486-ca15-46aa-8734-515cb9c40f23/scratch/cleaned_transcript.txt', fullText, 'utf8');

console.log('Total words approx:', lines.length);

// Let's search for key discussion chunks:
// Topics discussed in the meeting:
const topics = [
  { name: 'โครงสร้างเมนู / Menu', match: /(เมนู|หมวด|แบ่งเป็น|กรุ๊ป|sidebar)/i },
  { name: 'การอัปโหลด Excel / Upload', match: /(อัปโหลด|excel|upload|ชีต|sheet)/i },
  { name: 'วันที่ออกใบเสร็จ / Receipt Date Rule', match: /(วันที่ออก|fix วัน|ถอยหลัง|เสาร์|อาทิตย์|สิ้นเดือน|isuzu|30)/i },
  { name: 'การแบ่งจ่าย 2 งวด / Payment Terms', match: /(2 งวด|สองงวด|15 และ|tmc|nissan|ตัดรอบ)/i },
  { name: 'การรับเงินจริง / Actual Payment / หัก ณ ที่จ่าย', match: /(รับจริง|หัก|wht|ภาษี|ธรรมเนียม|ผลต่าง|ยอดรับ)/i },
  { name: 'การดึงข้อมูลลูกค้า / ดรอปดาวน์', match: /(ดึงจากฐานข้อมูล|ดรอปดาวน์|dropdown|ธนาคาร)/i },
  { name: 'OCR / สแกนบิล', match: /(ocr|สแกน|pdf|ภาพ)/i },
  { name: 'Dashboard / รายงาน Cash Flow', match: /(dashboard|cash flow|กราฟ|แผนรับเงิน|สัปดาห์)/i },
  { name: 'พิมพ์ใบเสร็จ / Export PDF', match: /(พิมพ์|print|pdf|กระดาษ)/i },
  { name: 'การปิดจ็อบ / ปิดบิล / สถานะ', match: /(ปิดจ็อบ|toggle|สถานะ|ติ๊ก|checkbox)/i },
  { name: 'เรื่อง User / Login / OTP / แจ้งซ่อม', match: /(login|otp|แจ้งซ่อม|user)/i },
  { name: 'เรื่อง AR / วางบิล', match: /(วางบิล|ar|ใบวางบิล)/i }
];

console.log('Cleaned transcript generated.');
