import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import { connectDB, sequelize } from '../config/database';
import { Customer } from '../models/Customer';
import { Company } from '../models/Company';
import { EnvelopeAddress } from '../models/EnvelopeAddress';

async function seed() {
  await connectDB();

  console.log('🔄 Syncing database tables...');
  await EnvelopeAddress.sync({ alter: true });
  await Customer.sync({ alter: true });
  await Company.sync({ alter: true });

  const rawJson = fs.readFileSync('C:/Users/Jakraphan/.gemini/antigravity/brain/f5fed486-ca15-46aa-8734-515cb9c40f23/scratch/parsed_envelopes.json', 'utf8');
  const records = JSON.parse(rawJson);
  console.log(`Loaded ${records.length} records from parsed_envelopes.json`);

  // 1. Process Senders / Companies (Records 1 - 6)
  const companySenders = [
    { code: 'AGS', nameTh: 'บริษัท เอจีเอส ออโตพาร์ทส์ จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
    { code: 'TCI', nameTh: 'บริษัท ทองไชยอุตสาหกรรม จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
    { code: 'TRM', nameTh: 'บริษัท ไทยเรดิเอเตอร์ แมนูแฟคเจอริ่ง จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
    { code: 'TMC', nameTh: 'บริษัท ทองไชยมิโตโย จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
    { code: 'TM', nameTh: 'บริษัท ทองไชย แมนูแฟคเจอริ่ง จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
    { code: 'TRA', nameTh: 'บริษัท ทีอาร์ เอเชีย จำกัด', contact: 'คุณกัญฐรัตน์  ธัมโชตัง (แผนกการเงิน)', phone: '(662) 6517717-8 ต่อ 245' },
  ];

  for (const s of companySenders) {
    const comp = await Company.findOne({ where: { company_code: s.code } });
    if (comp) {
      await comp.update({
        company_name_th: comp.company_name_th || s.nameTh,
        contact_person: s.contact,
        phone: comp.phone || s.phone
      });
      console.log(`✅ Updated Company sender info: ${s.code}`);
    }
  }

  // 2. Truncate / Clear previous EnvelopeAddress records to ensure clean import
  await EnvelopeAddress.destroy({ where: {} });

  // 3. Process Customer Mailing Addresses (Records 7 - 147)
  const customerRecords = records.filter((r: any) => r.num >= 7);
  console.log(`Processing ${customerRecords.length} customer envelope addresses...`);

  const allCustomers = await Customer.findAll();
  const dbCustomerCodeMap = new Map<string, any>();
  const dbCustomerNameMap = new Map<string, any>();

  allCustomers.forEach(c => {
    dbCustomerCodeMap.set(c.customer_code.trim().toUpperCase(), c);
    const clean = c.customer_name.replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '').replace(/[^a-z0-9ก-๙]/gi, '').trim().toLowerCase();
    if (clean) dbCustomerNameMap.set(clean, c);
  });

  let insertedCount = 0;
  let customerUpdatedCount = 0;

  for (const rec of customerRecords) {
    const rawCode = (rec.code || '').trim();
    // Normalize code (e.g. "CLI04 1" -> base "CLI04" for matching)
    const baseCode = rawCode.split(' ')[0].trim().toUpperCase();
    const name = (rec.name || '').trim();
    const addr1 = (rec.addr1 || '').trim();
    const addr2 = (rec.addr2 || '').trim();
    const contact = (rec.contact || '').trim();
    const docType = (rec.doc_type || '').trim();
    const extra = [rec.extra1, rec.extra2].filter(Boolean).map((s: string) => s.trim()).join(' ').trim();

    // Find matching customer in DB
    let matchedCust = null;
    if (rawCode && dbCustomerCodeMap.has(rawCode.toUpperCase())) {
      matchedCust = dbCustomerCodeMap.get(rawCode.toUpperCase());
    } else if (baseCode && dbCustomerCodeMap.has(baseCode)) {
      matchedCust = dbCustomerCodeMap.get(baseCode);
    } else {
      const cleanRecName = name.replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '').replace(/[^a-z0-9ก-๙]/gi, '').trim().toLowerCase();
      if (cleanRecName && dbCustomerNameMap.has(cleanRecName)) {
        matchedCust = dbCustomerNameMap.get(cleanRecName);
      }
    }

    const assignedCode = rawCode || (matchedCust ? matchedCust.customer_code : '');

    // Insert into envelope_addresses
    await EnvelopeAddress.create({
      item_no: rec.num,
      customer_code: assignedCode,
      customer_name: name || (matchedCust ? matchedCust.customer_name : assignedCode),
      address_line1: addr1,
      address_line2: addr2,
      contact_person: contact,
      doc_type: docType,
      extra_note: extra,
      is_default: !rawCode.includes(' ') // if no variant space, mark default
    });
    insertedCount++;

    // Update Customer record if matched and fields not yet populated
    if (matchedCust) {
      const fullShipping = [addr1, addr2].filter(Boolean).join('\n');
      const updates: any = {};
      if (!matchedCust.shipping_address) updates.shipping_address = fullShipping;
      if (!matchedCust.contact_person) updates.contact_person = contact;
      if (!matchedCust.envelope_remark) updates.envelope_remark = docType;

      if (Object.keys(updates).length > 0) {
        await matchedCust.update(updates);
        customerUpdatedCount++;
      }
    }
  }

  console.log(`\n🎉 Seed completed successfully!`);
  console.log(`- Inserted envelope_addresses: ${insertedCount}`);
  console.log(`- Updated Customer master records: ${customerUpdatedCount}`);
}

seed()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Seed error:', err);
    process.exit(1);
  });
