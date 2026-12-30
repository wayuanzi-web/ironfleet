// 不開瀏覽器走一場：開場、打、存、接回來、收場、結算、重來；換 10 段收得乾淨；壞掉的時候照失敗表
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUN_SCHEMA } from '../../engine/schema/index.js';
import { aided, openRun, SCHEMA } from '../../engine/shell/run.js';
import { PICK } from './content.js';
import { play, rig, settle } from './rig.mjs';
const count = (log, what) => log.filter((x) => x === what).length, start = async (r) => { await r.flow.begin(openRun(PICK)); await settle(); return r; };

test('整場紀錄的版本和格式那邊同一個數字', () => assert.equal(SCHEMA, RUN_SCHEMA));

test('打得沉、會結算、只記一次戰績、再打一次從頭來', async () => {
  const { flow, log, shelf } = await start(rig()); assert.equal(flow.state, 'fight'); assert.ok(shelf.has('seg-start'), '一開打就存一份');
  await play(flow, 400); assert.equal(flow.state, 'result'); assert.deepEqual(log.filter((x) => x.startsWith('result')), ['result:win:3']);
  assert.equal(log.filter((x) => x.startsWith('record')).length, 1); assert.equal(count(log, 'part-end'), 1); assert.equal(count(log, 'close'), 0, '結算時畫面停在最後一格');
  flow.again(); await settle(); await settle(); assert.equal(flow.state, 'fight'); assert.equal(flow.run.path.length, 1); assert.equal(flow.run.path[0].restarts, 0); assert.equal(flow.chain, null); assert.equal(count(log, 'close'), 1);
});

test('暫停時模擬不走，放開才走；暫停會存一份', async () => {
  const { flow, shelf } = await start(rig()); for (let i = 0; i < 30; i++) flow.frame(1 / 60); const at = flow.battle.snapshot().step; assert.ok(at > 20);
  flow.pause(true); for (let i = 0; i < 60; i++) flow.frame(1 / 60); assert.equal(flow.battle.snapshot().step, at); assert.ok(shelf.has('auto-a') || shelf.has('auto-b'));
  flow.pause(false); for (let i = 0; i < 30; i++) flow.frame(1 / 60); assert.ok(flow.battle.snapshot().step > at);
});

test('存檔接回來，接著打的結果和沒中斷的一模一樣', async () => {
  const drive = (b, n) => { for (let i = 0; i < n; i++) { if (i % 120 === 0) b.act(b.snapshot().player.target ? 'drop.main' : 'target.next'); b.step(1); } };
  const a = await start(rig()); drive(a.flow.battle, 1200); const saved = structuredClone(a.flow.battle.save()), run = structuredClone(a.flow.run); drive(a.flow.battle, 1200);
  const b = rig(); await b.flow.begin(run, saved); assert.equal(b.flow.state, 'fight'); assert.equal(b.flow.battle.snapshot().step, saved.step); drive(b.flow.battle, 1200);
  assert.equal(b.flow.battle.hash(), a.flow.battle.hash());
});

test('存檔版本不合：從這一段的開頭來，不當掉', async () => {
  const a = await start(rig()), saved = { ...a.flow.battle.save(), engine: 'old' }, notes = [], b = rig({ draft: false, note: (w, e) => notes.push(`${w} ${e}`) });
  await b.flow.begin(a.flow.run, saved); assert.equal(b.flow.state, 'fight'); assert.ok(b.flow.battle.snapshot().step <= 1); assert.deepEqual(notes, ['save save-engine']);
});

test('按離開：等結果、結算；重來這一段次數加一', async () => {
  const { flow, log } = await start(rig()); for (let i = 0; i < 60; i++) flow.frame(1 / 60);
  assert.equal(flow.left, false); assert.equal(flow.leave(), ''); for (let i = 0; i < 600 && flow.state === 'fight'; i++) flow.frame(1 / 60); await settle();
  assert.equal(flow.state, 'result'); assert.ok(log.some((x) => x.startsWith('result:lose')));
  flow.redo(); await settle(); await settle(); assert.equal(flow.state, 'fight'); assert.equal(flow.run.path[0].restarts, 1); assert.equal(flow.left, false);
});

test('連換 10 段：開幾個就收幾個，先收舊的再開新的', async () => {
  const r = await start(rig()); for (let i = 0; i < 10; i++) { for (let k = 0; k < 5; k++) r.flow.frame(1 / 60); r.flow.redo(); await settle(); await settle(); }
  const order = r.log.filter((x) => x === 'open' || x === 'close'); assert.equal(order.join(' '), `open${' close open'.repeat(10)}`); await r.flow.quit({ forget: true }); assert.equal(count(r.log, 'close'), 11); assert.equal(r.shelf.size, 0); assert.equal(r.flow.state, 'idle');
});

