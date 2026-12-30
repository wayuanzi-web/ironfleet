// 真的把聲音算成波形再量：幾秒到、越遠越悶、警告響時壓低、音量四段、提示音多快。好不好聽這裡驗不到。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { DATA } from './rig.mjs';
let web, browser, page;
before(async () => {
  web = await serve(); browser = await launch(); page = await (await browser.newContext()).newPage(); page.setDefaultTimeout(120000); await page.goto(`${web.url}/page`);
  await page.evaluate(async D => {
    const { render } = await import('/test/fx/listen.js');
    /** 每 10 毫秒一格的音量 */ const steps = w => { const out = []; for (let i = 0; i + 441 <= w.length; i += 441) { let e = 0; for (let j = 0; j < 441; j++) e += w[i + j] ** 2; out.push(Math.sqrt(e / 441)); } return out; };
    window.go = async (sec, script, o = {}, wet = false) => { const [a, b] = await render({ ...D, ...o }, sec, script, () => wet), start = a.findIndex(v => Math.abs(v) > 2e-4) / 44100; return { a, b, start, steps: steps(a), rms: (x, y) => { let e = 0, n = 0; for (let i = Math.floor(x * 44100); i < y * 44100; i++, n++) e += a[i] ** 2; return Math.sqrt(e / n); }, high: (x, y) => { let e = 0, h = 0; for (let i = Math.floor(x * 44100) + 1; i < y * 44100; i++) { e += a[i] ** 2; h += (a[i] - a[i - 1]) ** 2; } return Math.sqrt(h / e); } }; };
    window.HE = (L, d, x = {}, y = {}) => L.boom('blast.he', d, { chargeKg: 240, medium: 'skin', mat: 'steel', ...x }, y);
  }, { table: DATA.table, scale: DATA.scale });
});
after(async () => { await browser?.close(); await web?.close(); });

test('波形真的在距離÷音速那一刻開始，差不到一格', async () => { const got = await page.evaluate(async () => { const out = []; for (const d of [340, 1700, 3000]) out.push([d, (await window.go(d / 340 + 1, [[0, L => window.HE(L, d)]])).start]); return out; }); for (const [d, s] of got) assert.ok(s - d / 340 > -0.002 && s - d / 340 <= 1 / 60 + 0.012, `${d} 公尺在 ${s} 秒`); });
test('越遠越小聲、越悶', async () => { const g = await page.evaluate(async () => { const out = []; for (const d of [100, 1000, 4000]) { const r = await window.go(d / 340 + 1.5, [[0, L => window.HE(L, d)]]); out.push([r.rms(r.start, r.start + 1), r.high(r.start, r.start + 0.3)]); } return out; }); assert.ok(g[0][0] > g[1][0] * 1.5 && g[1][0] > g[2][0] * 1.5 && g[2][0] > 5e-4, JSON.stringify(g)); assert.ok(g[0][1] > g[1][1] * 1.3 && g[1][1] > g[2][1] * 1.1, JSON.stringify(g)); });
test('水下兩聲：波形裡看得到兩個起頭，隔的時間照算式', async () => {
  const { steps, T } = await page.evaluate(async () => { const r = await window.go(3, [[0, L => L.boom('blast.depth', 300, { chargeKg: 130, medium: 'under', mat: 'water', depthM: 30 }, { wet: true })]], {}, true); return { steps: r.steps, T: 0 }; }), w = DATA.scale.water, want = w.bubbleT * Math.cbrt(130) / (30 + w.airM) ** (5 / 6) + T;
  const up = []; for (let i = 1; i < steps.length; i++) if (steps[i] > 0.02 && steps[i] > steps[i - 1] * 2.5 && (!up.length || i - up.at(-1) > 8)) up.push(i); assert.equal(up.length, 2, up.join()); assert.ok(Math.abs((up[1] - up[0]) / 100 - want) < 0.035, `${(up[1] - up[0]) / 100} 和 ${want}`);
});
test('警告音響時，爆炸聲自動壓低一半；警告自己不變', async () => {
  // 警告那一軌關到 0 還是照樣算「正在響」，這樣量到的只有爆炸聲
  const [quiet, ducked, alone, both] = await page.evaluate(async () => { const warn = L => L.sound.play('alert.lock', { bus: 'alert', loop: true }), go = async (list, alert) => { const r = await window.go(3, list, { volume: { alert, sfx: 3, music: 0, voice: 0 } }); return r.rms(1.5, 2.5); }, he = [1.2, L => window.HE(L, 30)]; return [await go([he], 0), await go([[0, warn], he], 0), await go([[0, warn]], 3), await go([[0, warn], [1.2, L => window.HE(L, 60000)]], 3)]; });
  assert.ok(ducked / quiet > 0.4 && ducked / quiet < 0.65, `${ducked / quiet}`); assert.ok(Math.abs(both / alone - 1) < 0.02);
});
test('音效音量四段照比例：爆炸聲與命中提示音一起變；警告音不受影響', async () => {
  const g = await page.evaluate(async () => { const out = []; for (const sfx of [0, 1, 2, 3]) { const v = { volume: { sfx, alert: 3, music: 0, voice: 0 } }, a = await window.go(5, [[0, L => window.HE(L, 1000)]], v), b = await window.go(0.5, [[0.1, L => L.ears.mark(['burst'])]], v), c = await window.go(1, [[0, L => L.sound.play('alert.incoming', { bus: 'alert' })]], v); out.push([a.rms(2.9, 4.9), b.rms(0, 0.5), c.rms(0, 0.5)]); } return out; });
  assert.equal(g[0][0], 0); assert.equal(g[0][1], 0); for (const [i, want] of [[1, 0.35], [2, 0.65]]) { assert.ok(Math.abs(g[i][0] / g[3][0] - want) < 0.06, `爆炸第 ${i} 段 ${g[i][0] / g[3][0]}`); assert.ok(Math.abs(g[i][1] / g[3][1] - want) < 0.06, `提示音第 ${i} 段 ${g[i][1] / g[3][1]}`); assert.ok(Math.abs(g[i][2] / g[3][2] - 1) < 0.01); }
});
test('命中提示音在 0.1 秒內出聲；四種波形都不同', async () => { const g = await page.evaluate(async () => { const out = []; for (const k of ['burst', 'pen', 'no-pen', 'dud']) { const r = await window.go(0.6, [[0.2, L => { L.ears.mark([k]); window.HE(L, 3000); }]]); out.push([k, r.start - 0.2, r.steps.map(x => x.toFixed(3)).join()]); } return out; }); for (const [k, s] of g) assert.ok(s >= 0 && s <= 0.05, `${k} ${s} 秒`); assert.equal(new Set(g.map(x => x[2])).size, 4); });
test('不破音：六十個一起、最近的就在旁邊，波形不超過 1', async () => { const top = await page.evaluate(async () => { const r = await window.go(4, Array.from({ length: 60 }, (_, i) => [i * 0.03, L => window.HE(L, 10 + i * 40, {}, { side: i, hand: i % 9 === 0 })])); let m = 0; for (const w of [r.a, r.b]) for (const v of w) m = Math.max(m, Math.abs(v)); return m; }); assert.ok(top > 0.2 && top <= 1.0, `${top}`); });
