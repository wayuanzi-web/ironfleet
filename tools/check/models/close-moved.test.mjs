// 修補程式把會動的一塊搬到別的地方（大和的外側螺旋槳）：近景的 close 也搬，搬完才比位置；沒搬就停
import assert from 'node:assert/strict';
import test from 'node:test';
import { accept } from '../../models/import-classic.mjs';
import { bbox, find, triangles } from '../../models/lib/doc.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { ship } from './helper.mjs';
import { open, program } from './close-helper.mjs';
const cut = { do: 'split', node: 'hull', by: 'lump', into: { rud1: [{ x: [-1, 1], y: [-9, -2], z: [121.6, 127.4] }] }, why: '舵要會動' }; const turn = { do: 'joint', node: 'rud1', at: [0, -5.5, 114.5], axis: [0, 1, 0], min: -0.6, max: 0.6, rate: 0.06, why: '會動' };
const SHIFT = "const push = (d, find) => { const n = find(d, 'rud1_m') || find(d, 'rud1'); for (const p of n.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION').clone(); const v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); v[2] -= 9; a.setElement(i, v); } p.setAttribute('POSITION', a); } };\nexport default function (d, { find }) { push(d, find); }\n";
test('平常版和近景的程式都把舵往前搬 9 公尺：過，兩邊位置相同；近景沒搬就停', async (t) => {
  const x = await ship(t, [cut, turn], { close: true }); writeJson(`${x.d}/patch.json`, { ...readJson(`${x.d}/patch.json`), closeSteps: [cut] }); await accept(x.s.repo(), x.s.repo().models.get('_fake.big'));
  program(x.s, `${SHIFT}export function close(d, { find }) { push(d, find); }`); const r = await x.build(); const z = async (l) => { const b = bbox(triangles(find(await open(x.s, l), 'rud1'))); return (b.lo[2] + b.hi[2]) / 2; }; const [a, b] = [await z(r.index.layers.near), await z(r.index.layers.close[0])]; assert.ok(Math.abs(a - b) < 0.05 && a < 117, `${a} 和 ${b}`);
});
test('近景的程式沒有跟著搬：停，說是哪一塊、差多少', async (t) => {
  const x = await ship(t, [cut, turn], { close: true }); writeJson(`${x.d}/patch.json`, { ...readJson(`${x.d}/patch.json`), closeSteps: [cut] }); await accept(x.s.repo(), x.s.repo().models.get('_fake.big')); program(x.s, `${SHIFT}export function close() {}`); await assert.rejects(x.build(), /近景的 rud1 和平常版那一塊的中心差 9(\.0\d*)? 公尺/);
});
test('近景切錯塊（切到前面那片舵），程式照樣把它搬了 9 公尺：還是停', async (t) => {
  const x = await ship(t, [cut, turn], { close: true }); const wrong = { ...cut, into: { rud1: [{ x: [-1, 1], y: [-10, -6.5], z: [108.4, 112.6] }] } }; writeJson(`${x.d}/patch.json`, { ...readJson(`${x.d}/patch.json`), closeSteps: [wrong] }); await accept(x.s.repo(), x.s.repo().models.get('_fake.big')); program(x.s, `${SHIFT}export function close(d, { find }) { push(d, find); }`); await assert.rejects(x.build(), /近景的 rud1 和平常版那一塊的中心差 1\d(\.\d+)? 公尺，可能切錯塊/);
});
