// 掉了的零件要從船上消失：和「掉下來的效果」同一格；時間倒回會再出現；讀存檔以後第一格就對。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4 } from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { makeHerd } from '../../engine/base/draw/herd.js';
import { makeReader } from '../../engine/base/draw/gltf.js';
import { makeShed, tied } from '../../engine/base/look/shed.js';
import { makeHulks } from '../../engine/fx/sink/hulk.js';
import { sinking } from '../../tools/models/lib/sinking.mjs';
import { rig, ROOT } from '../fx/rig.mjs';
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { };
const hull = JSON.parse(readFileSync(`${ROOT}packs/pacific/units/shokaku-1944-06/hull.json`, 'utf8'));
const ship = (zones = {}, id = 1) => ({ id, unit: 'a', group: '', side: '', pos: [0, 0, 0], prevPos: [0, 0, 0], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], life: 'ok', rest: null, parts: {}, aux: {}, zones: Object.fromEntries(hull.zones.map(z => [z.zone, { state: 'ok', hpFrac: 1, fire: 0, ...zones[z.zone] }])) });
const dead = { state: 'destroyed', hpFrac: 0, fire: 0 }, names = d => [...d.nodes ?? [], ...d.mounts ?? []].sort();

/** 一艘小船：船殼、桅杆（底下掛一塊）、會轉的砲塔（底下掛砲管）、三門小砲。每個方塊 12 面 */
async function boat() {
  const d = new Document(), buf = d.createBuffer(), mat = d.createMaterial('paint'), P = [], I = []; for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) P.push(x, y, z); I.push(0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5);
  const acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf), node = (name, at, extras = {}) => d.createNode(name).setMesh(d.createMesh(name).addPrimitive(d.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(P))).setIndices(acc('SCALAR', new Uint16Array(I))).setMaterial(mat))).setTranslation(at).setExtras(extras);
  const root = d.createNode('LOD0').setExtras({ mounts: JSON.stringify([1, 2, 3].map(i => ({ id: `aa${i}`, part: 'small', at: [3, 2, i * 5] }))) }).addChild(node('hull', [0, 0, 0])).addChild(node('drop_mast', [0, 9, 0]).addChild(node('yard', [0, 3, 0]))).addChild(node('radar1', [0, 9, -9], { axis: [0, 1, 0], min: -3, max: 3 }).addChild(node('dish', [0, 1, 0])));
  d.createScene().addChild(root).addChild(node('part_small', [0, 0, 0], { part: 'small' })); const io = new NodeIO(), bin = async x => { const b = await io.writeBinary(x); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  return { near: await bin(d), slim: await bin(sinking(d, 'LOD0')) };
}
const read = async b => (await makeReader({ take: async () => null })(b, {}))[0];
const boxes = (herd, level, off, fade = 1) => { herd.begin(); herd.put(level, new Matrix4(), {}, fade, undefined, undefined, off); herd.end(); return herd.root.children.reduce((n, m) => n + (m.userData.n ?? m.count), 0); };

