// 真的瀏覽器裡：開不起來、壞在半路、離開與接著打、直的拿、畫面中斷、改設定。每一條自己開一份外殼
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { open } from './page.mjs';
/** @type {import('playwright').Browser} */ let browser; /** @type {Awaited<ReturnType<typeof open>>} */ let x;
before(async () => { browser = await launch(); x = await open(browser, { plain: true, bench: true, size: { width: 480, height: 260 } }); });
after(async () => { await browser?.close(); await x?.web.close(); });
/** 在頁面裡跑，`T`＝`bench.js` 給的那幾支 */
const run = (/** @type {(T: any) => any} */ f) => x.page.evaluate(`(async () => { const T = await import('/test/shell/bench.js'); return (${f})(T); })()`);

test('契約第 2 節的座位包範例：原樣貼上就開得起來，開打前藏著', async () => {
  const got = await run(async (T) => {
    const text = await (await fetch('/engine/CONTRACT.md')).text(), code = text.split('// seats/example/index.js')[1].split('```')[0], { seat } = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    let early = ''; const s = T.make({ seats: { air: { seat: 'air', create(spec, api) { const p = seat.create(spec, api); early = getComputedStyle(document.querySelector('.pk')).visibility; return p; } } } });
    await s.shell.start(T.PICK); await s.go(); s.shell.frame(0.02); return { state: s.shell.flow.state, notes: s.shell.notes.filter((n) => !/^text/.test(n)), early, now: getComputedStyle(document.querySelector('.pk')).visibility };
  });
  assert.equal(got.state, 'fight', got.notes.join('\n')); assert.equal(got.early, 'hidden'); assert.equal(got.now, 'visible'); assert.deepEqual(got.notes.filter((n) => /widget|seat|座位/.test(n)), []);
});

test('開不起來：載入頁說開不起來（不怪網路）、給重試與回時間線、寫進紀錄；座位壞在一開始也不會偷偷開打', async () => {
  const got = await run(async (T) => {
    const a = T.make({ behaviors: {} }), begun = a.shell.start(T.PICK); await T.until(() => a.keys().includes('load.retry')); const words = a.text(), keys = a.keys(), notes = [...a.shell.notes]; a.tap('load.retry'); await T.until(() => a.shell.notes.length > notes.length && a.keys().includes('load.retry')); a.tap('ui.home'); await begun; await T.until(() => a.homes.length); const left = a.shell.flow.state, page = a.text();
    const off = T.make({ models: { row: () => ({ id: 'x', flags: {}, layers: { near: { file: 'none.glb', bytes: 1 } }, tex: {} }), asset: (f) => `/nowhere/${f}` } }); void off.shell.start(T.PICK); await T.until(() => off.keys().includes('load.retry')); const net = off.text();
    const b = T.make({ seats: { air: { seat: 'air', create: (s, api) => ({ ...T.air.create(s, api), start() { throw new Error('壞'); } }) } } }); await b.shell.start(T.PICK); await T.wait(3500); b.run(30); return { words, keys, notes, left, page, net, broken: b.text(), step: b.step(), state: b.shell.flow.state, count: !!b.root.querySelector('.pp-count') };
  });
  assert.match(got.words, /開不起來/); assert.doesNotMatch(got.words, /網路/); assert.deepEqual(got.keys, ['load.retry', 'ui.home']); assert.match(got.notes.join(), /battle：/); assert.equal(got.left, 'idle'); assert.doesNotMatch(got.page, /開不起來/); assert.match(got.net, /網路/);
  assert.match(got.broken, /出了問題/); assert.equal(got.state, 'broken'); assert.ok(got.step <= 1, String(got.step)); assert.equal(got.count, false);
});

test('打到一半離開，存檔還在：暫停頁、壞掉的卡都一樣；在結算頁離開才清掉', async () => {
  const got = await run(async (T) => {
    const has = async (s) => { await T.wait(300); const l = await s.save.latest(); return [!!l.save, !!l.run]; }, out = {}; let s = await T.begin(); s.run(30); const at = s.step(); s.shell.pause(); s.tap('home'); await T.until(() => s.homes.length); out.pause = await has(s); out.idle = s.shell.flow.state;
    out.back = await s.shell.resume(); out.same = s.step() === at; s.shell.flow.battle.advance = undefined; s = await T.begin(); s.shell.base.look = () => { throw new Error('壞'); }; await T.until(() => { s.run(1); return s.shell.flow.state === 'broken'; }); out.said = s.text(); s.tap('home'); await T.until(() => s.homes.length); out.broken = await has(s);
    s = await T.begin(); await s.finish(); out.result = await has(s); s.tap('home'); await T.until(() => s.homes.length); out.after = await has(s); return out;
  });
  assert.deepEqual(got.pause, [true, true]); assert.equal(got.idle, 'idle'); assert.deepEqual(got.back, { at: 'here', why: '' }); assert.ok(got.same); assert.match(got.said, /出了問題/); assert.deepEqual(got.broken, [true, true]); assert.deepEqual(got.result, [false, true]); assert.deepEqual(got.after, [false, false]);
});

