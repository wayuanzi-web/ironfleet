// 通用分艙：五種船各產一艘，格式能用、靜置 60 秒不翻、中兩枚魚雷會動；主要目標不准用。沉沒驗收程式也在這裡試
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { generic } from '../../engine/ship/flood/generic.js';
import { run } from '../../engine/ship/flood/accept.mjs';
import { unit } from './shots.mjs';
const F = makeFlood(); const DEG = 180 / Math.PI;
const SHIPS = [
  { id: 'capital', type: 'capital', lengthM: 213, beamM: 31, draftM: 9.7, massT: 39000 }, { id: 'carrier', type: 'carrier', lengthM: 222, beamM: 22, draftM: 7.7, massT: 20000 }, { id: 'destroyer', type: 'destroyer', lengthM: 118, beamM: 10.8, draftM: 3.8, massT: 2500 },
  { id: 'cargo', type: 'cargo', lengthM: 128, beamM: 17.8, draftM: 8.3, massT: 13500 }, { id: 'tanker', type: 'tanker', lengthM: 153, beamM: 20.4, draftM: 9, massT: 21000 },
];
for (const g of SHIPS) test(`通用分艙 ${g.id}：靜置不動，中兩枚會動`, () => {
  const sink = generic(g); assert.equal(sink.from.kind, 'generic'); assert.deepEqual(Object.keys(unit('yahagi-1945')).filter((k) => !(k in sink) && !['generated', 'levels', 'cases', 'deckMap'].includes(k)), []);
  assert.ok(Math.abs(F.kind(sink).KNOB.kappa) > 0); const P = F.kind(sink); P.init(null, []); assert.ok(P.M.fc > 0.9 && P.M.fc < 1.15, `排水量對得起來：${P.M.fc}`); for (const c of sink.compartments) assert.ok(c.volM3 > 0 && c.capT > 0 && c.to.length > 0, `艙 ${c.id}`);
  const s = F.create(sink); F.hole(s, { local: [0, 0, 0], areaM2: 1e-9, kind: 'deck' }); for (let n = 0; n < 1200; n++) F.step(s, 5000); const p = F.pose(s); assert.equal(p.state, 'afloat'); assert.ok(Math.abs(p.heel * DEG) < 0.2 && Math.abs(p.trim * DEG) < 0.2 && Math.abs(p.sink) < 0.05, JSON.stringify(p));
  for (const z of [-0.15, 0.15]) F.hole(s, { local: [-g.beamM / 2, -3, z * g.lengthM] }); for (let n = 0; n < 1200; n++) F.step(s, 5000); const q = F.pose(s); assert.ok(q.floodT > g.massT * 0.02, `進水 ${q.floodT}`); assert.ok(q.sink > 0.1 || Math.abs(q.heel * DEG) > 1);
});
test('通用分艙：段數、彈藥庫、油槽照船種', () => {
  const of = (t, more = {}) => generic({ ...SHIPS.find((x) => x.type === t), ...more }); assert.deepEqual(SHIPS.map((x) => generic(x).cuts.length + 1), [12, 12, 9, 7, 10]); assert.deepEqual(SHIPS.map((x) => generic(x).magazines.map((m) => m.kind).join()), ['shell,shell', 'gas,shell,shell,gas', 'shell,shell', '', '']); assert.equal(of('cargo', { ammoT: 4000 }).magazines.length, 4); assert.equal(of('tanker').tanks.length, 18); assert.ok(SHIPS.every((x) => generic(x).tanks.length));
});
test('載彈藥的貨輪會爆，沒載的不會', () => {
  const boom = (ammoT) => { const sink = generic({ ...SHIPS[3], ammoT }); const s = F.create(sink); const out = []; for (let i = 0; i < 3; i++) { F.hole(s, { local: [0, 9, -30], kind: 'deck' }); F.fire(s, { local: [0, 9, -30] }); F.strike(s, { by: 'bomb', magazine: 'H2' }); } for (let n = 0; n < 20 * 130; n++) { F.step(s, 5000); out.push(...s.news.splice(0).map((x) => x.kind)); } return out.includes('cookoff'); };
  assert.equal(boom(4000), true); assert.equal(boom(0), false);
});
test('主要目標、有指定沉法的船、尺寸不合理的，不准用通用分艙', () => {
  assert.throws(() => generic({ id: 'yamato', type: 'capital', lengthM: 263, beamM: 37.4, draftM: 10.4, massT: 69100 }, { mainTarget: true }), /主要目標，要用專屬/); assert.throws(() => generic(SHIPS[0], { sinkWays: ['cap-left'] }), /有指定沉法/);
  assert.throws(() => generic({ ...SHIPS[0], type: 'liner' }), /船種 liner 不認得/); assert.throws(() => generic({ ...SHIPS[0], massT: 390000 }), /對不起來/); assert.throws(() => generic({ ...SHIPS[0], draftM: undefined }), /少了 draftM/); assert.throws(() => generic({ ...SHIPS[0], ammoT: 1 }), /不是貨輪/);
});
test('沉沒驗收：同樣資料兩次一樣；資料變了看得出來；戰役的參數分兵器與無雙', () => {
  const sink = unit('kagero-1945'); const q = { sink, arms: 'historic', rampage: 0 }; const a = run(q); assert.equal(a.tuned, false); assert.deepEqual(run({ ...q, sink: structuredClone(sink) }), a); assert.ok(a.ways.some((w) => w.class !== 'afloat')); const heavy = structuredClone(sink); heavy.floodT = 5; heavy.knobs.kappa *= 50; assert.notEqual(run({ ...q, sink: heavy }).class + run({ ...q, sink: heavy }).sec, a.class + a.sec);
  const data = { sides: [{ groups: [{ id: 'dd1', unit: 'kagero-1945' }] }], sinkTuning: { breakthrough: { dd1: { magazine: { fuseSec: 20 } } }, rampage: { dd1: { magazine: { fuseSec: 5 } } } } }; const sec = (arms, rampage) => run({ sink, arms, rampage, data }).ways.at(-1).sec; assert.deepEqual([sec('historic', 2), sec('breakthrough', 0), sec('breakthrough', 2)], [44, 24, 9]);
});