test('節點掉了連底下掛的一起不畫；小砲一門一門掉；換層溶接的那一份與影子也一樣', async () => {
  const level = await read((await boat()).near), kinds = [{}, { marked: true }, { shadowOnly: true }];
  for (const o of kinds) for (const fade of [1, 0.5]) { const herd = makeHerd({ layer: 0, twin: m => m.clone(), ...o }), n = (...off) => boxes(herd, level, off.length ? new Set(off) : null, fade); assert.equal(n(), 8); assert.equal(n('drop_mast'), 6); assert.equal(n('radar1'), 6); assert.equal(n('aa2'), 7); assert.equal(n('aa1', 'aa3', 'drop_mast', 'radar1'), 2); assert.equal(n('沒有這件'), 8); assert.equal(n(), 8, '倒回去又在'); herd.dispose(); }
});
test('小砲少了一門，留下的還在原來的位置', async () => {
  const level = await read((await boat()).near), herd = makeHerd({ layer: 0, twin: m => m.clone() }); boxes(herd, level, new Set(['aa2'])); const small = herd.root.children.find(m => m.count === 2), at = new Matrix4(), z = [0, 1].map(i => { small.getMatrixAt(i, at); return at.elements[14]; }); assert.deepEqual(z, [5, 15]);
});
test('藏起來和效果開始演在同一格，每一件都是；一路打壞到底、再一路倒回，每一格都只看現在的狀態', () => {
  const book = { hull: () => hull, unit: () => ({ class: 'ship' }) }, shed = makeShed();
  for (const [name, d] of Object.entries(hull.drops)) {
    const r = rig(book), u = ship(); r.units.set(1, u); r.run(1, [], 30); assert.equal(shed.of(1, u, hull), null, name); const quiet = r.fx.stat.live + r.fx.stat.bits.live;
    u.zones[d.zone] = { ...dead }; for (const n of names(d)) assert.ok(shed.of(1, u, hull)?.has(n), `${name} 還畫著 ${n}`); r.run(1 / 30, [], 30); assert.ok(r.fx.stat.live + r.fx.stat.bits.live > quiet, `${name} 沒有演`);
    u.zones[d.zone] = { state: 'ok', hpFrac: 1, fire: 0 }; assert.equal(shed.of(1, u, hull), null, `${name} 倒回沒有再出現`);
  }
  const way = hull.zones.map(z => z.zone).flatMap(z => [.5, .25, 0].map(hpFrac => [z, { state: hpFrac ? 'ok' : 'destroyed', hpFrac, fire: 0 }])), u = ship(), film = [], take = () => [...shed.of(1, u, hull) ?? []].sort().join();
  film.push([structuredClone(u.zones), take()]); for (const [z, v] of way) { u.zones[z] = v; film.push([structuredClone(u.zones), take()]); } assert.ok(new Set(film.map(f => f[1])).size > 4); assert.equal(film.at(-1)[1], [...new Set(Object.values(hull.drops).flatMap(names))].sort().join());
  for (const [zones, was] of [...film].reverse()) { u.zones = zones; assert.equal(take(), was); }
});
test('存檔還原：另一個全新的畫面讀進來，第一格就和存的時候一樣；存檔裡不用多記東西', () => {
  const zone = Object.values(hull.drops)[0].zone, u = ship({ [zone]: dead }), was = makeShed().of(1, u, hull); assert.ok(was?.size);
  const back = JSON.parse(JSON.stringify(u)), fresh = makeShed(); assert.deepEqual([...fresh.of(1, back, hull)].sort(), [...was].sort());
  fresh.clear(); assert.deepEqual([...fresh.of(1, back, hull)].sort(), [...was].sort()); assert.equal(fresh.of(1, ship(), hull), null, '讀回掉以前的存檔');
});
test('一艘一艘分開；沒有會掉的零件就沒事；同一格重問拿到同一份', () => {
  const s = makeShed(), z = Object.values(hull.drops)[0].zone, a = ship({ [z]: dead }), b = ship({}, 2); s.begin(); const x = s.of(1, a, hull); assert.equal(s.of(2, b, hull), null); assert.equal(s.of(1, a, hull), x); s.end(); assert.equal(s.of(3, a, {}), null); assert.equal(s.of(3, a, null), null);
});
test('天線有一頭綁在會掉的那件上，跟著一起不見；其他的留著', () => {
  const drops = { mast: { zone: 'z', nodes: ['drop_mast'], lo: [-1, 8, -1], hi: [1, 14, 1] } }, a = [[0, 12, 0], [0, 6, 30]], b = [[0, 6, 30], [0, 6, 60]], g = tied([a, b], drops); assert.deepEqual(g, [{ names: ['drop_mast'], lines: [a] }, { names: [], lines: [b] }]); assert.deepEqual(tied([a, b], undefined), [{ names: [], lines: [a, b] }]);
});
test('沉的時候：一般模型和沉沒版都不再畫掉了的那幾件，倒回又在', async () => {
  const f = await boat(), near = await read(f.near), model = { levels: [near], close: [], box: near, packs: new Map([['near', {}]]), row: { layers: { sinking: [{ of: 'near', file: 'a.glb', bytes: 1 }] } } };
  const { Scene, Vector3 } = await import('three'), view = { scene: new Scene(), cam: { position: new Vector3() }, fog: { patch: m => m }, twin: m => m.clone(), compile: async () => {} }, rec = { nb: 1, nbMax: 1, n: 2, dt: 1, bodies: [{ name: 'hull', kind: 'hull', t0: 0, t1: -1, z0: -50, z1: 50, gc: [0, 0, 0] }], P: new Float32Array([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]) };
  for (const slim of [false, true]) {
    const notes = [], all = makeHulks({ base: { view, ledger: { add: () => () => {} } }, marked: false, file: slim ? async () => f.slim : undefined, note: (...a) => notes.push(a.join()) }), h = all.open({ shape: { size: 1, z0: -50, z1: 50 }, model, rooms: () => null });
    const tris = off => { h.frame(rec, 0, new Matrix4(), {}, undefined, 0, off); return h.tris / 12; }; tris(null); for (let i = 0; i < 50 && slim && !h.slim; i++) { await new Promise(r => setTimeout(r, 10)); tris(null); } assert.equal(h.slim, slim, notes.join());
    assert.equal(tris(null), 8); assert.equal(tris(new Set(['drop_mast'])), 6); assert.equal(tris(new Set(['drop_mast', 'radar1'])), 4); assert.equal(tris(new Set(['aa2'])), 7, `小砲 ${slim}`); assert.equal(tris(null), 8); h.close(); all.dispose();
  }
});
