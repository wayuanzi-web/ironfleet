// 真的場景：地面圖解出來的號碼，和場景工具自己讀的一格不差；問世界的種類，和場景來源檔寫的地方對得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { groundCells } from '../../engine/world/cells.js';
import { makeWorld } from '../../engine/world/index.js';
import { battle } from '../../engine/world/test/island.js';

const root = new URL('../../packs/', import.meta.url), P = createRequire(import.meta.url)('../../tools/models/scene/lib/png.js');
const file = (/** @type {string} */ p) => readFileSync(new URL(p, root)), json = (/** @type {string} */ p) => JSON.parse(file(p).toString('utf8'));
const open = (/** @type {string} */ dir) => { const info = json(`${dir}/terrain.json`); return { info, kit: makeWorld({ terrain: { info, height: new Uint8Array(file(`${dir}/height.bin`)).buffer, png: file(`${dir}/ground.png`), anchors: json(`${dir}/anchors.json`) } }) }; };

for (const p of readdirSync(root)) if (existsSync(new URL(`${p}/terrain/`, root))) test(`${p} 每一個場景的地面圖都解得開，和場景工具讀的一格不差`, () => {
  for (const id of readdirSync(new URL(`${p}/terrain/`, root))) { const png = file(`${p}/terrain/${id}/ground.png`); assert.ok(Buffer.from(groundCells(png, json(`${p}/terrain/${id}/terrain.json`))).equals(Buffer.from(P.read(png).pixels)), id); }
});
test('景01：跑道與船廠是水泥、海裡是水、高山是密林', () => {
  const { kit } = open('pacific/terrain/pearl-harbor-1941'), w = kit.create(battle()), g = (/** @type {number} */ e, /** @type {number} */ n) => w.ground(e, -n);
  for (const s of json('pacific/models/scene/pearl-harbor-1941/shape.json').strokes?.filter((/** @type {any} */ x) => x.do === 'paint' && x.line) ?? []) for (const t of [.2, .4, .6, .8]) { const [a, b] = s.line, e = a[0] + (b[0] - a[0]) * t, n = a[1] + (b[1] - a[1]) * t; if (w.depth(e, -n) === 0) assert.equal(g(e, n), s.ground, `${s.id} ${t}`); }
  assert.equal(g(1475, -3475), 'concrete'); assert.equal(g(-8780, -4260), 'concrete'); assert.equal(g(1239, 321), 'water'); assert.equal(g(0, -9500), 'water');
  heights(kit, { reef: true }); let top = 0; const B = /** @type {any} */ (kit.ground).bare;
  for (let i = 2; i < 3000; i += 11) for (let j = 2; j < 3000; j += 11) { const x = i * 8 + 4 - 12000, z = j * 8 + 4 - 12000; if (B(x, z) > 225 && Math.hypot(B(x + 8, z) - B(x - 8, z), B(x, z + 8) - B(x, z - 8)) / 16 < Math.tan(25 * Math.PI / 180)) { top++; assert.equal(g(x, -z), 'jungle', `${x},${z}`); } } assert.ok(top > 20, String(top));
});
test('景03：機場是平的草地，深海是海底，岸上沒有海底也沒有礁盤', () => {
  const { kit, info } = open('pacific/terrain/wheeler-1941'), w = kit.create(battle()); assert.equal(info.radiusM, 14000); for (const [e, n] of [[2450, -4990], [3150, -4990], [3850, -4990], [-3650, 7950], [-2900, 8600]]) assert.equal(w.ground(e, -n), 'grass'); heights(kit, {});
});
/** 種類和高度對得上：上下左右沒有翻、沒有歪。`reef`＝來源檔把一整片塗成礁盤，不分水陸。只比每一格的正中央，和場景工具分類時看的是同一點 */
function heights(/** @type {ReturnType<typeof makeWorld>} */ kit, /** @type {{ reef?: boolean }} */ { reef }) {
  const G = /** @type {any} */ (kit.ground), m = G.info.groundM, R = G.info.radiusM, n = 2 * R / m; let deep = 0, dry = 0;
  for (let j = 3; j < n; j += 17) for (let i = 5; i < n; i += 13) { const x = (i + .5) * m - R, z = (j + .5) * m - R, h = G.bare(x, z), k = G.kind(x, z); if (h < -3.1) { deep++; assert.ok(k === 'seabed' || (reef && k === 'reef'), `${x},${z} 深 ${h} 卻是 ${k}`); } else if (h > 2) { dry++; assert.ok(k !== 'seabed' && (reef || k !== 'reef'), `${x},${z} 高 ${h} 卻是 ${k}`); } }
  assert.ok(deep > 200 && dry > 200, `${deep} ${dry}`);
}
