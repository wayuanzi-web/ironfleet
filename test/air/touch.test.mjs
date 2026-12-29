// 真的觸控事件：同一段手指軌跡，經典版錄的和這裡（按鍵 → 戰場核心 → 飛行）比。兩種版面、左右對調都跑。
// 比的是推桿量（差 0.02 以內）與 1 秒後的坡度（方向相同、差 2 度以內）；基準 classic/touch.json 照抄自試搬。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { baseline } from './rig.mjs';
const HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%;overflow:hidden}#r{position:absolute;inset:0}</style><div id="r"></div>';
const FOUR = [['右 0.5', 0.5, 0], ['右滿', 1.1, 0], ['左 0.7 上 0.3', -0.7, -0.3], ['下 0.8', 0, 0.8]], WAS = baseline('touch');
let web, browser;
before(async () => { web = await serve((p) => (p === '/pad' ? { body: HTML, type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null)); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
async function open(airLayout, mirror) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.stack)); p.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); }); await p.goto(`${web.url}/pad`);
  await p.evaluate(async (o) => {
    const [A, { DEFAULTS }] = await Promise.all(['/test/air/stage.js', '/engine/save/settings.js'].map((f) => import(f))), all = await A.load(location.origin), settings = { ...DEFAULTS, control: { ...DEFAULTS.control, ...o } }; let b, pad, t = 0;
    /** 走幾步，手指一直在 */ const go = (n) => { for (let i = 0; i < n; i++) { b.step(1); t += 1 / 60; pad.frame({ snap: b.snapshot(), dt: 1 / 60, alpha: 1 }, t); } };
    window.g = {
      look: [], fresh() { pad?.close(); b = A.battle(all); pad = A.pad(all, b, { root: document.getElementById('r'), settings, onLook: (y, q, end) => { if (!end) window.g.look.push([y, q]); } }); go(90); }, go, box: (id) => { const x = pad.input.now.boxes[id]; return [x.x + x.w / 2, x.y + x.h / 2, Math.max(x.w, x.h) / 2]; },
      read() { const u = b.snapshot().units.get(A.ME), [x, y, z, w] = u.rot, q = pad.input.now.steer; return { steer: q && { ...q }, bank: Math.atan2(-2 * (x * y + w * z), 1 - 2 * (x * x + z * z)) * 180 / Math.PI, vy: u.vel[1], thr: u.aux.throttle, acts: b.log().entries.filter((e) => e.kind === 'action').map((e) => `${e.a}${e.up ? '↑' : ''}`) }; },
    };
    window.g.fresh();
  }, { airLayout, mirror });
  const cdp = await ctx.newCDPSession(p), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  /** 瀏覽器把滑動併到下一格才送，等兩格再讀 */ const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const drag = async (x, y, dx, dy, n) => { await p.evaluate(() => window.g.fresh()); await send('touchStart', [[1, x, y]]); for (let i = 1; i <= n; i++) await send('touchMove', [[1, x + (dx * i) / n, y + (dy * i) / n]]); await settle(); const v = await p.evaluate(() => { window.g.go(60); return window.g.read(); }); await send('touchEnd', []); return v; };
  return { p, send, settle, drag, box: (id) => p.evaluate((i) => window.g.box(i), id), close: async () => { assert.deepEqual(bad, []); await ctx.close(); } };
}
const near = (t, name, v, was, [x, y]) => {
  assert.ok(v.steer, `${name}：沒有推到`); const d = Math.max(Math.abs(v.steer.x / 127 - x), Math.abs(v.steer.y / 127 - y)), b = Math.abs(v.bank - was.bank); t.diagnostic(`${name}：推桿差 ${d.toFixed(4)}，1 秒後坡度 ${v.bank.toFixed(2)}（經典版 ${was.bank.toFixed(2)}）`);
  assert.ok(d < 0.02, `${name}：推桿差 ${d}`); assert.ok(b < 2, `${name}：坡度差 ${b}`); assert.ok(Math.abs(was.bank) < 1 || Math.sign(v.bank) === Math.sign(was.bank), `${name}：方向相反`); assert.ok(Math.abs(was.vy) < 5 || Math.sign(v.vy) === Math.sign(was.vy), `${name}：上下相反`);
};
for (const [layout, zh] of [['classic', '經典'], ['unified', '一致']]) for (const mirror of [false, true]) test(`${zh}版面${mirror ? '，左右對調' : ''}：手指軌跡和經典版比；三指互不影響`, async (t) => {
  const g = await open(layout, mirror), [cx, cy, r] = await g.box('STICK');
  for (const [i, [name, dx, dy]] of FOUR.entries()) { const w = WAS.res[i], v = await g.drag(cx, cy, dx * r, dy * r, 6); near(t, name, v, w, [w.x, -w.y]); assert.equal(v.steer.as, 'stick'); }
  if (layout === 'classic') { const v = await g.drag(mirror ? 644 : 200, 200, 60, 0, 4); near(t, '左半邊直接搖桿滑右 60 像素', v, WAS.dir, [WAS.dir.sx, WAS.dir.sy]); assert.equal(v.steer.as, 'direct'); }
  // 三指：轉彎、加油門、看旁邊，一根一根放
  await g.p.evaluate(() => { window.g.fresh(); window.g.look.length = 0; }); const bar = layout === 'classic', [px, py, half] = await g.box(bar ? 'SLIDER' : 'P2'), A = [1, cx + r * 0.6, cy], P = [2, px, py], at = (k) => [2, px, bar ? py - (half * k) / 4 : py], P2 = at(4), L = [3, mirror ? 334 : 510, 110], L2 = [3, mirror ? 294 : 550, 100], thr = (await g.p.evaluate(() => window.g.read())).thr, tick = async () => { await g.settle(); return g.p.evaluate(() => { window.g.go(20); return { ...window.g.read(), look: window.g.look.length }; }); };
  await g.send('touchStart', [[1, cx, cy]]); await g.send('touchMove', [A]); await g.send('touchStart', [A, P]); for (let k = 1; k <= 4; k++) await g.send('touchMove', [A, at(k)]); await g.send('touchStart', [A, P2, L]); await g.send('touchMove', [A, P2, L2]); const three = await tick(); assert.ok(three.steer?.x > 30, '轉彎'); assert.ok(three.thr > thr + 0.05, `油門 ${thr} → ${three.thr}`); assert.ok(three.look > 0, '看旁邊');
  await g.send('touchEnd', [P2]); const two = await tick(), later = await tick(); assert.ok(later.steer?.x > 30, '放開油門後還在轉'); assert.equal(later.thr, two.thr); await g.send('touchEnd', []); const none = await tick(); assert.equal(none.steer, null); assert.equal(none.acts.at(-1), 'steer↑'); await g.close();
});
