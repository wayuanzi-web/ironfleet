// 用真的瀏覽器把 dist/ 開一遍：沒有錯誤、版本字看得到、截一張圖放 out/。要開哪些引擎寫在 full.json。
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp' };

function serve(root) {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      let f = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
      if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
      if (q.url === '/favicon.ico') return r.writeHead(204).end();
      if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}
async function openWith(kind, url, version, shot) {
  const pw = require('playwright');
  const chrome = '/usr/bin/google-chrome';
  const b = await pw[kind].launch(kind === 'chromium' && process.env.CI && fs.existsSync(chrome) ? { executablePath: chrome } : {});
  try {
    const p = await b.newPage({ viewport: { width: 844, height: 390 } });
    const bad = [];
    p.on('pageerror', (e) => bad.push(`頁面錯誤 ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') bad.push(`主控台 ${m.text()}`); });
    p.on('response', (r) => { if (r.status() >= 400) bad.push(`抓不到 ${new URL(r.url()).pathname}`); });
    await p.goto(url, { waitUntil: 'load' });
    const text = await p.locator('#version').innerText();
    if (text !== version) bad.push(`版本字是「${text}」，應該是「${version}」`);
    fs.mkdirSync(path.dirname(shot), { recursive: true });
    await p.screenshot({ path: shot, type: 'jpeg', quality: 75 });
    return { kind, browser: b.version(), bad };
  } finally { await b.close(); }
}
async function openAll({ root = 'dist', out = 'out', version, kinds }) {
  const s = await serve(path.resolve(root));
  try {
    const r = [];
    for (const k of kinds) r.push(await openWith(k, `http://127.0.0.1:${s.address().port}/`, version, path.join(out, `${k}.jpg`)));
    return r;
  } finally { s.close(); }
}
module.exports = { openAll };

if (require.main === module) {
  const cfg = require('./full.json');
  const kinds = ['chromium', 'webkit'].filter((k) => cfg[k] === true);
  openAll({ version: require('./version.js')().text, kinds }).then((rs) => {
    for (const r of rs) console.log(`${r.kind} ${r.browser}：${r.bad.length ? r.bad.join('；') : '開得了，沒有錯誤'}`);
    if (!cfg.webkit) console.log('webkit：先關著，Safari 還沒有自動測過');
    process.exit(rs.length && rs.every((r) => !r.bad.length) ? 0 : 1);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
