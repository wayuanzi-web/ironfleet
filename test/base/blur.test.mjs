// 轉快了換成轉盤：節點附加資料 blur。暫停不跳、慢動作變回槳葉、讀檔第一步不閃；沒寫的和以前一樣。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, MeshStandardMaterial } from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { makeReader } from '../../engine/base/draw/gltf.js';
import { makePoses, spinKey } from '../../engine/base/draw/pose.js';
import { makeHerd, shown } from '../../engine/base/draw/herd.js';
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { };
const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`), STEP = 1 / 60, KEY = spinKey('prop'), BLUR = { of: 'prop', from: 20, full: 60, hide: 'propBlade' }, SPINS = () => new Set(['prop']);
const snap = (step, parts, rate = 1) => ({ step, rate, shots: new Map(), units: new Map([[1, { id: 1, unit: 'u', group: 'g', side: 'a', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], prevPos: [0, 0, 0], prevRot: [0, 0, 0, 1], parts, life: 'ok' }]]) });
/** 轉軸底下有槳帽與槳葉，旁邊一片轉盤。far＝遠層：節點名字不同，照 of 認 */
async function craft({ far = false, blur = BLUR } = {}) {
  const d = new Document(), buf = d.createBuffer(), mat = d.createMaterial('paint'), mesh = () => d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf)).setMaterial(mat));
  const node = (n, of, x = {}) => d.createNode(far ? `${n}_m` : n).setExtras({ ...(far && of && { of: n }), ...x }), root = d.createNode(far ? 'LOD1' : 'LOD0'); d.createScene().addChild(root);
  const prop = node('prop', true, { axis: [0, 0, -1], min: -1e6, max: 1e6 }).addChild(d.createNode('hubMesh').setMesh(mesh())).addChild(node('propBlade', true).addChild(d.createNode('bladeMesh').setMesh(mesh())));
  root.addChild(d.createNode('intact').setMesh(mesh())).addChild(prop).addChild(node('propDisc', false, blur ? { blur } : {}).addChild(d.createNode('discMesh').setMesh(mesh())));
  const b = await new NodeIO().writeBinary(d); return (await makeReader({ take: async () => null })(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), {}))[0];
}
/** 每一片畫出來沒有、溶到哪裡：[機身, 槳帽, 槳葉, 轉盤]；0＝沒畫，1＝整片 */
function drawn(level, parts, { fade = 1, shadowOnly = false } = {}) {
  const h = makeHerd({ layer: 0, twin: () => new MeshStandardMaterial(), shadowOnly }), out = level.pieces.map(() => 0); h.begin(); h.put(level, new Matrix4(), parts, fade); h.end();
  const each = h.root.children.filter(m => (shadowOnly ? m.userData.n : m.count) > 0); assert.equal(each.length, new Set(each).size); const tag = level.pieces.map(p => p.geometry.attributes.position);
  for (const m of each) { const i = tag.indexOf(m.geometry.attributes.position); assert.equal(out[i], 0, '同一片畫了兩次'); out[i] = m.geometry.attributes.aFade ? m.geometry.attributes.aFade.array[0] : 1; } return out.map(v => +v.toFixed(4));
}

test('讀模型：轉盤、讓開的槳葉各自認得，槳帽和機身不受影響；近層遠層同一種寫法', async () => {
  for (const far of [false, true]) { const l = await craft({ far }); assert.deepEqual(l.pieces.map(p => p.spin?.disc ?? null), [null, null, false, true], `遠層 ${far}`); assert.deepEqual([...l.spins], ['prop']); assert.equal(l.pieces[3].mover, -1, '轉盤自己不轉'); }
  const all = await craft({ blur: { of: 'prop', from: 20, full: 60 } }); assert.deepEqual(all.pieces.map(p => p.spin?.disc ?? null), [null, false, false, true], '沒寫 hide：整根軸都讓開');
});
test('照轉速換：慢的畫槳葉、快的畫轉盤、中間兩邊剛好互補；槳帽一直在', async () => {
  const l = await craft(); assert.deepEqual(drawn(l, { [KEY]: 0 }), [1, 1, 1, 0]); assert.deepEqual(drawn(l, {}), [1, 1, 1, 0], '沒有人給轉速'); assert.deepEqual(drawn(l, { [KEY]: 20 }), [1, 1, 1, 0]); assert.deepEqual(drawn(l, { [KEY]: 60 }), [1, 1, 0, 1]); assert.deepEqual(drawn(l, { [KEY]: 280 }), [1, 1, 0, 1]);
  assert.deepEqual(drawn(l, { [KEY]: 30 }), [1, 1, 2.25, 0.25], '轉盤出現四分之一，槳葉消失四分之一'); for (const v of [0, 25, 40, 59, 90]) near(l.pieces.filter(p => p.spin).reduce((s, p) => s + shown(p.spin, { [KEY]: v }), 0), 1);
});
test('整台正在換層、只畫影子的時候挑一邊畫；轉盤沒有影子', async () => {
  const l = await craft(); assert.deepEqual(drawn(l, { [KEY]: 30 }, { fade: 0.4 }), [0.4, 0.4, 0.4, 0]); assert.deepEqual(drawn(l, { [KEY]: 40 }, { fade: 0.4 }), [0.4, 0.4, 0, 0.4]); assert.deepEqual(drawn(l, { [KEY]: 30 }, { shadowOnly: true }), [1, 1, 1, 0]); assert.deepEqual(drawn(l, { [KEY]: 90 }, { shadowOnly: true }), [1, 1, 0, 0]);
});
test('轉速：累計角度不折；一格走好幾步也算得對；一般的軸照舊走短的那一邊', () => {
  const p = makePoses(), w = 280 * STEP, at = (s, a = 1) => { p.update(snap(s, { prop: s * w, gun: s % 2 ? 3.1 : -3.1 }), a, STEP, SPINS); return { ...p.units.get(1).parts }; }; at(1); let q = at(2); near(q[KEY], 280, 1e-6); near(q.prop, 2 * w);
  q = at(3, 0.25); near(q.prop, 2.25 * w, 1e-9, '內插'); near(Math.abs(q.gun), 3.1 + (2 * Math.PI - 6.2) * 0.25, 1e-6, '砲塔走短的'); near(at(7)[KEY], 280, 1e-6, '一次四步'); near(at(7, 0.5).prop, 6.5 * w, 1e-9);
  const b = makePoses(); b.update(snap(1, { prop: 0 }), 1, STEP, SPINS); b.update(snap(2, { prop: -w }), 1, STEP, SPINS); near(b.units.get(1).parts[KEY], 280, 1e-6, '反著轉也是快');
});
test('暫停不跳：停住以後一直是停住以前的樣子，放開以後接著', () => {
  const p = makePoses(), w = 280 * STEP; for (const s of [1, 2, 3]) p.update(snap(s, { prop: s * w }), 1, STEP, SPINS); const u = p.units.get(1).parts, was = u[KEY]; near(was, 280, 1e-6);
  for (let i = 0; i < 30; i++) { p.update(snap(3, { prop: 3 * w }, 0), 1, STEP, SPINS); assert.equal(u[KEY], was); near(u.prop, 3 * w); } p.update(snap(4, { prop: 4 * w }), 0.1, STEP, SPINS); near(u[KEY], 280, 1e-6);
  const e = makePoses(); e.update(snap(1, { prop: w }), 1, STEP, SPINS); e.update(snap(2, { prop: 2 * w }, 0), 1, STEP, SPINS); near(e.units.get(1).parts[KEY], 280, 1e-6, '知道轉速的那一刻剛好停住');
});
test('慢動作：看起來慢下來就變回槳葉', async () => {
  const l = await craft(), p = makePoses(), w = 280 * STEP; let s = 0; const go = rate => { s++; p.update(snap(s, { prop: s * w }, rate), 1, STEP, SPINS); return drawn(l, p.units.get(1).parts); };
  go(1); assert.deepEqual(go(1), [1, 1, 0, 1]); assert.deepEqual(go(0.05), [1, 1, 1, 0]); const mid = go(0.15); assert.ok(mid[3] > 0 && mid[3] < 1 && mid[2] > 2); assert.deepEqual(go(1), [1, 1, 0, 1]);
});
test('剛讀檔、剛進場：還不知道轉速的那一步不畫錯的；停著讀檔畫槳葉', async () => {
  const l = await craft(), w = 280 * STEP; for (const [turn, want] of [[w, [1, 1, 0, 1]], [0, [1, 1, 1, 0]]]) {
    const p = makePoses(), at = (s, rate = 1) => { p.update(snap(s, { prop: 9000 + s * turn }, rate), 1, STEP, SPINS); return drawn(l, p.units.get(1).parts); }; assert.deepEqual(at(500), [1, 1, 0, 0], '兩個都先不畫'); assert.deepEqual(at(500), [1, 1, 0, 0]); assert.deepEqual(at(501), want); p.clear(); assert.deepEqual(at(200), [1, 1, 0, 0], '清掉再讀'); assert.deepEqual(at(201), want);
  }
  const p = makePoses(), at = (s, rate) => { p.update(snap(s, { prop: s * w }, rate), 1, STEP, SPINS); return drawn(l, p.units.get(1).parts); }; assert.deepEqual(at(5, 0), [1, 1, 1, 0]); assert.deepEqual(at(5, 1), [1, 1, 1, 0], '放開那一格先不動'); assert.deepEqual(at(6, 1), [1, 1, 0, 1]);
});
test('沒寫 blur：讀出來、內插、畫的都和以前一樣，不多一格', async () => {
  const l = await craft({ blur: null }); assert.equal(l.spins, null); assert.ok(l.pieces.every(p => !('spin' in p))); assert.deepEqual(drawn(l, { [KEY]: 280 }), [1, 1, 1, 1]);
  const p = makePoses(), q = makePoses(); for (const s of [1, 2, 3]) { p.update(snap(s, { prop: s * 4 }), 0.3, STEP, () => null); q.update(snap(s, { prop: s * 4 }), 0.3, STEP); } assert.deepEqual(p.units.get(1).parts, q.units.get(1).parts); assert.deepEqual(Object.keys(q.units.get(1).parts), ['prop']);
});
test('螺旋槳掉了，轉盤也不畫：軸、槳葉、或它們掛著的那一層掉了都算；近層遠層一樣，別的零件掉了不影響', async () => {
  for (const far of [false, true]) {
    const l = await craft({ far }), at = (off, v = 280) => { const h = makeHerd({ layer: 0, twin: () => new MeshStandardMaterial() }); h.begin(); h.put(l, new Matrix4(), { [KEY]: v }, 1, undefined, undefined, new Set(off)); h.end(); const tag = l.pieces.map(p => p.geometry.attributes.position), out = l.pieces.map(() => 0); for (const m of h.root.children) if (m.count) out[tag.indexOf(m.geometry.attributes.position)] = 1; return out; };
    assert.deepEqual(at([]), [1, 1, 0, 1]); assert.deepEqual(at(['prop']), [1, 0, 0, 0], `遠層 ${far}：軸掉了`); assert.deepEqual(at(['prop'], 40), [1, 0, 0, 0], '換到一半也一樣'); assert.deepEqual(at(['propBlade']), [1, 1, 0, 0], '只掉槳葉'); assert.deepEqual(at(['gearL']), [1, 1, 0, 1]);
  }
  // 軸掛在會掉的發動機底下，轉盤掛在外面
  const d = new Document(), b = d.createBuffer(), mat = d.createMaterial('paint'), mesh = () => d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(b)).setMaterial(mat)), root = d.createNode('LOD0'); d.createScene().addChild(root);
  root.addChild(d.createNode('drop_eng').addChild(d.createNode('prop').setExtras({ axis: [0, 0, -1], min: -1e6, max: 1e6 }).setMesh(mesh()))).addChild(d.createNode('propDisc').setExtras({ blur: { of: 'prop', from: 20, full: 60 } }).setMesh(mesh())); const q = await new NodeIO().writeBinary(d), l = (await makeReader({ take: async () => null })(q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength), {}))[0];
  assert.deepEqual(l.pieces.find(p => p.spin.disc).names.filter(n => ['drop_eng', 'prop'].includes(n)).sort(), ['drop_eng', 'prop']);
});
test('慢動作裡暫停：留在暫停以前的樣子', () => {
  const p = makePoses(), w = 280 * STEP; for (const s of [1, 2, 3]) p.update(snap(s, { prop: s * w }, 0.1), 1, STEP, SPINS); near(p.units.get(1).parts[KEY], 28, 1e-6); p.update(snap(3, { prop: 3 * w }, 0), 1, STEP, SPINS); near(p.units.get(1).parts[KEY], 28, 1e-6);
});
