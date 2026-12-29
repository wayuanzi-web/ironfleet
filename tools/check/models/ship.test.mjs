// 重建一艘船的比對工具：差一點就要抓到、講得出是哪一片。有裝 Blender（MODELS_PYTHON）才真的重建。船殼樣板的測試也在這裡。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Document, io } from '../../models/lib/doc.mjs';
import { build, differ, look } from '../../models/ship-compare.mjs';
import { openEdges, shapes, volume } from '../../models/lib/geom.mjs';
import { body } from '../../models/lib/templates/warship.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { validate } from '../../models/lib/format.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { partOf } from '../../models/lib/build-own.mjs';
import { gunErrors, partMesh } from '../../models/lib/recipe.mjs';
import { linear } from '../../models/lib/mesh.mjs';
import { sand } from './helper.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..'); const BASE = readJson(path.join(ROOT, 'tools/models/baseline/yamato-1945.json'));
async function glb(fn = () => {}) {
  const d = new Document(); const b = d.createBuffer(); const s = d.createScene(); for (const name of ['hull', 'wreck_A_tear']) { const p = d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2])).setBuffer(b)).setMaterial(d.createMaterial('vc')); s.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(p)).setExtras({ pivot: [0, 1, 2] })); }
  fn(d); return look(Buffer.from(await io().writeBinary(d)));
}
const node = (d, n) => d.getRoot().listNodes().find((x) => x.getName() === n); const move = (n) => (d) => { node(d, n).getMesh().listPrimitives()[0].getAttribute('POSITION').setElement(1, [1.001, 0, 0]); };
test('比對：一樣就沒話說；移 1 公厘、搬轉軸、換材質、少一片都講得出是哪一個', async () => {
  const a = await glb(); assert.deepEqual(differ(a, await glb()), []);
  assert.match(differ(a, await glb(move('hull'))).join(), /hull 的三角形數一樣，內容不同/); assert.match(differ(a, await glb((d) => node(d, 'hull').setExtras({ pivot: [0, 1, 3] }))).join(), /節點 hull 不同/);
  assert.match(differ(a, await glb((d) => d.getRoot().listMaterials()[0].setName('deck'))).join(), /hull 的材質/); assert.match(differ(a, await glb((d) => node(d, 'hull').getMesh().dispose())).join(), /網格 hull 不見了/);
});
test('只有寫明「本來就會變」的那幾片可以內容不同，三角形數還是要一樣', async () => {
  const a = await glb(); assert.deepEqual(differ(a, await glb(move('wreck_A_tear')), BASE.soft), []); assert.match(differ(a, await glb(move('wreck_A_tear'))).join(), /wreck_A_tear/); assert.match(differ(a, await glb(move('hull')), BASE.soft).join(), /hull/);
  for (const n of Object.keys(BASE.files.game.meshes)) assert.ok(!BASE.soft.some((s) => new RegExp(s).test(n)), `${n} 不可以放寬`); assert.equal(Object.keys(BASE.files.wreck.meshes).filter((n) => BASE.soft.some((s) => new RegExp(s).test(n))).length, 6);
});
// 船殼樣板：GitHub 的機器用到時自己裝 Blender，所以那裡也會跑
const NO = process.env.MODELS_PYTHON || process.env.CI ? false : '沒有裝 Blender（MODELS_PYTHON）'; const FAKE = readJson(path.join(ROOT, 'tools/check/models/fixtures/packs/_fake/models/sea/fake-ship-a/params.json'));
const skin = (P, level = 4) => body(P, { level }).hull; const all = (h) => h.flatMap((s) => s.p); const span = (p, k) => { let [a, b] = [Infinity, -Infinity]; for (let i = k; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };
test('船殼樣板只看參數：別艘船的數字也做得出封閉的船殼；站位縮成 0.8 倍，全長跟著變 0.8 倍', { skip: NO }, () => {
  const ship = { ...FAKE, hull: { camber: 0.1, bulb: { z0: -44.2, z1: -34, y: -1.8, r: 0.8, nose: 2 } } }; assert.deepEqual(validate('params', ship), []);
  for (const level of [4, 5]) { const p = all(skin(ship, level)); assert.equal(openEdges(p), 0); assert.ok(volume(p) > 4000); assert.ok(Math.abs(span(p, 2) - 90) < 0.01); assert.ok(Math.abs(span(p, 0) - 10) < 0.05); }
  const Y = readJson(path.join(ROOT, 'packs/pacific/models/sea/yamato-1945/params.json')); assert.deepEqual(validate('params', Y), []); const big = all(skin(Y)); assert.equal(openEdges(big), 0); assert.ok(Math.abs(span(big, 2) - 263) < 0.05);
  const small = all(skin({ ...Y, stations: Y.stations.map((s) => ({ ...s, z: s.z * 0.8 })), hull: { camber: 0.35 } })); assert.ok(Math.abs(span(small, 2) - 263 * 0.8) < 0.05);
});
test('用船殼樣板的船走完整條管線：規則都過，接點和簡單樣板那一艘同名', { skip: NO }, async (t) => {
  const s = await sand(t); const get = async () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); }; const was = (await get()).units[0].hull;
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.template = 'warship'; }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.hull = { camber: 0.1 }; }); const now = await get(); assert.deepEqual(now.rules.bad, []);
  for (const k of ['zones', 'mounts']) assert.deepEqual(now.units[0].hull[k].map((x) => x.id || x.zone), was[k].map((x) => x.id || x.zone));
});
// 零件庫裡 Blender 做的零件（recipe）
const PARTS = [...new Repo(ROOT).parts.values()].filter((e) => readJson(path.join(e.dir, 'params.json')).recipe);
test('零件的網格來源只准寫一種；砲位寫錯會被抓', () => {
  assert.ok(PARTS.length >= 12); for (const e of PARTS) assert.deepEqual(validate('part', readJson(path.join(e.dir, 'params.json')), e.ref), []);
  const p = readJson(path.join(PARTS.find((e) => e.id === 'jp-155mm-triple').dir, 'params.json')); assert.match(validate('part', { ...p, shapes: [] }).join(), /寫一個、只寫一個/); assert.match(validate('part', { ...p, guns: [{ ...p.guns[0], shapes: [] }] }).join(), /就不寫 shapes/);
  const made = { body: {}, guns: p.guns.map((g) => ({ at: g.at, mesh: { steel: g.muzzle } })) }; assert.deepEqual(gunErrors(p, made), []); assert.match(gunErrors({ ...p, guns: p.guns.map((g) => ({ ...g, at: [g.at[0], g.at[1] + 0.1, g.at[2]] })) }, made).join(), /樞紐/); assert.match(gunErrors({ ...p, guns: p.guns.map((g) => ({ ...g, muzzle: [0, 0, g.muzzle[2] - 1] })) }, made).join(), /砲口/);
});
test('零件庫每一個零件的平常版與近景都做得出來，砲位和 params.json 對得上，近景比較細', { skip: NO }, () => {
  const R = new Repo(ROOT); const tris = (m) => [...m.body, ...m.guns.flat()].reduce((n, s) => n + s.p.length / 9, 0);
  for (const e of PARTS) { const { p } = partOf(R, e.ref, e.pack); const [a, b] = [false, true].map((close) => tris(partMesh(p, { close }))); assert.ok(a > 100 && b > a, `${e.id} ${a} ${b}`); }
});
test('別艘船引用零件庫的砲塔與小砲：每根砲管各有轉軸與砲口，規則都過', { skip: NO }, async (t) => {
  const s = await sand(t); const use = ['jp-155mm-triple', 'jp-127mm-twin', 'jp-25mm-triple-s']; for (const id of use) fs.cpSync(PARTS.find((e) => e.id === id).dir, s.at(`models/parts/${id}`), { recursive: true });
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.parts.push(...use); }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.turrets[0].part = use[0]; p.mounts[0].part = use[1]; p.mounts[1].part = use[2]; });
  const R = s.repo(); const b = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(b.rules.bad, []); const { mounts } = b.units[0].hull; const gun = mounts.find((m) => m.id === 'gun-1'); assert.deepEqual(gun.elev.map((x) => +x.toFixed(2)), [-0.12, 1.57]);
  for (const i of [0, 1, 2]) for (const n of [`T1g${i}`, `muzzle_T1_${i}`]) assert.ok(node(b.doc, n), n);
});
test('魚雷發射管：整座會轉、沒有俯仰，管口跟著座走', { skip: NO }, async (t) => {
  const s = await sand(t); const id = 'jp-61cm-quad-tubes'; fs.cpSync(PARTS.find((e) => e.id === id).dir, s.at(`models/parts/${id}`), { recursive: true });
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.parts.push(id); }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.turrets.push({ id: 'TT1', part: id, at: [0, 'deck+0.2', 0], yaw: 1.5, arc: [-1, 1] }); });
  const R = s.repo(); const b = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(b.rules.bad, []); assert.equal(node(b.doc, 'TT1g0'), undefined);
  for (const i of [0, 1, 2, 3]) { const m = node(b.doc, `muzzle_TT1_${i}`); assert.equal(m.getParentNode().getName(), 'TT1'); assert.ok(m.getWorldTranslation()[0] < -4); } assert.deepEqual([node(b.doc, 'TT1').getExtras().min, node(b.doc, 'TT1').getExtras().max], [-1, 1]);
});
test('彈射器與起重機是會轉的節點、沒有砲口；水偵用自己的漆色，不是船的灰', { skip: NO }, async (t) => {
  const s = await sand(t); const use = ['jp-catapult-19m', 'jp-crane-12m', 'jp-e13a']; for (const id of use) fs.cpSync(PARTS.find((e) => e.id === id).dir, s.at(`models/parts/${id}`), { recursive: true });
  fs.cpSync(path.join(ROOT, 'packs/pacific/materials'), s.at('materials'), { recursive: true });
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.parts.push(...use); }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.turrets.push({ id: 'cat1', part: use[0], at: [0, 'deck', 8], yaw: 0.5 }, { id: 'crane1', part: use[1], at: [2, 'deck', 14] }); p.mounts[0].part = use[2]; });
  const R = s.repo(); const b = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(b.rules.bad, []); assert.deepEqual(node(b.doc, 'cat1').getExtras().axis, [0, 1, 0]); assert.equal(node(b.doc, 'muzzle_cat1_0'), undefined);
  const green = R.paint('jp-air-upper-green', 'pacific').srgb.map((x) => x / 255); const look = b.doc.getRoot().listMaterials().find((m) => m.getExtras().lib === 'paint-jp-air-green'); assert.ok(look); look.getBaseColorFactor().slice(0, 3).forEach((c, i) => assert.ok(Math.abs(c - linear(green)[i]) < 1e-3));
  assert.match(validate('part', { ...readJson(path.join(PARTS.find((e) => e.id === 'jp-e13a').dir, 'params.json')), recipe: { make: 'jp-e13a', look: { plane: 3 } } }).join(), /look/);
});
test('桅：斜腳可以在前或在後、粗細可以改、13 號電探可以只有一組', { skip: NO }, () => {
  const mast = { z: 5, y0: 6.4, y1: 20, zt: 5, scale: 0.6, gaff: [5, 0.2, 0.2] }; const of = (m) => all(body({ ...FAKE, hull: { camber: 0.1 }, blocks: [], super: { masts: [{ ...mast, ...m }] } }, { level: 4 }).super); const foot = (p) => { let a = 0; for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 7) a = Math.abs(p[i + 2] - 5) > Math.abs(a) ? p[i + 2] - 5 : a; return a; };
  assert.ok(foot(of({})) < -1); assert.ok(foot(of({ legZ: 3 })) > 2.9); const thin = volume(of({ r: 0.3 })); assert.ok(thin < volume(of({})) * 0.6);
  const n = (r) => of({ radar13: r }).length - of({}).length; assert.ok(n([0]) > 0); assert.equal(n(true), 2 * n([0])); assert.match(validate('params', { ...FAKE, super: { masts: [{ ...mast, radar13: 'left' }] } }).join(), /radar13/);
});
test('上層構造樣板：甲板室、煙囪、桅、艦橋照參數出現在該有的高度；寫錯會講', { skip: NO }, () => {
  const house = { id: 'house-1', shape: 'deckhouse', lib: 'steel-hull', y0: 4, y1: 6.6, pts: [[1.5, -14], [3.4, -12], [3.4, 14], [2, 16]] };
  const bridge = { make: 'jp-tower', body: [[6.6, 4.4, -12, -5], [12, 3.8, -11.5, -5.5]], walkways: [9, 11], bridgeY: 10.4, cmdY: 12.2, cmd: [-11.6, -5.4, 4.4], dir: [13, 14, -10, -7, 2.4], hood: [14, 15.2, -9.8, -7.2, 2.2], rf: 4, rfY: 14.5, rfZ: -8, wing: 6 };
  const ship = { ...FAKE, hull: { camber: 0.1 }, blocks: [...FAKE.blocks.filter((b) => b.id === 'aft-house'), house], super: { bridge, funnels: [{ z: 0, y0: 6, y1: 13, rake: 0.2, w0: 2.4, l0: 4, w1: 2, l1: 3.4 }], masts: [{ z: 5, y0: 6.4, y1: 20, zt: 6, scale: 0.6 }] } }; assert.deepEqual(validate('params', ship), []);
  const top = (s) => { const p = all(body({ ...ship, ...s }, { level: 4 }).super); let h = -Infinity; for (let i = 1; i < p.length; i += 3) h = Math.max(h, p[i]); return +h.toFixed(1); };
  assert.equal(top({ super: {} }), 7.6); assert.equal(top({ super: { masts: ship.super.masts } }), 20); assert.ok(top({ super: { bridge } }) > 15.2 && top({ super: { bridge } }) < 19);
  assert.match(validate('params', { ...ship, blocks: [{ ...house, y1: 3 }] }).join(), /甲板室 house-1/); assert.match(validate('params', { ...ship, super: { bridge: { ...bridge, hood: undefined } } }).join(), /hood/); assert.throws(() => body({ ...ship, super: { bridge: { ...bridge, make: 'no-such' } } }, { level: 4 }), /不認得的艦橋 no-such/);
});
// 形狀清單：擺斜的方塊、任意外形的柱、板牆
test('形狀都封閉、體積對得上；順時針逆時針一樣；擺斜不改大小，方向照約定', () => {
  const of = (f) => [...shapes([f]).values()][0].p; const same = (f, v) => { const p = of(f); assert.equal(openEdges(p), 0, JSON.stringify(f)); assert.ok(Math.abs(volume(p) - v) < 0.01 * v, `${volume(p)} 要是 ${v}`); return p; };
  const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]]; same({ shape: 'prism', y0: 0, y1: 2, pts: L }, 10); same({ shape: 'prism', y0: 0, y1: 2, pts: L.slice().reverse(), shift: [0, 1] }, 10); same({ shape: 'prism', y0: 0, tops: [1, 2, 2, 1], pts: [[0, 0], [1, 0], [1, 1], [0, 1]] }, 1.5);
  const oval = same({ shape: 'prism', y0: 0, y1: 10, pts: [[-2, -5], [2, -5], [2, 5], [-2, 5]], round: 2, seg: 12, shift: [0, 2] }, 10 * (Math.PI * 4 + 24)); assert.ok(Math.abs(span(oval, 2) - 12) < 0.01);
  same({ shape: 'wall', y0: 0, y1: 1, t: 0.1, pts: [[-2, 0], [2, 0]] }, 0.4); same({ shape: 'wall', y0: 0, y1: 1, t: 0.1, closed: true, pts: [[-2, -2], [2, -2], [2, 2], [-2, 2]] }, 1.6);
  const tip = (r) => { const p = same({ shape: 'box', at: [0, 0, 0], size: [2, 0.02, 10], ...r }, 0.4); let k = 0; for (let i = 0; i < p.length; i += 3) if ('roll' in r ? p[i] > p[k] : p[i + 2] < p[k + 2]) k = i; return [p[k], p[k + 1], p[k + 2]]; };
  assert.ok(tip({ yaw: 0.5 })[0] < -1); assert.ok(tip({ pitch: 0.5 })[1] > 2); assert.ok(tip({ roll: 0.5 })[1] > 0.4);
});
test('形狀寫錯會講是哪一個、少什麼', () => {
  const bad = (b) => validate('params', { ...FAKE, blocks: [{ id: 'x-1', mat: 'paint', ...b }] }).join(); const pts = [[0, 0], [1, 0], [1, 1]];
  assert.equal(bad({ shape: 'prism', y0: 0, y1: 1, pts }), ''); assert.equal(bad({ shape: 'wall', y0: 0, y1: 1, t: 0.1, pts: pts.slice(1) }), '');
  assert.match(bad({ shape: 'prism', y0: 0, y1: 1, pts: pts.slice(1) }), /柱 x-1 要寫/); assert.match(bad({ shape: 'prism', y0: 2, y1: 1, pts }), /柱 x-1/); assert.match(bad({ shape: 'prism', y0: 0, y1: 1, pts, top: pts.slice(1) }), /點數/); assert.match(bad({ shape: 'prism', y0: 0, tops: [1, 1, 1], round: 0.1, pts }), /round/);
  assert.match(bad({ shape: 'wall', y0: 0, y1: 1, pts }), /板牆 x-1/); assert.match(bad({ shape: 'prism', y0: 0, y1: 1, pts, yaw: 1 }), /只有方塊/); assert.match(bad({ shape: 'box', at: [0, 0, 0] }), /方塊 x-1/); assert.match(validate('part', { schema: 1, type: 'ship', shapes: [{ shape: 'cylinder', r: 1 }] }).join(), /圓柱/);
});
test('舷窗照參數畫在兩舷、近景比較細；甲板底色照漆色表，寫錯代號會停', { skip: NO }, async (t) => {
  const ship = { ...FAKE, hull: { camber: 0.1, portholes: [[-1.2, -30, 30, 3]] } }; assert.equal(body({ ...ship, hull: { camber: 0.1 } }, { level: 4 }).fine, undefined);
  const [far, near] = [4, 5].map((level) => all(body(ship, { level }).fine)); assert.ok(far.length > 0 && near.length > far.length * 2); assert.equal(openEdges(far), 0); assert.ok(span(far, 0) > 9 && span(far, 0) < 10.2); assert.ok(span(far, 2) > 50 && span(far, 2) < 60);
  const s = await sand(t); s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.template = 'warship'; }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.hull = ship.hull; }); fs.mkdirSync(s.at('liveries'), { recursive: true });
  fs.writeFileSync(s.at('liveries/palette.json'), JSON.stringify({ schema: 1, sources: { x: { title: 'x', url: 'x', license: 'x' } }, paints: [{ id: 'red-deck', name: '紅', srgb: [255, 0, 0], basis: '測試', src: ['x'], conf: '低', use: '測試' }] }));
  const go = async (dims) => { s.edit('models/sea/fake-ship-a/params.json', (p) => { Object.assign(p.dims, dims); }); const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); }; const deck = (b) => b.doc.getRoot().listMaterials().filter((m) => m.getName() === 'deck').map((m) => [m.getExtras().lib, ...m.getBaseColorFactor()]);
  const b = await go({ deckLib: 'steel-deck', deckColor: 'red-deck' }); assert.deepEqual(b.rules.bad, []); assert.deepEqual(deck(b), [['steel-deck', 1, 0, 0, 1]]); await assert.rejects(go({ deckColor: 'no-such' }), /漆色表沒有 no-such/);
});
test('大和三個檔重建後和基準相同', { skip: process.env.MODELS_PYTHON ? false : '沒有裝 Blender（MODELS_PYTHON），改建模腳本的人要在自己的機器跑' }, async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-')); const dir = path.join(ROOT, 'packs/pacific/models/sea/yamato-1945');
  try { await Promise.all(Object.keys(BASE.files).map(async (k) => assert.deepEqual(differ(BASE.files[k], look(fs.readFileSync(await build(dir, out, k))), BASE.soft), [], k))); } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