test('接著打說得清楚：換了版本從開頭來，畫面提示一句；路線不在了、什麼都沒有，各有原因', async () => {
  const got = await run(async (T) => {
    const out = {}; let s = await T.begin(); s.run(40); await s.shell.flow.keep(); s = T.make({ engine: '9.9.9' }); out.old = await s.shell.resume(); out.notes = [...s.shell.notes]; await s.go(); s.shell.frame(0.02); out.words = s.text(); out.step = s.step();
    const run = { ...s.shell.flow.run, chain: 'gone' }; await s.shell.flow.quit(); await s.save.putRun(run); out.gone = await s.shell.resume(); out.why = s.shell.notes.at(-1); await s.save.clearBattle(); out.none = await s.shell.resume(); return out;
  });
  assert.deepEqual(got.old, { at: 'seg', why: 'engine' }); assert.ok(got.notes.some((n) => n.startsWith('resume：engine'))); assert.match(got.words, /從這一段的開頭/); assert.ok(got.step < 30); assert.deepEqual(got.gone, { at: 'none', why: 'gone' }); assert.match(got.why, /gone 已經不在/); assert.deepEqual(got.none, { at: 'none', why: 'none' });
});

test('停在結算頁關掉再開：結算頁回得來，戰績不會多記一次', async () => {
  const got = await run(async (T) => { let s = await T.begin(); await s.finish(); const r = s.save.records()[0]; await T.wait(200); const first = s.save.times(r.key), at = []; for (let i = 0; i < 2; i++) { s = T.make(); at.push(await s.shell.resume(), s.shell.flow.state, s.save.times(r.key)); } return { key: r.key, first, at }; });
  assert.equal(got.key, '_trial.first/a/pilot/breakthrough/r0/normal'); assert.deepEqual(got.at, [{ at: 'seg', why: '' }, 'result', got.first, { at: 'seg', why: '' }, 'result', got.first]);
});

test('沉沒片子播到一半離開：那一條跟著收掉，關掉以後畫面上什麼都不剩', async () => {
  const got = await run(async (T) => {
    let s = await T.begin(); const film = (o) => Object.defineProperty(s.shell.flow.place.sink, 'cine', { configurable: true, get: () => o }), low = () => [...s.root.querySelectorAll('.pp-low')].map((e) => e.textContent); film({ state: 'play', say: { key: 'sink.later', n: 4 } }); s.run(1); const on = low(), hid = getComputedStyle(document.querySelector('.pk')).visibility;
    s.shell.pause(); s.tap('home'); const off = low(); await T.until(() => s.homes.length); s = await T.begin(); film({ state: 'play', say: { key: 'sink.later', n: 4 } }); s.run(1); const again = low().length; s.shell.close(); return { on, hid, off, again, left: [...s.root.children].map((e) => e.outerHTML.slice(0, 80)) };
  });
  assert.deepEqual(got.on, ['4 分鐘後跳過']); assert.equal(got.hid, 'hidden'); assert.deepEqual(got.off, []); assert.equal(got.again, 1); assert.deepEqual(got.left, []);
});

test('直的拿：停著；轉回來倒數完才走，暫停頁開著就等玩家', async () => {
  const see = () => run(async (T) => { const s = globalThis.held; await T.wait(150); const a = s.step(); s.run(20); return { moved: s.step() - a, by: s.shell.flow.battle.snapshot().pausedBy, count: !!s.root.querySelector('.pp-count') }; }), turn = (w, h) => x.page.setViewportSize({ width: w, height: h });
  await run(async (T) => { globalThis.held = await T.begin(); }); await turn(260, 480); assert.deepEqual(await see(), { moved: 0, by: 'pause', count: false }); await turn(480, 260); assert.deepEqual(await see(), { moved: 0, by: 'pause', count: true });
  const after = await run(async (T) => { const s = globalThis.held, a = s.step(); await T.wait(3400); s.run(20); return s.step() - a; }); assert.ok(after > 5); await run(() => { globalThis.held.shell.pause(); }); await turn(260, 480); await see(); await turn(480, 260); assert.deepEqual(await see(), { moved: 0, by: 'pause', count: false });
  await run(() => { globalThis.held.shell.close(); });
});

