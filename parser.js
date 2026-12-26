// OCR metninden mağaza, tarih, toplam ve ürünleri çıkarır. Tutarlar kuruştur.
export const ascii = s => String(s ?? '').toLocaleUpperCase('tr').replace(/[İIÎ]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/[ÂÁ]/g, 'A');
const words = s => ascii(s).replace(/[^A-Z0-9]+/g, ' ').trim();

const KEYS = {
  temel: 'domates salca biber salca ekmek somun francala lavas sut yumurta un seker toz seker kup seker yag aycicek aycicek yag zeytinyag tuz maya pirinc bulgur makarna eriste mercimek nohut fasulye barbunya salca konserve ton balik peynir krem peynir kasar labne lor zeytin recel bal pekmez tahin yogurt kefir kaymak tereyag margarin baharat karabiber pul biber ketcap mayonez sirke corba',
  et: 'et kiyma kusbasi tavuk pilic but kanat bonfile pirzola balik hamsi somon levrek cipura sucuk salam sosis pastirma jambon ciger',
  sebze: 'sebze meyve domates biber patates sogan sarimsak salatalik patlican kabak havuc marul maydanoz dereotu nane limon elma muz portakal mandalina uzum cilek karpuz kavun armut nar avokado kivi seftali kayisi erik kiraz mantar ispanak pirasa lahana karnabahar roka brokoli',
  temizlik: 'kirec cozucu yag cozucu porcoz por coz lavabo acici camsil cam temizleyici yuzey tem deterjan camasir bulasik yumusatici camasir suyu domestos cif fairy pril ariel omo persil bingo yuzey temizleyici tuvalet kagit kagit havlu havlu kagit havlu pecete mendil sabun sampuan dus jeli dis macun dis fircasi colgate ipana signal cop poset cop torba sunger ped orkid stre folyo buzdolabi poset ilac parol aspirin vitamin krem deodorant parfum ruj maskara oje kolonya nemlendirici gunes kremi tiras gillette bant maske tablet surup',
  ev: 'zuccaciye tabak bardak bardag cay bardag su bardag kahve fincan fincan kupa surahi tencere tava kasik catal bicak kase tepsi saklama kab termos ampul pil duracell varta priz uzatma kablo mum vazo nevresim yastik battaniye supurge kova aski',
  bebek: 'bebek bebek bezi prima molfix sleepy islak mendil mama biberon emzik',
  abur: 'cips lays ruffles doritos cheetos pringles patos cipso kraker cubuk biskuvi burcak potibor cerez kuruyemis findik fistik badem ceviz kaju cekirdek leblebi misir patlamis misir sakiz falim vivident first gofret popkek kek browni halley biskrem negro oreo',
  tatli: 'cikolata cikolatali dondurma magnum cornetto carte dor pasta baklava kunefe sutlac puding jole lokum helva sekerleme jelibon haribo bonibon milka ulker cikolata albeni metro karam snickers twix kinder nutella sarelle tatli waffle donut profiterol supangle eti canga',
  icecek: 'su damacana elma suyu portakal suyu visne suyu seftali suyu kayisi suyu nar suyu limon suyu uzum suyu havuc suyu cola kola coca pepsi fanta sprite gazoz yedigun schweppes ice tea fuse lipton meyve suyu cappy dimes nektar soda maden suyu beypazari kizilay uludag cay caykur dogadan dogus kahve nescafe jacobs kurukahveci mehmet efendi redbull enerji icecek monster ayran bira efes tuborg bomonti sarap raki votka viski limonata salgam',
  sigara: 'sigara marlboro parliament winston camel kent tekel lark muratti samsun maltepe chesterfield lucky strike rothmans pall mall davidoff viceroy west monte carlo tutun makaron cakmak iqos heets',
  benzin: 'benzin kursunsuz kursunsuz 95 motorin dizel eurodizel mazot lpg otogaz vmax v power ultra force akaryakit sarj',
  yemek: 'tavuk doner et doner doner durum lahmacun pide kebap iskender menu burger hamburger pizza tost corbasi adana urfa porsiyon izgara kofte ekmek kofte latte espresso cappuccino americano filtre kahve turk kahvesi',
  giyim: 'gomlek pantolon tisort t shirt kazak ceket mont elbise etek corap ayakkabi bot terlik kemer canta sapka atki eldiven pijama sort jean kot',
  diger: 'poset alisveris poseti kargo'
};
const STORES = [
  ['BIM', 'BİM'], ['BIRLESIK', 'BİM'], ['A101', 'A101'], ['A 101', 'A101'], ['SOK MARKET', 'ŞOK'], ['SOK', 'ŞOK'], ['MIGROS', 'Migros'], ['MACROCENTER', 'Macrocenter'], ['CARREFOUR', 'CarrefourSA'], ['HAKMAR', 'Hakmar'], ['FILE MARKET', 'File Market'], ['METRO GROSMARKET', 'Metro'], ['TARIM KREDI', 'Tarım Kredi'], ['KIM MARKET', 'Kim Market'], ['ONUR MARKET', 'Onur Market'], ['HAPPY CENTER', 'Happy Center'], ['BIZIM TOPTAN', 'Bizim Toptan'],
  ['PETROL OFISI', 'Petrol Ofisi', 'benzin'], ['SHELL', 'Shell', 'benzin'], ['OPET', 'Opet', 'benzin'], ['TOTAL', 'Total', 'benzin'], ['AYTEMIZ', 'Aytemiz', 'benzin'], ['LUKOIL', 'Lukoil', 'benzin'], ['TURKIYE PETROLLERI', 'TP', 'benzin'], ['AKARYAKIT', '', 'benzin'], ['PETROL', '', 'benzin'],
  ['ECZANE', '', 'temizlik'], ['GRATIS', 'Gratis', 'temizlik'], ['WATSONS', 'Watsons', 'temizlik'], ['ROSSMANN', 'Rossmann', 'temizlik'],
  ['LC WAIKIKI', 'LC Waikiki', 'giyim'], ['DEFACTO', 'DeFacto', 'giyim'], ['KOTON', 'Koton', 'giyim'], ['FLO', 'FLO', 'giyim'],
  ['BURGER KING', 'Burger King', 'yemek'], ['MCDONALD', "McDonald's", 'yemek'], ['STARBUCKS', 'Starbucks', 'yemek'], ['DOMINO', "Domino's", 'yemek'], ['RESTAURANT', '', 'yemek'], ['RESTORAN', '', 'yemek'], ['LOKANTA', '', 'yemek'], ['KAFE', '', 'yemek'], ['CAFE', '', 'yemek'], ['KEBAP', '', 'yemek'],
  ['PASTANE', '', 'tatli'], ['TEKEL', '', '']
];
const hasPhrase = (t, p) => (' ' + t + ' ').includes(' ' + p + ' ');

