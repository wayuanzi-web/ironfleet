// 頁面這一邊：裝離線程式、下一版裝好了什麼時候換、哪些檔已經在手機裡。
import { FILES } from './worker.js';
/**
 * 開頁時叫一次。試玩頁、沒有這個功能的瀏覽器：什麼都不做。
 * 新版本裝好以後：只開著這一頁、而且還沒開打，才換過去並重新載入一次；不然等下一次打開。
 * @param {{ url: string, scope?: string, busy: () => boolean, reload?: () => void, note?: (what: string, detail: unknown) => void, nav?: any, path?: string }} o `url`＝`sw.js` 在哪；`busy`＝正在打或正在載入
 * @returns {Promise<'on' | 'off' | 'preview' | 'failed'>}
 */
export async function openOffline({ url, scope, busy, reload = () => location.reload(), note = () => {}, nav = navigator, path = location.pathname }) {
  if (/(?:^|\/)preview\//.test(path)) return 'preview';
  const sw = nav.serviceWorker; if (!sw) return 'off';
  try {
    const had = !!sw.controller, reg = await sw.register(url, { type: 'module', ...(scope && { scope }) });
    let once = false; sw.addEventListener('controllerchange', () => { if (had && !once && !busy()) { once = true; reload(); } });
    // 只在開頁這一刻換：上一次開著的時候已經裝好、在等的那一版
    if (reg.waiting && had && !busy()) reg.waiting.postMessage('ironfleet-take-over');
    return 'on';
  } catch (e) { note('offline', e); return 'failed'; }
}
/** 這一場的檔是不是都在手機裡了：首頁拿來標「要連線」 @param {readonly string[]} urls */
export async function haveAll(urls) {
  if (!('caches' in globalThis)) return false;
  try { const c = await caches.open(FILES); for (const u of urls) if (!await c.match(new URL(u, location.href).href)) return false; return true; } catch { return false; }
}
