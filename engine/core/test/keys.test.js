// 動作帶參數：同一個動作的兩種做法各有各的樣子；自動駕駛照送來的值設定；要填的格填了沒。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEHAVIORS, SIT } from './fakes.js';
import { open, run } from './lab.js';
import { replay } from '../replay.js';
import { lacks } from '../keys.js';

/** 把假飛機的按鍵換掉：`table` 是「寫法 → 要填的格」，行為模組就照它填；`seen` 記下核心交進來的 */
function flown(table, seen = []) {
  const plane = BEHAVIORS['fixed-wing'], fake = { ...plane, actions: [...plane.actions, ...Object.keys(table)],
    keys(s, a, out) { if (a in table) Object.assign(out, { why: '' }, typeof table[a] === 'function' ? table[a](s) : table[a]); else plane.keys(s, a, out); },
    fromActions(s, x, ...more) { seen.push({ auto: x.auto, edges: x.edges.map(e => ({ ...e })) }); const c = plane.fromActions(s, x, ...more); return x.auto === 'level' ? { ...c, move: { ...c.move, turn: 0 } } : c; } };
  const b = open({ groups: [], goal: null, endWhen: null }, { behaviors: { ...BEHAVIORS, 'fixed-wing': fake } }); b.sit({ ...SIT, unit: 1 }); b.step(1); return Object.assign(b, { seen, key: a => { b.step(6); return b.snapshot().player.keys[a]; } });
}
test('同一個動作的兩種參數各一筆：各有各的原因，輪不到的是 none', () => {
  const b = flown({ 'special:deck': { why: 'none' }, 'special:stunt': {}, 'special:repair': { why: 'too-fast' } }); assert.deepEqual([b.key('special:deck').why, b.key('special:stunt').why, b.key('special:repair').why, b.key('special')], ['none', '', 'too-fast', undefined]);
  assert.deepEqual(['special:deck', 'special:stunt', 'special:repair', 'special:skip', 'special'].map(a => b.why(a)), ['none', '', 'too-fast', 'none', '']);
  assert.deepEqual([b.act('special', 'stunt'), b.act('special', 'deck'), b.act('special', 'repair'), b.act('special', 'skip')], ['', 'none', 'too-fast', 'none']); b.seen.length = 0; b.step(1); assert.deepEqual(b.seen[0].edges, [{ a: 'special', v: 'stunt' }]);
  assert.equal(flown({ 'special:deck': { why: 'none' }, 'special:stunt': { why: 'too-low' } }).why('special'), 'too-low', '沒帶參數＝第一個輪得到的'); assert.equal(flown({ 'special:deck': { why: 'none' } }).why('special'), 'none');
});
test('座位檔只寫動作的：帶參數問，就是問那個動作；不是字的值不影響', () => {
  const b = flown({ 'zone.next': { pick: 'mid', next: 'stern' }, 'call': { why: 'too-far', pick: 'mark' } }); assert.deepEqual(['zone.next', 'zone.next:bow', 'call:mark'].map(a => b.why(a)), ['', '', 'too-far']); assert.deepEqual([b.act('zone.next', 'bow'), b.act('call', 'mark'), b.act('drop.main', 2), b.act('steer', { as: 'stick', x: 1, y: 0 })], ['', 'too-far', '', '']);
  const k = b.key('zone.next'); assert.deepEqual([k.pick, k.next, k.on], ['mid', 'stern', undefined]); b.leave(); b.step(1); assert.equal(b.why('zone.next:bow'), 'none');
});
test('自動駕駛照送來的值設定：再送一次一樣是開著；off 才關；碰了操縱就還給玩家', () => {
  const b = flown({ 'auto:level': {}, 'auto:route': { why: 'no-route' } }); assert.deepEqual(['auto:level', 'auto:route', 'auto:turn', 'auto:off', 'auto'].map(a => b.why(a)), ['', 'no-route', 'none', '', '']); assert.deepEqual([b.key('auto:level').on, b.key('auto:level').next], [false, undefined]);
  for (let i = 0; i < 2; i++) { assert.equal(b.act('auto', 'level'), ''); const k = b.key('auto:level'); assert.deepEqual([k.on, k.next, b.key('auto:route').on, b.snapshot().player.auto], [true, 'off', false, ['helm']]); }
  assert.equal(b.seen.at(-1).auto, 'level'); assert.equal(b.act('auto', 'route'), 'no-route'); assert.equal(b.act('auto', 'turn'), 'none'); assert.equal(b.key('auto:level').on, true); b.act('auto', 'off'); assert.equal(b.key('auto:level').on, false); assert.equal(b.seen.at(-1).auto, ''); assert.deepEqual(b.snapshot().player.auto, []);
  b.act('auto', 'level'); b.step(1); b.act('steer', { as: 'stick', x: 40, y: 0 }); assert.equal(b.key('auto:level').on, false); b.act('auto'); assert.equal(b.key('auto:level').on, true, '沒帶值：清單上第一個'); b.act('auto'); assert.equal(b.key('auto:level').on, false);
  b.act('auto', 'guns'); b.act('auto', 'guns'); b.step(1); assert.deepEqual(b.snapshot().player.auto, ['guns']); b.act('auto', 'off'); b.step(1); assert.deepEqual(b.snapshot().player.auto, ['guns'], 'off 只關駕駛');
});
test('改平由行為模組自己開，沿航線與自動航行由電腦照命令開；存了再還原、照紀錄重播都一樣', () => {
  const table = { 'auto:level': {}, 'auto:route': {}, 'auto:helm': {} }, at = b => { const v = b.snapshot().units.get(1).vel; return Math.atan2(v[0], -v[2]); };
  const turn = mode => { const b = flown(table); b.act('steer', { as: 'stick', x: 90, y: 0 }); b.step(90); if (mode) b.act('auto', mode); b.step(60); const h = at(b); b.step(60); return { b, by: Math.abs(at(b) - h) }; };
  const hand = turn('').by, { b, by } = turn('level'); assert.ok(hand > 0.2 && by < 1e-6, `${hand} ${by}`); for (const m of ['route', 'helm']) assert.ok(Math.abs(turn(m).by - hand) > 0.05, `${m} 還是照搖桿`);
  const s = b.save(), p = { behaviors: { ...BEHAVIORS, 'fixed-wing': { ...BEHAVIORS['fixed-wing'], actions: ['auto:level'], keys(_s, _a, out) { out.why = ''; }, fromActions: (st, x, ...m) => { const k = BEHAVIORS['fixed-wing'].fromActions(st, x, ...m); return x.auto === 'level' ? { ...k, move: { ...k.move, turn: 0 } } : k; } } } };
  const e = open({ groups: [], goal: null, endWhen: null }, p), r = e.core.restoreBattle(s, e.rules); assert.equal(typeof r, 'object'); r.step(120); b.step(120); assert.equal(r.hash(), b.hash()); const f = open({ groups: [], goal: null, endWhen: null }, p); replay(f, b.log(), { until: b.clock.step }); assert.equal(f.hash(), b.hash());
});
test('開關只填 on，下一個由核心補；帶參數的、自己填了的不動', () => {
  let on = false; const b = flown({ 'aim.hold': () => ({ on }), bay: () => ({ on }), gear: () => ({ on }), 'special:hatch-open': { on: true }, flap: { on: true, next: 'half' } }), say = () => ['aim.hold', 'bay', 'gear', 'special:hatch-open', 'flap'].map(a => b.key(a).next);
  assert.deepEqual(say(), ['on', 'open', 'down', undefined, 'half']); on = true; assert.deepEqual(say(), ['off', 'shut', 'up', undefined, 'half']);
});
test('一定要填的沒填，查得出是哪一筆哪一格', () => {
  const defs = [{ id: 'fire.main', text: 'at' }, { id: 'save', text: 'pick' }, { id: 'aim.hold', input: 'toggle' }, { id: 'special' }, { id: 'auto', input: 'toggle' }];
  assert.deepEqual(lacks({ 'fire.main': { why: '' }, save: { why: 'empty' }, 'aim.hold': { why: '' }, 'special:stunt': { why: '' }, 'auto:level': { why: '', on: false }, nope: { why: '' } }, defs), ['fire.main 少 at', 'save 少 pick', 'aim.hold 少 on', 'nope 不在動作清單']);
  assert.deepEqual(lacks({ 'fire.main': { why: '', at: 'gun' }, save: { why: 'none' }, 'aim.hold': { why: '', on: true, next: 'off' } }, defs), [], '輪不到的不用填');
});
test('收場的三顆、換目標不受影響', () => { const b = flown({}); assert.equal(b.key('tmp.return').why, ''); assert.equal(b.why('target.next'), 'no-target'); run(b, 1); assert.equal(b.why('fire.main'), ''); });
test('不是開關的鍵，核心不補下一個；填了清單以外的下一個查得出來', () => {
  const b = flown({ save: { on: true, pick: 'flare' }, dive: { on: true }, 'battery.next': { on: false }, 'zone.next': { on: true } }); for (const a of ['save', 'dive', 'battery.next', 'zone.next']) assert.equal(b.key(a).next, undefined, a);
  const defs = [{ id: 'zone.next', values: ['bow', 'mid'] }, { id: 'aim.hold', input: 'toggle' }, { id: 'bay', input: 'toggle', values: ['open', 'shut'] }]; assert.deepEqual(lacks({ 'zone.next': { why: '', next: 'off' }, 'aim.hold': { why: '', on: true, next: 'shut' }, bay: { why: '', on: true, next: 'shut' } }, defs), ['zone.next 的 next 是 off，不在清單', 'aim.hold 的 next 是 shut，不在清單']);
});
test('沒帶值的 auto：說能按就真的有反應；全都不能用就說原因；清單只寫 auto 的，帶參數問就是問它', () => {
  const none = flown({ 'auto:route': { why: 'no-route' } }); assert.equal(none.why('auto'), 'no-route'); assert.equal(none.act('auto'), 'no-route');
  const some = flown({ 'auto:route': { why: 'no-route' }, 'auto:level': {} }); assert.equal(some.act('auto'), ''); assert.equal(some.key('auto:level').on, true); assert.equal(some.act('auto'), ''); assert.equal(some.key('auto:level').on, false);
  let low = ''; const on = flown({ 'auto:level': () => ({ why: low }) }); on.act('auto', 'level'); on.step(1); low = 'too-low'; assert.deepEqual([on.why('auto:level'), on.act('auto')], ['too-low', ''], '開著的一定關得掉'); on.step(1); assert.equal(on.why('auto'), 'too-low');
  const bare = flown({ auto: {} }); assert.deepEqual(['auto', 'auto:level', 'auto:off'].map(a => bare.why(a)), ['', '', '']); bare.act('auto', 'level'); assert.deepEqual([bare.key('auto').on, bare.key('auto').next, bare.seen.at(-1).auto], [true, 'off', 'level']); assert.equal(flown({ auto: { why: 'too-low' } }).why('auto:level'), 'too-low');
  const old = flown({}); assert.equal(old.why('auto'), ''); old.act('auto'); old.step(1); assert.deepEqual(old.snapshot().player.auto, ['helm']);
});
