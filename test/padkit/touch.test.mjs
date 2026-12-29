// 真的觸控事件：三指、滑出、系統取消、切背景；畫面上字不裁、鍵不疊。只開一個瀏覽器，一條一條跑
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { DEFAULTS } from '../../engine/save/settings.js';
let web, browser;
const HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><style>html,body{margin:0;height:100%;overflow:hidden;background:#2a4a5c}#r{position:absolute;inset:0}</style><div id="r"></div>';
before(async () => { web = await serve((p) => (p === '/pad' ? { body: HTML, type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null)); browser = await launch(); }); // 有的瀏覽器會自己來要圖示
after(async () => { await browser?.close(); await web?.close(); });
const settings = (o = {}) => ({ ...DEFAULTS, control: { ...DEFAULTS.control, stickAt: 'fixed', ...o.control }, view: { ...DEFAULTS.view, font: 's', ...o.view }, access: { ...DEFAULTS.access, ...o.access } });

/** 開一個座位，每格自己跑 */
export async function open({ size = [844, 390], ...o } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.stack)); p.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await p.goto(`${web.url}/pad`);
  await p.evaluate(async (o) => {
    const { loadAll, start } = await import('/test/padkit/page.js');
    const g = (window.g = start((window.all ??= await loadAll(location.origin)), { root: document.getElementById('r'), ...o }));
    let last = performance.now();
    const loop = (t) => { if (window.g !== g) return; g.frame(Math.min(0.05, Math.max(0, (t - last) / 1000)), performance.now() / 1000); last = t; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await new Promise((r) => setTimeout(r, 60));
  }, { seat: 'air/dive', ...o, settings: settings(o.settings) });
  const cdp = await ctx.newCDPSession(p), now = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchCancel' ? [] : [...now].map(([id, [x, y]]) => ({ id, x, y })) });
  const at = (spot) => p.evaluate((s) => { const b = window.g.pad.input.now.boxes[s]; return [b.x + b.w / 2, b.y + b.h / 2]; }, spot);
  return {
    p, bad, at,
    down: async (id, x, y) => { now.set(id, [x, y]); await send('touchStart'); },
    move: async (id, x, y) => { now.set(id, [x, y]); await send('touchMove'); },
    up: async (id) => { const [x, y] = now.get(id); now.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: now.size ? [{ id, x, y }] : [] }); }, // 還有別根手指時，寫的是放開的那一根
    cancel: async () => { now.clear(); await send('touchCancel'); },
    log: () => p.evaluate(() => window.g.battle.log.map((e) => `${e.a}${e.up ? '↑' : ''}`)),
    wait: (ms) => p.waitForTimeout(ms),
    close: async () => { assert.deepEqual(bad, []); await ctx.close(); },
  };
}

