// 真的場景的接點：換成座標以後，地上的在地面、水上的在水面、空中的在空中，沒有一個埋在地裡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { makeWorld } from '../../engine/world/index.js';
import { battle } from '../../engine/world/test/island.js';

const root = new URL('../../packs/', import.meta.url), json = (/** @type {string} */ p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
/** 組開場做的那一步：［東, 北, 高］→［東, 上, 南］，沒寫高的先放 `up` */
const turn = (/** @type {any} */ a) => { const up = a.up ?? 0, v = (/** @type {number[]} */ p) => [p[0], p[2] ?? up, p[1] === 0 ? 0 : -p[1]]; return { snap: 'ground', ...a, up, ...(a.at && { at: v(a.at) }), ...(a.line && { line: a.line.map(v) }), ...(a.poly && { poly: a.poly.map(v) }) }; };
for (const p of readdirSync(root)) if (existsSync(new URL(`${p}/terrain/`, root))) test(`${p} 每一個場景的接點都換得成座標`, () => {
  for (const [n, id] of readdirSync(new URL(`${p}/terrain/`, root)).entries()) {
    const dir = `${p}/terrain/${id}`, kit = makeWorld({ terrain: { info: json(`${dir}/terrain.json`), height: new Uint8Array(readFileSync(new URL(`${dir}/height.bin`, root))).buffer } }), spot = kit.spots(battle().setup), g = /** @type {any} */ (kit.ground); let seen = 0;
    for (const [k, raw] of Object.entries(json(`${dir}/anchors.json`).anchors)) { const a = turn(raw), b = spot(a), was = a.at ? [a.at] : a.line ?? a.poly, now = b.at ? [b.at] : b.line ?? b.poly; now.forEach((/** @type {number[]} */ q, /** @type {number} */ i) => { seen++; const land = g.bare(q[0], q[2]), top = a.snap === 'water' ? 0 : Math.max(0, land), own = was[i][1] !== a.up; assert.ok(own ? q[1] === was[i][1] : Math.abs(q[1] - top - a.up) < 1e-9, `第 ${n + 1} 個 ${k}`); assert.deepEqual([q[0], q[2]], [was[i][0], was[i][2]]); if (!own && a.snap !== 'water') assert.ok(q[1] >= land); }); }
    assert.ok(seen > 3);
  }
});
