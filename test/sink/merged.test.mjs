// 沉沒版模型：用模型工具真的做一份，讀進來和一般模型放在一起比：砲塔轉到哪就停在哪、面數一樣、挑一塊不會多也不會少。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Document, NodeIO } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import { makeReader, poseMovers } from '../../engine/base/draw/gltf.js';
import { only, readMerged, rowFor } from '../../engine/fx/sink/merged.js';
import { sinking } from '../../tools/models/lib/sinking.mjs';
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { };
const BOX = (x, y, z) => { const p = [], n = [], i = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const o = p.length / 3, u = (a + 1) % 3, v = (a + 2) % 3; for (const [j, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = [0, 0, 0], d = [0, 0, 0]; c[a] = s; c[u] = j; c[v] = k; d[a] = s; p.push(c[0] * x / 2, c[1] * y / 2, c[2] * z / 2); n.push(...d); } i.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(q => q + o)); } return { p, n, i }; };
async function files() {
  const d = new Document(), buf = d.createBuffer(), mat = n => d.createMaterial(n), hull = mat('hull'), paint = mat('paint');
  const node = (name, size, m, at, extras) => { const g = BOX(...size), acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf), prim = d.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(g.p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(g.n))).setIndices(acc('SCALAR', new Uint16Array(g.i))).setMaterial(m); return d.createNode(name).setMesh(d.createMesh(name).addPrimitive(prim)).setTranslation(at).setExtras(extras ?? {}); };
  const turret = (n, z) => node(n, [4, 2, 5], paint, [0, 5, z], { axis: [0, 1, 0], min: -3, max: 3 }).addChild(node(`${n}g`, [0.6, 0.6, 9], paint, [0, 0.4, -5], { axis: [1, 0, 0], min: -1, max: 1 }));
  const root = d.createNode('LOD0').addChild(node('hull', [10, 8, 100], hull, [0, 0, 0])).addChild(node('house', [5, 9, 12], paint, [0, 8, 5])).addChild(turret('T1', -30)).addChild(turret('T2', 30)); d.createScene().addChild(root);
  const io = new NodeIO(), bin = async x => { const b = await io.writeBinary(x); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }; return { near: await bin(d), slim: await bin(sinking(d, 'LOD0')) };
}
const cloud = (pieces, movers, angles) => { const M = poseMovers(movers, angles, []), out = [], v = new Vector3(); for (const p of pieces) { const m = new Matrix4().copy(p.local); if (p.mover >= 0) m.premultiply(M[p.mover]); const P = p.geometry.attributes.position, I = p.geometry.index; for (let k = 0; k < I.count; k++) out.push(v.fromBufferAttribute(P, I.getX(k)).applyMatrix4(m).toArray().map(x => x.toFixed(2)).join()); } return out.sort(); };
test('換上沉沒版：外觀和一般模型轉到同樣角度的一樣，片數變少；挑一座砲塔剛好是那一座', async () => {
  const f = await files(), [near] = await makeReader({ take: async () => null })(f.near, {}), model = { levels: [near], close: [], packs: new Map([['near', {}]]), row: { layers: { sinking: [{ of: 'near', file: 'a.glb', bytes: 1 }, { of: 'close', file: 'b.glb', bytes: 1 }] } } }, at = { T1: 0.8, T1g: 0.3, T2: -1.2 };
  assert.equal(rowFor(model).of, 'near'); const { level, bytes, free } = await readMerged(f.slim, model, 'near', at); assert.ok(bytes > 0); assert.ok(level.pieces.length < near.pieces.length, `${level.pieces.length} ${near.pieces.length}`);
  assert.deepEqual(cloud(level.pieces, near.movers, {}), cloud(near.pieces, near.movers, at)); for (const p of level.pieces) assert.ok(near.pieces.some(q => q.material === p.material), '材質用一般模型身上那一片');
  const made = [], turret = level.pieces.flatMap(p => (p.chunks ? only(p, c => c.names.includes('T1'), g => made.push(g)) ?? [] : [])), rest = level.pieces.flatMap(p => (p.chunks ? only(p, c => !c.names.includes('T1'), g => made.push(g)) ?? [] : [p])), of1 = near.pieces.filter(p => p.mover >= 0 && near.movers[p.mover].name.startsWith('T1')); assert.deepEqual(cloud(turret, near.movers, {}), cloud(of1, near.movers, at)); assert.equal(cloud(rest, near.movers, {}).length + cloud(turret, near.movers, {}).length, cloud(near.pieces, near.movers, at).length); assert.ok(level.pieces.some(p => p.chunks?.some(c => c.z === 30)));
  for (const g of made) g.dispose(); free();
});
test('該用哪一份：近景載一部分就不換；沒有這一層、平常層還沒到都回 null', () => {
  const row = { layers: { sinking: [{ of: 'near', file: 'a' }, { of: 'close', file: 'b' }] } }, m = (close, near = true, r = row) => ({ row: r, close: close.map(l => ({ level: l })), packs: new Map(near ? [['near', 1]] : []) });
  assert.equal(rowFor(m([null, null])).file, 'a'); assert.equal(rowFor(m([1, 1])).file, 'b'); assert.equal(rowFor(m([1, null])), null); assert.equal(rowFor(m([], false)), null); assert.equal(rowFor(m([], true, { layers: {} })), null); assert.equal(rowFor(undefined), null);
});
