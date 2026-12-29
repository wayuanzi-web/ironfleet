// 按下到動作送出真的花幾毫秒：只列出，不擋（看機器快慢）。每日全套跑；要自己跑：FULL=1 node --test test/padkit/latency.full.test.mjs
// 會擋的在 touch.test.mjs，數的是隔幾格畫面
import { test } from 'node:test';
import { launch, serve } from '../base/serve.mjs';
import { DEFAULTS } from '../../engine/save/settings.js';
const FULL = process.env.GITHUB_WORKFLOW === 'check-full' || !!process.env.FULL;
test('按下到動作送出花幾毫秒（只列出）', { skip: !FULL && '每日全套才跑' }, async (t) => {
  const web = await serve((p) => (p === '/pad' ? { body: '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}#r{position:absolute;inset:0}</style><div id="r"></div>', type: 'text/html; charset=utf-8' } : null)), browser = await launch();
  try {
    const p = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage(), cdp = await p.context().newCDPSession(p);
    await p.goto(`${web.url}/pad`);
    const [x, y] = await p.evaluate(async (settings) => {
      const { loadAll, start } = await import('/test/padkit/page.js'), g = start(await loadAll(location.origin), { root: document.getElementById('r'), seat: 'air/dive', settings });
      let last = performance.now(), t0 = 0; window.took = [];
      requestAnimationFrame(function loop(now) { g.frame(Math.min(0.05, Math.max(0, (now - last) / 1000)), performance.now() / 1000); last = now; requestAnimationFrame(loop); });
      const port = g.battle.port, old = port.act;
      port.act = (a, v, up) => { if (a === 'fire.main' && !up) window.took.push(performance.now() - t0); return old(a, v, up); };
      document.querySelector('.pk-in').addEventListener('pointerdown', (e) => { t0 = e.timeStamp; }, true);
      const b = g.pad.input.now.boxes.W1; return [b.x + b.w / 2, b.y + b.h / 2];
    }, DEFAULTS);
    for (let i = 1; i <= 21; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForFunction((k) => window.took.length >= k, i); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(30); }
    const all = (await p.evaluate(() => window.took)).map(Math.round), rest = all.slice(1).sort((a, b) => a - b);
    t.diagnostic(`第一次（暖機）${all[0]} 毫秒；之後 20 次中間 ${rest[10]}、最慢 ${rest[19]}（預設 100，只列出）`);
  } finally { await browser.close(); await web.close(); }
});
