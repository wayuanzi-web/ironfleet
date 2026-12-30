// 真的瀏覽器裡：從開場走到結算、存檔接回、連換 10 段全部還回去。模型用方塊，不必先下載
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { open } from './page.mjs';
/** @type {import('playwright').Browser} */ let browser; /** @type {Awaited<ReturnType<typeof open>>} */ let x;
before(async () => { browser = await launch(); x = await open(browser, { plain: true, size: { width: 480, height: 260 } }); });
after(async () => { await browser?.close(); await x?.web.close(); });
const ask = (/** @type {any} */ f, /** @type {any} */ a) => x.page.evaluate(f, a);

test('開場：坐進去、倒數完才走、設定頁與暫停會停住', async () => {
  assert.equal(await ask(() => window.shell.flow.state), 'fight', x.bad.join('\n'));
  const go = await ask(async () => { const s = window.shell, step = () => s.flow.battle.snapshot().step; await new Promise((r) => setTimeout(r, 3400)); await window.frames(1); const a = step(); s.pause(); await window.frames(1); const b = step(); return { a, b, seated: s.flow.battle.snapshot().player?.unit, words: document.querySelector('#r').textContent }; });
  assert.ok(go.a > 30, `走了 ${go.a} 步`); assert.equal(go.b, go.a, '暫停時不走'); assert.ok(go.seated); assert.match(go.words, /繼續/);
});

test('切到背景會存，接著打回到同一刻', async () => {
  const got = await ask(async () => {
    const s = window.shell; s.go(); await new Promise((r) => setTimeout(r, 3400)); await window.frames(2);
    s.flow.keep(); await new Promise((r) => setTimeout(r, 300)); const was = s.flow.battle.snapshot(), step = was.step, pos = [...was.units.get(was.player.unit).pos];
    await s.flow.quit(); const why = await s.resume(), now = s.flow.battle?.snapshot(); return { why, step, pos, to: now?.step, at: now && [...now.units.get(now.player.unit).pos], state: s.flow.state };
  });
  assert.deepEqual(got.why, { at: 'here', why: '' }); assert.equal(got.state, 'fight'); assert.equal(got.to, got.step); assert.deepEqual(got.at, got.pos);
});

test('連換 10 段：網格、貼圖、聲音、監聽回到起點', async () => {
  const { out: list, from } = await ask(async () => {
    const s = window.shell, out = []; /** 還掛著的監聽。元素已經拿掉的跟著它一起沒了，不算 */ const live = new Set(), add = EventTarget.prototype.addEventListener, cut = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, f, o) { const x = { on: this, type, f }; if (!o?.once) live.add(x); o?.signal && add.call(o.signal, 'abort', () => live.delete(x), { once: true }); return add.call(this, type, f, o); };
    EventTarget.prototype.removeEventListener = function (type, f, o) { for (const x of live) if (x.on === this && x.type === type && x.f === f) live.delete(x); return cut.call(this, type, f, o); };
    const ears = () => [...live].filter((x) => !(x.on instanceof Node) || x.on.isConnected);
    // 前幾段模型還在陸續下載：等連著三段都一樣多，再開始算 10 段
    let from = -1; const calm = () => out.length > 2 && [1, 2].every((k) => out.at(-1).geo === out.at(-1 - k).geo && out.at(-1).tex === out.at(-1 - k).tex);
    for (let i = 0; i < 40 && (from < 0 || i <= from + 10); i++) { const old = s.flow.battle; s.flow.again(); for (let n = 0; n < 200 && !(s.flow.state === 'fight' && s.flow.battle && s.flow.battle !== old); n++) await new Promise((r) => setTimeout(r, 50)); s.go(); await new Promise((r) => setTimeout(r, 100)); await window.frames(0.5); s.frame(0.02); const m = s.base.view.renderer.info.memory; out.push({ state: s.flow.state, geo: m.geometries, tex: m.textures, ears: ears().length, who: ears().map((x) => `${x.on.constructor.name}.${x.type}`).join(' '), dom: document.querySelectorAll('#r *').length }); if (from < 0 && calm()) from = i; }
    return { out, from };
  });
  assert.ok(from >= 0, '一直沒有穩下來'); const first = list[from], last = list[from + 10]; assert.ok(list.every((l) => l.state === 'fight'), JSON.stringify(list.map((l) => l.state)));
  for (const k of ['geo', 'tex', 'ears', 'dom']) assert.ok(last[k] <= first[k], `${k}：${list.map((l) => l[k])} ${last.who}`);
});

test('整頁沒有紅字', () => assert.deepEqual(x.bad.filter((b) => !/GPU stall|GL Driver|WebGL/.test(b)), []));
