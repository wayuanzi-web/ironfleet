// 小零件：失敗表、看的鍵、提示、結算的數字
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardParts, guardRules, STRIKES } from '../../engine/shell/guard.js';
import { makeLooks, mine } from '../../engine/shell/looks.js';
import { cueOf } from '../../engine/shell/cues.js';
import { ammoOf, entryOf, keyOf, resultOf, scoreOf } from '../../engine/shell/result.js';
import { choose, enter, fill, mark, open, openRun } from '../../engine/shell/run.js';
import { follow, sizeOf } from '../../engine/shell/stage.js';
const boom = () => { throw new Error('壞'); }, part = (x = {}) => { const log = []; return { log, load: async () => {}, start: () => { log.push('start'); }, onEvent: () => {}, frame: () => { log.push('frame'); }, end: () => { log.push('end'); }, dispose: () => { log.push('dispose'); }, ...x }; };
const box = () => { const notes = [], dead = []; return { notes, dead, note: (w) => { notes.push(w); }, broken: (w) => { dead.push(w); } }; }, F = { snap: {}, dt: 0, alpha: 1 };

test('失敗表：load 丟例外就整個拒絕，讓載入頁給重試', async () => { const b = box(); await assert.rejects(guardParts([{ name: 'a', part: part({ load: async () => boom() }) }, { name: 'b', part: part() }], b).load(), /壞/); });
test('失敗表：frame 連著 3 格才關掉，中間好過一次就重算；別的照叫', () => {
  const b = box(); let bad = 0; const a = part({ frame: () => { if (bad-- > 0) boom(); } }), c = part(), g = guardParts([{ name: 'a', part: a }, { name: 'c', part: c }], b); g.start({});
  bad = 2; g.frame([], F); g.frame([], F); g.frame([], F); assert.deepEqual(g.alive, ['a', 'c']); bad = STRIKES; for (let i = 0; i < 5; i++) g.frame([], F);
  assert.deepEqual(g.alive, ['c']); assert.equal(a.log.filter((x) => x === 'dispose').length, 1); assert.equal(c.log.filter((x) => x === 'frame').length, 8); assert.deepEqual(b.dead, []);
});
test('失敗表：座位壞一次就停下來給重來', () => { const b = box(), g = guardParts([{ name: 'seat.x', vital: true, part: part({ frame: boom }) }], b); g.start({}); g.frame([], F); g.frame([], F); assert.deepEqual(b.dead, ['seat.x']); });
test('失敗表：dispose 丟例外，別的照收，一個只收一次', () => { const b = box(), c = part(), g = guardParts([{ name: 'a', part: part({ dispose: boom }) }, { name: 'c', part: c }], b); g.dispose(); g.dispose(); assert.deepEqual(b.notes, ['a.dispose']); assert.equal(c.log.length, 1); });
test('失敗表：規則那一半丟過一次就不再叫，結算少那張圖；草稿模式直接停', () => {
  for (const at of ['start', 'onEvent', 'tick', 'end']) {
    const b = box(), base = { id: 'x', start: () => ({ n: 0 }), onEvent() {}, tick() {}, end: () => ({ ok: 1 }) }, r = guardRules({ ...base, [at]: boom }, b);
    const s = r.start({}); r.onEvent({}, s, {}); r.tick({}, s); assert.equal(r.end({}, s), null); assert.equal(r.dead, true); assert.deepEqual(b.notes, [`rules.${at}`]); assert.throws(() => guardRules({ ...base, [at]: boom }, { ...b, draft: true })[at]({}, {}, {}));
  }
  assert.deepEqual(guardRules({ id: 'x', start: () => ({}), end: () => ({ ok: 1 }) }, box()).end({}, {}), { ok: 1 });
});

const SPEC = { sight: ['cockpit', 'main'], views: [{ id: 'main' }, { id: 'cockpit' }], keys: { V1: 'view.sight', V2: 'view.home', V3: 'view.target', V5: 'view.aft', S1: 'sys.pause', S2: 'sys.map', W1: 'fire.main' }, phases: {} };
test('看的鍵歸外殼：輪流換視角、按住看後面、按一下看目標再按回來、回本位', () => {
  let view = 'main'; const l = makeLooks({ spec: SPEC, goto: (v) => { view = v; }, view: () => view }), snap = (target) => ({ player: { target, keys: { 'fire.main': { why: '' }, 'view.aft': { why: 'none' } } } });
  assert.ok(mine('view.aft') && mine('sys.map') && !mine('fire.main')); assert.equal(l.why('view.port'), 'none');
  l.act('view.sight'); assert.equal(view, 'cockpit'); l.act('view.sight'); assert.equal(view, 'main'); l.act('view.sight', 'cockpit'); l.act('view.home'); assert.equal(view, 'main');
  l.act('view.aft'); assert.equal(l.look.key, 'aft'); l.act('view.aft', undefined, true); assert.equal(l.look.key, null);
  assert.equal(l.show(snap(null)).player.keys['view.target'].why, 'no-target'); assert.equal(l.act('view.target'), 'no-target'); l.show(snap({ unit: 1 })); assert.equal(l.act('view.target'), ''); assert.equal(l.look.key, 'target');
  const k = l.show(snap({ unit: 1 })).player.keys; assert.equal(k['view.target'].on, true); assert.equal(k['view.aft'].why, ''); assert.equal(k['sys.pause'].why, ''); assert.equal(k['fire.main'].why, ''); assert.equal(k['view.sight'].next, 'cockpit'); l.show(snap(null)); assert.equal(l.look.key, null, '目標沒了就回來');
  l.drag(0.4, -0.2, false); assert.deepEqual(l.look, { yaw: 0.4, pitch: -0.2, held: true, key: null }); l.drag(0.4, 0, true); assert.equal(l.look.held, false); l.act('sys.map'); assert.equal(l.show(snap(null)).player.keys['sys.map'].next, 'shut');
});

