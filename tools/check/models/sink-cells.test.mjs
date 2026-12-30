// 沉沒驗收：#139 第 4 輪審核找到的小漏。一格＝那一場 × 那艘船 × 那種兵器；一隊一組參數；「該有哪些打法」不能是空的；不見的場、壞掉的登記、船改名
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Repo } from '../../models/lib/repo.mjs';
import { changes, recheck, runner, sinkRuns, stale, summary } from '../../models/lib/sinkcheck.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { ROOT } from './helper.mjs';
const R0 = new Repo(ROOT); const E = R0.models.get('pacific.yamato-1945'); const SHIP = R0.unitsOf(E)[0]; const [hull, sink] = ['hull', 'sink'].map((k) => readJson(path.join(SHIP.dir, `${k}.json`))); const NEAR = { ...sink, counterFloodMaxM3: 2490 };
// 一場戰役：groups＝隊名 → [船, 反向注水上限]
const battle = (id, groups, arms = ['historic']) => ({ ref: `pacific.${id}`, pack: 'pacific', data: { id, chains: [{ id: 'a', scene: '1甲', arms }], rampage: { choices: [2] }, segments: [{ id: 's', spawns: Object.entries(groups).map(([g, [unit]]) => ({ id: g, unit })) }], sinkTuning: Object.fromEntries(arms.map((a) => [a, Object.fromEntries(Object.entries(groups).filter(([, [, v]]) => v).map(([g, [, v]]) => [g, { counterFloodMaxM3: v }]))])) } });
const go = async (old, now, { after = NEAR, was = {}, run } = {}) => { const [R, W] = [new Repo(ROOT), new Repo(ROOT)]; R.campaigns = now; W.campaigns = old; for (const q of [R, W]) { q.affected = (w) => q.campaigns.filter((c) => c.data.segments[0].spawns.some((s) => w === `unit:pacific.${s.unit}`)).map((c) => `campaign:${c.ref}`); } return sinkRuns(R, E, { hull, sink, ...was }, { hull, sink: after }, run || (await runner(R)), W); };
const Y = 'yamato-1945'; const left = (l) => l.match(/left：capsize-port ([\d.]+) 秒/)?.[1];

test('船併進一場原本沒有它的戰役：不寫相同，現在幾秒、原來幾秒都列', async () => {
  const c = await go([battle('old', { main: [Y, 2000] }), battle('big', { x: ['kagero-1945'] })], [battle('big', { x: ['kagero-1945'], main: [Y] })]); assert.ok(c.runs.length && c.runs.every((x) => !x.same && x.first && x.joined)); assert.ok(c.gone.length); assert.doesNotMatch(summary(c), /相同/); assert.match(summary(c), /合併前那一場沒有這艘船或這種兵器/);
  const [now, then] = changes(c); assert.match(now, /big.*合併前那一場沒有這艘船或這種兵器.*現在是 /); assert.match(then, /old.*現在不見了；合併前是 /); assert.ok(left(now) - left(then) > 15, `${left(then)} → ${left(now)}`);
});
test('同一場換兵器：一樣是合併前沒有的那一格；沒換的照舊寫相同', async () => {
  const c = await go([battle('one', { main: [Y, 2000] })], [battle('one', { main: [Y] }, ['breakthrough'])]); assert.ok(c.runs.every((x) => x.joined && !x.same)); assert.deepEqual([...new Set(c.gone.map((x) => x.arms))], ['historic']); assert.equal(changes(c).length, 2);
  const both = await go([battle('one', { main: [Y] })], [battle('one', { main: [Y] }, ['historic', 'breakthrough'])]); assert.ok(both.runs.filter((x) => x.arms === 'historic').every((x) => x.same && !x.first)); assert.ok(both.runs.filter((x) => x.arms === 'breakthrough').every((x) => x.first)); assert.equal(both.gone, undefined);
});
test('同一場三隊同一種船，一隊換成別隊那一組參數：看得出來；隊的先後對調不算有差', async () => {
  const c = await go([battle('one', { a: [Y, 2000], b: [Y], c: [Y] })], [battle('one', { a: [Y, 2000], b: [Y, 2000], c: [Y] })]); for (const x of c.runs) assert.ok(!x.same && x.changed.some((l) => /^left：capsize-port 2[\d.]+ 秒 → capsize-port 1[\d.]+ 秒$/.test(l)), JSON.stringify(x.changed)); assert.doesNotMatch(summary(c), /相同/);
  const turn = await go([battle('one', { a: [Y, 2000], b: [Y] })], [battle('one', { b: [Y], a: [Y, 2000] })]); assert.ok(turn.runs.every((x) => x.same));
});
test('waysOf 回空的、什麼都沒回：檢查本身就擋', async () => {
  const good = { class: 'x', sec: 5, ways: [{ way: 'left', class: 'x', sec: 5 }] }; for (const back of [[], undefined, null]) await assert.rejects(go([], [], { run: Object.assign(() => good, { waysOf: () => back }) }), /waysOf 沒有說該有哪些打法/, String(back)); assert.ok((await go([], [], { run: Object.assign(() => good, { waysOf: () => ['left'] }) })).runs.every((x) => x.same));
});
test('登記裡「不見的場」要和重跑的一樣；登記沒有 runs 就擋；船改了名，用舊名找得到原來那一場', async () => {
  const c = await go([battle('old', { main: [Y, 2000] })], []); assert.ok(c.gone.length); assert.deepEqual(recheck(c, structuredClone(c)), []); for (const f of [(x) => { delete x.gone; }, (x) => { x.gone[0].was = 'left：afloat 420 秒'; }, (x) => { x.gone.pop(); }]) { const x = structuredClone(c); f(x); assert.match(recheck(x, c).join(), /合併前有、現在不見的場/); }
  assert.match(stale(R0, E, { sinkCheck: { sinkHash: c.sinkHash } }, [{ ref: SHIP.ref, hull, sink }]).bad.join(), /沒有 runs/);
  const named = await go([battle('one', { main: ['yamato-old', 2000] })], [battle('one', { main: [Y, 2000] })], { was: { ref: 'pacific.yamato-1945', old: 'pacific.yamato-old' } }); assert.ok(named.runs.every((x) => !x.first), JSON.stringify(named.runs.map((x) => x.first))); assert.equal(named.gone, undefined);
});