test('真的三根手指：移動、開火、看同時進行，各自放開', async () => {
  for (const airLayout of ['classic', 'unified']) {
    const g = await open({ settings: { control: { airLayout } } });
    const [sx, sy] = await g.at('STICK'), [wx, wy] = await g.at('W1');
    await g.down(0, sx, sy); await g.move(0, sx + 50, sy); await g.down(1, wx, wy); await g.down(2, 440, 150); await g.move(2, 480, 160); await g.wait(60);
    const mid = await g.p.evaluate(() => ({ n: window.g.pad.input.now.fingers.length, x: window.g.pad.input.now.steer?.x, on: document.querySelector('[data-cell=W1]').classList.contains('dn') }));
    assert.equal(mid.n, 3); assert.ok(mid.x > 40); assert.ok(mid.on, '按著的鍵有變色');
    await g.up(2); await g.up(1); await g.wait(40);
    assert.deepEqual((await g.log()).filter((a) => a.startsWith('fire')), ['fire.main', 'fire.main↑']);
    assert.ok(await g.p.evaluate(() => window.g.pad.input.now.steer !== null));
    await g.up(0); await g.wait(40);
    assert.equal((await g.log()).at(-1), 'steer↑');
    await g.close();
  }
});
test('滑出鍵還算按著；系統取消、按著時停收、切背景，都會放開', async () => {
  const g = await open(), [x, y] = await g.at('W1');
  const fire = async () => (await g.log()).filter((a) => a.startsWith('fire')).length;
  await g.down(0, x, y); await g.move(0, x - 200, y - 120); await g.wait(40);
  assert.equal(await fire(), 1); await g.up(0); assert.equal(await fire(), 2);
  await g.down(0, x, y); await g.cancel(); await g.wait(40); assert.equal(await fire(), 4);
  await g.down(0, x, y); await g.p.evaluate(() => window.g.pad.active(false)); assert.equal(await fire(), 6); await g.up(0);
  await g.p.evaluate(() => window.g.pad.active(true));
  await g.down(0, x, y); await g.p.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.equal(await fire(), 8); await g.up(0);
  assert.equal(await fire(), 8);
  await g.close();
});
test('按下到動作送出 ≤0.1 秒；按住油門會一直加', async () => {
  const g = await open({ settings: { control: { airLayout: 'unified' } } }), [x, y] = await g.at('W1');
  // 數「按下」到「送出」隔了幾格畫面，不量毫秒：機器忙的時候每一格都變長，格數不變。現在是同一格就送出（0 格）；上限 1 格，每秒 60 格時是 0.017 秒
  await g.p.evaluate(() => {
    const b = window.g.battle.port, old = b.act; let from = null; window.gaps = []; window.n = 0;
    requestAnimationFrame(function count() { window.n++; requestAnimationFrame(count); });
    b.act = (a, v, up) => { if (a === 'fire.main' && !up && from !== null) { window.gaps.push(window.n - from); from = null; } return old(a, v, up); };
    document.querySelector('.pk-in').addEventListener('pointerdown', () => { from = window.n; }, true);
  });
  for (let i = 1; i <= 5; i++) { await g.down(0, x, y); await g.p.waitForFunction((k) => window.gaps.length >= k, i); await g.up(0); await g.wait(30); }
  const gaps = await g.p.evaluate(() => window.gaps);
  assert.ok(Math.max(...gaps) <= 1, `五次各隔 ${gaps} 格`);
  const [px, py] = await g.at('P1');
  const was = await g.p.evaluate(() => window.g.battle.me.power);
  // 按住 30 格（每秒 60 格時是半秒），也不看毫秒
  await g.down(0, px, py); await g.p.evaluate(() => { window.n = 0; }); await g.p.waitForFunction(() => window.n >= 30); await g.up(0);
  assert.ok(await g.p.evaluate(() => window.g.battle.me.power) < was - 0.15);
  await g.close();
});
/** 印出來的字有沒有超出自己的鍵、鍵有沒有疊到 */
export const CHECK = () => {
  const out = [], els = [...document.querySelectorAll('.pk-k')].filter((e) => getComputedStyle(e).visibility !== 'hidden');
  const box = els.map((e) => e.getBoundingClientRect());
  els.forEach((e, i) => {
    for (const s of e.querySelectorAll('b,i')) { const r = s.getBoundingClientRect(); if (r.width && (r.left < box[i].left - 0.5 || r.right > box[i].right + 0.5 || r.top < box[i].top - 0.5 || r.bottom > box[i].bottom + 0.5)) out.push(`${e.dataset.spot}「${s.textContent}」超出 ${Math.round(r.width)}×${Math.round(r.height)}`); }
    for (let j = 0; j < i; j++) if (box[i].left < box[j].right - 0.5 && box[j].left < box[i].right - 0.5 && box[i].top < box[j].bottom - 0.5 && box[j].top < box[i].bottom - 0.5 && !(e.classList.contains('round') || els[j].classList.contains('round'))) out.push(`${e.dataset.spot} 疊到 ${els[j].dataset.spot}`);
    if (!e.querySelector('b').textContent) out.push(`${e.dataset.spot} 沒有字`);
  });
  return out;
};
test('三種畫面、兩種版面、左右對調、三種字級、假語言：鍵不疊、字不裁、每顆都有字', async () => {
  const seats = ['air/modern', 'air/dive', 'ship/captain', 'sub/submerged', 'tank/medium', 'infantry/rifle', 'bomber/high'];
  for (const size of [[667, 375], [844, 390], [1024, 768]]) {
    const g = await open({ size });
    const bad = await g.p.evaluate(async ({ seats, base, check }) => {
      const { start } = await import('/test/padkit/page.js'), look = new Function(`return (${check})()`), out = [];
      for (const seat of seats) for (const airLayout of seat.startsWith('air') ? ['classic', 'unified'] : ['unified']) for (const mirror of [false, true]) for (const [font, fakeLang] of [['s', false], ['l', false], ['xl', false], ['s', true]]) {
        window.g.pad.close();
        window.g = start(window.all, { root: document.getElementById('r'), seat, fakeLang, settings: { ...base, control: { ...base.control, airLayout, mirror }, view: { ...base.view, font } } });
        for (const phase of ['main', ...Object.keys(window.g.spec.phases)]) { window.g.pad.phase(phase); window.g.frame(); out.push(...look().map((s) => `${seat} ${airLayout} ${mirror ? '對調' : ''} ${font}${fakeLang ? ' 假語言' : ''} ${phase}：${s}`)); }
        out.push(...window.g.missed);
      }
      return out;
    }, { seats, base: settings(), check: String(CHECK) });
    assert.deepEqual(bad, [], String(size));
    await g.close();
  }
});
