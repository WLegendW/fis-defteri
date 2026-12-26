// Harcama dönemi: "2026-12", 15 Aralık - 14 Ocak arasıdır (başlangıç günü ayarlanır). Tarihler "YYYY-AA-GG" metnidir.
const pad = n => String(n).padStart(2, '0');
export const shift = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
export const periodOf = (date, day) => +date.slice(8) >= day ? date.slice(0, 7) : shift(date.slice(0, 7), -1);
export const firstDay = (m, day) => m + '-' + pad(day);
export function lastDay(m, day) {
  const d = new Date(+m.slice(0, 4), +m.slice(5, 7), day - 1);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
// Faturanın günü değil ayı vardır: Aralık faturası, Aralık'ta başlayan döneme sayılır.
export const inPeriod = (r, m, day) => (r.bill ? r.date.slice(0, 7) : periodOf(r.date, day)) === m;
