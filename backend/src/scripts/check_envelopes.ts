import fs from 'fs';
import { Customer } from '../models/Customer';
import { connectDB, sequelize } from '../config/database';

async function check() {
  await connectDB();
  const allCustomers = await Customer.findAll({ attributes: ['customer_code', 'customer_name'] });
  console.log('Total customers in DB:', allCustomers.length);

  const dbCodeMap = new Map<string, any>();
  const dbNameMap = new Map<string, any>();
  allCustomers.forEach(c => {
    dbCodeMap.set(c.customer_code.trim().toUpperCase(), c);
    const cleanName = c.customer_name.replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '').replace(/[^a-z0-9ก-๙]/gi, '').trim().toLowerCase();
    if (cleanName) dbNameMap.set(cleanName, c);
  });

  const rawJson = fs.readFileSync('C:/Users/Jakraphan/.gemini/antigravity/brain/f5fed486-ca15-46aa-8734-515cb9c40f23/scratch/parsed_envelopes.json', 'utf8');
  const envelopeData = JSON.parse(rawJson);

  let matchedByCode = 0;
  let matchedByName = 0;
  let unmatched = 0;
  const unmatchedList: any[] = [];

  envelopeData.forEach((e: any) => {
    if (e.num <= 6) return; // skip internal companies
    const code = (e.code || '').trim().toUpperCase();
    const cleanName = (e.name || '').replace(/บริษัท|จำกัด|บจก\.|(มหาชน)|co\.,?ltd\.?|co\.,?|ltd\.?/gi, '').replace(/[^a-z0-9ก-๙]/gi, '').trim().toLowerCase();

    if (code && dbCodeMap.has(code)) {
      matchedByCode++;
    } else if (cleanName && dbNameMap.has(cleanName)) {
      matchedByName++;
    } else {
      unmatched++;
      unmatchedList.push({ num: e.num, code: e.code, name: e.name });
    }
  });

  console.log(`Matched by Code: ${matchedByCode}, Matched by Name: ${matchedByName}, Unmatched: ${unmatched}`);
  console.log('Unmatched sample (first 10):', unmatchedList.slice(0, 10));
}

check().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
