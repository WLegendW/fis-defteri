import {getWorker, read, stop} from './ocr.js';
import {allRecords, getSettings, save, newId, merge, readFile} from './store.js';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const DEFAULTS = [
  ['market','Market','et, tavuk, balık, sebze, meyve, peynir, bakliyat, konserve ve diğer mutfak alışverişi'],
  ['temel','Temel ihtiyaç','ekmek, süt, yumurta, su, un, şeker, yağ; temizlik, hijyen, kâğıt ve bebek ürünleri'],
  ['abur','Abur cubur','cips, kraker, kuruyemiş, bisküvi, sakız'],
  ['tatli','Tatlı','çikolata, dondurma, pasta, baklava, şekerleme'],
  ['icecek','İçecek','çay, kahve, gazlı içecek, meyve suyu, alkollü içecek'],
  ['sigara','Sigara','sigara, tütün, çakmak'],
  ['benzin','Benzin','benzin, motorin, LPG, araç şarjı'],
  ['yemek','Dışarıda yemek','lokanta, kafe, paket servis'],
  ['saglik','Sağlık ve bakım','eczane, ilaç, kozmetik'],
  ['giyim','Giyim','kıyafet, ayakkabı, çanta'],
  ['diger','Diğer','başka hiçbir kategoriye uymayanlar, poşet']
].map(([id, name, desc]) => ({id, name, desc}));

