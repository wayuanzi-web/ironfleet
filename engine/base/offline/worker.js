// 離線程式的本體：網站根目錄的 `sw.js` 只有兩行，載入這一支、把這一版有哪些檔交進來。
// 外殼的檔（頁面、程式、資料）整版一起換；用內容雜湊當檔名的模型、貼圖永遠不會過期，另外放。
export const SHELL = 'ironfleet-shell-', FILES = 'ironfleet-files';
/** 檔名是內容雜湊的 @param {string} path */
const hashed = path => /\/assets\/(?:.*\/)?[0-9a-f]{20}\.\w+$/.test(path);

/**
 * 這個要求歸誰管。純函式，測試直接叫
 * @param {{ url: string, method: string, mode?: string }} req @param {string} scope 網站根目錄 @returns {'pass' | 'page' | 'asset' | 'shell'}
 */
export function route(req, scope) {
  const u = new URL(req.url), s = new URL(scope);
  if (req.method !== 'GET' || u.origin !== s.origin || !u.pathname.startsWith(s.pathname)) return 'pass';
  // 試玩頁永遠拿最新的，不經過這裡
  if (u.pathname.slice(s.pathname.length).startsWith('preview/')) return 'pass';
  if (req.mode === 'navigate') return 'page';
  return hashed(u.pathname) ? 'asset' : 'shell';
}

/** @param {any} self 離線程式自己 @param {{ version: string, files: readonly string[] }} build `files`＝這一版外殼的每一個檔，相對於網站根目錄；第一個是頁面 */
export function install(self, build) {
  const scope = self.registration.scope, shell = SHELL + build.version, at = (/** @type {string} */ f) => new URL(f, scope).href;
  self.addEventListener('install', (/** @type {any} */ e) => e.waitUntil((async () => {
    // 整版抓齊才算裝好；少一個就整個不裝，舊的照用。不搶著接手：這次開著的頁面用舊的，下次打開才換
    const c = await self.caches.open(shell); await c.addAll(build.files.map(f => new Request(at(f), { cache: 'reload' })));
  })()));
  self.addEventListener('activate', (/** @type {any} */ e) => e.waitUntil((async () => {
    // 只清自己的舊外殼；別的程式、試玩頁的一律不碰
    for (const k of await self.caches.keys()) if (k.startsWith(SHELL) && k !== shell) await self.caches.delete(k);
    await self.clients.claim();
  })()));
  self.addEventListener('message', (/** @type {any} */ e) => { if (e.data === 'ironfleet-take-over') self.skipWaiting(); });
  self.addEventListener('fetch', (/** @type {any} */ e) => {
    const kind = route(e.request, scope); if (kind === 'pass') return;
    e.respondWith(kind === 'asset' ? asset(e.request) : fromShell(e.request, kind === 'page'));
  });

  /** 外殼：這一版裝好的先給；沒有的才上網 @param {Request} req @param {boolean} page */
  async function fromShell(req, page) {
    const c = await self.caches.open(shell), u = new URL(req.url); u.hash = '';
    const hit = await c.match(u.href, { ignoreSearch: page }) || (page && await c.match(at(build.files[0])));
    if (hit) return hit;
    return fetch(req);
  }
  /** 模型與貼圖：抓過的永遠從這裡拿。要求寫了「重新抓」（雜湊不對）就繞過 @param {Request} req */
  async function asset(req) {
    const c = await self.caches.open(FILES), hit = req.cache !== 'reload' && await c.match(req.url);
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok) { const copy = r.clone(); await keep(c, req.url, copy); }
    return r;
  }
  /** 放不下就丟最早放的，再試；還是不行就算了，這次照樣拿得到 @param {any} c @param {string} url @param {Response} res */
  async function keep(c, url, res) {
    const spare = res.clone();
    try { await c.put(url, res); } catch {
      try { for (const k of (await c.keys()).slice(0, 20)) await c.delete(k); await c.put(url, spare); } catch { /* 沒存到，下次再抓 */ }
    }
  }
}
