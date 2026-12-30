// 陽炎型重做：外面在用的名稱一個都不能少；1942 年那一份只差主砲、機砲、電探
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { destroyer } from '../../models/patches/ship/destroyer.mjs';
import K45 from '../../models/patches/ship/plans/kagero-1945.mjs';
import K42 from '../../models/patches/ship/plans/kagero-1942.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url))); const hull = (id) => json(`packs/pacific/units/${id}/hull.json`);
const NAMES = {
  zones: ['bow', 'mid', 'stern', 'magazine-1', 'magazine-2', 'magazine-3', 'engine', 'bridge', 'funnel', 'rudder'], cuts: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `cut_${i}`),
  points: ['fire_bow', 'fire_mid', 'fire_stern', 'fire_bridge', 'fire_magazine_1', 'fire_magazine_2', 'fire_magazine_3', 'smoke_funnel', 'smoke_rudder', 'smoke_engine', 'blast_magazine_1', 'blast_magazine_2', 'blast_magazine_3'],
};

for (const [id, guns, aa] of [['kagero-1945', ['T1', 'T2'], ['aa1', 'aa2', 'aa3', 'aa4', 'aa5']], ['kagero-1942', ['T1', 'T2', 'T3'], ['aa3', 'aa4']]]) test(`${id}：匯入那一份的分區、點、切面、砲塔、砲口、機砲代號都還在，指到的分區也都在`, () => {
  const h = hull(id); const zones = h.zones.map((z) => z.zone); for (const z of NAMES.zones) assert.ok(zones.includes(z), z); for (const k of ['points', 'cuts']) for (const n of NAMES[k]) assert.ok(h[k][n], n);
  for (const g of guns) { assert.ok(h.joints[g], g); for (const i of [0, 1]) assert.ok(h.muzzles[`${g}_${i}`], `${g}_${i}`); } const mounts = h.mounts.map((m) => m.id); for (const a of aa) assert.ok(mounts.includes(a), a);
  assert.deepEqual(Object.keys(h.cuts), NAMES.cuts); for (const x of [...Object.values(h.points), ...h.mounts, ...Object.values(h.drops)]) if (x.zone) assert.ok(zones.includes(x.zone), x.zone);
});
test('七個沉沒情境照舊；耐久、船殼厚度、彈藥噸數沿用', () => {
  const s = json('packs/pacific/units/kagero-1945/sink.json'); assert.deepEqual(Object.keys(s.cases).sort(), ['ddbow', 'ddh', 'ddkeel', 'ddlight', 'ddmag', 'ddside', 'ddtt']); assert.equal(s.knobs.kappa, 6); assert.deepEqual(s.magazines.map((m) => [m.id, m.tons]), [['M1', 90], ['BO2', 60], ['M2', 110], ['EO1', 60]]);
  const z = Object.fromEntries(hull('kagero-1945').zones.map((q) => [q.zone, q])); for (const [k, hp, mm] of [['bow', 90, 8], ['mid', 180, 8], ['stern', 90, 8], ['magazine-1', 60, 8], ['magazine-2', 70, 8], ['magazine-3', 40, 0], ['engine', 120, 8], ['bridge', 60, 0], ['funnel', 50, 0]]) assert.deepEqual([z[k].hp, z[k].armorMm], [hp, mm], k);
});
test('1942 和 1945 是同一副船身；1942 沒有電探與單裝機砲', () => {
  assert.deepEqual(K42.lines, K45.lines); assert.deepEqual(K42.sheer, K45.sheer); const has = (P, re) => re.test(JSON.stringify(destroyer(P).detail) + JSON.stringify(destroyer(P).params)); assert.ok(has(K45, /jp-radar-22/) && has(K45, /jp-25mm-single/)); assert.ok(!has(K42, /jp-radar-22/) && !has(K42, /jp-25mm-single/));
});
test('名稱整個字相同才換，沒寫就一個都不動', () => {
  const { names, ...rest } = K45; const zones = (P) => destroyer(P).zones.zones.map((z) => z.zone); assert.ok(names); assert.ok(zones(rest).includes('tubes-1') && zones(rest).includes('funnel-1')); assert.ok(zones(K45).includes('magazine-3') && !zones(K45).includes('tubes-1')); assert.ok(zones(K45).includes('funnel-2'));
});
