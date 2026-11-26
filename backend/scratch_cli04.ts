import { connectDB } from './src/config/database';
import { ArInvoice } from './src/models/ArInvoice';
import { Op } from 'sequelize';

(async () => {
  await connectDB();
  const rows = await ArInvoice.findAll({ where: { customer_code: { [Op.like]: 'CLI04%' }, company_code: { [Op.in]: ['TR', 'TRM'] } }, raw: true }) as any[];
  console.log('TOTAL rows', rows.length, 'sum', rows.reduce((s, r) => s + Number(r.total), 0).toFixed(2));
  const g = (k: (r: any) => string) => {
    const m: Record<string, { n: number; s: number }> = {};
    rows.forEach(r => { const key = k(r); m[key] = m[key] || { n: 0, s: 0 }; m[key].n++; m[key].s += Number(r.total); });
    return Object.entries(m).map(([k, v]) => `${k}: n=${v.n} sum=${v.s.toFixed(2)}`).join('\n  ');
  };
  console.log('by company\n  ' + g(r => r.company_code));
  console.log('by doc_type\n  ' + g(r => r.doc_type));
  console.log('by status\n  ' + g(r => r.status));
  console.log('by month\n  ' + g(r => String(r.invoice_date).slice(0, 7)));
  console.log('by billing_group\n  ' + g(r => String(r.billing_group_id || '-').replace(/\d+$/, '#')));
  console.log('by uploader\n  ' + g(r => String(r.uploaded_by)));
  console.log('by customer_code\n  ' + g(r => r.customer_code));
  const keys: Record<string, number> = {};
  rows.forEach(r => { const k = r.invoice_no; keys[k] = (keys[k] || 0) + 1; });
  console.log('dup invoice_no', Object.entries(keys).filter(([, v]) => v > 1).length);
  process.exit(0);
})();
