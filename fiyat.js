// Aynı ürünün farklı tarihlerdeki birim fiyatlarını bir araya getirir.
import {ascii} from './parser.js';
const tokens = s => ascii(s).replace(/(\d)[.,](\d)/g, '$1_$2').replace(/[^A-Z0-9_%]+/g, ' ').replace(/(\d) (KG|GR|G|LT|L|ML|CL)\b/g, '$1$2').trim().split(' ');
function dist(a, b) {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; }
  return p[b.length];
}
// Okuma hatası kadar fark kabul edilir; gramaj gibi rakamlı ve kısa kelimeler tam tutmalıdır (1L ile 2L ayrı üründür).
const alike = (a, b) => a.every((w, i) => w === b[i] || !/\d/.test(w + b[i]) && Math.min(w.length, b[i].length) >= 5 && Math.abs(w.length - b[i].length) <= 1 && dist(w, b[i]) <= 1);

export function products(receipts) {
  const exact = new Map();
  for (const r of receipts) for (const i of r.items) {
    if (!(i.price > 0) || i.name === 'Ürün' || i.name === 'Fiş farkı') continue;
    const t = tokens(i.name), unit = i.unit || '', k = unit + '|' + t.join(' ');
    if (!t[0]) continue;
    if (!exact.has(k)) exact.set(k, {k, t, unit, buys: []});
    exact.get(k).buys.push({date: r.date, at: r.at || 0, store: r.store, name: i.name, qty: i.qty || 1, tag: i.off ? Math.round((i.price + i.off) / (i.qty || 1)) : 0, price: Math.round(i.price / (i.qty || 1))});
  }
  const buckets = new Map(), out = [];
  for (const g of [...exact.values()].sort((a, z) => z.buys.length - a.buys.length)) {
    const b = g.unit + '|' + g.t.length + '|' + g.t.filter(w => /\d/.test(w)).join(' ');
    const list = buckets.get(b) || buckets.set(b, []).get(b), same = list.find(o => alike(o.t, g.t));
    if (same) same.buys.push(...g.buys); else { g.name = g.buys[0].name; list.push(g); out.push(g); }
  }
  for (const g of out) {
    g.buys.sort((a, z) => a.date.localeCompare(z.date) || a.at - z.at);
    g.first = g.buys[0]; g.last = g.buys.at(-1);
    g.pct = g.first.date === g.last.date ? null : (g.last.price / g.first.price - 1) * 100;
  }
  return out.sort((a, z) => (z.pct != null) - (a.pct != null) || z.last.date.localeCompare(a.last.date) || a.name.localeCompare(z.name, 'tr'));
}