let all = [], receipts = [], settings = {cats: DEFAULTS, rules: {}, budget: 0, usBudget: {v: 0, upd: 0}, me: '', dev: '', upd: 0, backup: 0};
let view = 'me', lastBook = 'me', ready = false;
try { view = localStorage.getItem('fis-view') || 'me'; lastBook = localStorage.getItem('fis-book') || 'me'; } catch {}
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const kept = k => { try { return localStorage.getItem(k); } catch { return null; } };
let month, cat = '', draft = null, cdraft = null, ctl = null, lastFile = null, shotUrl = '', turn = 0;

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const shift = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const mDate = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1);
const nf = new Intl.NumberFormat('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const n0 = new Intl.NumberFormat('tr-TR', {maximumFractionDigits: 0});
const tl = k => nf.format(k / 100) + ' TL';
// Tutarlar kuruş (tam sayı) olarak tutulur. "1.234,56", "12.50" ve "12,5" kabul edilir.
const parse = s => {
  s = String(s).replace(/[^\d.,-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return s === '' || isNaN(s) ? NaN : Math.round(+s * 100);
};
const norm = s => String(s).toLocaleUpperCase('tr').replace(/\s+/g, ' ').trim();
const total = r => r.items.reduce((a, i) => a + i.price, 0);
const catOf = id => settings.cats.some(c => c.id === id) ? id : 'diger';
const catName = id => String(id).startsWith('x:') ? id.slice(2) : settings.cats.find(c => c.id === catOf(id))?.name || 'Diğer';
// Ortak defterde başkasının özel kategorisi, dosyayla gelen adıyla (cn) gösterilir.
const keyOf = i => {
  if (settings.cats.some(c => c.id === i.cat)) return i.cat;
  if (!i.cn) return 'diger';
  return settings.cats.find(c => norm(c.name) === norm(i.cn))?.id || 'x:' + i.cn;
};
const inMonth = m => receipts.filter(r => r.date.startsWith(m) && (view === 'all' || r.book === view));
const sumOf = rs => rs.reduce((a, r) => a + total(r), 0);

const isReady = () => ready;
function render() {
  const rs = inMonth(month), sum = sumOf(rs), prev = sumOf(inMonth(shift(month, -1)));
  $('mname').textContent = mDate(month).toLocaleDateString('tr-TR', {month: 'long', year: 'numeric'});
  $('next').disabled = month >= today().slice(0, 7);
  for (const b of $('view').children) b.setAttribute('aria-pressed', b.dataset.v === view);
  $('sum').textContent = ready ? tl(sum) : '–';
  const d = sum - prev;
  $('cmp').textContent = !ready ? '' : (rs.length + ' fiş') + (prev && sum ? ', geçen aydan ' + tl(Math.abs(d)) + (d >= 0 ? ' fazla' : ' az') : '');
  const b = view === 'me' ? settings.budget : view === 'us' ? settings.usBudget.v : 0;
  $('lim').innerHTML = b && ready ? `<div class="limit"><u style="width:${Math.max(0, Math.min(100, sum / b * 100))}%"></u></div><p>${sum > b ? 'Bütçe ' + tl(sum - b) + ' aşıldı' : tl(b) + ' bütçeden ' + tl(b - sum) + ' kaldı'}</p>` : '';
  const by = {};
  for (const r of rs) for (const i of r.items) by[keyOf(i)] = (by[keyOf(i)] || 0) + i.price;
  const top = Object.entries(by).sort((a, z) => z[1] - a[1]), max = Math.max(1, ...top.map(t => t[1]));
  if (cat && !(cat in by)) cat = '';
  $('cats').innerHTML = top.map(([id, k]) => `<button class="cat" data-c="${esc(id)}" aria-pressed="${id === cat}"><span>${esc(catName(id))}</span><span>${tl(k)}</span><i><u style="width:${Math.max(0, k / max * 100)}%"></u></i></button>`).join('')
    || '<p>Bu ay kayıtlı fiş yok. İlk fişi okuttuğunuzda kategoriler burada satır satır görünür.</p>';
  $('csv').hidden = !rs.length;
  list(rs); bars();
}
const day = d => { const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)); return `<time>${x.getDate()}<br>${x.toLocaleDateString('tr-TR', {month: 'short'})}</time>`; };
function list(rs = inMonth(month)) {
  const q = norm($('q').value), hit = s => norm(s).includes(q);
  rs = [...rs].sort((a, z) => z.date.localeCompare(a.date) || (z.at || 0) - (a.at || 0));
  $('ltitle').textContent = cat ? catName(cat) : 'Fişler';
  $('clear').hidden = !cat;
  let h;
  if (cat) h = rs.flatMap(r => r.items.filter(i => keyOf(i) === cat && (hit(i.name) || hit(r.store))).map(i => line(r, i.name, r.store + who(r), i.price)));
  else h = rs.filter(r => hit(r.store) || r.items.some(i => hit(i.name))).map(r => {
    const kinds = [...new Set(r.items.map(i => catName(keyOf(i))))];
    return line(r, r.store, r.items.length + ' ürün: ' + kinds.join(', ') + who(r), total(r));
  });
  $('list').innerHTML = h.join('') || `<p class="empty">${!isReady() ? '' : q ? 'Aramanıza uyan kayıt bu ayda yok.' : 'Fişin tamamı kadraja girecek şekilde, düz ve aydınlık bir yerde çekin. Ürünler okunduktan sonra kontrol edip kaydedersiniz.'}</p>`;
}
const who = r => r.book !== 'us' ? '' : (view === 'all' ? ' · Ortak' : '') + (r.dev === settings.dev ? ' · Siz' : r.by ? ' · ' + r.by : '');
const line = (r, a, b, k) => `<button class="row" data-r="${esc(r.book + r.id)}">${day(r.date)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span><span class="num">${tl(k)}</span></button>`;
function bars() {
  const now = today().slice(0, 7), end = shift(month, 5) > now ? now : shift(month, 5);
  const ms = [5, 4, 3, 2, 1, 0].map(n => shift(end, -n)), v = ms.map(m => sumOf(inMonth(m))), max = Math.max(1, ...v);
  $('bars').innerHTML = ms.map((m, i) => `<button data-m="${m}" aria-current="${m === month}"><span class="num">${v[i] ? n0.format(v[i] / 100) : ''}</span><u style="height:${Math.max(0, v[i] / max * 125)}px"></u><span>${mDate(m).toLocaleDateString('tr-TR', {month: 'short'})}</span></button>`).join('');
}
let tt;
function toast(msg, undo) {
  const [s, b] = $('toast').children;
  s.textContent = msg; b.hidden = !undo; b.onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 7000);
}
const saveErr = e => e?.name === 'QuotaExceededError' ? 'Telefonda yer kalmadı. Biraz yer açıp yeniden deneyin.' : 'Kaydedilemedi. Uygulamayı kapatıp yeniden açın.';
// Önce diske yazılır, başarılı olursa ekrandaki liste güncellenir.
async function commit(recs, next) {
  await save(recs, next);
  const m = new Map(all.map(r => [r.id, r]));
  for (const r of recs) m.set(r.id, r);
  all = [...m.values()]; receipts = all.filter(r => !r.del);
  if (next) settings = next;
  render();
}
const tomb = r => ({id: r.id, book: r.book, upd: Date.now(), del: true});

