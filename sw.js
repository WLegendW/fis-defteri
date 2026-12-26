// Uygulama dosyaları: önce ağ (güncelleme hemen gelsin), ağ yoksa önbellek. Büyük dosyalar: önce önbellek.
// vendor/ veya fonts/ içindeki bir dosya değişirse sürümü artırın.
const C = 'fis-v1';
const SHELL = ['./', 'index.html', 'app.js', 'ocr.js', 'parser.js', 'store.js', 'manifest.webmanifest', 'icon-192.png',
  ...['archivo-latin-standard', 'archivo-latin-ext-standard', 'red-hat-mono-latin-400', 'red-hat-mono-latin-ext-400', 'red-hat-mono-latin-700', 'red-hat-mono-latin-ext-700'].map(f => `fonts/${f}-normal.woff2`)];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('fis-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(/\/(vendor|fonts)\//.test(u.pathname) ? cached(e.request) : fresh(e.request));
});
async function put(req, res) { if (res.status === 200) { const c = await caches.open(C); await c.put(req, res.clone()).catch(() => {}); } return res; }
async function cached(req) { return await caches.match(req) || put(req, await fetch(req)); }
async function fresh(req) {
  const old = await caches.match(req, {ignoreSearch: true});
  const net = fetch(req).then(r => put(req, r));
  if (!old) return net;
  net.catch(() => {});
  return Promise.race([net.then(r => r.ok ? r : old, () => old), new Promise(r => setTimeout(r, 3000, old))]);
}
