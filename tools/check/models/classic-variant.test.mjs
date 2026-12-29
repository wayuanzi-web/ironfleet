// 匯入的船當年代版本的母檔：差分的五個動作、自己的修補步驟、近景跟著換、寫錯要停
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ship } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { extra, find, triangles } from '../../models/lib/doc.mjs';
import { keys } from '../../models/lib/key.mjs';
import { mountsOf } from '../../models/lib/mounts.mjs';
import { read } from '../../models/lib/process.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';

const SHIP = { vertexPaint: true, bakedParts: true }; const DD = { file: 'kagero', flags: { ...SHIP, bakedMounts: true, noHull: true } }; const DET = { why: '測試', src: '測試', conf: '推估' };
// 在 big（匯入的）底下放一艘差分船
function late(b, v, { id = 'late', base = 'big', spec = {}, detail = null } = {}) {
  const d = b.s.at(`models/sea/${id}`); fs.mkdirSync(`${d}/detail`, { recursive: true }); const flags = readJson(`${b.d}/spec.json`).flags; writeJson(`${d}/spec.json`, { id, schema: 1, level: 3, origin: 'classic', template: null, extends: base, flags, parts: ['fake-gun'], ...spec }); fs.copyFileSync(`${b.d}/refs.json`, `${d}/refs.json`); writeJson(`${d}/variant.json`, v); if (detail) writeJson(`${d}/detail/${detail[0]}.json`, detail[1]);
  return { d, build: () => { const R = b.s.repo(); return buildAny(R, R.models.get(`_fake.${id}`), { out: b.s.out }); } };
}
const layer = (b, l) => read(fs.readFileSync(path.join(b.s.out, 'assets', l.file))); const ids = (n) => mountsOf(n.getExtras()).map((m) => m.id);
test('大和當母檔：拿掉、換掉、移動、加砲座、加細節、拿掉與加上砲塔，平常版和近景一樣；母檔不受影響', async (t) => {
  const b = await ship(t, [{ do: 'anchors', zones: [{ zone: 'bow', shape: 'section', z0: -120, z1: -60, y0: -5, y1: 10 }], why: '分區' }], { close: true }); const { accept } = await import('../../models/import-classic.mjs'); await accept(b.s.repo(), b.s.repo().models.get('_fake.big')); const old = await b.build(); const was = mountsOf(find(await layer(b, old.index.layers.near), 'LOD0').getExtras()); const at = (id) => was.find((m) => m.id === id).at;
  const v = late(b, { remove: ['mount:aa1', 'T3', 'zone:bow'], replace: { aa2: 'part:fake-gun' }, move: { aa3: [0, 0, 1.5], T1: [0, 0, 2] }, add: [{ to: 'mounts', id: 'aa90', part: 'fake-gun', at: [0, 'deck+0.5', -100], yaw: 1 }, { to: 'turrets', id: 'T9', part: 'fake-gun', at: [0, 'deck', 105] }, { id: 'box', part: 'fake-gun', at: [2, 'deck', -105], ...DET }] }, { detail: [4, [{ id: 'fine4', part: 'fake-gun', at: [3, 'deck', -105], ...DET }]] });
  const r = await v.build(); assert.deepEqual(r.rules.bad, []);
  const got = []; for (const [l, root] of [[r.index.layers.near, 'LOD0'], [r.index.layers.close[0], 'CLOSE']]) {
    const d = await layer(b, l); const R = find(d, root); const list = mountsOf(R.getExtras()); const one = (id) => list.find((m) => m.id === id); assert.ok(!ids(R).includes('aa1')); assert.equal(list.length, was.length); assert.equal(one('aa2').part, 'fake-gun'); assert.ok(Math.abs(one('aa3').at[2] - at('aa3')[2] - 1.5) < 1e-3); assert.equal(find(d, 'T3'), null); assert.ok(triangles(find(d, 'T9')).length, 'T9 有網格'); assert.ok(find(d, 'muzzle_T9_0')); assert.ok(find(d, 'part_fake-gun'));
    assert.equal(R.getExtras().placed['fake-gun'].length, 1, '等級 3：第 4 級的細節不畫'); got.push([list.map((m) => [m.id, m.at]), R.getExtras().placed['fake-gun'], find(d, 'T1').getWorldTranslation().map((x) => x.toFixed(2)), find(d, 'T9').getWorldTranslation().map((x) => x.toFixed(2))]);
  }
  assert.deepEqual(got[0], got[1], '兩邊位置相同'); assert.equal(r.meta.joints['zone:bow'], undefined); assert.ok(Math.abs(r.meta.joints.T1.at[2] - old.meta.joints.T1.at[2] - 2) < 0.02); assert.deepEqual((await b.build()).meta.joints, old.meta.joints, '母檔照舊');
  const key = () => keys(b.s.repo())('model', '_fake.late'); const k = key(); writeJson(`${b.d}/patch.json`, { ...readJson(`${b.d}/patch.json`), groundY: 1 }); assert.notEqual(key(), k, '母檔一改，差分要重建');
});
test('砲畫在船身裡的陽炎當母檔：steps 切出來換掉、加新的砲；疊第二層差分；只改擺放表就停', async (t) => {
  const b = await ship(t, [], DD); const split = { do: 'split', node: 'LOD0_m', by: 'lump', into: { old: [{ x: [-1.3, 1.3], y: [8.8, 10.2], z: [-34.8, -30.2] }] }, why: '切出來', expect: { tris: 21204 } };
  const v = late(b, { add: [{ to: 'mounts', id: 'aa9', part: 'fake-gun', at: [0, 9, 5] }], steps: [split, { do: 'part', part: 'fake-gun', mounts: [{ id: 'aa5' }], nodes: ['old'], why: '換' }] });
  const j = readJson(`${v.d}/variant.json`); let said; await v.build().catch((x) => { said = x.message; }); j.steps[1].expect = JSON.parse(/現在是 (\{.*\})）/.exec(said)[1]); writeJson(`${v.d}/variant.json`, j); const r = await v.build(); assert.deepEqual(r.rules.bad, []); assert.deepEqual(r.meta.joints['mount:aa5'].at, [0, 8.82, -31.6]); assert.deepEqual(r.meta.joints['mount:aa9'].at, [0, 9, 5]);
  const w = late(b, { remove: ['aa9'], move: { aa5: [0, 0, 0.5] } }, { id: 'later', base: 'late' }); const q = await w.build(); assert.equal(q.meta.joints['mount:aa9'], undefined); assert.deepEqual(q.meta.joints['mount:aa5'].at, [0, 8.82, -31.1]);
  const z = late(b, { remove: ['aa1'] }, { id: 'bad' }); await assert.rejects(z.build(), /bad variant\.json：砲座 aa1 畫在船身裡（bakedMounts）.*split/);
  const deep = late(b, { remove: [] }, { id: 'deep', base: 'later' }); await assert.rejects(deep.build(), /差分最多疊兩層/);
});
test('寫錯就停：對不上母檔、改骨架參數、旗標沒跟母檔、近景沒說怎麼辦、原檔還沒匯入、自己做的船寫 steps', async (t) => {
  const b = await ship(t, [], { close: true }); const go = async (v, opt, want) => { const x = late(b, v, opt); await assert.rejects(x.build(), want); };
  await go({ remove: ['aa999'] }, {}, /拿掉 aa999：母檔沒有。現有的砲座是 aa1、/); await go({ replace: { nope: 'part:fake-gun' } }, {}, /換掉 nope/); await go({ add: [{ to: 'mounts', id: 'aa1', part: 'fake-gun', at: [0, 9, 0] }] }, {}, /加上已經有的 aa1/); await go({ params: { 'dims.length': 3 } }, {}, /母檔 _fake\.big 是匯入的，沒有骨架參數可以改/);
  await go({}, { spec: { flags: { vertexPaint: true } } }, /flags 也要有母檔的 bakedParts/); await go({}, { spec: { origin: 'own' } }, /origin 也要寫 classic/); await go({ steps: [{ do: 'drop', node: 'T3', why: 'x' }] }, {}, /late 差分 steps 第 1 步（drop）：沒寫 expect（現在是/);
  await go({ steps: [{ do: 'drop', node: 'T3', why: 'x', expect: { tris: 2272 } }] }, {}, /steps 改了網格（drop），母檔有近景：近景要做什麼寫在 closeSteps/);
  const five = [{ id: 'x5', part: 'fake-gun', at: [0, 'deck', 100], ...DET }]; const five5 = late(b, {}, { spec: { level: 5 }, detail: [5, five] }); const r = await five5.build(); assert.equal(find(await layer(b, r.index.layers.near), 'LOD0').getExtras().placed?.['fake-gun'], undefined, '第 5 級只在近景'); assert.equal(find(await layer(b, r.index.layers.close[0]), 'CLOSE').getExtras().placed['fake-gun'].length, 1);
  fs.rmSync(`${b.d}/source-close.glb`); await assert.rejects(five5.build(), /第 5 級的細節（x5），母檔沒有近景可以放/); fs.rmSync(`${b.d}/source.glb`); await assert.rejects(five5.build(), /母檔 _fake\.big 是從經典版匯入的，還沒有 source\.glb/);
  b.s.edit('models/sea/fake-ship-a-late/variant.json', (x) => { x.steps = []; }); await assert.rejects(buildAny(b.s.repo(), b.s.repo().models.get('_fake.fake-ship-a-late'), { out: b.s.out }), /只有母檔是匯入的才用得到/);
});
