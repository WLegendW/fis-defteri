import {getWorker, read, stop} from './ocr.js';
import {DEFAULTS, CV, RV, upgradeRecord, upgradeSettings} from './kategori.js';
import {shift, periodOf, firstDay, lastDay, inPeriod} from './donem.js';
import {products} from './fiyat.js';
import {KINDS, kindKey, pctOf, billSeries, at, before, yearAgo} from './fatura.js';
import {allRecords, getSettings, save, newId, merge, readFile} from './store.js';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

let all = [], receipts = [], settings = {cv: CV, cats: DEFAULTS, rules: {}, budget: 0, day: 15, upd: 0, backup: 0};
let ready = false;
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const kept = k => { try { return localStorage.getItem(k); } catch { return null; } };
let tab = 'ozet', month, cat = '', draft = null, cdraft = null, ctl = null, lastFile = null, shotUrl = '', turn = 0;

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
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
const catName = id => id === 'fatura' ? 'Faturalar' : String(id).startsWith('x:') ? id.slice(2) : settings.cats.find(c => c.id === catOf(id))?.name || 'Diğer';
// Dosyayla gelen yabancı kategori kendi adıyla (cn) gösterilir.
const keyOf = i => {
  if (i.cat === 'fatura') return i.cat;
  if (settings.cats.some(c => c.id === i.cat)) return i.cat;
  if (!i.cn) return 'diger';
  return settings.cats.find(c => norm(c.name) === norm(i.cn))?.id || 'x:' + i.cn;
};
const inMonth = m => receipts.filter(r => inPeriod(r, m, settings.day));
// Faturalar takvim ayıyla, harcamalar dönemle gezilir.
const newest = () => tab === 'fatura' ? today().slice(0, 7) : periodOf(today(), settings.day);
const dShort = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString('tr-TR', {day: 'numeric', month: 'short'});
const range = m => dShort(firstDay(m, settings.day)) + ' – ' + dShort(lastDay(m, settings.day)) + ' ' + lastDay(m, settings.day).slice(0, 4);
const whole = () => settings.day === 1 || tab === 'fatura';
const sumOf = rs => rs.reduce((a, r) => a + total(r), 0);

