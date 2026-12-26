// Faturalar normal kayıtlarla aynı yerde durur (bill: true); tür adı store'da, ay date'in ilk yedi harfindedir.
import {ascii} from './parser.js';
export const KINDS = ['Elektrik', 'Su', 'Doğal gaz', 'İnternet', 'Telefon', 'Aidat', 'Kira'];
export const kindKey = s => ascii(s).replace(/\s+/g, ' ').trim();
export const pctOf = (now, old) => old > 0 ? (now / old - 1) * 100 : null;
// Her fatura türü için eskiden yeniye aylık tutarlar.
export function billSeries(records) {
  const m = new Map();
  for (const r of records) {
    if (!r.bill || r.del) continue;
    const k = kindKey(r.store), month = r.date.slice(0, 7), price = r.items.reduce((a, i) => a + i.price, 0);
    if (!m.has(k)) m.set(k, {key: k, name: r.store, months: []});
    const g = m.get(k), same = g.months.find(x => x.month === month);
    if (same) same.price += price; else g.months.push({month, price, id: r.id});
  }
  for (const g of m.values()) g.months.sort((a, z) => a.month.localeCompare(z.month));
  return [...m.values()].sort((a, z) => a.name.localeCompare(z.name, 'tr'));
}
export const at = (g, month) => g.months.find(x => x.month === month);
export const before = (g, month) => g.months.filter(x => x.month < month).at(-1);
export const yearAgo = (g, month) => at(g, (+month.slice(0, 4) - 1) + month.slice(4));
