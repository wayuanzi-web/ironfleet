// 殘骸分檔：一段一個檔，全部載回來和整份一樣；斷哪一刀載哪兩段；沒有斷就一段都不載
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { now, ship } from './helper.mjs';
import { open } from './close-helper.mjs';
import { bbox, find, nodes, primTris, triangles } from '../../models/lib/doc.mjs';
import { wreckLoad, wreckSegments } from '../../models/lib/wreck.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';

const CUTS = [-41.5, -31, -21, -11, 46]; const SEGS = ['A', 'B1', 'B2', 'B3', 'C', 'D'];
const wreck = async (t) => { const x = await ship(t); fs.copyFileSync(now('yamato_wreck'), `${x.d}/source-wreck.glb`); return x; };
const own = (n) => (n.getMesh()?.listPrimitives() || []).reduce((s, p) => s + primTris(p), 0);
const table = (d) => { const o = new Map(); for (const { node, name } of nodes(d)) if (own(node)) { const b = bbox(triangles(node, { deep: false })); o.set(name, [own(node), node.getMesh().listPrimitives().map((p) => p.getMaterial()?.getName()).sort().join(), ...b.lo, ...b.hi]); } return o; };
const same = (a, b, name) => { assert.ok(a, `少了 ${name}`); assert.deepEqual(a.slice(0, 2), b.slice(0, 2), name); a.slice(2).forEach((v, i) => assert.ok(Math.abs(v - b[i + 2]) < 0.01, `${name} 移了位置：${b[i + 2]} → ${v}`)); };

test('大和殘骸：六段的切面和代號對得上沉沒資料；全部載回來，每一片網格的三角形、材質、位置都和整份一樣', async (t) => {
  const x = await wreck(t); const { index, rules } = await x.build(); const W = index.layers.wreckSegs; assert.deepEqual(W.map((q) => q.seg), SEGS); assert.deepEqual(W.slice(1).map((q) => q.z0), CUTS); W.slice(1).forEach((q, i) => assert.equal(q.z0, W[i].z1)); assert.ok(index.layers.wreck.file, '整份的照舊留著');
  const whole = table(await open(x.s, index.layers.wreck)); const got = new Map(); for (const q of W) { const d = await open(x.s, q); assert.ok(find(d, 'WRECK').getExtras().wreck, `${q.seg} 沒帶分段的附加資料`); for (const [name, v] of table(d)) { if (got.has(name)) assert.match(name, /^tpl_/, `${name} 出現在兩段`); same(v, whole.get(name), name); got.set(name, v); } for (const { name } of nodes(d)) for (const m of name.matchAll(/^wreck_([A-Z]\d?)_/g)) assert.equal(m[1], q.seg, `${name} 不該在 ${q.seg}`); }
  assert.deepEqual([...got.keys()].sort(), [...whole.keys()].sort()); assert.doesNotMatch(rules.warn.join('\n'), /殘骸/);
  const D = await open(x.s, W.at(-1)); assert.equal(find(D, 'wreck_D').getParentNode().getName(), 'wreck_hingeCD', '後段還掛在鉸鏈上'); assert.equal(find(D, 'wreck_hingeCD').getExtras().axis, 'x'); assert.equal(own(find(D, 'wreck_C')), 0);
});
test('要載哪幾段：斷一刀兩段；斷兩刀每刀載兩邊、重複的只載一次；沒有斷一段都不載；沒切過的地方就停', () => {
  const list = SEGS.map((seg, i) => ({ seg, z0: [-131.5, ...CUTS][i], z1: [...CUTS, 131.5][i] })); const load = (...z) => wreckLoad(list, z).map((q) => q.seg);
  assert.deepEqual(load(46), ['C', 'D']); assert.deepEqual(load(-41.5), ['A', 'B1']);
  assert.deepEqual(load(-41.5, 46), ['A', 'B1', 'C', 'D'], '前後彈藥庫都爆'); assert.deepEqual(load(46, -11), ['B3', 'C', 'D'], '兩刀夾著同一段：C 只載一次'); assert.deepEqual(load(...CUTS), SEGS);
  assert.deepEqual(load(), [], '翻覆、平沉'); assert.throws(() => load(10), /殘骸沒有切在 10，只能斷在/);
});
test('沒寫分段的殘骸不分檔、提醒一句；段沒接起來、少了節點就停；殘骸切的和 cuts 不同會提醒', async (t) => {
  const make = (segs, names = Object.keys(segs || {})) => { const d = new Document(); const b = d.createBuffer(); const W = d.createNode('WRECK').setExtras(segs ? { wreck: JSON.stringify({ segs }) } : {}); d.createScene().addChild(W); for (const [i, k] of names.entries()) { const p = d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, i * 10 + 1, 1, 0, i * 10 + 1, 0, 1, i * 10 + 2])).setBuffer(b)); W.addChild(d.createNode(`wreck_${k}`).setMesh(d.createMesh().addPrimitive(p))); } return d; };
  assert.equal(wreckSegments(make(null, ['A'])), null); const two = wreckSegments(make({ A: { z: [0, 10] }, B: { z: [10, 20] } })); assert.deepEqual(two.map((q) => [q.seg, q.z0, q.z1]), [['A', 0, 10], ['B', 10, 20]]); assert.equal(find(two[0].doc, 'wreck_B'), null);
  assert.throws(() => wreckSegments(make({ A: { z: [0, 10] }, B: { z: [12, 20] } })), /沒有接起來/); assert.throws(() => wreckSegments(make({ A: { z: [0, 10] }, B: { z: [10, 20] } }, ['A'])), /沒有節點 wreck_B/);
  const { modelRules } = await import('../../models/lib/rules.mjs'); const { buildClassic } = await import('../../models/lib/classic.mjs'); const x = await ship(t); const R = x.s.repo(); const e = R.models.get('_fake.big'); const b = await buildClassic(R, e, { quick: true, noFar: true });
  const say = (doc, at) => modelRules(R, e, { ...b, wreckDoc: doc }, { zones: [], points: {}, cuts: Object.fromEntries(at.map((z, i) => [`cut_${i + 1}`, { axis: 'z', at: z }])) }).warn.filter((w) => w.includes('殘骸')).join('\n');
  assert.match(say(make(null, ['A']), [10]), /沒有寫分段/); const ok = () => make({ A: { z: [0, 10] }, B: { z: [10, 20] } }); assert.equal(say(ok(), [10]), ''); assert.match(say(ok(), [12]), /殘骸切在 10，和 cuts 的 12 不同/);
});
test('修過的殘骸，分出去的那一段也是修過的', async (t) => {
  const x = await wreck(t); const { accept } = await import('../../models/import-classic.mjs'); const hull = async () => { const { index } = await x.build(); const f = index.layers.wreckSegs; return { f, box: bbox(triangles(find(await open(x.s, f[5]), 'wreck_D_hull'))) }; };
  const a = await hull(); const v = readJson(`${x.d}/patch.json`); v.wreckSteps = [{ do: 'move', node: 'wreck_D_hull', by: [0, 1, 0], why: 'x' }]; writeJson(`${x.d}/patch.json`, v); await accept(x.s.repo(), x.s.repo().models.get('_fake.big')); const b = await hull();
  assert.ok(Math.abs(b.box.lo[1] - a.box.lo[1] - 1) < 0.01); assert.deepEqual(b.f.slice(0, 5).map((q) => q.file), a.f.slice(0, 5).map((q) => q.file), '別段的檔沒變，不用重新下載');
});
