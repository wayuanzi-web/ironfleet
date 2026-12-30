// 不擋視線：搖桿放手就淡掉、墊在目標框底下；羅盤兩端不畫半個字
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { DEFAULTS } from '../../engine/save/settings.js';
let web, browser, page;
const HTML = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden}#r{position:absolute;inset:0}</style><div id="r"></div>';
before(async () => {
  web = await serve((p) => (p === '/pad' ? { body: HTML, type: 'text/html; charset=utf-8' } : null)); browser = await launch(); page = await browser.newPage({ viewport: { width: 844, height: 390 } }); await page.goto(`${web.url}/pad`);
  await page.evaluate(async (settings) => {
    const { loadAll, start } = await import('/test/padkit/stage.js'); window.clock = 100;
    window.g = start(await loadAll(location.origin), { root: document.getElementById('r'), seat: 'air/modern', settings }); window.run = (n = 6) => { for (let i = 0; i < n; i++) window.g.frame(1 / 30, (window.clock += 1 / 30)); }; window.run();
  }, { ...DEFAULTS, control: { ...DEFAULTS.control, stickAt: 'fixed' } });
});
after(async () => { await browser?.close(); await web?.close(); });

test('搖桿：放手幾乎看不見，按住馬上清楚，永遠在抬頭顯示底下', async () => {
  // 淡掉要等動畫自己播完，不是等固定的時間：機器忙的時候半秒內可能一格都沒畫。動畫本身多長另外量，不能超過半秒
  const out = await page.evaluate(async () => {
    let slow = 0; const all = () => [...document.querySelectorAll('.pk-st, .pk-kn.low')], see = () => all().map((e) => { const c = getComputedStyle(e); return [Number(c.opacity), Number(c.zIndex)]; }), late = async () => { const a = all().flatMap((e) => e.getAnimations()); slow = Math.max(slow, ...a.map((x) => Number(x.effect.getComputedTiming().endTime))); await Promise.all(a.map((x) => x.finished)); };
    await late(); const free = see(), b = document.querySelector('.pk-st').getBoundingClientRect(); window.g.pad.input.down(1, b.x + b.width / 2, b.y + b.height / 2, window.clock); window.run(2); const held = see(); window.g.pad.input.up(1, window.clock); window.run(2); await late();
    return { free, held, back: see(), slow, up: [...document.querySelectorAll('.pk canvas')].map((e) => getComputedStyle(e).zIndex), own: getComputedStyle(document.querySelector('.pk')).isolation };
  });
  assert.equal(out.free.length, 2); assert.ok(out.free.every(([o]) => o < 0.2)); assert.ok(out.held.every(([o]) => o === 1), JSON.stringify(out.held)); assert.deepEqual(out.back, out.free); assert.ok(out.slow > 0 && out.slow <= 500, `淡掉要 ${out.slow} 毫秒`);
  assert.ok(out.free.every(([, z]) => z < 0)); assert.ok(out.up.every((z) => z === 'auto')); assert.equal(out.own, 'isolate');
});

test('羅盤：轉一圈，每一個字都整個在框裡，朝哪邊都看得到至少兩個字', async () => {
  const out = await page.evaluate(async () => {
    const { tape } = await import('/engine/padkit/draw/overlay.js'), { makePen } = await import('/engine/padkit/draw/paint.js'), { palette } = await import('/engine/padkit/style.js'), type = await (await fetch('/engine/padkit/type.json')).json();
    const c = document.createElement('canvas'), pen = makePen(c, type), pal = palette(), b = { x: 200, y: 20, w: 420, h: 26 }, bad = []; let least = 9; const fill = pen.g.fillText; let now = [];
    pen.g.fillText = function (s, x) { const w = this.measureText(s).width / 2; now.push([s, x - w, x + w]); return fill.apply(this, arguments); };
    for (let h = 0; h < 360; h += 1) { now = []; tape({ boxes: { TAPE: b }, pen, cx: { type, scale: 'l', pal, calm: true, say: (k) => ({ 0: '北', 90: '東', 180: '南', 270: '西' })[k.split('.').pop()] }, t: 0 }, h, []); least = Math.min(least, now.length); for (const [s, l, r] of now) if (l < b.x || r > b.x + b.w) bad.push(`${h}:${s}`); if (pen.g.globalAlpha !== 1) bad.push(`${h}：透明度沒還原`); }
    return { bad, least };
  });
  assert.deepEqual(out.bad, []); assert.ok(out.least >= 2, String(out.least));
});
