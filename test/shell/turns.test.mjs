// 外殼走一場的每一個岔路：開不起來、壞在半路、選擇、好幾段的路線、記戰績、離開後接回來。不開瀏覽器
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../engine/core/index.js';
import { leaving } from '../../engine/padkit/leave.js';
import { ALONE } from '../../engine/shell/flow.js';
import { keyOf, scoreOf } from '../../engine/shell/result.js';
import { enter, fill, mark, openRun } from '../../engine/shell/run.js';
import { PICK } from './content.js';
import { play, rig, settle } from './rig.mjs';
const boom = () => { throw new Error('壞'); }, WAYS = { ...PICK, scene: 'b', chain: 'ways' };
const start = async (r, pick = PICK) => { await r.flow.begin(openRun(pick)); await settle(); return r; }, run = (flow, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) flow.frame(dt); };
/** 同一場戰鬥，只換掉其中幾支 */
const twist = (b, over) => Object.create(b, Object.fromEntries(Object.entries(over).map(([k, value]) => [k, { value }])));
/** 按離開，等到收場 */
const leave = async (flow) => { run(flow, 30); assert.equal(flow.leave(), ''); for (let i = 0; i < 900 && flow.state === 'fight'; i++) flow.frame(1 / 60); await settle(); await settle(); };

test('開不起來：組開場、開戰、坐進去、第一格，哪一步壞了都留在載入頁問；重試成功照開，不重試就沒在打', async () => {
  const ways = {
    setup: (once) => ({ build: (real) => (r) => { once(); return real(r); } }), battle: (once) => ({ battle: (real) => (...a) => { once(); return real(...a); } }),
    sit: (once) => ({ battle: (real) => (...a) => { const b = real(...a); try { once(); } catch { return twist(b, { sit: () => 'taken' }); } return b; } }), 'stage.start': (once) => ({ place: { start() { once(); } } }),
  };
  for (const [where, make] of Object.entries(ways)) for (const yes of [true, false]) {
    let n = 0; const notes = [], asked = [], ready = [], r = rig({ draft: false, note: (w) => notes.push(w), hook: make(() => { if (!n++) boom(); }), ui: { failed: async (_e, w) => { asked.push(w); return yes; }, ready: () => ready.push(1) } });
    await r.flow.begin(openRun(PICK)); assert.deepEqual([where, r.flow.state, asked, notes, ready.length], [where, yes ? 'fight' : 'idle', [where], [where], yes ? 1 : 0]); if (yes) assert.ok(r.flow.battle.snapshot().player.unit); else assert.equal(r.flow.battle, null);
    assert.equal(r.log.filter((x) => x === 'open').length - r.log.filter((x) => x === 'close').length, yes ? 1 : 0, '開幾個收幾個');
  }
  await assert.rejects(rig({ hook: { build: () => boom } }).flow.begin(openRun(PICK)), /壞/, '草稿模式直接停');
});

test('座位一開始就壞：出卡以後停著，不倒數、模擬不往前；選重來就好', async () => {
  let bad = true; let drawn = 0; const told = [], ready = [], stage = { async open(setup, x) { return { setup, start() { if (bad) x.broken('seat.x', new Error('壞')); }, frame() { drawn++; }, end() {}, close() {} }; } };
  const r = await start(rig({ draft: false, stage, ui: { broken: (w) => told.push(w), ready: () => ready.push(1) } })); assert.equal(r.flow.state, 'broken'); assert.deepEqual([told, ready], [['seat.x'], []]);
  const at = r.flow.battle.snapshot().step; run(r.flow, 120); assert.equal(r.flow.battle.snapshot().step, at); assert.equal(r.shelf.has('seg-start'), false); assert.equal(drawn, 0, '壞了就不再叫場面');
  bad = false; r.flow.redo(); await settle(); await settle(); assert.equal(r.flow.state, 'fight'); assert.equal(ready.length, 1);
});