/* Fiş okuma */
const ERR = {
  image: 'Bu dosya açılamadı. JPEG veya PNG bir fotoğraf seçin.',
  load: 'Okuma dosyaları yüklenemedi. İlk kullanımda internet gerekir; bağlanıp tekrar deneyin.',
  none: 'Fotoğrafta ürün satırı bulunamadı. Fişi düz bir yere koyup yukarıdan, gölgesiz ve yakından çekin. Fotoğraf yan duruyorsa çevirin.'
};
async function scan(file, rot = 0) {
  if (!file) return;
  lastFile = file; turn = rot;
  if (shotUrl) URL.revokeObjectURL(shotUrl);
  $('shot').src = shotUrl = URL.createObjectURL(file);
  $('shot').style.transform = rot ? `rotate(${rot * 90}deg) scale(.75)` : '';
  $('st').textContent = 'Fiş okunuyor';
  $('smsg').textContent = 'Fiş bu telefonda okunuyor, fotoğraf dışarı gönderilmiyor.';
  const bar = $('prog').firstElementChild; bar.style.width = '4%';
  $('prog').hidden = false; $('sretry').hidden = $('sman').hidden = $('sturn').hidden = true;
  if (!$('scan').open) $('scan').showModal();
  const my = ctl = new AbortController();
  try {
    const r = await read(file, {rot, signal: my.signal, ctx: {cats: settings.cats, rules: settings.rules, today: today()}, progress: p => { if (!my.signal.aborted) bar.style.width = Math.max(4, p * 100) + '%'; }});
    if (my.signal.aborted) return;
    if (!r.items.length) throw {code: 'none'};
    $('scan').close();
    review({store: r.store.slice(0, 80), date: r.date || today(), items: r.items, printed: r.printed, noDate: !r.date, scanned: true, exact: r.exact});
  } catch (e) {
    if (my.signal.aborted) return;
    $('st').textContent = 'Fiş okunamadı';
    $('smsg').textContent = ERR[e?.code] || 'Okuma sırasında bir sorun oluştu. Tekrar deneyin.';
    $('prog').hidden = true; $('sretry').hidden = $('sman').hidden = $('sturn').hidden = false;
  }
}

