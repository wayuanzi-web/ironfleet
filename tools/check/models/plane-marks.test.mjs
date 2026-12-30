// 最遠一層的標誌與座艙罩：減完面以後顏色跨在一個大三角形上的，會切開再上色；葉尖色帶轉起來是一圈
import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { Document } from '@gltf-transform/core';
import { bbox, triangles } from '../../models/lib/doc.mjs';
import { remake } from '../../models/lib/far.mjs';
import { PLAN as M5 } from '../../models/patches/a6m5/plan.mjs';
import { PLAN as M2 } from '../../models/patches/a6m2/plan.mjs';
import { PLAN as E13 } from '../../models/patches/e13a/plan.mjs';
import { blurDisc, blurTips } from '../../models/patches/plane/parts.mjs';

const near = (a, b, d) => Math.abs(a - b) < d;
// 一塊 8 公尺見方的綠板，中間一個半徑 1 公尺的紅圓；旁邊一塊玻璃
async function board() {
  const d = new Document(); const b = d.createBuffer(); const acc = (t, a) => d.createAccessor().setBuffer(b).setType(t).setArray(a); const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="rgb(60,80,60)"/><circle cx="128" cy="128" r="32" fill="rgb(200,20,20)"/></svg>';
  const skin = d.createMaterial('paint').setExtras({ lib: 'paint-matte' }).setBaseColorTexture(d.createTexture('skin').setImage(await sharp(Buffer.from(svg)).png().toBuffer()).setMimeType('image/png')); skin.getBaseColorTextureInfo().setTexCoord(1); const glass = d.createMaterial('glass').setBaseColorFactor([0.35, 0.45, 0.48, 0.3]).setAlphaMode('BLEND');
  const slab = (x0, x1, y0, y1, m, n) => { const p = []; const u = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = (a, c) => [x0 + ((x1 - x0) * a) / n, y0 + ((y1 - y0) * c) / n]; for (const [a, c] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { const [x, y] = q(a, c); p.push(x, y, 0); u.push((x + 4) / 8, 1 - (y + 4) / 8); } } const N = new Float32Array(p.length); for (let i = 2; i < N.length; i += 3) N[i] = 1; return d.createPrimitive().setMaterial(m).setAttribute('POSITION', acc('VEC3', new Float32Array(p))).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_1', acc('VEC2', new Float32Array(u))).setIndices(acc('SCALAR', Uint32Array.from({ length: p.length / 3 }, (_, i) => i))); };
  const root = d.createNode('LOD0'); d.createScene().addChild(root); root.setMesh(d.createMesh('LOD0').addPrimitive(slab(-4, 4, -4, 4, skin, 24)).addPrimitive(slab(4, 6, -1, 1, glass, 6))); return d;
}
const faces = (d, name) => { const out = []; for (const q of d.getRoot().listNodes().find((n) => n.getName() === name).getMesh().listPrimitives()) { const [P, I] = [q.getAttribute('POSITION'), q.getIndices()]; const c = q.getMaterial().getBaseColorFactor(); for (let i = 0; i < I.getCount(); i += 3) out.push({ c, p: [0, 1, 2].map((k) => P.getElement(I.getScalar(i + k), [])) }); } return out; };
const area = ({ p: [a, b, c] }) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
const red = ({ c }) => c[0] > 0.35 && c[1] < 0.03;
test('最遠一層：紅圓還是紅圓，大小和位置都對；玻璃是暗的；面數不超過多給的上限', async () => {
  const lods = [600, 300, 20]; const fine = { add: 400, glass: [0.05, 0.06, 0.07] }; const [plain, cut] = [await board(), await board()]; const [a] = [(await remake(plain, lods, { one: true })).at(-1)]; const b = (await remake(cut, lods, { one: true, fine })).at(-1);
  const spot = faces(cut, 'LOD3').filter(red); const size = spot.reduce((s, f) => s + area(f), 0); assert.ok(near(size, Math.PI, 0.35), `紅色面積 ${size}，應該約 3.14`); for (const f of spot) for (const [x, y] of f.p) assert.ok(Math.hypot(x, y) < 1.45, `紅色跑到 ${x},${y}`);
  assert.ok(!near(faces(plain, 'LOD3').filter(red).reduce((s, f) => s + area(f), 0), Math.PI, 0.35), '沒有切的時候本來就對，這一條測不出東西'); assert.ok(b.tris > a.tris && b.tris <= a.tris + fine.add, `${a.tris} → ${b.tris}`);
  const pane = faces(cut, 'LOD3').filter((f) => (f.p[0][0] + f.p[1][0] + f.p[2][0]) / 3 > 4); assert.ok(near(pane.reduce((s, f) => s + area(f), 0), 4, 0.1) && pane.every((f) => f.c[0] < 0.08 && f.c[3] === 1), '玻璃不是暗的');
  const whole = (d) => bbox(triangles(d.getRoot().listNodes().find((n) => n.getName() === 'LOD3'))).size.slice(0, 2).map((x) => x.toFixed(2)).join(); assert.equal(whole(cut), whole(plain));
});
test('葉尖色帶轉起來是一圈：位置照槳葉的色帶，貼著轉盤；最遠一層不畫', () => {
  for (const P of [M5, M2, E13]) for (const far of [0, 1, 2, 3]) { const T = blurTips(P, far); if (far === 3) { assert.equal(T.length, 0); continue; } const want = P.prop.tips || [[0.145, 0.195, 'yellow']]; assert.deepEqual([...new Set(T.map(([ink]) => ink))], [...new Set(want.map((x) => x[2]))]);
    const r = T.flatMap(([, t]) => t.flat()).map((p) => Math.hypot(p[0], p[1])); for (const x of r) assert.ok(want.some(([a, b]) => x > P.prop.r - b - 0.01 && x < P.prop.r - a + 0.01), `${P.id} ${x}`); const z = (l) => { const v = l.flat(2).map((p) => p[2]); return [Math.min(...v), Math.max(...v)]; }; const [d, t] = [z(blurDisc(P, far)), z(T.map((x) => x[1]))]; assert.ok(t[0] > d[0] && t[1] < d[1], `${P.id} 凸出轉盤`); }
});