test('什麼時候存：選完、開打、暫停、中途離開各存一次，兩格輪流寫；換一段以後暫停照樣停得住', async () => {
  const kept = [], save = { async putRun(r) { kept.push(r.path.length); return true; }, async putBattle(k) { kept.push(k); return true; }, async clearBattle() { kept.push('clear'); } }, r = await start(rig({ save, ui: { choose: async () => 'high' } }), WAYS); assert.deepEqual(kept, [1, 2, 'seg-start']); kept.length = 0;
  run(r.flow, 5); r.flow.pause(true); r.flow.pause(false); r.flow.pause(true); assert.deepEqual(kept, ['auto-a', 'auto-b']); r.flow.redo(); await settle(); await settle(); kept.length = 0; run(r.flow, 5); r.flow.pause(true); const at = r.flow.battle.snapshot(), step = at.step; assert.equal(at.pausedBy, 'pause'); run(r.flow, 20); assert.equal(r.flow.battle.snapshot().step, step);
  r.flow.pause(false); run(r.flow, 5); kept.length = 0; await r.flow.quit(); assert.equal(kept.length, 1); assert.match(kept[0], /^auto/); await start(r); run(r.flow, 5); kept.length = 0; await r.flow.quit({ forget: true }); assert.deepEqual(kept, ['clear']);
});

test('畫面壞一格：記一次、照樣打、照樣結算；連壞三格：停下來給重來', async () => {
  let bad = 0; const notes = [], told = [], r = await start(rig({ draft: false, note: (w) => notes.push(w), place: { frame() { if (bad-- > 0) boom(); } }, ui: { broken: (w) => told.push(w) } }));
  bad = 2; run(r.flow, 3); bad = 2; run(r.flow, 5); assert.equal(r.flow.state, 'fight', '中間好過就重算'); assert.deepEqual(notes, ['stage.frame', 'stage.frame']); await leave(r.flow); assert.equal(r.flow.state, 'result');
  bad = 9; run(r.flow, 5); assert.equal(r.flow.state, 'result', '已經結算了就不再出卡'); r.flow.redo(); await settle(); await settle(); notes.length = 0; bad = 3; run(r.flow, 60);
  assert.equal(r.flow.state, 'broken'); assert.deepEqual(told, ['stage.frame']); assert.deepEqual(notes, ['stage.frame', 'stage.frame']);
});

test('同一份結果只記一次戰績：停在結算頁關掉、重開、再接回來，不會再記；重來打完的是另一份', async () => {
  let kept; const save = { marked: () => kept, record: (_c, _r, id) => { kept = id; ids.push(id); } }, ids = [], a = await start(rig(save)); await leave(a.flow); assert.equal(ids.length, 1);
  for (let i = 0; i < 2; i++) { const b = rig(save); await b.flow.begin(structuredClone(a.shelf.get('run'))); assert.equal(b.flow.state, 'result'); assert.ok(b.log.some((x) => x.startsWith('result:'))); } assert.equal(ids.length, 1);
  a.flow.redo(); await settle(); await settle(); await leave(a.flow); assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1]);
  const c = await start(rig()); await leave(c.flow); const d = rig(); await d.flow.begin(structuredClone(c.shelf.get('run'))); assert.equal(d.log.filter((x) => x.startsWith('record')).length, 1, '沒有地方記得的時候會再記：上面那兩次靠的就是 marked');
});

test('戰績的鍵：戰役/場次/角色/兵器/r幾倍/難度', () => {
  const r = enter(openRun({ campaign: 'p.c', scene: '10甲', chain: 'one', arms: 'historic', rampage: 3, difficulty: 'hard' }), { kind: 'seg', step: 's', seg: 's', roles: ['pilot'] }, { seed: 1, slots: { attackers: {} } });
  assert.equal(keyOf(r), 'p.c/10甲/pilot/historic/r3/hard'); assert.equal(keyOf({ ...r, rampage: 0, arms: 'breakthrough', difficulty: 'easy' }), 'p.c/10甲/pilot/breakthrough/r0/easy'); assert.ok(mark(r));
});
test('分數：輸了沒有底分，只算星', () => {
  const r = fill(enter(openRun(PICK), { kind: 'seg', step: 's', seg: 's', roles: ['p'] }, { seed: 1, slots: {} }), {}), w = { win: 1000, star: 500 };
  assert.deepEqual([scoreOf({ outcome: 'lose', total: 1 }, r, w), scoreOf({ outcome: 'win', total: 1 }, r, w), scoreOf({ outcome: 'partial', total: 0 }, r, w)], [500, 1500, 0]);
});