/* Kontrol ve düzenleme */
const opts = v => settings.cats.map(c => `<option value="${esc(c.id)}"${c.id === (String(v).startsWith('x:') ? v : catOf(v)) ? ' selected' : ''}>${esc(c.name)}</option>`).join('') + (String(v).startsWith('x:') ? `<option value="${esc(v)}" selected>${esc(v.slice(2))}</option>` : '');
const show = k => k == null ? '' : nf.format(k / 100);
const itemRow = (i, n) => `<div class="item" data-n="${n}"><input class="n" value="${esc(i.name)}" placeholder="Ürün" aria-label="Ürün adı" maxlength="120"><input class="p" value="${i.raw != null ? esc(i.raw) : show(i.price)}" placeholder="0,00" inputmode="decimal" aria-label="Tutar"><button type="button" aria-label="Satırı sil">×</button><select aria-label="Kategori">${opts(i.cat)}</select></div>`;
function drawItems() { $('items').innerHTML = draft.items.map(itemRow).join(''); sums(); }
function sums() {
  const s = draft.items.reduce((a, i) => a + (i.price || 0), 0), d = draft.printed == null ? 0 : draft.printed - s;
  $('rsum').textContent = tl(s);
  $('diff').hidden = !d;
  $('difft').textContent = d ? `Fişte yazan toplam ${tl(draft.printed)}. Arada ${tl(Math.abs(d))} fark var; tutarları kontrol edin.` : '';
}
function drawBook() {
  for (const b of $('book').children) { b.setAttribute('aria-pressed', b.dataset.v === draft.book); }
  $('bhint').textContent = draft.book === 'us' ? 'Ortak defteri gönderdiğiniz kişiler bu fişi görür.' : 'Bu fiş ortak deftere girmez.';
}
$('book').onclick = e => { const b = e.target.closest('button'); if (b) { draft.book = b.dataset.v; drawBook(); } };
function review(d) {
  draft = d;
  d.book ||= view === 'all' ? lastBook : view;
  drawBook();
  $('rt').textContent = d.id ? 'Fişi düzenle' : d.manual ? 'Harcama ekle' : 'Fişi kontrol edin';
  $('rstore').value = d.store; $('rdate').value = d.date; $('rdate').max = today();
  $('rdel').hidden = !d.id; $('rerr').textContent = '';
  const miss = d.items.some(i => i.price == null) && !d.manual;
  const h = [d.scanned && !d.exact && d.printed == null && 'Fişteki toplam okunamadı, tutarları fişle karşılaştırın.', d.noDate && 'Tarih okunamadı, bugünün tarihi yazıldı.', miss && 'Bazı tutarlar okunamadı, boş olanları doldurun.'].filter(Boolean).join(' ');
  $('rhint').textContent = h; $('rhint').hidden = !h;
  $('rshot').hidden = !d.scanned; $('rshot').open = false; if (d.scanned) { $('rimg').src = shotUrl; $('rimg').style.transform = $('shot').style.transform; }
  drawItems();
  if (!$('rev').open) $('rev').showModal();
  $('rev').scrollTop = 0;
}
const manual = () => review({manual: true, store: '', date: today(), items: [{name: '', price: null, cat: 'market'}], printed: null});
$('items').addEventListener('input', e => {
  const i = draft.items[e.target.closest('.item').dataset.n];
  if (e.target.matches('.n')) i.name = e.target.value;
  else if (e.target.matches('.p')) { i.raw = e.target.value; const v = parse(i.raw); i.price = isNaN(v) ? null : v; sums(); }
  else { i.cat = e.target.value; i.moved = true; }
});
$('items').addEventListener('click', e => { if (e.target.closest('button')) { draft.items.splice(e.target.closest('.item').dataset.n, 1); drawItems(); } });
$('add').onclick = () => { draft.items.push({name: '', price: null, cat: draft.items.at(-1)?.cat || 'market'}); drawItems(); $('items').lastElementChild.querySelector('input').focus(); };
$('fix').onclick = () => { const s = draft.items.reduce((a, i) => a + (i.price || 0), 0); draft.items.push({name: 'Fiş farkı', price: draft.printed - s, cat: 'diger'}); drawItems(); };
$('rstore').oninput = e => draft.store = e.target.value;
$('rdate').oninput = e => draft.date = e.target.value;
const closeRev = () => { draft = null; $('rev').close(); };
$('rcancel').onclick = closeRev;
$('rev').addEventListener('cancel', () => draft = null);
$('rform').onsubmit = async e => {
  e.preventDefault();
  const d = draft, fail = m => { $('rerr').textContent = m; };
  const used = d.items.filter(i => i.name.trim() || i.price != null);
  if (!used.length) return fail('En az bir ürün ekleyin.');
  if (used.some(i => i.price == null)) return fail('Tutarı boş veya hatalı ürün var. Örnek: 45,50');
  if (!d.date || d.date > today()) return fail('Geçerli bir tarih seçin.');
  const items = used.map(i => ({name: i.name.trim() || 'Ürün', price: i.price, ...(String(i.cat).startsWith('x:') ? {cat: 'x', cn: i.cat.slice(2)} : {cat: catOf(i.cat)})}));
  const moving = d.id && d.from !== d.book, now = Date.now();
  const rec = {id: d.id && !moving ? d.id : newId(), book: d.book, store: d.store.trim() || 'Mağaza', date: d.date, items, at: d.at || now, upd: now};
  if (d.book === 'us') { rec.by = d.by ?? settings.me; rec.dev = d.dev ?? settings.dev; for (const i of rec.items) i.cn ||= catName(i.cat); }
  if (!d.id && !d.dupOk && receipts.some(r => r.date === rec.date && total(r) === total(rec) && norm(r.store) === norm(rec.store))) {
    d.dupOk = true; return fail('Aynı mağaza, tarih ve tutarda bir fiş zaten kayıtlı. Yine de eklemek için tekrar Kaydet’e basın.');
  }
  // Elle düzeltilen kategori sonraki fişlerde hatırlanır.
  const learned = used.filter(i => i.moved && i.name.trim() && !String(i.cat).startsWith('x:'));
  let next;
  if (learned.length) {
    const rules = {...settings.rules};
    for (const i of learned) { delete rules[norm(i.name)]; rules[norm(i.name)] = catOf(i.cat); }
    next = {...settings, rules: Object.fromEntries(Object.entries(rules).slice(-1500)), upd: now};
  }
  $('rsave').disabled = true; fail('');
  try {
    await commit(moving ? [rec, tomb({id: d.id, book: d.from})] : [rec], next);
    if (!d.id) keep('fis-book', lastBook = d.book);
    if (view !== 'all') keep('fis-view', view = d.book);
    month = rec.date.slice(0, 7); cat = ''; closeRev(); render(); hint(); toast(d.book === 'us' ? 'Ortak deftere kaydedildi' : 'Kişisel deftere kaydedildi');
  } catch (x) { fail(saveErr(x)); }
  $('rsave').disabled = false;
};
$('rdel').onclick = async () => {
  const old = receipts.find(r => r.id === draft.id);
  try {
    await commit([tomb(old)]); closeRev();
    toast('Fiş silindi', () => commit([{...old, upd: Date.now()}]).catch(x => toast(saveErr(x))));
  } catch (x) { $('rerr').textContent = 'Silinemedi. Yeniden deneyin.'; }
};

