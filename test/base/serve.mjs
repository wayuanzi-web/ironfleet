// 測試用：把 repo 當網站開，網址 /page 是一張空白頁，掛好 three 的位置。檔案另外用 `extra` 給。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const TYPE = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const PAGE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>html,body,canvas{margin:0;width:100%;height:100%;display:block;overflow:hidden}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><canvas id="c"></canvas>';

/** @param {(path: string, req: import('node:http').IncomingMessage) => ({ body: string | Buffer, type?: string, status?: number, delayMs?: number } | null | Promise<any>)} [extra] */
export async function serve(extra = () => null) {
  const hits = [];
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname); hits.push(path);
    const send = (status, body, type) => { res.writeHead(status, { 'content-type': type || TYPE[extname(path)] || 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' }); res.end(body); };
    const x = await extra(path, req); if (x) { if (x.delayMs) await new Promise(r => setTimeout(r, x.delayMs)); return send(x.status || 200, x.body, x.type); }
    if (path === '/page') return send(200, PAGE, TYPE['.html']);
    const f = join(ROOT, normalize(path)); if (!f.startsWith(ROOT) || !existsSync(f)) return send(404, '');
    try { send(200, await readFile(f)); } catch { send(404, ''); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, hits, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); } };
}
/** 同時最多一個瀏覽器。雲端流程用機器自己裝的那一個 */
export const launch = () => chromium.launch({ ...(process.env.CI && existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
