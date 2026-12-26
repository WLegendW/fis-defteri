// Kayıtlar bu cihazda (IndexedDB) tutulur. Silinen fişin yerine işaret bırakılır ki eski dosya yüklenince geri gelmesin.
import {upgradeRecord, upgradeSettings} from './kategori.js';
let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('fis-defteri', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('r', {keyPath: 'id'}); r.result.createObjectStore('kv'); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
  r.onerror = () => { dbp = null; no(r.error); };
});
const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(['r', 'kv'], mode), q = fn(t.objectStore('r'), t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const allRecords = () => tx('readonly', r => r.getAll());
export const getSettings = () => tx('readonly', (r, kv) => kv.get('settings'));
export const save = (recs, settings) => tx('readwrite', (r, kv) => { for (const x of recs) r.put(x); if (settings) kv.put(settings, 'settings'); });
export const newId = () => Date.now().toString(36) + '-' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(36).padStart(2, '0')).join('');

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const isDate = d => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);
const num = v => Number.isFinite(v) ? Math.round(v) : 0;
export function cleanRecord(x) {
  if (!x || typeof x.id !== 'string' || !/^[\w-]{4,60}$/.test(x.id) || !['me', 'us'].includes(x.book) || !Number.isFinite(x.upd)) return null;
  const upd = Math.min(x.upd, Date.now());
  if (x.del) return {id: x.id, book: x.book, upd, del: true};
  if (!isDate(x.date) || !Array.isArray(x.items)) return null;
  const items = x.items.slice(0, 500).filter(i => i && Number.isFinite(i.price)).map(i => ({name: str(i.name, 120) || 'Ürün', price: num(i.price), cat: str(i.cat, 40) || 'diger', ...(i.cn ? {cn: str(i.cn, 40)} : {}), ...(i.qty > 0 && i.qty < 1e5 ? {qty: +i.qty} : {}), ...(num(i.off) > 0 ? {off: num(i.off)} : {}), ...(['kg', 'lt'].includes(i.unit) ? {unit: i.unit} : {})}));
  if (!items.length) return null;
  return upgradeRecord({id: x.id, book: x.book, ...(x.bill === true ? {bill: true} : {}), ...(x.cv > 0 ? {cv: num(x.cv)} : {}), store: str(x.store, 80) || 'Mağaza', date: x.date, items, at: num(x.at), upd, ...(x.book === 'us' ? {by: str(x.by, 40), dev: str(x.dev, 60)} : {})});
}
export function cleanSettings(s) {
  if (!s || !Array.isArray(s.cats)) return null;
  const cats = s.cats.filter(c => c && /^[\w-]{1,40}$/.test(c.id) && str(c.name, 40)).map(c => ({id: c.id, name: str(c.name, 40), desc: str(c.desc, 200)}));
  if (!cats.some(c => c.id === 'diger')) return null;
  const rules = Object.fromEntries(Object.entries(s.rules || {}).filter(([, v]) => cats.some(c => c.id === v)).slice(-1500));
  return upgradeSettings({...(s.cv > 0 ? {cv: num(s.cv)} : {}), cats, rules, budget: Math.max(0, num(s.budget)), ...(num(s.day) >= 1 && num(s.day) <= 28 ? {day: num(s.day)} : {}), me: str(s.me, 40), upd: num(s.upd)});
}
// Aynı fişin iki hali varsa sonra değiştirilen kazanır.
export function merge(have, incoming) {
  const m = new Map(have.map(r => [r.id, r])), put = [];
  let added = 0, changed = 0, removed = 0;
  for (const raw of incoming) {
    const r = cleanRecord(raw), o = r && m.get(r.id);
    if (!r || o && o.upd >= r.upd) continue;
    if (r.del) { if (o && !o.del) removed++; } else if (o && !o.del) changed++; else added++;
    m.set(r.id, r); put.push(r);
  }
  return {put, added, changed, removed};
}
export function readFile(text) {
  let d; try { d = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return null; }
  if (d?.app !== 'fis-defteri' || !Array.isArray(d.records) || !['tam', 'ortak'].includes(d.kind)) return null;
  return {kind: d.kind, records: d.kind === 'ortak' ? d.records.filter(r => r?.book === 'us') : d.records, settings: d.kind === 'tam' ? cleanSettings(d.settings) : null, usBudget: Number.isFinite(d.usBudget?.v) && Number.isFinite(d.usBudget?.upd) ? {v: Math.max(0, num(d.usBudget.v)), upd: Math.min(d.usBudget.upd, Date.now())} : null};
}
