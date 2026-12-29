// 真的場景檔：查詢算的高度和場景工具展示頁算的一樣。引擎裡的測試不能指到內容包，所以放在這裡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { makeWorld } from '../../engine/world/index.js';
import { battle } from '../../engine/world/test/island.js';

const root = new URL('../../packs/', import.meta.url), S = createRequire(import.meta.url)('../../tools/models/scene/viewer/shared.js');
for (const p of readdirSync(root)) for (const id of existsSync(new URL(`${p}/terrain/`, root)) ? readdirSync(new URL(`${p}/terrain/`, root)) : []) test(`真的場景（${p} 第 ${readdirSync(new URL(`${p}/terrain/`, root)).indexOf(id) + 1} 個）：和展示頁算的高度一樣`, () => {
  const dir = new URL(`${p}/terrain/${id}/`, root), info = JSON.parse(readFileSync(new URL('terrain.json', dir), 'utf8')), raw = readFileSync(new URL('height.bin', dir)), height = new Uint8Array(raw).buffer, w = makeWorld({ terrain: { info, height, anchors: JSON.parse(readFileSync(new URL('anchors.json', dir), 'utf8')) } }).create(battle()), blocks = S.decode(info, height), R = info.outer?.radiusM ?? info.radiusM;
  let k = 3; const r = () => ((k = k * 48271 % 2147483647) / 2147483647 * 2 - 1) * R; for (let i = 0; i < 3000; i++) { const e = r() * (i % 2 ? 1 : .2), n = r() * (i % 2 ? 1 : .2); assert.ok(Math.abs(w.height(e, -n) - S.height(blocks, e, n)) < 1e-9); }
});
