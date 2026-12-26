// Kategori listesi ve eski listeden (cv'si olmayan kayıtlar) yenisine geçiş.
import {ascii, categorize, discount, DISC} from './parser.js';
export const CV = 2, RV = 3; // ayarların ve kayıtların sürümü
export const DEFAULTS = [
  ['temel','Temel ihtiyaç','ekmek, süt, yumurta, un, şeker, yağ, pirinç, makarna, bakliyat, peynir, zeytin, yoğurt, bal, salça, konserve, baharat'],
  ['et','Et, tavuk, balık','kırmızı et, kıyma, tavuk, balık, sucuk, salam, sosis'],
  ['sebze','Sebze ve meyve','taze sebze, meyve, yeşillik'],
  ['temizlik','Temizlik ve kişisel bakım','deterjan, kâğıt havlu, çöp poşeti, şampuan, diş macunu, ped, kozmetik, ilaç'],
  ['ev','Ev eşyaları','züccaciye, tabak, bardak, tencere, ampul, pil'],
  ['bebek','Bebek','bebek bezi, mama, ıslak mendil, biberon'],
  ['abur','Abur cubur','cips, kraker, kuruyemiş, bisküvi, sakız'],
  ['tatli','Tatlı','çikolata, dondurma, pasta, baklava, şekerleme'],
  ['icecek','İçecek','su, çay, kahve, gazlı içecek, meyve suyu, alkollü içecek'],
  ['sigara','Sigara','sigara, tütün, çakmak'],
  ['benzin','Benzin','benzin, motorin, LPG, araç şarjı'],
  ['yemek','Dışarıda yemek','lokanta, kafe, paket servis'],
  ['giyim','Giyim','kıyafet, ayakkabı, çanta'],
  ['diger','Diğer','başka hiçbir kategoriye uymayanlar, poşet']
].map(([id, name, desc]) => ({id, name, desc}));
const OLD = {
  market: ['Market','et, tavuk, balık, sebze, meyve, peynir, bakliyat, konserve ve diğer mutfak alışverişi'],
  temel: ['Temel ihtiyaç','ekmek, süt, yumurta, su, un, şeker, yağ; temizlik, hijyen, kâğıt ve bebek ürünleri'],
  saglik: ['Sağlık ve bakım','eczane, ilaç, kozmetik'],
  icecek: ['İçecek','çay, kahve, gazlı içecek, meyve suyu, alkollü içecek']
};
// Yalnızca bölünen eski kategoriler yeniden ayrılır; tanınmayan "market" ürünü Diğer'e düşer.
function move(name, cat) {
  if (!['market', 'temel', 'saglik', 'diger'].includes(cat)) return cat;
  const to = categorize(name, {cats: DEFAULTS});
  if (cat === 'market') return to;
  if (cat === 'temel') return to === 'diger' ? 'temel' : to;
  if (cat === 'saglik') return to === 'bebek' ? to : 'temizlik';
  return ['ev', 'bebek'].includes(to) ? to : 'diger';
}
// upd değiştirilmez: iki telefon da aynı sonucu bulur, sonradan yapılan düzeltmeler ezilmez.
export function upgradeRecord(r) {
  if (r.del || r.cv >= RV) return r;
  return {...r, cv: RV, items: foldDiscounts(r.cv >= CV ? r.items : r.items.map(i => {
    const cat = move(i.name, i.cat);
    return cat === i.cat ? i : {...i, cat, ...(i.cn ? {cn: DEFAULTS.find(c => c.id === cat).name} : {})};
  }))};
}
// Eskiden ayrı ürün gibi kaydedilen indirim satırları ürününe işlenir; toplam değişmez.
function foldDiscounts(items) {
  const out = [];
  for (const i of items) if (!(i.price < 0 && DISC.test(ascii(i.name)) && discount(out, ascii(i.name), -i.price))) out.push({...i});
  return out;
}
// Kullanıcının eklediği, adını veya açıklamasını değiştirdiği kategoriler korunur; sildikleri geri gelmez.
export function upgradeSettings(s) {
  if (!s || s.cv >= CV) return s;
  const had = new Map(s.cats.map(c => [c.id, c])), fresh = ['et', 'sebze', 'temizlik', 'ev', 'bebek'];
  const cats = DEFAULTS.filter(c => had.has(c.id) || fresh.includes(c.id)).map(c => {
    const h = had.get(c.id), o = OLD[c.id] || [c.name, c.desc];
    return h ? {id: c.id, name: h.name === o[0] ? c.name : h.name, desc: h.desc === o[1] ? c.desc : h.desc} : c;
  });
  const own = s.cats.filter(c => !DEFAULTS.some(d => d.id === c.id) && !(OLD[c.id] && c.name === OLD[c.id][0]));
  cats.splice(-1, 0, ...own);
  const ids = new Set(cats.map(c => c.id)), rules = {};
  for (const [k, v] of Object.entries(s.rules || {})) { const to = own.some(c => c.id === v) ? v : move(k, v); if (ids.has(to) && !(v === 'market' && to === 'diger')) rules[k] = to; }
  return {...s, cats, rules, cv: CV};
}