// Çok kelimeli eşleşme ve uzun kelime önceliklidir; "çay" gibi kısa kelimeler tam tutmalıdır.
function score(t, key) {
  if (!key) return 0;
  if (hasPhrase(t, key)) return key.length + 3 + (key.includes(' ') ? 4 : 0);
  if (key.length >= 4 && (' ' + t).includes(' ' + key)) return key.length;
  // Ek alınca yumuşayan son harf: balık/balığı, kâğıt/kâğıdı, kitap/kitabı
  const soft = {K: 'G', T: 'D', P: 'B'}[key.at(-1)];
  if (soft && key.length >= 5 && (' ' + t).includes(' ' + key.slice(0, -1) + soft)) return key.length;
  return 0;
}
const PHRASES = ['KIREC COZUCU', 'YAG COZUCU', 'POR COZ', 'LAVABO ACICI', 'CAM TEMIZLEYICI', 'YUZEY TEM', 'ELMA SUYU', 'PORTAKAL SUYU', 'VISNE SUYU', 'SEFTALI SUYU', 'KAYISI SUYU', 'NAR SUYU', 'LIMON SUYU', 'UZUM SUYU', 'HAVUC SUYU', 'DOMATES SALCA', 'BIBER SALCA', 'TAVUK DONER', 'ET DONER', 'KREM PEYNIR', 'KAGIT HAVLU', 'HAVLU KAGIT', 'DUS JELI', 'CAY BARDAG', 'SU BARDAG', 'KAHVE FINCAN', 'SAKLAMA KAB', 'YUZEY TEMIZLEYICI', 'TON BALIK', 'TOZ SEKER', 'KUP SEKER', 'CAMASIR SUYU', 'PUL BIBER', 'AYCICEK YAG', 'TUVALET KAGIT', 'BEBEK BEZI', 'DIS MACUN', 'DIS FIRCASI', 'COP POSET', 'COP TORBA', 'ISLAK MENDIL', 'PATLAMIS MISIR', 'MEYVE SUYU', 'MADEN SUYU', 'ICE TEA', 'ENERJI ICECEK', 'TURK KAHVESI', 'FILTRE KAHVE', 'V POWER', 'GUNES KREMI', 'T SHIRT', 'CARTE DOR', 'BUZDOLABI POSET', 'KOFTE EKMEK', 'LUCKY STRIKE', 'PALL MALL', 'MONTE CARLO', 'EKMEK KOFTE', 'ALISVERIS POSETI', 'KURUSUNSUZ 95', 'ULTRA FORCE'];
const TABLE = Object.entries(KEYS).flatMap(([id, k]) => {
  k = ' ' + ascii(k) + ' ';
  const out = [];
  for (const p of PHRASES) if (k.includes(' ' + p + ' ')) { out.push([id, p]); k = k.replace(' ' + p + ' ', ' '); }
  return out.concat(k.trim().split(/\s+/).map(w => [id, w]));
});
// Aynı uzunlukta ve yalnızca bir harfi farklıysa o harfin yeri, değilse -1
function oneOff(a, b) { let at = -1; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (at >= 0) return -1; at = i; } return at; }
// Dar fiş yazısında M, W, V, Y, N, H karışır: bilinen bir kelimeye tek harfle uyuyorsa düzeltilir.
const LOOK = /[MNWVYHK]/;
const mend = s => s.replace(/\p{L}{6,}/gu, w => {
  const a = ascii(w); if (a.length !== w.length || TABLE.some(([, k]) => k === a)) return w;
  for (const [, k] of TABLE) if (k.length === a.length) { const i = oneOff(k, a); if (i >= 0 && LOOK.test(k[i]) && LOOK.test(a[i])) return w.slice(0, i) + k[i] + w.slice(i + 1); }
  return w;
});
function near(a, b) {
  if (a === b) return 1;
  const g = s => { const o = new Set(); s = s.replace(/ /g, ''); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; };
  const x = g(a), y = g(b); let n = 0;
  for (const i of x) if (y.has(i)) n++;
  return 2 * n / (x.size + y.size || 1);
}
// Önce elle düzeltilen ürünler (yakın yazımlar dahil), sonra kategori açıklamaları, sonra hazır liste, sonra mağaza türü.
export function categorize(name, {cats, rules = {}, storeCat = ''}) {
  const t = words(name), ok = id => cats.some(c => c.id === id);
  let best = 0, id = '';
  for (const [k, v] of Object.entries(rules)) if (ok(v)) { const s = near(words(k), t); if (s > best) best = s, id = v; }
  if (best >= .8) return id;
  best = 0; id = '';
  for (const c of cats) for (const k of [c.name, ...String(c.desc || '').split(/[,;]| ve /)]) { const s = score(t, words(k)) * 1.2; if (s > best) best = s, id = c.id; }
  for (const [c, k] of TABLE) if (ok(c)) { const s = score(t, k); if (s > best) best = s, id = c; }
  if (best) return id;
  // Tek harfi yanlış okunmuş uzun kelimeler ("YUYURTA")
  for (const w of t.split(' ')) if (w.length >= 6) { const k = TABLE.find(([c, k]) => ok(c) && k.length === w.length && oneOff(k, w) >= 0); if (k) return k[0]; }
  return ok(storeCat) ? storeCat : ok('diger') ? 'diger' : cats[0].id;
}