const isReady = () => ready;
function render() {
  document.body.dataset.tab = tab;
  for (const b of document.querySelectorAll('[data-t]')) b.setAttribute('aria-current', b.dataset.t === tab ? 'page' : 'false');
  $('title').textContent = {ozet: 'Fiş defteri', fisler: 'Fişler', fiyat: 'Fiyatlar', fatura: 'Faturalar', ayar: 'Ayarlar'}[tab];
  const only = r => tab !== 'fatura' || r.bill, rs = inMonth(month).filter(only), sum = sumOf(rs), prev = sumOf(inMonth(shift(month, -1)).filter(only));
  const nb = rs.filter(r => r.bill).length, nr = rs.length - nb;
  $('hl').textContent = tab === 'fatura' ? 'Bu ay toplam fatura' : whole() ? 'Bu ay toplam harcama' : 'Bu dönem toplam harcama';
  $('mname').textContent = whole() ? mName(month) : range(month);
  $('next').disabled = month >= newest();
  for (const [id, t] of [['prev', 'Önceki '], ['next', 'Sonraki ']]) $(id).setAttribute('aria-label', t + (whole() ? 'ay' : 'dönem'));
  $('sum').textContent = ready ? tl(sum) : '–';
  const d = sum - prev;
  // Eksik fatura varken toplamı geçen ayla karşılaştırmak yanıltır.
  const miss = tab === 'fatura' ? series().filter(g => at(g, shift(month, -1)) && !at(g, month)).length : 0;
  $('cmp').textContent = !ready ? '' : [nr || !nb ? tab === 'fatura' ? '0 fatura' : nr + ' fiş' : '', nb ? nb + ' fatura' : ''].filter(Boolean).join(', ') + (miss ? ', ' + miss + ' fatura henüz girilmedi' : prev && sum ? (whole() ? ', geçen aydan ' : ', önceki dönemden ') + tl(Math.abs(d)) + (d >= 0 ? ' fazla' : ' az') : '');
  const b = tab === 'fatura' ? 0 : settings.budget;
  $('lim').innerHTML = b && ready ? `<div class="limit"><u style="width:${Math.max(0, Math.min(100, sum / b * 100))}%"></u></div><p>${sum > b ? 'Bütçe ' + tl(sum - b) + ' aşıldı' : tl(b) + ' bütçeden ' + tl(b - sum) + ' kaldı'}</p>` : '';
  const by = {};
  for (const r of rs) for (const i of r.items) by[keyOf(i)] = (by[keyOf(i)] || 0) + i.price;
  const top = Object.entries(by).sort((a, z) => z[1] - a[1]), max = Math.max(1, ...top.map(t => t[1]));
  if (cat && !(cat in by)) cat = '';
  $('cats').innerHTML = top.map(([id, k]) => `<button class="cat" data-c="${esc(id)}" aria-pressed="${id === cat}"><span>${esc(catName(id))}</span><span class="num">${tl(k)}<small>${sum > 0 ? '%' + Math.round(k / sum * 100) : ''}</small></span><i><u style="width:${Math.max(0, k / max * 100)}%"></u></i></button>`).join('')
    || '<p>Bu dönemde kayıtlı fiş yok. İlk fişi okuttuğunuzda kategoriler burada satır satır görünür.</p>';
  $('csv').hidden = !rs.length;
  list(); bars(); if (tab === 'fiyat') prices(); if (tab === 'fatura') bills();
}
const amount = n => n.toLocaleString('tr-TR', {maximumFractionDigits: 3});
const day = d => { const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)); return `<time>${x.getDate()}<br>${x.toLocaleDateString('tr-TR', {month: 'short'})}</time>`; };
function list() {
  let rs = inMonth(month).filter(r => !r.bill);
  const q = norm($('q').value), hit = s => norm(s).includes(q);
  rs = [...rs].sort((a, z) => z.date.localeCompare(a.date) || (z.at || 0) - (a.at || 0));
  $('ltitle').textContent = cat ? catName(cat) : rs.length + ' fiş';
  $('clear').hidden = !cat;
  let h;
  if (cat) h = rs.flatMap(r => r.items.filter(i => keyOf(i) === cat && (hit(i.name) || hit(r.store))).map(i => line(r, i.name, r.store + (i.unit && i.qty ? ', ' + amount(i.qty) + ' ' + i.unit + ' × ' + tl(Math.round(i.price / i.qty)) : '') + (i.off ? ', ' + tl(i.off) + ' indirimli' : ''), i.price)));
  else h = rs.filter(r => hit(r.store) || r.items.some(i => hit(i.name))).map(r => {
    const kinds = [...new Set(r.items.map(i => catName(keyOf(i))))];
    return line(r, r.store, r.items.length + ' ürün: ' + kinds.join(', '), total(r));
  });
  $('list').innerHTML = h.join('') || `<p class="empty">${!isReady() ? '' : q ? 'Aramanıza uyan kayıt bu dönemde yok.' : 'Fişin tamamı kadraja girecek şekilde, düz ve aydınlık bir yerde çekin. Ürünler okunduktan sonra kontrol edip kaydedersiniz.'}</p>`;
}
const line = (r, a, b, k) => `<button class="row" data-r="${esc(r.id)}">${day(r.date)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span><span class="num">${tl(k)}</span></button>`;
function bars() {
  const now = newest(), end = shift(month, 5) > now ? now : shift(month, 5);
  const ms = [5, 4, 3, 2, 1, 0].map(n => shift(end, -n)), v = ms.map(m => sumOf(inMonth(m))), max = Math.max(1, ...v);
  $('bars').innerHTML = ms.map((m, i) => `<button data-m="${m}" aria-current="${m === month}"><span class="num">${v[i] ? n0.format(v[i] / 100) : ''}</span><u style="height:${Math.max(0, v[i] / max * 110)}px"></u><span>${whole() ? mName(m, {month: 'short'}) : dShort(firstDay(m, settings.day))}</span></button>`).join('');
}
/* Fiyat geçmişi: iki defterdeki bütün alışlardan hesaplanır */
let prodFor = null, prods = [], shown = null;
const per = g => g.unit ? ' / ' + g.unit : '';
const dLong = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString('tr-TR', {day: 'numeric', month: 'short', year: 'numeric'});
const change = p => p == null ? '' : p ? `<em class="${p > 0 ? 'up">▲' : 'down">▼'} ${Math.abs(p) < 1 ? '%1’den az' : '%' + n0.format(Math.abs(p))}</em>` : '<em>Aynı</em>';
function prices() {
  if (prodFor !== receipts) { prods = products(receipts.filter(r => !r.bill)); prodFor = receipts; }
  const q = norm($('pq').value), hit = prods.map((g, n) => [g, n]).filter(([g]) => !q || g.buys.some(b => norm(b.name).includes(q)));
  $('plist').innerHTML = hit.slice(0, 200).map(([g, n]) => `<button class="row prod" data-n="${n}"><span><b>${esc(g.name)}</b><small>${g.pct == null ? 'Karşılaştırmak için bir alış daha gerekiyor' : dLong(g.first.date) + ': ' + tl(g.first.price) + per(g)}</small></span><span class="num">${tl(g.last.price)}${per(g)}${change(g.pct)}</span></button>`).join('')
    || `<p class="empty">${!ready ? '' : q ? 'Bu adla kayıtlı ürün yok.' : 'Fiş ekledikçe ürünler burada listelenir. Aynı ürünü ikinci kez aldığınızda fiyat değişimi görünür.'}</p>`;
}
function openProd(g) {
  shown = g;
  const {first, last} = g, old = g.buys.slice(0, -1);
  $('pt').textContent = g.name;
  $('pnow').textContent = tl(last.price) + per(g);
  $('pwhen').textContent = 'Son alış: ' + dLong(last.date) + ', ' + last.store + (last.tag ? ', indirimli (etiket ' + tl(last.tag) + ')' : '');
  $('psay').innerHTML = g.pct == null ? 'Henüz karşılaştıracak eski bir alış yok.' : `${dLong(first.date)} tarihinde ${tl(first.price)} idi. ${last.price === first.price ? 'Fiyat aynı.' : `Şimdi ${tl(Math.abs(last.price - first.price))} daha ${last.price > first.price ? 'pahalı' : 'ucuz'}.`} ${change(g.pct)}`;
  $('ptab').innerHTML = old.reverse().map(b => { const p = pctOf(last.price, b.price); return `<tr><td>${dLong(b.date)}<small>${esc(b.store)}${b.tag ? ', indirimli' : ''}</small></td><td class="num">${tl(b.price)}</td><td class="num">${change(p)}</td></tr>`; }).join('');
  heads('Önceki alışlar', 'Fiyat', 'O günden bugüne'); $('phint').hidden = true;
  $('ptable').hidden = !old.length;
  $('prod').showModal(); chart(); $('prod').scrollTop = 0;
}
function chart(at = -1) {
  const g = shown, s = $('pchart'); s.toggleAttribute('hidden', !g || g.pct == null);
  if (!g || g.pct == null) return $('ptip').textContent = '';
  const lab = b => g.bill ? mShort(b.date.slice(0, 7)) : dLong(b.date);
  const w = s.clientWidth, h = 170, t = b => Date.parse(b.date), a = t(g.first), z = t(g.last), v = g.buys.map(b => b.price), hi = Math.max(...v), lo = Math.min(...v), pad2 = (hi - lo || hi) * .25;
  const x = b => 10 + (t(b) - a) / (z - a) * (w - 20), y = p => 26 + (hi + pad2 - p) / (hi - lo + 2 * pad2) * (h - 56);
  s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pts = g.buys.map(b => [x(b), y(b.price)]), n = at < 0 ? pts.length - 1 : at;
  s.innerHTML = `<line class="ax" x1="0" x2="${w}" y1="${h - 26}" y2="${h - 26}"/><line class="ax" x1="${pts[n][0]}" x2="${pts[n][0]}" y1="16" y2="${h - 26}"/><polyline points="${pts.map(p => p.join()).join(' ')}"/>${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === n ? 6 : 4}"/>`).join('')}<text x="0" y="${h - 6}">${lab(g.first)}</text><text x="${w}" y="${h - 6}" text-anchor="end">${lab(g.last)}</text>`;
  $('ptip').textContent = g.bill ? `${lab(g.buys[n])}: ${tl(g.buys[n].price)}` : `${lab(g.buys[n])}: ${tl(g.buys[n].price)}${per(g)}, ${g.buys[n].store}`;
  s._x = pts.map(p => p[0]);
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

/* Faturalar: her tür kendi önceki faturasıyla karşılaştırılır */
const mName = (m, o = {month: 'long', year: 'numeric'}) => mDate(m).toLocaleDateString('tr-TR', o);
const mShort = m => mName(m, {month: 'short', year: 'numeric'});
const series = () => billSeries(receipts);
function bills() {
  const gs = series();
  $('blist').innerHTML = gs.map((g, n) => {
    const now = at(g, month), old = before(g, month);
    if (!now && !old) return '';
    return `<button class="row prod" data-n="${n}"><span><b>${esc(g.name)}</b><small>${old ? mShort(old.month) + ': ' + tl(old.price) : 'İlk fatura'}</small></span><span class="num">${now ? tl(now.price) + (old ? change(pctOf(now.price, old.price)) : '') : '<em class="soft">Girilmedi</em>'}</span></button>`;
  }).join('') || `<p class="empty">${ready ? 'Henüz fatura yok. Elektrik, su, doğal gaz gibi faturaları her ay buraya girin; ikinci aydan itibaren artış ve azalış görünür.' : ''}</p>`;
  const now = today().slice(0, 7), end = shift(month, 11) > now ? now : shift(month, 11), ms = [...Array(12)].map((_, i) => shift(end, i - 11));
  const v = ms.map(m => sumOf(inMonth(m).filter(r => r.bill))), max = Math.max(1, ...v);
  $('b12').hidden = !gs.length;
  $('bbars').innerHTML = ms.map((m, i) => `<button data-m="${m}" aria-current="${m === month}" aria-label="${mName(m)}: ${tl(v[i])}"><u style="height:${v[i] / max * 110}px"></u><span>${mName(m, {month: 'short'})}</span></button>`).join('');
}
function openBill(g) {
  const last = g.months.at(-1), old = before(g, last.month), yr = yearAgo(g, last.month);
  const say = (o, label) => `${label} (${mShort(o.month)}) ${tl(o.price)} idi. ${last.price === o.price ? 'Tutar aynı.' : `${tl(Math.abs(last.price - o.price))} ${last.price > o.price ? 'artmış' : 'azalmış'}.`} ${change(pctOf(last.price, o.price))}`;
  shown = {bill: g.name, unit: '', buys: g.months.map(x => ({date: x.month + '-01', price: x.price}))};
  shown.first = shown.buys[0]; shown.last = shown.buys.at(-1); shown.pct = old ? 0 : null;
  $('pt').textContent = g.name; $('pnow').textContent = tl(last.price); $('pwhen').textContent = mName(last.month);
  $('psay').innerHTML = !old ? 'Karşılaştırmak için bir ay daha girin.' : say(old, 'Önceki fatura') + (yr && yr !== old ? '<br>' + say(yr, 'Geçen yıl aynı ay') : '');
  $('ptab').innerHTML = [...g.months].reverse().map(x => { const o = before(g, x.month); return `<tr><td><button class="link" data-b="${esc(x.id)}">${mShort(x.month)}</button></td><td class="num">${tl(x.price)}</td><td class="num">${o ? change(pctOf(x.price, o.price)) : ''}</td></tr>`; }).join('');
  heads('Aylar', 'Tutar', 'Öncekine göre'); $('phint').hidden = false; $('ptable').hidden = false;
  if (!$('prod').open) $('prod').showModal();
  chart(); $('prod').scrollTop = 0;
}
const heads = (...h) => h.forEach((t, i) => $('ptable').tHead.rows[0].cells[i].textContent = t);
let bill = null;
function editBill(b) {
  bill = b;
  const names = [...KINDS]; for (const g of series()) if (!names.some(n => kindKey(n) === g.key)) names.push(g.name);
  const sel = names.find(n => kindKey(n) === kindKey(b.kind || '')) || KINDS[0], cur = today().slice(0, 7);
  $('fkind').innerHTML = names.map(n => `<option${n === sel ? ' selected' : ''}>${esc(n)}</option>`).join('') + '<option value="">Başka bir fatura…</option>';
  const ms = [...Array(36)].map((_, i) => shift(cur, -i)); if (!ms.includes(b.month)) ms.push(b.month);
  $('fmonth').innerHTML = ms.map(m => `<option value="${m}"${m === b.month ? ' selected' : ''}>${mName(m)}</option>`).join('');
  $('fother').value = ''; $('fow').hidden = true; $('fprice').value = b.price == null ? '' : show(b.price);
  $('ft').textContent = b.id ? 'Faturayı düzenle' : 'Fatura ekle'; $('fdel').hidden = !b.id; $('ferr').textContent = '';
  $('fat').showModal(); if (!b.id) $('fprice').focus();
}
$('fkind').onchange = () => { $('fow').hidden = !!$('fkind').value; if (!$('fkind').value) $('fother').focus(); };
$('fform').onsubmit = async e => {
  e.preventDefault();
  const fail = m => { $('ferr').textContent = m; }, kind = ($('fkind').value || $('fother').value).trim(), m = $('fmonth').value, price = parse($('fprice').value);
  if (!kind) return fail('Faturanın adını yazın. Örnek: Yazlık elektrik');
  if (!(price > 0)) return fail('Tutarı rakamla yazın. Örnek: 845,50');
  const key = kindKey(kind) + m, same = receipts.find(r => r.bill && r.id !== bill.id && kindKey(r.store) + r.date.slice(0, 7) === key);
  if (same && bill.ok !== key) { bill.ok = key; return fail(`${mName(m)} için ${same.store} faturası zaten girilmiş (${tl(total(same))}). Yerine bunu yazmak için tekrar Kaydet’e basın.`); }
  const now = Date.now(), old = receipts.find(r => r.id === bill.id);
  const rec = {id: bill.id || newId(), book: 'me', bill: true, store: kind.slice(0, 80), date: m + '-01', items: [{name: kind.slice(0, 80), price, cat: 'fatura'}], cv: RV, at: old?.at || now, upd: now};
  $('fsave').disabled = true;
  try { await commit(same ? [rec, tomb(same)] : [rec]); month = m; $('fat').close(); $('prod').close(); go('fatura'); hint(); toast('Fatura kaydedildi'); }
  catch (x) { fail(saveErr(x)); }
  $('fsave').disabled = false;
};
$('fdel').onclick = async () => {
  const old = receipts.find(r => r.id === bill.id);
  try { await commit([tomb(old)]); $('fat').close(); $('prod').close(); toast('Fatura silindi', () => commit([{...old, upd: Date.now()}]).catch(x => toast(saveErr(x)))); }
  catch { $('ferr').textContent = 'Silinemedi. Yeniden deneyin.'; }
};
$('fcancel').onclick = () => $('fat').close();
$('fadd').onclick = () => editBill({month});
$('blist').onclick = e => { const b = e.target.closest('.row'); if (!b) return; const g = series()[b.dataset.n]; at(g, month) ? openBill(g) : editBill({month, kind: g.name}); };
$('bbars').onclick = e => { const b = e.target.closest('button'); if (b) { month = b.dataset.m; render(); } };
$('ptab').onclick = e => { const b = e.target.closest('[data-b]'), r = b && receipts.find(x => x.id === b.dataset.b); if (r) editBill({id: r.id, kind: r.store, month: r.date.slice(0, 7), price: total(r)}); };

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
const offRow = i => i.off ? `<p class="off"><span>Etiket fiyatı <s>${tl((i.price || 0) + i.off)}</s><br><b>İndirim −${tl(i.off)}</b></span><button type="button" class="link" data-off>İndirimi kaldır</button></p>` : '';
const UNITS = [['', 'Adet'], ['kg', 'Kilo'], ['lt', 'Litre']];
const perText = i => i.qty && i.price ? {kg: 'Kilosu ', lt: 'Litresi '}[i.unit] || (i.qty !== 1 ? 'Tanesi ' : '') : '';
const perOn = i => !!(i.unit || i.qty && i.qty !== 1 || ['sebze', 'et', 'benzin'].includes(i.cat));
const perVal = i => perText(i) && perText(i) + tl(Math.round(i.price / i.qty));
const perRow = i => `<div class="per"${perOn(i) ? '' : ' hidden'}><select class="u" aria-label="Birim">${UNITS.map(([v, n]) => `<option value="${v}"${v === (i.unit || '') ? ' selected' : ''}>${n}</option>`).join('')}</select><b>${perVal(i)}</b></div>`;
function drawPer(el, i) { el.querySelector('.per').hidden = !perOn(i); el.querySelector('.per b').textContent = perVal(i); el.querySelector('.q').placeholder = i.unit ? 'kaç ' + i.unit + '?' : '1 adet'; }
const itemRow = (i, n) => `<div class="item" data-n="${n}"><input class="n" value="${esc(i.name)}" placeholder="Ürün" aria-label="Ürün adı" maxlength="120"><button type="button" aria-label="Satırı sil">×</button><select aria-label="Kategori">${opts(i.cat)}</select><input class="q" value="${esc(i.qraw ?? (i.qty ? String(i.qty).replace('.', ',') : ''))}" placeholder="${i.unit ? 'kaç ' + i.unit + '?' : '1 adet'}" inputmode="decimal" aria-label="${i.unit ? 'Miktar (' + i.unit + ')' : 'Adet'}"><input class="p" value="${i.raw != null ? esc(i.raw) : show(i.price)}" placeholder="0,00" inputmode="decimal" aria-label="Tutar">${perRow(i)}${offRow(i)}</div>`;
function drawItems() { $('items').innerHTML = draft.items.map(itemRow).join(''); sums(); }
function sums() {
  const s = draft.items.reduce((a, i) => a + (i.price || 0), 0), d = draft.printed == null ? 0 : draft.printed - s;
  $('rsum').textContent = tl(s);
  $('diff').hidden = !d;
  $('difft').textContent = d ? `Fişte yazan toplam ${tl(draft.printed)}. Arada ${tl(Math.abs(d))} fark var; tutarları kontrol edin.` : '';
}
function review(d) {
  draft = d;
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
const manual = () => review({manual: true, store: '', date: today(), items: [{name: '', price: null, cat: 'temel'}], printed: null});
$('items').addEventListener('input', e => {
  const i = draft.items[e.target.closest('.item').dataset.n];
  if (e.target.matches('.n')) i.name = e.target.value;
  else if (e.target.matches('.p')) { i.raw = e.target.value; const v = parse(i.raw); i.price = isNaN(v) ? null : v; const s = e.target.closest('.item').querySelector('.off s'); if (s) s.textContent = tl((i.price || 0) + i.off); sums(); }
  else if (e.target.matches('.q')) { i.qraw = e.target.value; const v = +i.qraw.trim().replace(',', '.'); i.qty = v > 0 && v < 1e5 ? v : null; }
  else if (e.target.matches('.u')) i.unit = e.target.value;
  else { i.cat = e.target.value; i.moved = true; }
  drawPer(e.target.closest('.item'), i);
});
$('items').addEventListener('click', e => { if (e.target.closest('[data-off]')) { const i = draft.items[e.target.closest('.item').dataset.n]; i.price = (i.price || 0) + i.off; i.off = 0; delete i.raw; drawItems(); return; } if (e.target.closest('button')) { draft.items.splice(e.target.closest('.item').dataset.n, 1); drawItems(); } });
$('add').onclick = () => { draft.items.push({name: '', price: null, cat: draft.items.at(-1)?.cat || 'temel'}); drawItems(); $('items').lastElementChild.querySelector('input').focus(); };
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
  if (used.some(i => i.qraw?.trim() && !i.qty)) return fail('Adet rakamla yazılmalı. Örnek: 2 veya 1,25');
  const bare = used.find(i => i.unit && !i.qty);
  if (bare) return fail(`${bare.name || 'Ürün'} için kaç ${bare.unit === 'kg' ? 'kilo' : 'litre'} olduğunu yazın ya da birimi Adet yapın.`);
  if (!d.date || d.date > today()) return fail('Geçerli bir tarih seçin.');
  const items = used.map(i => ({name: i.name.trim() || 'Ürün', price: i.price, ...(i.off ? {off: i.off} : {}), ...(i.qty ? {qty: i.qty} : {}), ...(i.unit && i.qty ? {unit: i.unit} : {}), ...(String(i.cat).startsWith('x:') ? {cat: 'x', cn: i.cat.slice(2)} : {cat: catOf(i.cat)})}));
  const now = Date.now();
  const rec = {id: d.id || newId(), book: 'me', store: d.store.trim() || 'Mağaza', date: d.date, items, cv: RV, at: d.at || now, upd: now};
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
    await commit([rec], next);
    month = periodOf(rec.date, settings.day); cat = ''; closeRev(); render(); hint(); toast('Fiş kaydedildi');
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
$('sday').innerHTML = [...Array(28)].map((_, i) => `<option value="${i + 1}">${i ? 'Ayın ' + (i + 1) + '. günü' : 'Ayın 1. günü (takvim ayı)'}</option>`).join('');
function drawCats() {
  $('crows').innerHTML = cdraft.map((c, n) => `<div class="crow" data-n="${n}"><input class="nm" value="${esc(c.name)}" aria-label="Kategori adı" placeholder="Kategori adı" maxlength="40">${c.id === 'diger' ? '<span></span>' : '<button type="button" aria-label="Kategoriyi sil">×</button>'}<input class="d" value="${esc(c.desc)}" aria-label="Açıklama" placeholder="Hangi ürünler girer?" maxlength="200"></div>`).join('');
}
$('setbtn').onclick = () => { cdraft = settings.cats.map(c => ({...c})); $('sbud').value = settings.budget ? show(settings.budget) : ''; $('sday').value = settings.day; $('serr').textContent = ''; drawCats(); $('set').showModal(); };
$('crows').addEventListener('input', e => { cdraft[e.target.closest('.crow').dataset.n][e.target.matches('.nm') ? 'name' : 'desc'] = e.target.value; });
$('crows').addEventListener('click', e => { if (e.target.closest('button')) { cdraft.splice(e.target.closest('.crow').dataset.n, 1); drawCats(); $('serr').textContent = 'Silinen kategorinin ürünleri, kaydettiğinizde Diğer altında görünür.'; } });
$('cadd').onclick = () => { cdraft.push({id: 'k' + Date.now().toString(36), name: '', desc: ''}); drawCats(); $('crows').lastElementChild.querySelector('input').focus(); };
$('scan2').onclick = () => $('set').close();
$('sform').onsubmit = async e => {
  e.preventDefault();
  const raw = $('sbud').value.trim(), b = raw ? parse(raw) : 0;
  if (isNaN(b) || b < 0) return $('serr').textContent = 'Bütçeyi rakamla yazın. Örnek: 15.000';
  const now = Date.now(), next = {...settings, budget: b, day: +$('sday').value, upd: now, cats: cdraft.filter(c => c.name.trim()).map(c => ({id: c.id, name: c.name.trim(), desc: c.desc.trim()}))};
  if (!next.cats.some(c => c.id === 'diger')) next.cats.push(DEFAULTS.at(-1));
  try { const moved = next.day !== settings.day; await commit([], next); if (moved) { month = newest(); render(); } $('set').close(); toast('Ayarlar kaydedildi'); }
  catch (x) { $('serr').textContent = saveErr(x); }
};

/* Yedek dosyası */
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
const pack = () => JSON.stringify({app: 'fis-defteri', v: 1, kind: 'tam', made: new Date().toISOString(), records: all, settings: {cv: settings.cv, cats: settings.cats, rules: settings.rules, budget: settings.budget, day: settings.day, upd: settings.upd}});
const openBak = () => { $('bmsg').textContent = settings.backup ? 'Son tam yedek: ' + new Date(settings.backup).toLocaleDateString('tr-TR', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Henüz tam yedek alınmadı.'; $('bok').hidden = true; if (!$('bak').open) $('bak').showModal(); };
$('bakbtn').onclick = openBak;
$('bclose').onclick = () => $('bak').close();
$('bfull').onclick = async () => { if (await out('fis-yedek-' + today() + '.txt', pack(), 'text/plain')) { await commit([], {...settings, backup: Date.now()}).catch(() => {}); openBak(); hint(); } };
$('bfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; $('bok').hidden = true;
  if (!f) return;
  const d = f.size < 5e7 ? readFile(await f.text().catch(() => '')) : null;
  if (!d) return $('bmsg').textContent = 'Bu dosya bir Fiş defteri yedeği değil ya da bozulmuş.';
  const m = merge(all, d.records), fresh = !settings.upd && d.settings;
  const newer = d.settings && d.settings.upd > settings.upd;
  if (!m.put.length && !newer) return $('bmsg').textContent = 'Dosyadaki her şey zaten bu telefonda var.';
  $('bmsg').textContent = `Dosyada ${m.added} yeni, ${m.changed} değişen, ${m.removed} silinen kayıt var.${newer ? ' Kategoriler ve bütçe de yedekten alınacak.' : ''}`;
  $('bok').hidden = false;
  $('bok').onclick = async () => {
    const next = {...settings, ...(newer || fresh ? d.settings : {})};
    try { await commit(m.put, next); $('bok').hidden = true; $('bak').close(); hint(); toast('Dosya yüklendi'); }
    catch (x) { $('bmsg').textContent = saveErr(x); }
  };
};

/* Olaylar */
$('prev').onclick = () => { month = shift(month, -1); render(); };
$('next').onclick = () => { month = shift(month, 1); render(); };
$('bars').onclick = e => { const b = e.target.closest('button'); if (b) { month = b.dataset.m; render(); } };
$('cats').onclick = e => { const b = e.target.closest('button'); if (b) { const f = b.dataset.c === 'fatura'; cat = f ? '' : b.dataset.c; go(f ? 'fatura' : 'fisler'); } };
const go = t => { tab = t; if (month > newest()) month = newest(); render(); scrollTo(0, 0); };
$('gear').onclick = () => { cat = ''; go('ayar'); };
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { cat = ''; go(b.dataset.t); } };
$('pq').oninput = prices;
$('plist').onclick = e => { const b = e.target.closest('.row'); if (b) openProd(prods[b.dataset.n]); };
$('pclose').onclick = () => $('prod').close();
$('pchart').onpointermove = $('pchart').onpointerdown = e => { const xs = $('pchart')._x, p = e.clientX - $('pchart').getBoundingClientRect().left; chart(xs.reduce((m, x, i) => Math.abs(x - p) < Math.abs(xs[m] - p) ? i : m, 0)); };
addEventListener('resize', () => { if ($('prod').open) chart(); });
$('clear').onclick = () => { cat = ''; render(); };
$('q').oninput = () => list();
$('list').onclick = e => { const b = e.target.closest('.row'), r = b && receipts.find(x => x.id === b.dataset.r); if (r) review({...r, items: r.items.map(i => ({...i, cat: keyOf(i)})), printed: null}); };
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
  const rows = inMonth(month).sort((a, z) => a.date.localeCompare(z.date)).flatMap(r => r.items.map(i => [r.date.split('-').reverse().join('.'), c(r.store), c(i.name), c(catName(keyOf(i))), (i.price / 100).toFixed(2).replace('.', ',')].join(';')));
  out('harcamalar-' + month + '.csv', '\ufeffTarih;Mağaza;Ürün;Kategori;Tutar\r\n' + rows.join('\r\n'), 'text/csv');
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
  month = newest();
  render();
  try {
    const [r, s] = await Promise.all([allRecords(), getSettings()]);
    all = r.map(upgradeRecord); receipts = all.filter(x => !x.del);
    if (s) settings = {...settings, ...upgradeSettings(s)};
    // Eski kategorilerden geçiş tek işlemde yazılır; yarım kalırsa sonraki açılışta yeniden yapılır.
    const old = all.filter((x, n) => x !== r[n]);
    if (old.length || s && s.cv !== CV) await save(old, settings);
    month = newest(); ready = true; render(); hint();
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
