// Fişi telefonda okur: kâğıdı bulup kırpar, ışığı dengeler, Tesseract ile metne çevirir. Hiçbir şey dışarı gönderilmez.
import {parseReceipt} from './parser.js';
const base = new URL('vendor/', document.baseURI).href;
let workerP = null, idle, onProg = null;
const script = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = base + 'tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no({code: 'load'}); }; document.head.append(s);
});
export function getWorker() {
  return workerP ||= script().then(() => Tesseract.createWorker('tur', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base.slice(0, -1), workerBlobURL: false, cacheMethod: 'none',
    logger: m => m.status === 'recognizing text' && onProg?.(m.progress), errorHandler: () => {}
  })).catch(e => { workerP = null; throw e?.code ? e : {code: 'load'}; });
}
export async function stop() { const w = workerP; workerP = null; try { (await w)?.terminate(); } catch {} }

async function load(file) {
  try { return await createImageBitmap(file, {imageOrientation: 'from-image'}); } catch {}
  const img = new Image(), u = URL.createObjectURL(file);
  try { img.src = u; await img.decode(); return img; } catch { throw {code: 'image'}; } finally { URL.revokeObjectURL(u); }
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const gray = c => { const {data: d} = c.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, c.width, c.height), g = new Uint8ClampedArray(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return g; };

// En büyük açık renkli bölge fiş kabul edilir; her satır için sol ve sağ kenarı döner.
export function findPaper(src) {
  const w = 160, h = Math.max(20, Math.round(src.height / src.width * w)), c = canvas(w, h);
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  const g = gray(c), hist = new Array(256).fill(0);
  for (const v of g) hist[v]++;
  let all = 0, sb = 0, wb = 0, best = 0, th = 127;
  hist.forEach((n, v) => all += n * v);
  for (let v = 0; v < 256; v++) { wb += hist[v]; if (!wb || wb === g.length) continue; sb += v * hist[v]; const mb = sb / wb, mf = (all - sb) / (g.length - wb), q = wb * (g.length - wb) * (mb - mf) ** 2; if (q > best) best = q, th = v; }
  const seen = new Uint8Array(g.length); let top = [];
  for (let s = 0; s < g.length; s++) {
    if (seen[s] || g[s] <= th) continue;
    const comp = [s]; seen[s] = 1;
    for (let k = 0; k < comp.length; k++) { const p = comp[k], x = p % w; for (const n of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < g.length && !seen[n] && g[n] > th) seen[n] = 1, comp.push(n); }
    if (comp.length > top.length) top = comp;
  }
  const L = new Array(h).fill(w), R = new Array(h).fill(-1);
  for (const p of top) { const y = p / w | 0, x = p % w; L[y] = Math.min(L[y], x); R[y] = Math.max(R[y], x); }
  const ys = L.map((_, y) => y).filter(y => R[y] - L[y] > w * .1);
  if (top.length < g.length * .1 || !ys.length) return null;
  const y0 = ys[0], y1 = ys.at(-1) + 1, x0 = Math.min(...ys.map(y => L[y])), x1 = Math.max(...ys.map(y => R[y])) + 1;
  if ((x1 - x0) * (y1 - y0) > w * h * .93) return null;
  return {x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h, h0: h, rows: y => { const i = Math.min(h - 1, Math.max(0, y * h | 0)); return R[i] < 0 ? null : [(L[i] - 1) / w, (R[i] + 2) / w]; }};
}
// Satırları kâğıttaki yerlerine göre yukarıdan aşağıya dizer; aynı hizada ayrı okunmuş parçaları (ad ve fiyat sütunu) birleştirir.
export function rowsOf(data) {
  const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const ls = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.words.length && l.text.trim()).map(l => ({
    t: l.text.replace(/\s+$/, ''), x0: l.bbox.x0, x1: l.bbox.x1, h: mid(l.words.map(w => w.bbox.y1 - w.bbox.y0)), y: mid(l.words.map(w => (w.bbox.y0 + w.bbox.y1) / 2))
  })).sort((a, b) => a.y - b.y);
  if (!ls.length) return data.text;
  const rows = [];
  for (const l of ls) {
    const r = rows.at(-1);
    if (r && Math.abs(l.y - r[0].y) < Math.min(l.h, r[0].h) * .45 && r.every(o => l.x0 >= o.x1 || l.x1 <= o.x0)) r.push(l); else rows.push([l]);
  }
  return rows.map(r => r.sort((a, b) => a.x0 - b.x0).map(l => l.t).join('    ')).join('\n');
}
// İyi okunan kelimelerin kapladığı alan (0-1 arası). Zemin de açık renkliyse kâğıt bulunamaz, fişin yeri yazıdan anlaşılır.
export function textArea(data, W, H) {
  const ws = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).filter(w => w.confidence >= 70 && /[\p{L}\d]{3,}/u.test(w.text));
  if (ws.length < 8) return null;
  const drop = Math.floor(ws.length / 25), edge = (k, up) => ws.map(w => w.bbox[k]).sort((a, z) => up ? a - z : z - a)[drop];
  const tilt = Math.min(.12, Math.abs(Math.tan(data.rotateRadians || 0))), px = W * .015 + tilt * H / 2, py = H * .06 + tilt * W / 2;
  const x0 = Math.max(0, edge('x0', true) - px), x1 = Math.min(W, edge('x1') + px + W * .025), y0 = Math.max(0, edge('y0', true) - py), y1 = Math.min(H, edge('y1') + py);
  return {x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H};
}
export function prepare(src, {rot = 0, even = true, crop = null, stretch = 1} = {}) {
  if (rot) { const c = canvas(rot % 2 ? src.height : src.width, rot % 2 ? src.width : src.height), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 2); x.drawImage(src, -src.width / 2, -src.height / 2); src = c; }
  const box = crop ? null : findPaper(src), b = crop || box || {x: 0, y: 0, w: 1, h: 1};
  const sw = b.w * src.width, sh = b.h * src.height, k = Math.min((box ? 1300 : 1700) / sw / stretch, 7000 / sh, Math.sqrt(9e6 / (sw * sh * stretch)), 3);
  const c = canvas(sw * k * stretch, sh * k), x = c.getContext('2d', {willReadFrequently: true}), W = c.width, H = c.height;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, b.x * src.width, b.y * src.height, sw, sh, 0, 0, W, H);
  const g = gray(c), out = x.createImageData(W, H), o = new Uint32Array(out.data.buffer), S = new Float64Array((W + 1) * (H + 1)), r = Math.max(12, W / 40 | 0);
  for (let y = 0; y < H; y++) for (let i = 0, a = 0; i < W; i++) { a += g[y * W + i]; S[(y + 1) * (W + 1) + i + 1] = S[y * (W + 1) + i + 1] + a; }
  for (let y = 0; y < H; y++) {
    const e = box && box.rows(b.y + y / H * b.h), l = e ? (e[0] - b.x) / b.w * W : 0, rr = e ? (e[1] - b.x) / b.w * W : W;
    const t = Math.max(0, y - r), u = Math.min(H, y + r + 1);
    for (let i = 0; i < W; i++) {
      let v = 255;
      if (i >= l && i <= rr) {
        v = g[y * W + i];
        if (even) { const p = Math.max(0, i - r), q = Math.min(W, i + r + 1), m = (S[u * (W + 1) + q] - S[t * (W + 1) + q] - S[u * (W + 1) + p] + S[t * (W + 1) + p]) / ((u - t) * (q - p)); v = Math.max(0, Math.min(255, (v / (m || 1) - .5) / .42 * 255)); }
      }
      o[y * W + i] = 0xff000000 | (v & 255) * 0x10101;
    }
  }
  x.putImageData(out, 0, 0);
  c.area = b;
  return c;
}
const rank = r => !r.items.length ? 0 : r.exact ? 1e6 : 100 + r.items.length + (r.printed ? 50 * Math.max(0, 1 - Math.abs(r.items.reduce((s, i) => s + i.price, 0) - r.printed) / Math.abs(r.printed)) : 0) + (r.date ? 5 : 0);
// Ürün toplamı fişteki toplamı tutana kadar en çok üç farklı okuma denenir, en tutarlısı seçilir.
export async function read(file, {ctx, rot = 0, progress, signal}) {
  clearTimeout(idle);
  const live = () => { if (signal?.aborted) throw {code: 'cancelled'}; };
  const src = await load(file); live();
  const worker = await getWorker(); live();
  let best = null, n = 0, settled = false, focused = false;
  let passes = [['4', true, rot], ['6', true, rot], ['6', false, rot]];
  try {
    while (n < passes.length) {
      const [psm, even, turn, crop, stretch] = passes[n], img = prepare(src, {rot: turn % 4, even, crop, stretch});
      onProg = p => progress?.((n + p) / passes.length);
      await worker.setParameters({tessedit_pageseg_mode: psm, preserve_interword_spaces: '1', user_defined_dpi: '300'});
      const {data} = await worker.recognize(img, {rotateAuto: true}, {text: true, blocks: true}); live();
      const text = rowsOf(data), r = {...parseReceipt(text, ctx), text}; n++;
      if (!best || rank(r) > rank(best)) best = {...r, date: r.date || best?.date || null, store: r.store || best?.store || ''};
      else { best.date ||= r.date; best.store ||= r.store; }
      if (best.exact) break;
      // Fişin çevresinde okunmuş gürültü varsa yalnızca yazılı alan büyütülüp yeniden okunur. Dar yazı tipleri yana açılınca daha iyi okunur.
      if (!crop && !focused) {
        const t = textArea(data, img.width, img.height), a = img.area;
        if (t && r.items.length && t.w * t.h < .8) {
          focused = true;
          const area = {x: a.x + t.x * a.w, y: a.y + t.y * a.h, w: t.w * a.w, h: t.h * a.h};
          passes = [...passes.slice(0, n), ['4', true, turn, area, 1.3], ['6', true, turn, area, 1.3], ['4', true, turn, area, 1], ['6', true, turn], ['6', false, turn]];
          continue;
        }
      }
      // Ürün yok ama tarih veya "toplam" okunduysa yön doğrudur: aynı yönde öbür okuma biçimleri denenir. Yoksa fotoğraf yan duruyor olabilir.
      if (!best.items.length && !settled) {
        if (r.date || /TOPLAM|TAR[İI]H|\bKG\b/i.test(data.text)) { settled = true; passes = [...passes.slice(0, n), ['6', true, turn], ['6', false, turn]]; }
        else if (n === 1) passes = [passes[0], ['4', true, rot + 1], ['4', true, rot + 3], ['6', true, rot]];
      }
    }
  } finally { onProg = null; src.close?.(); idle = setTimeout(stop, 180000); }
  progress?.(1);
  return best;
}