const fixDigits = s => s.replace(/[OoQD]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
const PRICE = /(-\s?)?[*×¥₺#+"'“”‘’«»xX]{0,2}\s?((?:[\dOoQIl|SB]{1,3}(?:[. ][\dOoQIl|SB]{3})+|[\dOoQIl|SB]{1,6})\s?[.,]\s?[\dOoQIl|SB]{2})\s?(-)?\s*(?:TL|₺|TRY)?[\s.,:;'"*|)\]]*[A-Z]?\s*$/;
export function priceAtEnd(line) {
  const m = line.match(PRICE);
  if (!m || (m[2].match(/\d/g) || []).length < 2) return null;
  const before = line[m.index - 1];
  if (before && /[\d:/]/.test(before) && !/^[\s*-]/.test(m[0])) return null;
  const d = fixDigits(m[2]).replace(/\D/g, '');
  return {value: +d * (m[1] || m[3] ? -1 : 1), rest: line.slice(0, m.index).trim(), digits: d};
}
const SKIP = /T[O0]PLA[MN] ?K|\bARA ?T[O0]P|KDV|K\.D\.V|\bSAAT\b|\bTARIH|\bF[I1]S ?N[O0]|\bEKU\b|\bZ ?N[O0]\b|MERSIS|V\.? ?D\.?[ :]|VERGI|\bVKN\b|\bTCKN\b|KASIYER|\bKASA\b|\bTEL\b|TELEFON|\bMAH\b|\bCAD\b|\bSOK\.|\bNO[:.]|WWW|\.COM|TUTAR KARSILIGI|MATRAH|PUAN|BAKIYE|MUSTERI|ISLEM|PLAKA|POMPA/;
const PAY = /DENECEK|DAH[I1]L ?TUTAR/;
const TOTAL = /DENECEK|DAH[I1]L ?TUTAR|\bT[O0]PL?[AL]?A?M\b|\bGENEL T|ODENECEK|\bT[O0]PLAM/;
const END = /\bNAK[I1]T\b|KRED[I1]|BANKA|\bKART\b|PARA USTU|TESEKKUR|ALINAN/;
export const DISC = /IND[I1]R[I1]M|ISKONTO|KAMPANYA|\bIND\b|\bT[L1I]\.? UZER[I1]NE/;
// İndirim satırı, adı geçen ürüne ("10 TL UZERINE SIVI D" → "SIVI DET. ..."), ad yoksa hemen üstteki ürüne işlenir.
export function discount(items, line, amount) {
  const key = words(line.split(/UZER[I1]NE/i)[1] || ''), fits = i => i && i.price > amount;
  const it = (key.length >= 3 && items.findLast(i => fits(i) && !i.off && words(i.name).startsWith(key))) || items.at(-1);
  if (!fits(it)) return false;
  it.off = (it.off || 0) + amount; it.price -= amount;
  return true;
}
// "2 AD X 12,50" adet satırıdır; "1L x45,50" ise yıldızı x okunmuş fiyattır, o yüzden boşluk aranır.
const QTY = /(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s*(?:ADET|AD|KG|GR|K[^\s\dXx×]{1,2})\.?\s*[Xx×]{1,2}\s*|\s*(?:LT|L|M)\.?\s*[Xx×]\s+|\s?[Xx×]\s?)[*₺]?\d{1,3}(?:[.]?\d{3})*[.,]\d{2}(?:\s*(?:TL)?\s?\/\s?\w+)?/i;

function clean(s) {
  s = s.replace(/[%]\s?[\dOoIl]{1,2}\b.*$/, '').replace(/^[^\p{L}\d]+/u, '').replace(/[^\p{L}\d)%]+$/u, '').replace(/^\d{6,}\s*/, '').replace(/\s{2,}/g, ' ').trim();
  s = mend(s.replace(/^(?:[^\s\d][^\p{L}\d\s]?\s+)+(?=\p{L}{2,})/u, '')).replace(/(^|\s)[İIl]L(?=\s|$)/g, '$11L').replace(/(\d[.,])S(?=L\b)/g, '$15').replace(/(\s\d{1,2}[05])6$/, '$1G').replace(/(\s\d{2}0)6$/, '$1G');
  return s.toLocaleLowerCase('tr').replace(/(^|[\s.(-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('tr'));
}
// Adet satırı: {q: miktar, u: birim fiyat (kuruş), unit: 'kg' | 'lt' | ''}
function quantity(s) {
  const [a, b] = s.split(/[Xx×](?=[^Xx×]*$)/), n = a.match(/\d+(?:[.,]\d+)?/), u = b?.match(/[\d.]*[.,]\d{2}/);
  const g = /\d\s*GR?\b/i.test(a);
  return n && u ? {q: +n[0].replace(',', '.') / (g ? 1000 : 1), u: +u[0].replace(/\D/g, ''), unit: g || /\d\s*K\S/i.test(a) || /KG/i.test(s) ? 'kg' : /\d\s*LT?\b|\/\s?LT?\b/i.test(s) ? 'lt' : ''} : null;
}
const letters = s => (s.match(/\p{L}/gu) || []).length;

export function parseDate(text, today) {
  for (const m of text.matchAll(/(?<!\d)([0-3]?\d)\s?[./-]\s?([01]?\d)\s?[./-]\s?(20\d\d|\d\d)(?!\d)/g)) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3], mo = m[2].padStart(2, '0'), d = m[1].padStart(2, '0');
    const x = new Date(+y, +mo - 1, +d), iso = `${y}-${mo}-${d}`;
    if (x.getMonth() + 1 === +mo && x.getDate() === +d && iso <= today && +y >= +today.slice(0, 4) - 5) return iso;
  }
  // Rakamları harf okunmuş tarih ("2b.12.202b")
  const n = text.replace(/(?<![\w])[\dbBoOlI]{2}\s?[./-]\s?[\dbBoOlI]{2}\s?[./-]\s?[\dbBoOlI]{4}(?!\w)/g, m => m.replace(/b/g, '6').replace(/B/g, '8').replace(/[oO]/g, '0').replace(/[lI]/g, '1'));
  if (n !== text) return parseDate(n, today);
  return null;
}

// Ad ile tutar arasında ayrı duran en çok dört harflik sütun KDV oranıdır; nasıl okunmuş olursa olsun atılır.
const noVat = l => /T[O0]PL|K[DO0]V/.test(ascii(l)) ? l : l.replace(/(\S)\s{3,}(?!KG|GR|AD|LT)\S{1,4}\s{2,}(?=\S{0,3}\d+\s?[.,\s][.,\s]?\d{2}\D{0,3}$)/i, '$1   ');
export function parseReceipt(text, {cats, rules, today}) {
  const lines = text.split(/\r?\n/).map(noVat).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Mağaza adı fişin ilk satırlarındadır.
  let store = '', storeCat = '';
  const head = lines.slice(0, 8);
  for (const l of head) {
    const w = words(l), s = STORES.find(([k]) => hasPhrase(w, k) || k.length > 5 && w.includes(k));
    if (s) { if (s[1]) store = s[1]; storeCat = s[2] || ''; if (!store) store = clean(l); break; }
  }
  // Başlık okunamadıysa fişin altındaki internet adresi mağazayı söyler ("fatura.a101.com.tr").
  if (!store) for (const [, d] of ascii(text).matchAll(/([A-Z0-9]{3,})\s?\.\s?COM/g)) {
    const s = STORES.find(([k, v]) => v && (d === k.replace(/ /g, '') || v === 'A101' && /^A[L1I]{1,2}[0O]1$/.test(d)));
    if (s) { store = s[1]; storeCat = s[2] || ''; break; }
  }
  if (!store && /YEN[I1] MAGAZAC/.test(ascii(text))) store = 'A101';
  if (!store) { const l = head.find(l => letters(l) >= 4 && letters(l) / l.length > .6 && !SKIP.test(ascii(l)) && !priceAtEnd(l)); store = l ? clean(l) : ''; }

  const items = [], marks = [];
  let printed = null, pending = '', after = false, since = 0;
  const wait = s => { pending = s; since = marks.length; };
  let wide = '';
  const add = (name, p) => {
    // Kilo hesabından eklenen ürünün gerçek tutar satırı sonradan geldiyse ikisi tek üründür.
    const o = items.at(-1); if (o?.guess && Math.abs(o.price - p.value) <= 2) { items.pop(); if (name !== o.name) name = o.name + ' ' + name; }
    items.push({name, price: p.value, digits: p.digits, ...(wide ? {alts: [...new Set([...wide].map((_, n) => +(wide.slice(0, n) + wide.slice(n + 1))))]} : {})}); pending = '';
  };
  // Adı ve üstündeki kilo satırı okunup tutarı okunamayan ürün kaybolmaz: tutar kilo × kilo fiyatıdır.
  const rescue = () => {
    const m = marks.at(-1), o = items.at(-1);
    if (pending && m && since === marks.length && m.at === items.length && m.unit && m.q % 1 && !(o && Math.abs(o.price + (o.off || 0) - m.q * m.u) <= 2)) {
      const v = Math.round(m.q * m.u); items.push({name: pending, price: v, digits: String(v), guess: true}); pending = '';
    }
  };
  const flush = () => { rescue(); pending = ''; };
  for (const raw of lines) {
    // Kuruşu üç haneli okunmuş tutar ("*39,095"): şimdilik ilk iki hane alınır, doğrusu aşağıda toplamdan ya da kilodan bulunur.
    const odd = raw.match(/[*'"]\s?(\d{1,4}),(\d{3})\D{0,2}$/), cut = odd ? raw.replace(/(,\d{2})\d\D{0,2}$/, '$1') : raw;
    const l = cut.replace(/^[iIl|],(?=\d{3}\s)/, '1,').replace(/(\d[.,]) ?(\d) (\d)$/, '$1$2$3').replace(/([*«»"“”×]\s?\d{1,4}) (\d{2})$/, '$1,$2').replace(/(\d)\s?[.,]\s?[.,]\s?(\d{2})$/, '$1,$2').replace(/%\s?[\dOoIl]{1,2}\.?(?=\s|$|\*)/g, ' ').replace(/\s+/g, ' ').trim();
    wide = odd ? odd[1] + odd[2] : '';
    const a = ascii(l), p = priceAtEnd(l), isSub = /ARA ?T[O0]P/.test(a);
    if (!isSub && TOTAL.test(a) && (PAY.test(a) || !/\bK[DO0]?V\b|KDV|T[O0]PLA[MN] ?K/.test(a))) { if (p && !/HIZMET/.test(a) && (printed == null || /GENEL/.test(a) || PAY.test(a))) printed = p.value; flush(); if (p || items.length) after = true; continue; }
    if (after) continue;
    if (END.test(a) && items.length) { flush(); if (p && printed == null && /KRED|KART|BANKA/.test(a)) printed = p.value; after = true; continue; }
    if (p && items.length && (DISC.test(a) || p.value < 0)) {
      if (!discount(items, ascii(p.rest), Math.abs(p.value))) items.push({name: clean(p.rest) || 'İndirim', price: -Math.abs(p.value), digits: p.digits});
      pending = ''; continue;
    }
    if (DISC.test(a)) { pending = ''; continue; }
    if (SKIP.test(a) || /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(l)) { flush(); continue; }
    // Adedi okunamamış satır ("Bad X 12.25"): adet sonra tutardan bulunur.
    const lost = l.match(/^.{0,6}?ad\.?\s*[Xx×]\s*[*₺]?(\d{1,4})[.,](\d{2})\d?\D{0,3}$/i);
    if (lost && !QTY.test(l)) { marks.push({q: 0, u: +(lost[1] + lost[2]), unit: '', at: items.length}); continue; }
    const q = l.match(QTY);
    if (q) {
      rescue();
      const m = quantity(q[0]); if (m) marks.push({...m, at: items.length});
      const name = clean(l.slice(0, q.index)), tail = l.slice(q.index + q[0].length), tp = priceAtEnd(tail);
      if (tp && letters(name) >= 2) add(name, tp);
      else if (tp && pending) add(pending, tp);
      else if (letters(name) >= 3) wait(name);
      continue;
    }
    if (p) {
      // Yanlış okunan KDV oranı ("%20" yerine "$20", "820") adın sonundan atılır.
      const name = clean(p.rest.replace(/\s[^\p{L}\d]{0,4}[SsXxTtYK4]?[1İIl][.,;][^\p{L}\d]*$/u, '').replace(/\s[—-]?\s*(?:[*$%#&£"“”«»<>]{1,2}[\p{L}\d]{0,2}|[SX][f1iıİ])[.,]?$/u, '').replace(/(?:\s[Xx]\s?(?:[0Oo]{1,2}|0?1|20)|\s0[01]|(?<=\p{L})[Xx4%](?:20|10|0[018]))[\s*.,:;'"-]*$/u, '').replace(/\s[*$%#&Ss34589]{1,3}\s?(?:0{1,2}|0?1|0?8|10|18|20)[\s*.,:;'\"“”‘’«»_-]*$/, ''));
      if (/^[\d ]*(AD|ADET|KG|LT|GR)[\dX ]*$/.test(words(name))) continue; // rakamı okunamamış adet satırı
      // Alt satırda tek başına duran KDV oranı ("%1" → "S1", "Si", "61") ürün adı değildir, ad üst satırdadır.
      const vat = p.rest.length <= 4 && /^[^\p{L}]*[SsXxTtKkBb]?[^\p{L}]*[oO]?[1lİIi0]+[.,]?$/u.test(p.rest);
      if (pending && (vat || letters(name) < 2)) add(pending, p);
      else if (letters(name) >= 2) add(name, p);
      pending = '';
    } else { flush(); if (letters(l) >= 3) wait(clean(l)); }
  }
  // "*45,50" bazen "445,50" okunur. Tek satırdaki fazla ilk rakam toplamı tam açıklıyorsa düzelt.
  const sum = () => items.reduce((s, i) => s + i.price, 0);
  for (const m of marks) { const i = items[m.at], v = Math.round(m.q * m.u); if (i?.alts?.includes(v)) { i.price = v; delete i.alts; } }
  const vague = items.filter(i => i.alts && !i.off);
  if (printed != null && vague.length === 1) { const v = printed - sum() + vague[0].price; if (vague[0].alts.includes(v)) vague[0].price = v; }
  if (printed != null && sum() !== printed) {
    const fix = items.map(i => ({i, d: i.price - (i.price - +i.digits + +i.digits.slice(1))})).filter(x => x.i.digits.length > 3 && x.d > 0 && sum() - x.d === printed);
    if (fix.length === 1) fix[0].i.price -= fix[0].d;
  }
  // Yıldızı rakam okunmuş tutarı ("473,50") üstündeki adet satırı doğrular.
  for (const m of marks) { const i = items[m.at]; if (i && m.q && i.price !== Math.round(m.q * m.u) && +i.digits.slice(1) === Math.round(m.q * m.u) && !i.off) { i.price = Math.round(m.q * m.u); i.digits = String(i.price); } }
  // Adet, satır tutarını tam açıklıyorsa yazılır; satır üründen önce de sonra da basılmış olabilir.
  for (const m of marks) {
    // Virgülü okunamayan kilo ("1250 KG") binde bir olarak da denenir.
    for (const q of m.unit && Number.isInteger(m.q) ? [m.q, m.q / 1000] : [m.q]) {
      const it = [items[m.at], items[m.at - 1]].find(i => i && !i.qty && Math.abs(i.price + (i.off || 0) - q * m.u) <= 2);
      if (it && q > 0) { it.qty = q; it.unit = m.unit; m.ok = true; break; }
    }
    // Birim fiyatının başına fazladan rakam okunmuş kilo satırı ("959,95" → 59,95)
    const kg = !m.ok && m.unit && m.q % 1 && [items[m.at], items[m.at - 1]].find(i => i && !i.qty && Math.abs(i.price + (i.off || 0) - m.q * +String(m.u).slice(1)) <= 1);
    if (kg) { kg.qty = m.q; kg.unit = m.unit; m.ok = true; }
    const nx = items[m.at], full = nx && nx.price + (nx.off || 0), n = Math.round(full / m.u); // birim fiyatta 1 kuruşluk okuma hatası olabilir
    if (!m.ok && !m.unit && nx && !nx.qty && m.u > 0 && n >= 2 && n <= 48 && Math.abs(full - n * m.u) <= n) nx.qty = n;
  }
  const all = lines.join('\n');
  return {
    store, date: parseDate(all, today), printed,
    items: items.filter(i => i.price).map(({name, price, qty, unit, off}) => ({name, price, ...(off ? {off} : {}), ...(qty && (qty !== 1 || unit) ? {qty, unit} : {}), cat: categorize(name, {cats, rules, storeCat})})),
    exact: printed != null && items.length > 0 && sum() === printed
  };
}
