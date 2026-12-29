// 按鍵與抬頭顯示接真的戰場核心的快照（單位是核心測試用的假單位）：手指真的推得動、畫得出來、沒有錯誤
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
let web, browser, page; const bad = [];
before(async () => {
  web = await serve((p) => (p === '/pad' ? { body: '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}#r{position:absolute;inset:0}</style><div id="r"></div>', type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null));
  browser = await launch(); page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  page.on('pageerror', (e) => bad.push(e.stack)); page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await page.goto(`${web.url}/pad`);
});
after(async () => { await browser?.close(); await web?.close(); });
test('真的核心：推桿會轉、按著機槍會開火、放開就停；不能用的說原因；快照畫得出來', async () => {
  const out = await page.evaluate(async () => {
    const [{ loadAll }, { openPad }, { expandSeat }, { DEFAULTS }, { BUSY, open }] = await Promise.all(['/test/padkit/stage.js', '/engine/padkit/index.js', '/engine/padkit/seat.js', '/engine/save/settings.js', '/engine/core/test/lab.js'].map((f) => import(f)));
    const all = await loadAll(location.origin), b = open({ ...BUSY(), seed: 5 }), hints = [], missed = [];
    b.sit({ unit: 10, seat: 'air', preset: 'fighter', assists: [], turnFeel: 'arcade' });
    const settings = { ...DEFAULTS, control: { ...DEFAULTS.control, stickAt: 'fixed' } };
    const pad = openPad({ root: document.getElementById('r'), data: all.data, spec: expandSeat(all.files, 'air/fighter'), settings, port: b, project: () => [400, 150], nameOf: (t) => t, mains: () => [1], level: () => 'easy', onMiss: (w) => missed.push(w), onHint: (c, a) => hints.push(`${a}:${c}`) });
    let t = 10; const go = (sec) => { for (let i = 0; i < sec * 30; i++) { b.advance(1 / 30); t += 1 / 30; pad.frame({ snap: b.snapshot(), dt: 1 / 30, alpha: 1 }, t); } }, me = () => b.snapshot().units.get(10);
    go(0.5); const mid = (id) => { const x = pad.input.now.boxes[id]; return [x.x + x.w / 2, x.y + x.h / 2]; }, spot = pad.input.now.slots.find((s) => s.cell === 'W1').spot;
    const face = () => { const v = me().vel; return Math.atan2(v[0], -v[2]); }, h0 = face(), [x, y] = mid('STICK');
    pad.input.down(1, x, y, t); pad.input.move(1, x + 40, y, t); go(1); const turned = face() - h0;
    pad.input.down(2, ...mid(spot), t); go(1); pad.input.up(2, t); pad.input.up(1, t); go(0.3);
    const acts = b.log().entries.filter((e) => e.kind === 'action').map((e) => `${e.a}${e.up ? '↑' : ''}`), canvas = document.querySelector('.pk canvas');
    const ink = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((v) => v);
    pad.close(); return { turned, acts: [...new Set(acts)], hints, missed, ink };
  });
  assert.deepEqual(bad, []); assert.ok(Math.abs(out.turned) > 0.05, `沒有轉：${out.turned}`);
  for (const a of ['steer', 'steer↑', 'fire.main', 'fire.main↑']) assert.ok(out.acts.includes(a), `${a}：${out.acts}`);
  assert.deepEqual(out.missed, []); assert.ok(out.ink);
});
