// 固定角度截圖：8 個角度、近景、三級受損、改前改後。用展示頁拍，燈光和鏡頭每次一樣。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import sharp from 'sharp';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
export const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, a) => { const f = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const p = f.endsWith(path.sep) ? `${f}index.html` : f; if (!p.startsWith(path.resolve(dir)) || !fs.existsSync(p)) { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream' }).end(fs.readFileSync(p)); }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } })); });
export async function camera(dir, { w = 640, h = 400, scale = 1 } = {}) {
  const { chromium } = await import('playwright'); const at = await serve(dir); const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(at.url); await page.waitForFunction(() => window.gallery, null, { timeout: 60000 }).catch(() => { throw new Error(`展示頁打不開：${errors.join('；')}`); });
  return { page, errors, w: w * scale, h: h * scale, async shot(set) { const info = await page.evaluate((s) => window.gallery.set({ shot: true, view: 'mid', hurt: 0, zone: null, paint: '', joint: '', clip: '', time: 0, show: {}, old: false, look: null, zoom: 1, el: 14, crowd: 0, turn: 0.5, lod: '', seg: '', gone: false, ...s }), set); if (errors.length) throw new Error(`展示頁出錯：${errors.join('；')}`); const png = await page.screenshot(); return { png, info }; }, async close() { await browser.close(); at.close(); } };
}
// 排成一張。欄位照左到右、上到下
export async function sheet(list, cols, file, { w, h, gap = 6 } = {}) { const rows = Math.ceil(list.length / cols); await sharp({ create: { width: cols * w + (cols - 1) * gap, height: rows * h + (rows - 1) * gap, channels: 3, background: '#0d1215' } }).composite(list.map((input, i) => ({ input, left: (i % cols) * (w + gap), top: Math.floor(i / cols) * (h + gap) }))).webp({ quality: 86 }).toFile(file); return file; }
// 兩張圖差多少：有幾成的像素差超過 12（0–255），以及把差的地方標紅的圖
export async function differ(a, b) { const read = (x) => sharp(x).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const [p, q] = await Promise.all([read(a), read(b)]); const { width, height } = p.info; const out = Buffer.alloc(p.data.length); let n = 0; for (let i = 0; i < p.data.length; i += 3) { const d = Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2])); const g = (q.data[i] + q.data[i + 1] + q.data[i + 2]) / 6; if (d > 12) { n++; out[i] = 255; out[i + 1] = 60; out[i + 2] = 40; } else out[i] = out[i + 1] = out[i + 2] = g; } return { frac: n / (width * height), png: await sharp(out, { raw: { width, height, channels: 3 } }).png().toBuffer() }; }
export const CROWD = 24;
export const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
// 每個模型拍一組，檔名 <代號>-angles、-close、-damage、-compare，有可動件的加 -joints（全部轉到最小、最大），-crowd 是 24 份一起擺，-layers 由上到下是每一層、同樣的距離並排看（在 layers），-wear 是破口與會掉的零件，上排標位置、下排是零件全掉以後（在 wear）；-joints、-crowd 在 more。only＝只拍這幾個；scale 給人看用 2
export async function shoot(dir, out, { only = null, scale = 2, w = 480, h = 300 } = {}) {
  const c = await camera(dir, { w, h, scale }); const done = []; fs.mkdirSync(out, { recursive: true }); const o = { w: c.w, h: c.h };
  try {
    const G = JSON.parse(fs.readFileSync(path.join(dir, 'gallery.json'), 'utf8')); for (const m of G.models) {
      if (only && !only.has(m.ref)) continue; const id = m.ref.replace(/^_/, '').replace('.', '-'); const name = (k) => path.join(out, `${id}-${k}.webp`); const row = { ref: m.ref, files: [], more: [], layers: [], wear: [] }; done.push(row); const take = async (s) => (await c.shot({ ref: m.ref, ...s })).png; const all = []; for (const az of ANGLES) all.push(await take({ az })); row.files.push(await sheet(all, 4, name('angles'), o));
      const near = []; for (const az of [35, 90, 145, 215, 270, 325]) near.push(await take({ az, el: 22, view: 'near' })); row.files.push(await sheet(near, 3, name('close'), o)); const hurt = []; for (const d of [0.35, 0.7, 1]) hurt.push(await take({ az: 125, hurt: d })); row.files.push(await sheet(hurt, 3, name('damage'), o));
      const turns = []; for (const turn of [0, 1]) for (const az of [40, 220]) { const s = await c.shot({ ref: m.ref, az, el: 24, zoom: 1.2, joint: '*', turn }); if (s.info.joints) turns.push(s.png); } if (turns.length) row.more.push(await sheet(turns, 2, name('joints'), o));
      const [one, many] = [await c.shot({ ref: m.ref, az: 40, el: 32, zoom: 0.24, crowd: 1 }), await c.shot({ ref: m.ref, az: 40, el: 32, zoom: 0.24, crowd: CROWD })]; row.crowd = { n: CROWD, one: one.info.calls, many: many.info.calls, own: many.info.herd }; row.more.push(await sheet([many.png], 1, name('crowd'), o));
      const lods = ['LOD0', 'LOD1', 'LOD2', 'LOD3'].filter((k) => m.tris?.[k]); if (lods.length > 1) { const list = []; for (const lod of lods) for (const s of [{ az: 90, el: 4 }, { az: 40, el: 24 }, { az: 215, el: 24 }]) list.push(await take({ ...s, lod, zoom: 1.25 })); row.layers.push(await sheet(list, 3, name('layers'), o)); }
      if (m.hull?.breaches || m.hull?.drops) { const list = []; for (const s of [{ show: { breaches: true, drops: true } }, { show: { breaches: true }, gone: true }]) for (const az of [40, 140, 270]) list.push(await take({ ...s, az, el: 24, zoom: 1.2 })); row.wear.push(await sheet(list, 3, name('wear'), o)); }
      if (m.before) { const list = []; row.diff = 0; for (const s of [{ az: 45 }, { az: 135 }, { az: 90, view: 'near', el: 30 }]) { const a = await take({ ...s, old: true }); const b = await take(s); const d = await differ(a, b); row.diff = Math.max(row.diff, d.frac); list.push(a, b, d.png); } row.files.push(await sheet(list, 3, name('compare'), o)); }
    }
  } finally { await c.close(); } return done;
}
