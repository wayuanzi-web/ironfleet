// 兩個模型檔同時在讀、又共用一張圖：後讀的那一個抄一份貼圖時，前一個正好在登記。以前會拿已經丟掉的圖再傳一次
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { launch, serve } from './serve.mjs';
let web, browser;
before(async () => {
  const pic = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#a08060' } }).webp({ lossless: true }).toBuffer();
  web = await serve(p => (p === '/pic.webp' ? { body: pic, type: 'image/webp' } : null)); browser = await launch();
});
after(async () => { await browser?.close(); await web?.close(); });

test('共用一張圖的兩個檔同時在讀：只傳一次、不傳已經丟掉的圖；換一次內容才再傳一次', async () => {
  const p = await browser.newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text()); });
  await p.goto(`${web.url}/page`);
  const o = await p.evaluate(async () => {
    const { WebGLRenderer } = await import('three'), { makeTextures } = await import('/engine/base/draw/textures.js');
    const r = new WebGLRenderer({ canvas: document.createElement('canvas') }), gl = r.getContext(); let sends = 0, before = () => {};
    for (const k of ['texImage2D', 'texSubImage2D']) { const f = gl[k].bind(gl); gl[k] = (...a) => { if (a.at(-1) instanceof ImageBitmap) sends++; return f(...a); }; }
    const row = { file: 'pic.webp', bytes: 1 }, T = makeTextures({ get: async f => (await fetch(`/${f}`)).arrayBuffer(), ledger: { add: () => () => {} }, upload: async t => { before(); r.initTexture(t); } });
    const one = await T.take({ half: row, full: row }, {}, 0), a = one.clone(), s = T.use(a); await T.warm(s); const first = sends;
    // 第二個檔：自己那一份登記到一半，第三個檔讀到同一張，抄了一份
    const two = await T.take({ half: row, full: row }, {}, 0), b = two.clone(); T.use(b); let c = null; before = () => { c ||= two.clone(); };
    await T.warm(s); const second = sends; before = () => {}; T.use(c); await T.warm(s); const third = sends;
    await T.swap(s, 'full', 0); const swapped = sends, same = new Set([a, b, c].map(t => r.properties.get(t).__webglTexture)).size, err = gl.getError(); r.dispose();
    return { first, second, third, swapped, same, err };
  });
  await p.close();
  assert.deepEqual(bad, []); assert.deepEqual(o, { first: 1, second: 1, third: 1, swapped: 2, same: 1, err: 0 });
});