test('畫面中斷：寫「正在恢復畫面」、停著；救回來倒數三秒才走；一分鐘內救不回來第二次，請玩家重開，進度存著', async () => {
  const got = await run(async (T) => {
    const s = await T.begin(), gl = document.getElementById('c').getContext('webgl2'), cut = gl.getExtension('WEBGL_lose_context'), out = {}; cut.loseContext(); await T.until(() => s.root.querySelector('.pp-low')); out.lost = s.text(); const a = s.step(); s.run(10); out.still = s.step() - a;
    cut.restoreContext(); await T.until(() => s.root.querySelector('.pp-count')); out.count = s.root.querySelector('.pp-count').textContent; s.run(10); out.wait = s.step() - a; await T.until(() => !s.root.querySelector('.pp-count')); s.run(10); out.go = s.step() - a; out.clean = !s.root.querySelector('.pp-low');
    sessionStorage.setItem('ironfleet_lost_at', String(Date.now())); cut.loseContext(); await T.until(() => s.keys().includes('reload')); out.dead = s.text(); await T.wait(200); out.saved = !!(await s.save.latest()).save; cut.restoreContext(); await T.wait(300); s.shell.close(); out.left = s.root.children.length; return out;
  });
  assert.equal(got.left, 0); assert.match(got.lost, /正在恢復畫面/); assert.equal(got.still, 0); assert.equal(got.count, '3'); assert.equal(got.wait, 0); assert.ok(got.go > 5); assert.ok(got.clean); assert.match(got.dead, /畫面救不回來/); assert.equal(got.saved, true);
});

test('改設定：畫質、省流量按「繼續」就換好，停在同一刻；沒改就不重開；存進手機', async () => {
  const got = await run(async (T) => {
    const s = await T.begin(), out = {}, back = () => { s.tap('close'); s.tap('pause.resume'); }, same = async (was, at) => { await T.until(() => s.shell.base !== was && s.shell.flow.state === 'fight'); const step = s.step() - at; await T.until(() => { s.run(1); return s.step() > at; }); return step; }; s.run(20);
    /** 背景可不可以抓超過上限的一份：省流量開著就不行 */ const big = () => { const b = s.shell.base.background; b.want('big', 60 * 1048576, () => 0, async () => {}); return b.state('big'); };
    let was = s.shell.base, at = s.step(); out.free = big(); s.shell.pause(); s.tap('pause.settings'); s.tap('tab.view'); s.tap('low', 'view.quality'); out.yet = s.shell.base === was; back(); out.step = await same(was, at); out.view = [was.quality.res, s.shell.base.quality.res, was.quality.shadow, s.shell.base.quality.shadow]; out.kept = s.save.settings().view.quality;
    s.save.setSettings({ view: { quality: 'auto' } }); was = s.shell.base; at = s.step(); s.shell.pause(); s.tap('pause.settings'); s.tap('tab.data'); s.tap('true', 'data.saver'); back(); out.saver = await same(was, at); out.capped = big(); was = s.shell.base; s.shell.pause(); s.tap('pause.resume'); await T.wait(300); out.once = s.shell.base === was;
    s.save.setSettings({ data: { saver: false } }); s.shell.flow.redo(); await T.until(() => s.shell.base !== was && s.shell.flow.state === 'fight'); out.auto = s.shell.base.quality.res; s.shell.close(); return out;
  });
  assert.ok(got.yet); assert.equal(got.step, 0); assert.equal(got.saver, 0); assert.notEqual(got.free, 'wait'); assert.equal(got.capped, 'wait'); assert.ok(got.once, '沒改就不重開'); assert.equal(got.kept, 'low'); assert.ok(got.view[1] < got.view[0] || got.view[3] !== got.view[2], got.view.join()); assert.equal(got.auto, got.view[0]);
});

test('色盲用的顏色、音量改了，這一場馬上照新的，不用重開', async () => {
  const got = await run(async (T) => {
    const s = await T.begin(), was = s.shell.base, css = document.querySelector('.pk').previousSibling.textContent, heard = [], real = was.sound.volume; was.sound.volume = (v) => { heard.push(1); real(v); }; s.shell.pause(); s.tap('pause.settings'); s.tap('tab.access'); s.tap('true', 'access.colorBlind');
    const out = { css: document.querySelector('.pk').previousSibling.textContent !== css, heard: heard.length, same: s.shell.base === was }; s.save.setSettings({ access: { colorBlind: false } }); return out;
  });
  assert.ok(got.heard); assert.ok(got.css); assert.ok(got.same);
});