test('存檔接不上：回傳為什麼；接得上是空字串', async () => {
  const a = await start(rig()); run(a.flow, 60); const save = a.flow.battle.save(), kept = structuredClone(a.flow.run); assert.equal(await rig().flow.begin(kept, structuredClone(save)), '');
  assert.equal(await rig({ draft: false }).flow.begin(kept, { ...save, engine: 'old' }), 'save-engine'); assert.equal(await rig({ draft: false }).flow.begin(kept, { ...save, content: 'x' }), 'save-content');
});

test('場面重開一次：模擬停在同一刻，不重新坐、不重頭打', async () => {
  const r = await start(rig()); run(r.flow, 90); const was = r.flow.battle, at = was.snapshot().step, hash = was.hash(); await r.flow.renew(); assert.notEqual(r.flow.battle, was); assert.equal(r.flow.battle.snapshot().step, at); assert.equal(r.flow.battle.hash(), hash); assert.equal(r.flow.state, 'fight');
  await r.flow.quit(); await r.flow.renew(); assert.equal(r.flow.state, 'idle');
});

test('按過離開、在等結果的時候存檔再接回來：下緣那一條一樣', async () => {
  const bar = (f) => { const b = f.battle, s = b.snapshot(); return leaving({ closing: s.closing, why: (a) => b.why(a), left: f.left, mid: f.mid }); };
  const a = await start(rig()); run(a.flow, 30); a.flow.battle.act('target.next'); run(a.flow, 5); a.flow.battle.act('drop.main'); run(a.flow, 30); assert.equal(bar(a.flow), null); assert.equal(a.flow.leave(), ''); run(a.flow, 5);
  const was = bar(a.flow); assert.deepEqual(was, { text: 'leave.wait', keys: [{ do: 'now', text: 'leave.key.now' }] }); const b = rig(); await b.flow.begin(structuredClone(a.flow.run), structuredClone(a.flow.battle.save())); assert.deepEqual(bar(b.flow), was);
  assert.equal(b.flow.leave(), '', '再按一次＝現在結算'); run(b.flow, 400); await settle(); assert.equal(b.flow.state, 'result');
});

test('出擊前的選擇：照玩家挑的；沒有人選用戰役檔寫的預設，不是第一個；亂給的不會壞', async () => {
  const at = {}; for (const id of ['low', 'high', 'side']) { const r = await start(rig({ ui: { choose: async (n) => { assert.deepEqual(n.options, ['low', 'high', 'side']); return id; } } }), WAYS); assert.equal(r.flow.run.path[0].picked, id); const s = r.flow.battle.snapshot(); at[id] = String([...s.units.get(s.player.unit).pos].map((v) => Math.round(v / 100))); }
  assert.equal(new Set(Object.values(at)).size, 3); const r = rig(); r.campaign.choices[0].default = 'side'; await start(r, WAYS); assert.equal(r.flow.run.path[0].picked, 'side'); r.campaign.choices[0].default = 'low';
  assert.equal((await start(rig({ ui: { choose: async () => 'nope' } }), WAYS)).flow.state, 'fight');
});

test('這一段打完就存；已經不可能贏：選重來就重來這一段，選繼續就往下走', async () => {
  for (const pick of ['redo', 'go']) {
    const asked = [], r = await start(rig({ route: { ...ALONE, outlook: () => 'lost' }, hook: { battle: (real) => (...a) => { const b = real(...a); return twist(b, { result: () => { const x = b.result(); return x && { ...x, chain: 'next' }; } }); } }, ui: { lost: async () => { asked.push(r.shelf.get('run').path[0].result.outcome); return pick; } } }));
    await leave(r.flow); assert.deepEqual(asked, ['lose'], '問的時候結果已經存好了'); assert.equal(r.flow.state, pick === 'redo' ? 'fight' : 'result'); assert.equal(r.flow.run.path[0].restarts, pick === 'redo' ? 1 : 0);
  }
  const quiet = [], r = await start(rig({ ui: { lost: async () => { quiet.push(1); return 'go'; } } })); await leave(r.flow); assert.deepEqual(quiet, [], '後面沒有段了就不問');
});

