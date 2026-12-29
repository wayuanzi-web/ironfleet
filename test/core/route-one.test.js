// 只有一段的路線：段後問「還贏不贏得了」、重來。外殼每條路線都叫這兩支（engine/CONTRACT.md 第 4 節），好幾段的還沒做，叫到要丟例外、不猜。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nextStep, outlook, redo, settleChain, chainState } from '../../engine/core/index.js';
import * as chain from '../../docs/plans/07-chain/chain.mjs';
const dir = new URL('../../docs/plans/08-samples/', import.meta.url), camps = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')));
const RESULT = { outcome: 'lose', because: { text: 'x', args: {} }, stars: [{ ok: false }, { ok: false }, { ok: false }], partialStars: 0 };
const start = (B, ch) => ({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [] });
/** 照 `nextStep` 走到那一段，還沒打 */
function walk(B, ch) { const r = start(B, ch); for (let n = 0; n < 9; n++) { const s = nextStep(r, B); if (s.kind === 'seg') { r.path.push({ kind: 'seg', step: s.step, seg: s.seg, role: s.roles?.[0] ?? '', loadout: null, assists: [], seed: 7, slots: {}, restarts: 0, result: null }); return r; } r.path.push({ kind: 'choice', step: s.step, choice: s.choice, picked: s.options[0] }); } throw Error('走不到'); }
const all = camps.flatMap(B => B.chains.map(ch => ({ B, ch }))), one = ({ ch }) => ch.steps.filter(s => s.seg).length === 1 && !!ch.steps.at(-1).seg;

test('只有一段的：開場、打到一半、打完都答得出來，一律 open（後面沒有段了）', () => { const l = all.filter(one); assert.ok(l.length > 5, String(l.length)); for (const { B, ch } of l) { assert.equal(outlook(start(B, ch), B), 'open'); const r = walk(B, ch); assert.equal(outlook(r, B), 'open'); r.path.at(-1).result = RESULT; assert.equal(outlook(r, B), 'open'); } });
test('重來：那一段的結果清掉、次數加一，前面的選擇不動；給新的一份，原本的沒被改；再打一次結算得了', () => {
  for (const { B, ch } of all.filter(one)) {
    const r = walk(B, ch); r.path.at(-1).result = RESULT; const was = structuredClone(r), id = r.path.at(-1).step, a = redo(r, id), b = redo({ ...a, path: [...a.path.slice(0, -1), { ...a.path.at(-1), result: RESULT }] }, id);
    assert.deepEqual(r, was); assert.deepEqual(a, { ...was, path: [...was.path.slice(0, -1), { ...was.path.at(-1), restarts: 1, result: null }] }); assert.equal(b.path.at(-1).restarts, 2); assert.deepEqual(a, chain.redo(r, id), '和設計書的參考程式一樣');
    assert.throws(() => nextStep(a, B), /還沒有結果/); assert.equal(chainState(b, B).restarts[r.path.at(-1).seg], 2); b.path.at(-1).result = { ...RESULT, outcome: 'win', stars: [{ ok: true }, { ok: false }, { ok: false }] }; assert.equal(settleChain(b, B).total, 1);
  }
});
test('叫錯的丟例外：沒走過的段、選擇那一步', () => { const { B, ch } = all.filter(one).find(({ ch }) => ch.steps.length > 1) ?? all.filter(one)[0], r = walk(B, ch); r.path.at(-1).result = RESULT; assert.throws(() => redo(r, 'nowhere'), /沒打過這一段/); assert.throws(() => redo(start(B, ch), r.path.at(-1).step), /沒打過這一段/); for (const s of r.path) if (s.kind !== 'seg') assert.throws(() => redo(r, s.step), /沒打過這一段/); });
test('好幾段的還沒做：兩支都丟例外，不猜', () => {
  const l = all.filter(x => !one(x)); assert.ok(l.length > 3); for (const { B, ch } of l) assert.throws(() => outlook(start(B, ch), B), /好幾段/);
  const seg = id => ({ kind: 'seg', step: id, seg: id, role: '', loadout: null, assists: [], seed: 1, slots: {}, restarts: 0, result: RESULT }), r = { ...start(l[0].B, l[0].ch), path: [seg('a'), seg('b')] }; assert.throws(() => redo(r, 'a'), /好幾段/); assert.throws(() => redo(r, 'b'), /好幾段/);
  assert.throws(() => redo({ ...r, path: [seg('a'), { kind: 'choice', step: 'c', choice: 'c', picked: 'x' }] }, 'a'), /好幾段/);
});