test('提示：打光照角色寫的說、給對的鍵；別人的不說', () => {
  const setup = { player: { role: 'p' }, roles: [{ id: 'p', onDry: [{ do: 'return', text: 'dry.x' }] }] };
  assert.deepEqual(cueOf({ kind: 'dry', who: 2, data: { do: 'return' } }, setup, 2), { text: 'dry.x', priority: 2, tmp: 'tmp.return' }); assert.equal(cueOf({ kind: 'dry', who: 3, data: { do: 'return' } }, setup, 2), null);
  assert.equal(cueOf({ kind: 'dry', who: 2, data: { do: 'finish' } }, setup, 2).text, 'dry.finish'); assert.equal(cueOf({ kind: 'player-lost', data: { next: 'end', afterSteps: 180 } }, setup, 2).args.t, 3); assert.equal(cueOf({ kind: 'hit', data: {} }, setup, 2), null);
});

const SLOTS = { factor: 1 }, RESULT = { outcome: 'win', step: 3660, waited: 60 }, run0 = openRun({ campaign: 'c', scene: 'a', chain: 'one', arms: 'breakthrough' });
const played = (x = {}) => fill(enter({ ...run0, ...x }, { kind: 'seg', step: 's', seg: 's', roles: ['p', 'q'] }, { seed: 3, slots: SLOTS, role: 'zz', loadout: { ammo: 'plus' } }), RESULT);
test('整場紀錄：加一步、填結果都給新的一份；沒有的角色用第一個', () => {
  const r = played(); assert.equal(run0.path.length, 0); assert.equal(r.path[0].role, 'p'); assert.equal(open(r), null); assert.throws(() => fill(r, RESULT)); assert.notEqual(mark(r), mark({ ...r, path: [{ ...r.path[0], restarts: 1 }] }));
  assert.equal(choose(run0, { kind: 'choice', step: 'x', choice: 'x', options: ['a', 'b'] }, '沒有').path[0].picked, 'a');
});
test('結算：時間不算等落地、分數照權重、星星挑最貼近的那一句', () => {
  const chain = { outcome: 'win', total: 2, stars: [{ ok: true }, { ok: true }, { ok: false, have: 1, need: 3 }], because: { text: 'w', args: {} } }, W = { win: 1000, star: 500, x3: 1.2 }, has = (id) => ['t.star.s.p.breakthrough.1', 't.star.breakthrough.1', 't.star.breakthrough.2', 't.star.common.3'].includes(id);
  const r = resultOf(chain, played(), { text: 't', weights: W, has, best: { score: 1500 } }); assert.equal(r.sec, 60); assert.equal(r.score, 2000); assert.deepEqual(r.best, { score: 2000, isNew: true }); assert.deepEqual(r.stars.map((s) => s.text), ['t.star.s.p.breakthrough.1', 't.star.breakthrough.2', 't.star.common.3']); assert.equal(r.stars[2].need, 3);
  assert.equal(scoreOf(chain, played({ rampage: 3 }), W), 2400); assert.equal(ammoOf(played()), 'plus'); assert.equal(ammoOf(played({ rampage: 2 })), 'infinite'); assert.notEqual(keyOf(played()), keyOf(played({ rampage: 2 }))); assert.equal(entryOf(chain, played(), { weights: W, engine: '1' }).stars, 2);
});
test('座位沒有人的時候：跟拍那一架，沒了就看最後的地方，不鑽進海裡', () => {
  const snap = { units: new Map([[1, { id: 1, life: 'dying' }]]) }; assert.deepEqual(follow(snap, 1, [0, 0, 0]).on, { unit: 1 }); assert.deepEqual(follow(snap, 9, [5, -3, 7]).on, { at: [5, 12, 7] }); assert.deepEqual(sizeOf({ size: { lo: [-1, 0, -4], hi: [1, 2, 4] } }), [2, 2, 8]); assert.equal(sizeOf(null), undefined);
});