test('切到背景再回來：出暫停頁，不自己走', async () => {
  const got = await run(async (T) => { const s = await T.begin(), hide = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }; hide(true); await T.wait(200); const kept = !!(await s.save.latest()).save; hide(false); const a = s.step(); s.run(20); const out = { kept, keys: s.keys(), moved: s.step() - a }; s.tap('pause.resume'); await T.wait(3300); s.run(10); out.go = s.step() - a; return out; });
  assert.ok(got.kept); assert.ok(got.keys.includes('pause.resume')); assert.equal(got.moved, 0); assert.ok(got.go > 5);
});

test('提示條上收場的鍵由外殼收：返航、結算是離開，重來是重來這一段；不直接送模擬', async () => {
  await x.page.setViewportSize({ width: 844, height: 390 }); // 太小的畫面放不下臨時鍵
  const got = await run(async (T) => {
    const s = await T.begin(), f = s.shell.flow, pad = f.place.pad, snap = f.battle.snapshot, sent = [], act = f.battle.act, asked = []; f.battle.snapshot = () => { const x = snap(); for (const k of ['tmp.return', 'tmp.result', 'tmp.retry']) x.player.keys[k] = { why: '' }; return x; }; f.battle.act = (a, ...x) => { sent.push(a); return act(a, ...x); }; f.leave = () => { asked.push('leave'); return ''; }; f.redo = () => { asked.push('redo'); };
    for (const k of ['tmp.return', 'tmp.result', 'tmp.retry']) { pad.unprompt(); pad.prompt({ text: 'hint.ask', priority: 1, tmp: k }); s.shell.frame(0.02); await T.wait(700); s.shell.frame(0.02); const b = pad.input.now.boxes.HINT, t = performance.now() / 1000; pad.input.down(9, b.x + b.w - 20, b.y + b.h / 2, t); pad.input.up(9, b.x + b.w - 20, b.y + b.h / 2, t + 0.05); asked.push(pad.input.now.tmp); await T.wait(1200); }
    return { asked, sent: sent.filter((a) => a.startsWith('tmp')) };
  });
  assert.deepEqual(got.asked, ['leave', 'tmp.return', 'leave', 'tmp.result', 'redo', 'tmp.retry']); assert.deepEqual(got.sent, []); await x.page.setViewportSize({ width: 480, height: 260 });
});

test('好幾段的路線：組開場疊前面幾段的那一支，用頁面交進來的', async () => {
  const got = await run(async (T) => { const { ALONE } = await import('/engine/shell/flow.js'), asked = [], s = T.make({ route: { ...ALONE, chainState: (...a) => { asked.push(a[0].chain); return ALONE.chainState(...a); } } }); await s.shell.start(T.PICK); return { asked, state: s.shell.flow.state }; }); assert.deepEqual(got, { asked: ['one'], state: 'fight' });
});

test('出擊前的題目照戰役檔畫：標題、選項、代價，建議的是檔裡寫的預設；選了就開', async () => {
  const got = await run(async (T) => { const c = structuredClone(T.campaign); c.choices[0].default = 'side'; const s = T.make({ campaign: c }); void s.shell.start({ ...T.PICK, scene: 'b', chain: 'ways' }); await T.until(() => s.keys().includes('high')); const out = { words: s.text(), best: s.root.querySelector('.pp-foot .best').dataset.key }; s.tap('high'); await T.until(() => s.shell.flow.state === 'fight'); out.picked = s.shell.flow.run.path[0].picked; return out; });
  assert.match(got.words, /從/); assert.doesNotMatch(got.words, /trial\.|choice\./); assert.equal(got.best, 'side'); assert.equal(got.picked, 'high');
});

test('關掉：底座、按鍵層、每一格都停；再開一份照樣能玩', async () => {
  const got = await run(async (T) => { const s = await T.begin(), base = s.shell.base, real = base.close, n = []; base.close = () => { n.push('base'); real(); }; s.shell.close(); s.shell.close = () => {}; const left = s.root.children.length, t = await T.begin(); return { n, left, state: t.shell.flow.state }; });
  assert.deepEqual(got, { n: ['base'], left: 0, state: 'fight' });
});

test('整頁沒有沒接住的例外', () => assert.deepEqual(x.bad.filter((b) => !/GPU stall|GL Driver|WebGL|Failed to load resource|CONTEXT_LOST|Context Lost|Context Restored/i.test(b)), []));
