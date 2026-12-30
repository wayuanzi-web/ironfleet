// 螺旋槳機的轉盤：每一層都有、槳葉自己分得開、不擋光、不出現在外形裡
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { bbox, triangles } from '../../models/lib/doc.mjs';
import { each } from '../../models/lib/inspect/checks.mjs';
import { bakeColor } from '../../models/lib/mesh.mjs';
import { bodyTris } from '../../models/lib/wear.mjs';
import { PLAN as M5 } from '../../models/patches/a6m5/plan.mjs';
import { PLAN as M2 } from '../../models/patches/a6m2/plan.mjs';
import { PLAN as E13 } from '../../models/patches/e13a/plan.mjs';
import { distant } from '../../models/patches/plane/far.mjs';
import { blurDisc } from '../../models/patches/plane/parts.mjs';

const cube = (lo, hi, n = 4) => { const o = []; for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) { const [u, v] = [(ax + 1) % 3, (ax + 2) % 3]; const at = (i, j) => { const p = [0, 0, 0]; p[ax] = s ? hi[ax] : lo[ax]; p[u] = lo[u] + ((hi[u] - lo[u]) * i) / n; p[v] = lo[v] + ((hi[v] - lo[v]) * j) / n; return p; }; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const t of s ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) o.push(...t.flatMap((k) => q[k])); } } return o; };
const HUB = [0, 0, -5.4]; const BLUR = { of: 'prop', from: 20, full: 60, hide: 'propBlade_m' };
function plane() {
  const d = new Document(); const b = d.createBuffer(); const m = d.createMaterial('paint'); const mesh = (p, off = [0, 0, 0]) => { const P = new Float32Array(p.map((v, i) => v - off[i % 3])); const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; const acc = (a, t) => d.createAccessor().setBuffer(b).setType(t).setArray(a); return d.createMesh().addPrimitive(d.createPrimitive().setMaterial(m).setAttribute('POSITION', acc(P, 'VEC3')).setAttribute('NORMAL', acc(N, 'VEC3')).setIndices(acc(Uint32Array.from({ length: P.length / 3 }, (_, i) => i), 'SCALAR'))); };
  const root = d.createNode('LOD0'); d.createScene().addChild(root); root.addChild(d.createNode('intact').setMesh(mesh(cube([-1, -1, -5], [1, 1, 5], 10))));
  const prop = d.createNode('prop').setTranslation(HUB).setExtras({ axis: [0, 0, -1], min: -1e6, max: 1e6, rate: 120 }).setMesh(mesh(cube([-0.2, -0.2, -5.6], [0.2, 0.2, -4.98]), HUB)); prop.addChild(d.createNode('propBlade_m').setMesh(mesh([...cube([-0.1, 0.15, -5.45], [0.1, 1.5, -5.4]), ...cube([-0.1, -1.5, -5.45], [0.1, -0.15, -5.4])], HUB))); root.addChild(prop);
  const disc = () => mesh([[-1.5, -1.5, -5.42], [1.5, -1.5, -5.42], [0, 1.5, -5.42]].flat()); root.addChild(d.createNode('propDisc_m').setExtras({ blur: BLUR }).setMesh(disc())); return { d, root, disc };
}
test('轉盤：每一個遠距層都有一片；前兩層只讓開槳葉，最遠一層整根軸讓開；檢查不擋', async () => {
  const { d, root, disc } = plane(); await distant(d, root, { lods: [900, 500, 300], piece: 0.2 }, () => [], disc); const said = [];
  for (const l of [1, 2, 3]) {
    const L = d.getRoot().listNodes().find((n) => n.getName() === `LOD${l}`); const kids = L.listChildren(); const spin = kids.find((n) => n.getExtras().blur); assert.equal(spin.getName(), `propDisc${l}_m`); assert.deepEqual(spin.getExtras().blur, l < 3 ? { ...BLUR, hide: `propBlade${l}_m` } : { of: 'prop', from: 20, full: 60 });
    const prop = kids.find((n) => n.getExtras().of === 'prop'); const blade = prop.listChildren().find((n) => /^propBlade/.test(n.getName())); assert.equal(Boolean(blade), l < 3); const all = bbox(triangles(prop)); assert.ok(all.hi[1] > 1.45 && all.lo[1] < -1.45, `LOD${l} 槳葉短了一截`); if (!blade) continue;
    const own = bbox(triangles(blade)); assert.ok(own.hi[1] > 1.45 && own.lo[1] < -1.45, `LOD${l} 的葉片沒有分出來`); const hub = bbox(triangles(prop, { skip: (n) => n === blade })); assert.ok(hub.hi[1] < 0.4 && hub.hi[1] > 0.1 && hub.lo[1] > -0.4, `LOD${l} 的槳帽裡還有葉片，或槳帽不見了`);
  }
  each.spinning(d, d, 'single', (h) => said.push(h.text)); each.linked(d, d, 'single', (h) => h.bad && !h.text.startsWith('LOD0') && said.push(h.text)); assert.deepEqual(said, []);
});
test('轉盤不擋光、不留髒：旁邊的機身和沒有它時一樣，自己全白；也不算進外形', () => {
  const [a, b] = [plane(), plane()]; const gone = b.root.listChildren().find((n) => n.getExtras().blur); gone.dispose(); for (const x of [a, b]) bakeColor(x.d, x.root, { rays: 12, reach: 1 }); const paint = (x, name) => [...x.root.listChildren().find((n) => n.getName() === name).getMesh().listPrimitives()[0].getAttribute('COLOR_0').getArray()];
  assert.deepEqual(paint(a, 'intact'), paint(b, 'intact')); assert.deepEqual(paint(a, 'propDisc_m').slice(0, 4), [255, 0, 0, 255]); assert.deepEqual(bodyTris(a.root), bodyTris(b.root));
});
test('三架的轉盤：和槳一樣大，越遠面越少；最遠一層把槳帽畫進去', () => {
  for (const P of [M5, M2, E13]) { const size = []; for (const far of [0, 1, 2, 3]) { const T = blurDisc(P, far).flat(); size.push(T.length); const r = Math.max(...T.flat().map((p) => Math.hypot(p[0], p[1]))); assert.ok(Math.abs(r - P.prop.r) < 0.01, `${P.id} 半徑 ${r}`); const tip = Math.min(...T.flat().map((p) => p[2])); assert.equal(far === 3, tip < P.prop.at[2] - 0.15, `${P.id} 第 ${far} 層`); } assert.ok(size[0] > size[1] && size[1] > size[2] && size[2] > size[3], size.join()); }
});