test('整場重來帶著同樣的選擇：難度、兵器、題目以外的都不變', async () => {
  const r = await start(rig(), { ...PICK, difficulty: 'hard', challenges: [], variants: [], order: null }); await leave(r.flow); r.flow.again(); await settle(); await settle(); const { path, ...now } = r.flow.run; assert.equal(path.length, 1); assert.equal(path[0].result, null);
  assert.deepEqual(now, { schema: 1, campaign: PICK.campaign, scene: 'a', chain: 'one', arms: 'breakthrough', rampage: 0, difficulty: 'hard', challenges: [], variants: [], pickedOrder: null });
  // 無雙核心還開不了：看它有沒有原樣帶進下一份紀錄
  const seen = [], w = rig({ draft: false, hook: { build: () => (x) => { seen.push(x); boom(); } }, ui: { failed: async () => false } }); await start(w, { ...PICK, rampage: 3, difficulty: 'easy', challenges: ['c'], variants: ['v'], order: 'o' }); w.flow.again(); await settle(); await settle();
  assert.equal(seen.length, 2); for (const x of seen) assert.deepEqual([x.rampage, x.difficulty, x.challenges, x.variants, x.pickedOrder], [3, 'easy', ['c'], ['v'], 'o']);
});

test('快轉：同樣一格多跑幾步，關掉就回來；跳過：不畫，一口氣算到收場', async () => {
  const steps = (f, n) => { const a = f.battle.snapshot().step; run(f, n); return f.battle.snapshot().step - a; }, r = await start(rig()); run(r.flow, 30); r.flow.battle.act('target.next'); run(r.flow, 5); r.flow.battle.act('drop.main'); run(r.flow, 30); r.flow.leave(); run(r.flow, 5); /* 人離開座位、在等落地：這時候才給快轉 */ const one = steps(r.flow, 30); r.flow.fast(true); const many = steps(r.flow, 30); r.flow.fast(false); const back = steps(r.flow, 30);
  assert.ok(many > one * 1.9, `${one} → ${many}`); assert.ok(back <= one + 6, `${back}`);
  const s = await start(rig()); s.log.length = 0; s.flow.skip(); s.flow.frame(1 / 60); assert.ok(s.flow.battle.snapshot().step > 500); assert.equal(s.log.filter((x) => x === 'fire' || x === 'hit').length, 0, '跳過的時候事件不送去畫面'); s.flow.redo(); await settle(); await settle(); assert.ok(steps(s.flow, 3) < 10, '重來以後不再跳');
});

test('座位檔寫的自動分工：坐好以後送進模擬；接存檔時不重送', async () => {
  const sent = [], hook = { battle: (real) => (...a) => { const b = real(...a); return twist(b, { act: (x, v, up) => { if (x === 'auto') sent.push(v); return x === 'auto' ? '' : b.act(x, v, up); } }); } }, r = await start(rig({ autoOf: (s) => { assert.ok(s.player); return ['guns', 'throttle']; }, hook })); assert.deepEqual(sent, ['guns', 'throttle']);
  await r.flow.renew(); assert.equal(sent.length, 2);
});

test('好幾段的路線：核心 `makeRoute()` 給的五支，外殼每一支都收、都問它', async () => {
  const made = core.makeRoute({ resolve: (_r, B) => B, goalOf: () => null, swap: (n) => n, kinds: {} }); for (const k of Object.keys(ALONE)) assert.equal(typeof made[k], 'function', k); assert.ok(Object.keys(ALONE).includes('chainState'));
  const asked = new Set(), route = Object.fromEntries(Object.entries(ALONE).map(([k, f]) => [k, (...a) => { asked.add(k); return f(...a); }])), r = await start(rig({ route, hook: { battle: (real) => (...a) => { const b = real(...a); return twist(b, { result: () => { const x = b.result(); return x && { ...x, chain: 'next' }; } }); } } })); await leave(r.flow); r.flow.redo(); await settle(); await settle();
  assert.deepEqual([...asked].sort(), ['nextStep', 'outlook', 'redo', 'settleChain'], 'chainState 是組開場時用的，在瀏覽器那一支看'); await play(r.flow, 1);
});