test('載入到一半又重開：先前那一份到了就收掉，不會兩份一起在', async () => {
  const gate = [], log = [], r = rig({ stage: { open: (setup) => new Promise((done) => { const n = gate.length; gate.push(() => done({ setup, start() { log.push(`start ${n}`); }, frame() {}, end() {}, close() { log.push(`close ${n}`); } })); }) } });
  const a = r.flow.begin(openRun(PICK)); await settle(); const b = r.flow.begin(openRun(PICK)); await settle(); gate[1](); await b; gate[0](); await a; assert.deepEqual(log, ['start 1', 'close 0']); assert.equal(r.flow.state, 'fight');
});

test('載不下來：問要不要重試；重試成功照開，不重試就停在沒開', async () => {
  for (const yes of [true, false]) {
    let n = 0; const notes = [], r = rig({ draft: false, note: (w) => notes.push(w), stage: { async open(setup) { if (!n++) throw new Error('斷線'); return { setup, start() {}, frame() {}, end() {}, close() {} }; } }, ui: { failed: async () => yes } });
    await r.flow.begin(openRun(PICK)); assert.equal(r.flow.state, yes ? 'fight' : 'idle'); assert.deepEqual(notes, ['stage.open']);
  }
});

test('模擬丟例外：停下來、講是哪裡、選重來就從這一段開頭', async () => {
  const told = [], r = await start(rig({ draft: false, ui: { broken: (w) => told.push(w) } })); r.flow.battle.advance = () => { throw new Error('壞了'); };
  r.flow.frame(1 / 60); r.flow.frame(1 / 60); assert.deepEqual(told, ['sim']); assert.equal(r.flow.state, 'broken'); r.flow.redo(); await settle(); await settle(); assert.equal(r.flow.state, 'fight');
});

test('演出要停就停、還要演就等，演完才結算', async () => {
  const place = { stop: false, busy: true }, r = await start(rig({ place })), live = r.flow.place; live.busy = true; await play(r.flow, 90); assert.equal(r.flow.state, 'fight'); assert.ok(r.flow.battle.result());
  live.busy = false; live.stop = true; r.flow.frame(1 / 60); await settle(); assert.equal(r.flow.state, 'fight'); assert.equal(r.flow.battle.snapshot().pausedBy, 'cine'); live.stop = false; r.flow.frame(1 / 60); await settle(); assert.equal(r.flow.state, 'result');
});

// —— 出擊前的選擇 ——
const WAYS = { ...PICK, scene: 'b', chain: 'ways' };
test('出擊前三個選項得到三種開場，選了什麼記在紀錄裡', async () => {
  const at = {}; for (const id of ['low', 'high', 'side']) { const asked = [], r = rig({ ui: { choose: async (next) => { asked.push(next); return id; } } }); await r.flow.begin(openRun(WAYS)); await settle(); assert.deepEqual(asked.map((x) => [x.choice, x.options]), [['way', ['low', 'high', 'side']]]); assert.equal(r.flow.run.path[0].picked, id); const s = r.flow.battle.snapshot(), u = s.units.get(s.player.unit); at[id] = [...u.pos].map((v) => Math.round(v / 100)); }
  assert.equal(new Set(Object.values(at).map(String)).size, 3, JSON.stringify(at)); assert.ok(at.high[1] > 40 && at.low[1] < 5);
});
test('沒有人選就用戰役檔的預設，不是第一個；給了不存在的也不會壞', async () => {
  const r = rig(); r.campaign.choices[0].default = 'side'; await r.flow.begin(openRun(WAYS)); await settle(); assert.equal(r.flow.run.path[0].picked, 'side'); r.campaign.choices[0].default = 'low';
  const b = rig({ ui: { choose: async () => 'nope' } }); await b.flow.begin(openRun(WAYS)); await settle(); assert.equal(b.flow.state, 'fight');
});
test('重來這一段以前，把改過的輔助寫進紀錄；整場重來會再問一次', async () => {
  let n = 0; const r = rig({ fresh: (run) => aided(run, ['deck.assist']), ui: { choose: async () => (n++, 'high') } }); await r.flow.begin(openRun(WAYS)); await settle(); assert.deepEqual(r.flow.run.path[1].assists, []);
  r.flow.redo(); await settle(); await settle(); assert.deepEqual(r.flow.run.path[1].assists, ['deck.assist']); assert.equal(n, 1); r.flow.again(); await settle(); await settle(); assert.equal(n, 2); assert.equal(r.flow.state, 'fight');
});