/* Ayarlar */
function drawCats() {
  $('crows').innerHTML = cdraft.map((c, n) => `<div class="crow" data-n="${n}"><input class="nm" value="${esc(c.name)}" aria-label="Kategori adı" placeholder="Kategori adı" maxlength="40">${c.id === 'diger' ? '<span></span>' : '<button type="button" aria-label="Kategoriyi sil">×</button>'}<input class="d" value="${esc(c.desc)}" aria-label="Açıklama" placeholder="Hangi ürünler girer?" maxlength="200"></div>`).join('');
}
$('setbtn').onclick = () => { cdraft = settings.cats.map(c => ({...c})); $('sme').value = settings.me; $('sbud').value = settings.budget ? show(settings.budget) : ''; $('ubud').value = settings.usBudget.v ? show(settings.usBudget.v) : ''; $('serr').textContent = ''; drawCats(); $('set').showModal(); };
$('crows').addEventListener('input', e => { cdraft[e.target.closest('.crow').dataset.n][e.target.matches('.nm') ? 'name' : 'desc'] = e.target.value; });
$('crows').addEventListener('click', e => { if (e.target.closest('button')) { cdraft.splice(e.target.closest('.crow').dataset.n, 1); drawCats(); $('serr').textContent = 'Silinen kategorinin ürünleri, kaydettiğinizde Diğer altında görünür.'; } });
$('cadd').onclick = () => { cdraft.push({id: 'k' + Date.now().toString(36), name: '', desc: ''}); drawCats(); $('crows').lastElementChild.querySelector('input').focus(); };
$('scan2').onclick = () => $('set').close();
$('sform').onsubmit = async e => {
  e.preventDefault();
  const raw = $('sbud').value.trim(), b = raw ? parse(raw) : 0, ur = $('ubud').value.trim(), ub = ur ? parse(ur) : 0;
  if (isNaN(b) || b < 0 || isNaN(ub) || ub < 0) return $('serr').textContent = 'Bütçeyi rakamla yazın. Örnek: 15.000';
  const now = Date.now(), next = {...settings, me: $('sme').value.trim(), budget: b, upd: now, cats: cdraft.filter(c => c.name.trim()).map(c => ({id: c.id, name: c.name.trim(), desc: c.desc.trim()}))};
  if (!next.cats.some(c => c.id === 'diger')) next.cats.push(DEFAULTS.at(-1));
  if (ub !== settings.usBudget.v) next.usBudget = {v: ub, upd: now};
  try { await commit([], next); $('set').close(); toast('Ayarlar kaydedildi'); }
  catch (x) { $('serr').textContent = saveErr(x); }
};

