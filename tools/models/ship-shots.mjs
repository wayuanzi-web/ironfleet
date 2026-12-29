// 兩個沒壓縮的 .glb 各拍 8 個角度，比差多少，排成一張（上兩排改前、下兩排改後）。燈光、鏡頭每次一樣。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANGLES, differ, sheet } from './lib/gallery/shots.mjs';
const THREE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../node_modules/three');
const PAGE = `<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(innerWidth, innerHeight); document.body.append(R.domElement); R.toneMapping = T.ACESFilmicToneMapping;
const pm = new T.PMREMGenerator(R); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture; const cam = new T.PerspectiveCamera(28, innerWidth / innerHeight, 1, 3000);
window.open_ = async (url) => { const S = new T.Scene(); S.background = new T.Color(0x9fb4c0); S.environment = env; const sun = new T.DirectionalLight(0xfff1dc, 2.5); sun.position.set(80, 120, -60); S.add(sun); const g = (await new GLTFLoader().loadAsync(url)).scene; S.add(g); const at = (n) => g.getObjectByName(n);
  const root = at('LOD0') || at('CINE'); for (const n of ['LOD1', 'LOD2']) if (at(n)) at(n).visible = false; const PROTO = { o: 'AA25', s: 'AA25s', t: 'AA25t', ha: 'HA127' }; for (const n of ['AA25', 'AA25s', 'AA25t', 'HA127', 'HA127o']) if (at(n)) at(n).visible = false;
  const M = root?.userData.mounts && JSON.parse(root.userData.mounts); if (M) for (const [k, list] of Object.entries(M)) for (const m of list) { const c = at(k === 'aa' ? PROTO[m[5]] : m[5] === 'o' ? 'HA127o' : 'HA127').clone(); c.visible = true; c.position.set(m[0], m[1], m[2]); c.rotation.set(0, m[3], 0); S.add(c); }
  window.S = S; };
window.draw = (az, el, dist, y) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(Math.sin(a) * Math.cos(e) * dist, y + Math.sin(e) * dist, -Math.cos(a) * Math.cos(e) * dist); cam.lookAt(0, y, 0); R.render(S, cam); }; window.ready = true;
</script>`;
const TYPE = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
export async function shots(before, after, out, { w = 640, h = 400 } = {}) {
  const files = { '/a.glb': before, '/b.glb': after }; const s = http.createServer((q, a) => { const u = new URL(q.url, 'http://x').pathname; if (u === '/') { a.writeHead(200, { 'content-type': 'text/html' }).end(PAGE); return; } const f = files[u] || (u.startsWith('/three/') && !u.includes('..') ? path.join(THREE, u.slice(7)) : null); if (!f || !fs.existsSync(f)) { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f)); });
  await new Promise((ok) => { s.listen(0, '127.0.0.1', ok); }); const { chromium } = await import('playwright'); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await b.newPage({ viewport: { width: w, height: h } }); const err = []; page.on('pageerror', (e) => err.push(e.message)); await page.goto(`http://127.0.0.1:${s.address().port}/`); await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => { throw new Error(`拍照頁打不開：${err.join('；')}`); });
    const set = []; for (const f of ['/a.glb', '/b.glb']) { await page.evaluate((u) => window.open_(u), f); const list = []; for (const az of ANGLES) { await page.evaluate((z) => window.draw(z, 14, 345, 12), az); list.push(await page.screenshot()); } set.push(list); }
    let worst = 0; for (let i = 0; i < ANGLES.length; i++) worst = Math.max(worst, (await differ(set[0][i], set[1][i])).frac); await sheet(set.flat(), 4, out, { w, h }); return worst;
  } finally { await b.close(); s.close(); }
}
