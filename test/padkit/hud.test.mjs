// 抬頭顯示在真的瀏覽器裡：每個座位都畫得出來、字留在自己的框裡、點得到、臨時鍵、大地圖；順便量每一格多久（只列出，不擋）
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { DEFAULTS } from '../../engine/save/settings.js';
let web, browser, page, bad = [];
const HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><style>html,body{margin:0;height:100%;overflow:hidden;background:#2a4a5c}#r{position:absolute;inset:0}</style><div id="r"></div>';
const settings = { ...DEFAULTS, control: { ...DEFAULTS.control, stickAt: 'fixed' }, view: { ...DEFAULTS.view, font: 's' } };
before(async () => {
  web = await serve((p) => (p === '/pad' ? { body: HTML, type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null));
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  page.on('pageerror', (e) => bad.push(e.stack)); page.on('console', (m) => { if (/error|warning/.test(m.type()) && !/willReadFrequently/.test(m.text())) bad.push(m.text()); });
  await page.goto(`${web.url}/pad`);
  await page.evaluate(async (settings) => {
    const { loadAll, start, SEATS } = await import('/test/padkit/stage.js');
    Object.assign(window, { all: await loadAll(location.origin), SEATS });
    // 記下每一個字印在哪裡
    window.texts = [];
    const G = CanvasRenderingContext2D.prototype, fill = G.fillText;
    G.fillText = function (s, x, y, room) { const w = Math.min(this.measureText(s).width, room ?? Infinity), px = parseFloat(this.font.match(/([\d.]+)px/)[1]), l = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' ? x - w : x; window.texts.push({ s, l, r: l + w, t: y - px / 2, b: y + px / 2 }); fill.call(this, s, x, y, room); };
    window.boot = (o = {}) => {
      window.g?.pad.close(); window.clock = 100;
      const s = { ...settings, ...o.settings, control: { ...settings.control, ...o.settings?.control }, view: { ...settings.view, ...o.settings?.view }, access: { ...settings.access, ...o.settings?.access } };
      window.g = start(window.all, { root: document.getElementById('r'), seat: 'air/dive', ...o, settings: s });
      window.run = (sec = 0.2) => { for (let i = 0; i < Math.round(sec * 30); i++) window.g.frame(1 / 30, (window.clock += 1 / 30)); };
      window.run(); return window.g;
    };
    /** 前方多少公尺、偏多少弧度、多高 */
    window.P = (d, a = 0, y = 0) => { const m = window.g.battle.me; return [m.x + Math.sin(m.yaw + a) * d, y, m.z - Math.cos(m.yaw + a) * d]; };
  }, settings);
});
after(async () => { await browser?.close(); await web?.close(); });
/** 跑一段，最後不可以有任何錯誤 */
const run = async (fn, arg) => { bad = []; const out = await page.evaluate(fn, arg); assert.deepEqual(bad, []); return out; };

test('二十一個座位、兩種版面、三種字級、假語言：都畫得出來，狀態與任務條的字留在框裡，沒有缺字', async () => {
  const out = await run(() => {
    const out = [];
    for (const seat of window.SEATS) for (const airLayout of /^(air)/.test(seat) ? ['classic', 'unified'] : ['unified']) for (const [font, fakeLang] of [['s', false], ['l', false], ['xl', false], ['s', true]]) {
      const g = window.boot({ seat, fakeLang, settings: { control: { airLayout }, view: { font } } });
      if (g.spec.ruler) g.pad.widget('ruler', { value: 700, from: 0, to: 2000, ok: [600, 1000], last: 450, unit: 'alt' });
      window.texts.length = 0; window.run(0.3);
      const { STAT, BAR } = g.pad.input.now.boxes, at = `${seat} ${airLayout} ${font}${fakeLang ? ' 假' : ''}`;
      for (const b of [STAT, BAR].filter(Boolean)) for (const x of window.texts) {
        const cy = (x.t + x.b) / 2, inside = cy > b.y && cy < b.y + b.h && x.l >= b.x - 1 && x.l < b.x + b.w;
        if (inside && x.r > b.x + b.w + 1 && !/^\d+$/.test(x.s)) out.push(`${at}「${x.s}」超出 ${Math.round(x.r - b.x - b.w)}`);
      }
      if (!g.pad.hud.marks.at(0, 0, 9999)) out.push(`${at} 沒有標記`);
      out.push(...g.missed.map((m) => `${at} ${m}`));
    }
    return [...new Set(out)];
  });
  assert.deepEqual(out, []);
});
test('每一種零件都畫得出來，收回以後就沒了；13 種準星、每一種狀態都有名稱', async () => {
  const out = await run(async () => {
    const { RETICLES } = await import('/engine/padkit/draw/overlay.js'), { STAT_KINDS } = await import('/engine/padkit/draw/gauges.js');
    const g = window.boot({ settings: { access: { lessFlash: true } } }), { P } = window, out = [];
    const live = () => { const c = document.querySelector('.pk canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n = (n * 31 + d[i] + d[i - 1]) >>> 0; return n; };
    // 有沒有畫出東西看像素；一不一樣比「叫了哪些畫圖指令」，不比像素：瀏覽器讀過幾次像素以後會換一種畫法，邊緣的顏色會差一點
    const canvas = document.querySelector('.pk canvas'), G = CanvasRenderingContext2D.prototype; let calls = [];
    for (const n of ['moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'roundRect', 'fillRect', 'strokeText', 'fill', 'stroke']) { const old = G[n]; G[n] = function (...a) { if (this.canvas === canvas) calls.push(n, ...a, this.fillStyle, this.strokeStyle); return old.apply(this, a); }; }
    const same = () => { calls = []; still(); return calls.join(); };
    const still = () => { window.clock += 1 / 30; g.pad.frame({ snap: g.battle.snapshot(), dt: 0, alpha: 1 }, window.clock); return live(); };
    let base = 0; for (let i = 0; i < 12; i++) base = still();
    const plan = same();
    if (same() !== plan) out.push('不動的畫面自己會變');
    const each = { reticle: { lights: { speed: 'ok', alt: 'low', angle: 'high' } }, lead: { at: P(1500, 0.1, 700), from: P(1500, 0, 650), sec: 4, err: 20 }, odds: { text: 'demo.odds', args: { n: 6 } }, weaponCam: { mode: 'pip', text: 'demo.cam', args: { n: 1 }, sec: 6, miss: [30, -12] }, scope: { on: true, zoom: 4, fog: 0.3 }, tape: { marks: [{ deg: 20, kind: 'home' }] }, danger: { from: [{ deg: -90, sec: 5 }] } };
    for (const kind of ['route', 'weapon', 'fan', 'line', 'gates', 'rings', 'angle']) each[`path/${kind}`] = { kind, deg: 70, points: [P(600, 0, 800), P(900, 0.05, 750), P(1500, 0.1, 700)], sure: 2 };
    for (const style of ['ring', 'diamond', 'ship']) each[`lead/${style}`] = { at: P(1500, 0.1, 700), style };
    for (const style of RETICLES) each[`reticle/${style}`] = { style, spread: 12, hue: 'bad' };
    for (const [k, p] of Object.entries(each)) {
      const w = g.pad.widget(k.split('/')[0], p);
      let on = still(); for (let i = 0; i < 9; i++) on = still(); // 瞄準鏡 0.2 秒才全開
      if (on === base) out.push(`${k} 沒畫`);
      w.remove(); let off = ''; for (let i = 0; i < 10; i++) off = same();
      if (off !== plan) out.push(`${k} 收不掉`);
    }
    const missing = STAT_KINDS.filter((k) => !window.all.data.lang[`hud.stat.${k}`]);
    return { out, missing, n: [RETICLES.length, STAT_KINDS.length] };
  });
  assert.deepEqual(out.out, []); assert.deepEqual(out.missing, []); assert.equal(out.n[0], 13); assert.ok(out.n[1] >= 17);
});
test('提示條與臨時鍵：帶鍵的句子一直留著，出現 0.5 秒後才收；急的蓋過去再回來', async () => {
  const out = await run(async () => {
    const { tmpBox } = await import('/engine/padkit/input.js'), g = window.boot(), look = () => { const e = document.querySelector('.pk-h'); return e.classList.contains('on') ? `${e.className.match(/p\d/)[0]} ${e.textContent}` : ''; };
    const out = [], press = () => { const b = tmpBox(g.pad.input.now.boxes.HINT, false), n = g.battle.log.length; g.pad.input.down(9, b.x + b.w / 2, b.y + b.h / 2, window.clock); g.pad.input.up(9, window.clock); return g.battle.log.slice(n).map((x) => x.a).join(); };
    g.pad.prompt({ text: 'demo.hint.return', priority: 4, tmp: 'tmp.return' }); window.run(0.2); out.push(look(), press()); window.run(0.5);
    g.pad.prompt({ text: 'demo.hint.missile', args: { from: 150 }, priority: 1, sec: 1 }); window.run(0.1); out.push(look()); window.run(1.1); out.push(look(), press());
    g.pad.unprompt(); window.run(0.1); out.push(look());
    return out;
  });
  assert.deepEqual(out, ['p4 炸彈投完了', '', 'p1 右後方有飛彈，按干擾彈再急轉', 'p4 炸彈投完了', 'tmp.return', '']);
});
test('點畫面上的標記＝鎖定；大地圖點光點＝鎖定、點空的地方＝轉到那個方向；點大地圖不會開火也不會轉視角', async () => {
  const out = await run(() => {
    const g = window.boot({ seat: 'ship/captain' }), tap = (x, y) => { const n = g.battle.log.length; g.pad.input.down(3, x, y, window.clock); window.clock += 0.05; g.pad.input.up(3, window.clock); window.run(0.1); return g.battle.log.slice(n).map((e) => ({ a: e.a, v: e.v })); };
    const free = (() => { for (let y = 60; y < 330; y += 6) for (let x = 200; x < 640; x += 6) { const m = g.pad.hud.marks.at(x, y, 6); if (m && m.c.unit !== g.battle.snapshot().player.target.unit && !g.pad.input.now.slots.some((s) => { const b = g.pad.input.now.boxes[s.spot]; return b && x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8; })) return [x, y]; } return null; })();
    const one = free && tap(...free);
    g.battle.port.act('sys.map', 'open'); window.run(0.2);
    const open = g.pad.hud.big, east = (() => { for (let x = 560; x > 430; x -= 3) { const c = g.pad.hud.chart(x, 166, g.battle.snapshot()); if (c?.a === 'course.set') return tap(x, 166); } return null; })();
    const dot = (() => { for (let y = 20; y < 320; y += 4) for (let x = 230; x < 580; x += 4) { const c = g.pad.hud.chart(x, y, g.battle.snapshot()); if (c?.a === 'target.pick') return tap(x, y); } return null; })();
    return { one, open, east, dot };
  });
  assert.deepEqual(out.one?.map((e) => e.a), ['target.pick']); assert.ok(out.open);
  assert.deepEqual(out.east.map((e) => e.a), ['course.set']); assert.ok(out.east[0].v > 45 && out.east[0].v < 135, String(out.east[0].v));
  assert.deepEqual(out.dot.map((e) => e.a), ['target.pick']);
});
test('量每一格：24 個、48 個敵人，介面用幾毫秒（只列出，不擋）', async (t) => {
  for (const foes of [24, 48]) {
    const ms = await run((foes) => {
      const g = window.boot({ fake: { foes } }), { P } = window;
      g.pad.widget('lead', { at: P(1500, 0.1, 700), sec: 4 }); g.pad.widget('path', { kind: 'weapon', points: [P(300), P(800), P(1600)] }); g.pad.widget('odds', { text: 'demo.odds', args: { n: 6 } });
      const list = [];
      for (let i = 0; i < 240; i++) { g.battle.advance(1 / 60); const snap = g.battle.snapshot(), a = performance.now(); g.pad.frame({ snap, dt: 1 / 60, alpha: 1 }, (window.clock += 1 / 60)); if (i > 60) list.push(performance.now() - a); }
      list.sort((a, b) => a - b); return { avg: list.reduce((a, b) => a + b, 0) / list.length, p95: list[Math.floor(list.length * 0.95)] };
    }, foes);
    t.diagnostic(`${foes} 個敵人：平均 ${ms.avg.toFixed(2)}、95% 在 ${ms.p95.toFixed(2)} 毫秒以內（預設 2）`);
    assert.ok(Number.isFinite(ms.avg));
  }
});
