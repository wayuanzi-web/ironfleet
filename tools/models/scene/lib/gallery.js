// 展示頁：把每個場景要的檔與頁面收進一個資料夾；用真的瀏覽器量預算、拍圖。
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');
const B = require('./build.js');
const { budget } = require('./budget.js');
const S = require('../viewer/shared.js');

const PAGE = path.join(__dirname, '..', 'viewer');
// builds：[build() 的結果加 { info: { id, name, level, targetLevel, proxy, credits } }]
function write(dir, builds) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(PAGE)) fs.copyFileSync(path.join(PAGE, f), path.join(dir, f));
  const scenes = builds.map((b) => {
    const to = path.join(dir, 'data', b.info.id);
    fs.mkdirSync(to, { recursive: true });
    for (const [f, v] of Object.entries(b.files)) fs.writeFileSync(path.join(to, f), v);
    fs.writeFileSync(path.join(to, 'anchors.json'), JSON.stringify(b.anchors));
    fs.writeFileSync(path.join(to, 'places.json'), JSON.stringify(B.things(b)));
    return { ...b.info, budget: budget(b) };
  });
  fs.writeFileSync(path.join(dir, 'scenes.json'), `${JSON.stringify({ scenes })}\n`);
  return scenes;
}
const infoOf = (s) => ({ id: s.id, name: s.refs.name || s.id, level: s.spec.level, targetLevel: s.spec.targetLevel, proxy: Boolean(s.spec.flags?.proxy), credits: (s.params.sources || []).length ? s.refs.credits : [] });
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
function serve(dir) { // 一律壓縮，量到的檔案大小才是下載的大小
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const f = path.join(dir, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
      if (!f.startsWith(path.resolve(dir) + path.sep) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
      r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'content-encoding': 'gzip' }).end(zlib.gzipSync(fs.readFileSync(f), { level: 9 }));
    }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } }));
  });
}
async function open(dir, size = { width: 844, height: 390 }, scale = 1) {
  const { chromium } = require('playwright');
  const chrome = '/usr/bin/google-chrome';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(process.env.CI && fs.existsSync(chrome) && { executablePath: chrome }) }); // 先開瀏覽器：開不了就直接丟出去，不會留著伺服器讓測試卡住不結束
  const site = await serve(path.resolve(dir));
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(site.url); await page.waitForFunction(() => window.scenes || document.querySelector('#name').textContent.startsWith('這台'), null, { timeout: 60000 }).catch((e) => { throw new Error(`展示頁沒開起來：${errors.join('；') || e.message}`); });
  return { page, errors, close: async () => { await browser.close(); site.close(); } };
}
// 用瀏覽器量：每一種看法、每一檔沿固定路線的最大三角形與繪製次數、下載的檔案、貼圖。回傳 { real: { 場景: … }, errors }
async function measure(dir, scenes) {
  const v = await open(dir);
  try {
    const real = {}; let tex = 0;
    for (const s of scenes) {
      const looks = {};
      for (const look of Object.keys(S.RINGS.looks)) for (const q of Object.keys(S.QUALITY)) {
        const got = await v.page.evaluate(([id, l, k]) => window.scenes.measure(id, l, k), [s.id, look, q]);
        (looks[look] ||= {})[q] = { tris: Math.max(...got.map((x) => x.tris)), draws: Math.max(...got.map((x) => x.draws)) };
      }
      const files = await v.page.evaluate((id) => window.scenes.files(id), s.id); const all = await v.page.evaluate(() => window.scenes.textures());
      real[s.id] = { looks, gz: files.reduce((a, f) => a + f[1], 0), textures: all - tex }; tex = all;
    }
    const gl = await v.page.evaluate(() => window.scenes.error());
    return { real, errors: [...v.errors, ...(gl ? [`WebGL 錯誤 ${gl}`] : [])] };
  } finally { await v.close(); }
}
// 算的和量的比，一行一件 [{ what, plan, real, off }]
function compare(scenes, real) {
  const rows = []; const add = (what, plan, got) => rows.push({ what, plan, real: got, off: Math.abs(got - plan) / plan });
  for (const s of scenes) {
    const r = real[s.id];
    for (const [look, qs] of Object.entries(r.looks)) for (const [q, got] of Object.entries(qs)) for (const [k, t] of [['tris', '三角形'], ['draws', '繪製']]) add(`${s.id} ${S.RINGS.looks[look].name} ${S.QUALITY[q].name} ${t}`, s.budget.looks[look][q][k], got[k]);
    add(`${s.id} 檔案（下載）`, s.budget.files.gz, r.gz); add(`${s.id} 貼圖`, s.budget.textures, r.textures);
  }
  return rows;
}
module.exports = { write, infoOf, serve, open, measure, compare };