/* Yedek ve ortak defter dosyası */
// Telefonda paylaşım menüsü (WhatsApp, Drive, Dosyalar), bilgisayarda indirme. JSON paylaşımı her telefonda desteklenmediği için uzantı .txt.
async function out(name, text, type) {
  const f = new File([text], name, {type});
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [f]})) {
    try { await navigator.share({files: [f]}); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
const pack = kind => JSON.stringify({app: 'fis-defteri', v: 1, kind, made: new Date().toISOString(), records: kind === 'tam' ? all : all.filter(r => r.book === 'us'), usBudget: settings.usBudget, ...(kind === 'tam' ? {settings: {cats: settings.cats, rules: settings.rules, budget: settings.budget, me: settings.me, upd: settings.upd}} : {})});
const openBak = () => { $('bmsg').textContent = settings.backup ? 'Son tam yedek: ' + new Date(settings.backup).toLocaleDateString('tr-TR', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Henüz tam yedek alınmadı.'; $('bok').hidden = true; if (!$('bak').open) $('bak').showModal(); };
$('bakbtn').onclick = openBak;
$('bclose').onclick = () => $('bak').close();
$('bfull').onclick = async () => { if (await out('fis-yedek-' + today() + '.txt', pack('tam'), 'text/plain')) { await commit([], {...settings, backup: Date.now()}).catch(() => {}); openBak(); hint(); } };
$('bshare').onclick = async () => {
  if (!all.some(r => r.book === 'us')) return $('bmsg').textContent = 'Ortak defterde henüz fiş yok.';
  if (await out('ortak-defter-' + today() + '.txt', pack('ortak'), 'text/plain')) $('bmsg').textContent = 'Ortak defter dosyası hazırlandı. Diğer telefonda "Dosyadan yükle" ile açılmalı.';
};
$('bfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; $('bok').hidden = true;
  if (!f) return;
  const d = f.size < 5e7 ? readFile(await f.text().catch(() => '')) : null;
  if (!d) return $('bmsg').textContent = 'Bu dosya bir Fiş defteri yedeği değil ya da bozulmuş.';
  const m = merge(all, d.records), fresh = !settings.upd && d.settings, ub = d.usBudget && d.usBudget.upd > settings.usBudget.upd;
  const newer = d.settings && d.settings.upd > settings.upd;
  if (!m.put.length && !ub && !newer) return $('bmsg').textContent = 'Dosyadaki her şey zaten bu telefonda var.';
  $('bmsg').textContent = `${d.kind === 'tam' ? 'Tam yedek (kişisel fişler de içinde)' : 'Ortak defter'}: ${m.added} yeni, ${m.changed} değişen, ${m.removed} silinen fiş.${newer ? ' Kategoriler ve bütçe de yedekten alınacak.' : ''}`;
  $('bok').hidden = false;
  $('bok').onclick = async () => {
    const next = {...settings, ...(newer || fresh ? d.settings : {}), usBudget: ub ? d.usBudget : settings.usBudget};
    try { await commit(m.put, next); $('bok').hidden = true; $('bak').close(); if (d.kind === 'ortak') { keep('fis-view', view = 'us'); render(); } hint(); toast('Dosya yüklendi'); }
    catch (x) { $('bmsg').textContent = saveErr(x); }
  };
};

/* Olaylar */
$('prev').onclick = () => { month = shift(month, -1); render(); };
$('next').onclick = () => { month = shift(month, 1); render(); };
$('bars').onclick = e => { const b = e.target.closest('button'); if (b) { month = b.dataset.m; render(); } };
$('view').onclick = e => { const b = e.target.closest('button'); if (b) { keep('fis-view', view = b.dataset.v); cat = ''; render(); } };
$('cats').onclick = e => { const b = e.target.closest('button'); if (b) { cat = cat === b.dataset.c ? '' : b.dataset.c; render(); } };
$('clear').onclick = () => { cat = ''; render(); };
$('q').oninput = () => list();
$('list').onclick = e => { const b = e.target.closest('.row'), r = b && receipts.find(x => x.book + x.id === b.dataset.r); if (r) review({...r, from: r.book, items: r.items.map(i => ({...i, cat: keyOf(i)})), printed: null}); };
for (const id of ['cam', 'gal']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; scan(f); };
$('man').onclick = manual;
$('sman').onclick = () => { $('scan').close(); manual(); };
$('sretry').onclick = () => scan(lastFile, turn);
$('sturn').onclick = () => scan(lastFile, (turn + 1) % 4);
const cancelScan = () => { ctl?.abort(); stop(); };
$('scancel').onclick = () => { cancelScan(); $('scan').close(); };
$('scan').addEventListener('cancel', cancelScan);
$('csv').onclick = () => {
  const c = s => '"' + String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
  const rows = inMonth(month).sort((a, z) => a.date.localeCompare(z.date)).flatMap(r => r.items.map(i => [r.date.split('-').reverse().join('.'), c(r.store), c(i.name), c(catName(keyOf(i))), r.book === 'us' ? 'Ortak' : 'Kişisel', (i.price / 100).toFixed(2).replace('.', ',')].join(';')));
  out('harcamalar-' + month + '.csv', '\ufeffTarih;Mağaza;Ürün;Kategori;Defter;Tutar\r\n' + rows.join('\r\n'), 'text/csv');
};

/* Açılış, kurulum ve hatırlatmalar */
const standalone = matchMedia('(display-mode:standalone)').matches || navigator.standalone;
const ios = /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; hint(); });
function note(msg, label, fn, close) {
  $('note').hidden = !msg; $('ntext').textContent = msg || '';
  $('nbtn').hidden = !label; $('nbtn').textContent = label || ''; $('nbtn').onclick = fn;
  $('nx').hidden = !close; $('nx').onclick = close;
}
function hint() {
  const live = receipts.length, since = Math.max(settings.backup, +kept('fis-later') || 0);
  if (!standalone && !kept('fis-inst') && (ios || ask)) {
    const x = () => { keep('fis-inst', 1); hint(); };
    return ios ? note('Fiş eklemeden önce uygulamayı ana ekrana ekleyin: Safari’de Paylaş düğmesine, sonra Ana Ekrana Ekle’ye dokunun ve oradan açın. Tarayıcıdaki kayıtlar oraya taşınmaz.', '', null, x)
      : note('Uygulamayı ana ekrana ekleyin; internetsiz de açılır.', 'Ekle', async () => { const a = ask; ask = null; a.prompt(); await a.userChoice; hint(); }, x);
  }
  if (live >= 5 && Date.now() - since > 30 * 864e5) return note(settings.backup ? 'Son yedeğin üzerinden bir ay geçti.' : 'Kayıtlar yalnızca bu telefonda. Kaybolmaması için yedek alın.', 'Yedek al', openBak, () => { keep('fis-later', Date.now()); hint(); });
  note('');
}
async function start() {
  month = today().slice(0, 7);
  render();
  try {
    const [r, s] = await Promise.all([allRecords(), getSettings()]);
    all = r; receipts = all.filter(x => !x.del);
    if (s) settings = {...settings, ...s};
    if (!settings.dev) await save([], settings = {...settings, dev: newId()});
    ready = true; render(); hint();
  } catch { return note('Bu tarayıcı kayıt tutmaya izin vermiyor. Gizli sekmeyi kapatıp normal pencerede açın.'); }
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      // İlk açılışta denetim biraz geç başlar; beklenmezse okuma dosyaları önbelleğe girmez.
      if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, {once: true}); setTimeout(r, 10000); });
      // Okuma dosyaları ilk açılışta indirilir ki sonra internetsiz de fiş okunabilsin.
      if (!kept('fis-ocr') && navigator.serviceWorker.controller) { await getWorker(); keep('fis-ocr', 1); toast('Uygulama internetsiz kullanıma hazır'); }
    } catch {}
  }
}
start();
