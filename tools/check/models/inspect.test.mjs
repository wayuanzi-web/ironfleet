// 模型檢查工具：每一種故意做錯的樣本各一個，都要抓得到；做對的那一份不能誤報。
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { sand } from './helper.mjs';
import { say } from './tally.mjs';
import { each, GAP, judge, jointDiff, look, missing, sharedGuns } from '../../models/lib/inspect/checks.mjs';
import { guess, needs, reached } from '../../models/lib/inspect/levels.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { differ, shoot } from '../../models/lib/gallery/shots.mjs';
import { writeJson } from '../../models/lib/util.mjs';
// ---------- 用方塊搭的假船、假飛機 ----------
const CORNER = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]; const FACE = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
class Toy {
  constructor() { this.doc = new Document(); this.doc.createBuffer(); this.scene = this.doc.createScene(); this.mats = {}; }
  mat(n) { return (this.mats[n] ||= this.doc.createMaterial(n)); }
  root(name, extras = {}) { const n = this.doc.createNode(name).setExtras(extras); this.scene.addChild(n); return n; }
  // boxes：[中心, 大小, 材質]
  add(parent, name, boxes, { at = [0, 0, 0], extras = {} } = {}) { const n = this.doc.createNode(name).setTranslation(at).setExtras(extras); parent.addChild(n); if (!boxes.length) return n; const mesh = this.doc.createMesh(name); n.setMesh(mesh); const by = new Map(); for (const [c, s, m = 'hull'] of boxes) (by.get(m) || by.set(m, []).get(m)).push(...FACE.flatMap((i) => CORNER[i].map((v, k) => c[k] + (v * s[k]) / 2))); for (const [m, p] of by) mesh.addPrimitive(this.doc.createPrimitive().setMaterial(this.mat(m)).setAttribute('POSITION', this.doc.createAccessor().setType('VEC3').setArray(new Float32Array(p)))); return n; }
}
const HULL = [[0, 0, 0], [8, 6, 60]]; const TURN = { axis: [0, 1, 0], min: -1.5, max: 1.5 };
function boat(more = [], { gun = [[0, 0.5, -3], [0.4, 0.4, 5]], turn = TURN } = {}) { const t = new Toy(); const l = t.root('LOD0'); t.add(l, 'hull', [HULL, [[0, 5, 5], [4, 4, 8]], ...more]); const j = t.add(l, 'T1', [], { at: [0, 3, -15], extras: turn }); t.add(j, 'T1_m', [[[0, 0.5, 0], [3, 1, 3]], gun]); t.lod0 = l; return t; }
function far(boxes, name = 'LOD1') { const t = new Toy(); t.add(t.root(name), 'all', boxes); return t; }
function plane({ lamp = [0, 1, 9.95], elev = [1.5, 0, 10], onRudder = false } = {}) {
  const t = new Toy(); const l = t.root('LOD0'); const body = [[0, 0, 0], [1, 1, 12]]; const tail = [[0, 0, 8], [1, 1, 4]]; const wings = [[[3, 0, -1], [5, 0.2, 2]], [[-3, 0, -1], [5, 0.2, 2]]]; const fin = [[0, 1.2, 9], [0.2, 1.6, 1.8]]; const bulb = [lamp, [0.1, 0.1, 0.2]];
  t.add(l, 'intact', [body, tail, ...wings, fin, bulb]); for (const [n, b] of [['body', [body]], ['wingL', [wings[1]]], ['wingR', [wings[0]]], ['tail', [tail, fin, bulb]]]) t.add(l, n, b, { extras: { piece: true } });
  const e = t.add(l, 'elevR', [], { at: [0, 0, 10], extras: { axis: [1, 0, 0], min: -0.4, max: 0.4 } }); t.add(e, 'elevR_m', [[elev.map((v, i) => v - [0, 0, 10][i]), [2.4, 0.1, 0.8]]]); const r = t.add(l, 'rudR', [], { at: [0, 1.2, 9.9], extras: { axis: [0, 1, 0], min: -0.4, max: 0.4 } }); t.add(r, 'rudR_m', [[[0, 0, 0.4], [0.1, 1.4, 0.8]]]); if (onRudder) t.add(l, 'intact2', [[[0, 1.2, 10.8], [0.06, 0.06, 0.2]]]); return t;
}
const run = (name, ...a) => { const hits = []; const got = each[name](...a, (h) => hits.push(h)); return { hits, bad: hits.filter((h) => h.bad), got, text: hits.map((h) => h.text).join('\n') }; }; const S = GAP('cruiser'); const P = GAP('single');
const floating = (t, G = S, level = 4) => { const hits = []; each.floating(t.doc, 'LOD0', '', G, (h) => hits.push(h), level); return hits; };
// ---------- 懸空 ----------
test('懸空：做對的船不誤報', () => assert.deepEqual(floating(boat()), []));
test('抓得到：艦橋旁一個箱子浮在甲板上 30 公分', () => { const [h, ...rest] = floating(boat([[[2, 3.8, -5], [1, 1, 1]]])); assert.equal(rest.length, 0); assert.equal(h.check, 'float'); assert.ok(h.bad); assert.ok(Math.abs(h.m - 0.3) < 0.01, h.text); assert.match(h.text, /30 公分/); });
test('懸空：7 公分的縫在船上只列出，在飛機上擋', () => { const t = boat([[[2, 3.57, -5], [1, 1, 1]]]); assert.equal(floating(t)[0].bad, false); assert.equal(floating(t, P)[0].bad, true); });
test('懸空：接在懸空的東西上面，一樣算懸空', () => { const hits = floating(boat([[[2, 3.8, -5], [1, 1, 1]], [[2, 4.8, -5], [0.3, 1, 0.3]]])); assert.ok(hits[0].bad); assert.match(hits[0].text, /1×2/); });
// ---------- 飛機斷開 ----------
test('斷開：做對的飛機不誤報，四塊都認得', () => { const x = run('broken', plane().doc, P); assert.deepEqual(x.hits, []); assert.deepEqual(x.got.sort(), ['body', 'tail', 'wingL', 'wingR']); });
test('抓得到：尾燈跟著尾塊飛走時懸在半空', () => { const x = run('broken', plane({ lamp: [0, 2.4, 9.95] }).doc, P); assert.ok(x.bad.some((h) => h.node === 'tail')); assert.match(x.text, /tail 斷開以後有 1 塊懸在半空/); });
test('抓得到：升降舵和斷開的每一塊都沒接到', () => assert.match(run('broken', plane({ elev: [2.5, 0, 10] }).doc, P).text, /elevR_m 和斷開的每一塊都沒接到/));
// ---------- 可動件 ----------
const moving = (t, cls = 'single') => run('moving', t.doc, GAP(cls), cls);
test('可動件：做對的船與飛機不擋', () => { assert.deepEqual(moving(boat(), 'cruiser').bad, []); assert.deepEqual(moving(plane()).bad, []); });
test('抓得到：小燈只接在方向舵上，舵轉了它留在原地', () => { const x = moving(plane({ onRudder: true })); assert.ok(x.bad.some((h) => h.check === 'left'), x.text); assert.match(x.text, /rudR 轉的時候，intact2 有一塊只接在它上面，卻留在原地/); });
test('抓得到：砲塔轉到底和底座脫開', () => { const x = moving(boat([], { turn: { axis: [1, 0, 0], min: 0, max: Math.PI / 2 } }), 'cruiser'); const y = moving(boat([], { turn: { axis: [0, 1, 0], min: 0, max: 4, slide: true } }), 'cruiser'); assert.ok(y.bad.some((h) => h.check === 'loose'), `${x.text}\n${y.text}`); assert.match(y.text, /T1 轉到 .+ 時，T1_m 和其他地方脫開/); });
test('抓得到：砲管轉的時候掃過甲板室（只列出）', () => { const x = moving(boat([[[4, 4, -15], [1, 2, 6]]]), 'cruiser'); const c = x.hits.find((h) => h.check === 'clash'); assert.ok(c, x.text); assert.equal(c.bad, false); assert.match(c.text, /T1 會穿過 hull/); });
// ---------- 遠距層 ----------
const TOP = [[0, 5, 5], [4, 4, 8]]; const farOff = (boxes, name) => run('faraway', boat().doc, far(boxes, name).doc, 'cruiser', 4, S);
test('遠距層：一樣的外形過', () => assert.deepEqual(farOff([HULL, TOP, [[0, 3.5, -15], [3, 1, 3]]]).bad, []));
test('抓得到：遠距層的船身不見了', () => { const x = farOff([[[0, 2.9, 0], [8, 0.2, 60]], TOP], 'LOD2'); assert.ok(x.bad.some((h) => h.check === 'far')); assert.match(x.text, /LOD2 的側影和 LOD0 重疊 \d+(\.\d)?%，要 92%/); });
test('抓得到：遠距層有碎塊飄在空中', () => { const x = farOff([HULL, TOP, [[0, 12, 5], [1, 1, 1]]]); assert.ok(x.bad.some((h) => h.check === 'shards')); assert.match(x.text, /1 塊飄在空中/); });
// ---------- 接點 ----------
test('抓得到：近景的砲塔轉軸和平常版不同；少了、多了也寫得出來', () => { const near = boat(); const close = boat([], { turn: { ...TURN, max: 2 } }); close.lod0.setName('CLOSE'); const x = run('sameJoints', near.doc, close.doc, {}); assert.match(x.bad[0]?.text || '', /T1 不同/); const j = (at) => ({ kind: 'joint', at }); assert.deepEqual(jointDiff({ a: j([0, 0, 0]), b: j([1, 0, 0]) }, { b: j([1, 0, 1]), c: j([0, 0, 0]) }), [['a', '少了'], ['b', '不同'], ['c', '多了']]); });
// ---------- 線圖 ----------
const RING = (y) => [[-30, -3], [30, -3], [30, 3], [9, 3], [9, y], [1, y], [1, 3], [-30, 3]]; const draw = (line, cls = 'cruiser') => run('drawing', boat().doc, line, cls, 4);
test('線圖：對得上就過，寫得出差多少', () => { const x = draw({ shape: [RING(7)], marks: [{ id: 'bow', end: 'bow', y: 0, want: -30 }, { id: 'house', top: [3, 7], want: 7 }] }); assert.deepEqual(x.bad, [], x.text); assert.equal(x.got, 'ok'); });
test('抓得到：地標平均差超過船長 0.2%', () => { const x = draw({ marks: [{ id: 'house', top: [3, 7], want: 7.4 }] }); assert.match(x.bad[0]?.text || '', /地標平均差 4\d 公分.*house/); assert.equal(x.got, 'bad'); });
test('抓得到：側影重疊不到 85%、飛機輪廓差太多', () => { assert.match(draw({ shape: [RING(16)] }).bad[0]?.text || '', /側影重疊 \d+(\.\d)?%，要 85%/); assert.match(draw({ shape: [RING(16)] }, 'single').bad[0]?.text || '', /輪廓平均差/); });
// ---------- 大量擺放、共用的砲、規格 ----------
test('抓得到：會大量擺放的，最遠一層有兩種材質；航母只列出', () => { const two = far([HULL, [...TOP, 'deck']], 'LOD2').doc; assert.match(run('crowd', two, 'escort').bad[0]?.text || '', /2 種材質、要畫 2 次/); const c = run('crowd', two, 'capital'); assert.equal(c.bad.length, 0); assert.equal(c.hits.length, 1); assert.equal(run('crowd', far([HULL], 'LOD2').doc, 'escort').hits.length, 0); });
const armed = (size) => { const t = boat(); t.lod0.setExtras({ mounts: [['aa25', [0, 3, 0], 0, 1]] }); t.add(t.root('part_aa25'), 'gun', [[[0, 0, 0], [size, 1, 1]]]); return t; };
test('抓得到：機砲是模型自己帶的，不在零件庫', () => { const e = (origin) => ({ spec: { origin } }); const lib = (ids) => ({ parts: new Map(ids.map((id) => [id, { id }])) }); assert.match(run('guns', lib([]), e('own'), armed(1).doc).bad[0]?.text || '', /aa25.*不在零件庫/); assert.equal(run('guns', lib([]), e('classic'), armed(1).doc).bad.length, 0); assert.equal(run('guns', lib(['aa25']), e('own'), armed(1).doc).hits.length, 0); });
test('抓得到：兩艘船的同一種機砲不是同一份', async (t) => { const s = await sand(t); const { NodeIO } = await import('@gltf-transform/core'); const fs = await import('node:fs'); fs.mkdirSync(`${s.out}/assets`, { recursive: true }); const list = []; for (const [ref, size] of [['a', 1], ['b', 2]]) { fs.writeFileSync(`${s.out}/assets/${ref}.glb`, await new NodeIO().writeBinary(armed(size).doc)); list.push({ e: { ref, spec: { origin: 'own' } }, res: { index: { layers: { near: { file: `${ref}.glb` } } } } }); } assert.match((await sharedGuns(null, list, { out: s.out })).bad.join(), /aa25 在 a.*和 b.*不是同一份/); list[1].e.spec.origin = 'classic'; const x = await sharedGuns(null, list, { out: s.out }); assert.equal(x.bad.length, 0); assert.equal(x.list.length, 1); });
test('規格：超過與偏少都列出，不擋；近景每一段的大小也列', () => { const close = far([HULL]).doc; const x = run('sizes', { tris: { LOD0: 90000, LOD1: 80000, LOD2: 9000 }, draws: { LOD0: 60 }, bytes: { near: 5e6, far: 1e5 } }, { layers: { close: [{ bytes: 3e6, tris: 150000 }] } }, 'cruiser', 5, [close]); assert.equal(x.bad.length, 0); for (const want of [/LOD0 三角形 90000.*超過/, /LOD0 繪製次數 60/, /平常版檔案/, /LOD1 是 LOD0 的 88/, /最遠一層 9000/, /近景第 1 段.*2930 KB，參考每段最多/, /要 2 段/]) assert.match(x.text, want); });
// ---------- 照目標等級、等級登記 ----------
const base = { cls: 'cruiser', spec: { origin: 'own' }, meta: { joints: { T1: { kind: 'joint' }, T1g0: { kind: 'joint' } }, tris: { LOD0: 1, LOD1: 1, LOD2: 1 } }, hull: { zones: Array.from({ length: 6 }, (_, i) => ({ zone: `z${i}` })), points: {} }, sink: {}, layers: {}, pieces: [], names: new Set(), outline: 'none', refs: {} };
test('等級登記：少一項就記低一級，列得出缺哪幾項；寫了理由的不算缺', () => { const list = needs(base); const lost = (l) => list.filter((n) => n.level === l && !n.ok).map((n) => n.need); assert.equal(reached(list), 2); assert.deepEqual(lost(3), ['有起火或冒煙的點']); assert.ok(lost(4).includes('命中分區至少 8 個')); const say4 = missing({ needs: list, level: 3, target: 4 }).join('\n'); assert.match(say4, /3 級缺：有起火或冒煙的點（現在 0 區）。現在登記的等級就要有/); assert.match(say4, /4 級缺：命中分區至少 8 個（現在 6 個）/); assert.equal(reached(needs({ ...base, na: { 有起火或冒煙的點: '測試' } })), 3); });
test('類別：照種類與大小猜得出來', () => { const m = (z, j = []) => ({ size: { z }, joints: Object.fromEntries(j.map((n) => [n, {}])) }); const zones = { zones: [{}] }; assert.deepEqual([guess('ship', m(263)), guess('ship', m(174)), guess('ship', m(118)), guess('air', m(9, ['prop']), zones), guess('air', m(18, ['nozPet0']), zones), guess('air', m(4)), guess('sub', m(95))], ['capital', 'cruiser', 'escort', 'single', 'jet', 'ordnance', 'sub']); });
// ---------- checks.json 的放行 ----------
test('放行：有理由就過；比寫的更糟、多一處都再擋；用不到的提醒拿掉', () => { const h = { check: 'float', node: 'ha*', m: 0.21, n: 12, bad: true, text: 'x' }; const a = { check: 'float', node: 'ha*', max: 0.22, count: 12, why: '原檔就這樣' }; assert.equal(judge([h], [a]).stop.length, 0); assert.match(judge([h], [a]).said.join(), /原檔就這樣/); assert.match(judge([{ ...h, m: 0.3 }], [a]).stop[0].text, /更糟/); assert.match(judge([{ ...h, n: 13 }], [a]).stop[0].text, /更糟/); assert.equal(judge([{ ...h, node: 'super' }], [a]).stop.length, 1); assert.match(judge([], [a]).spare[0], /已經用不到/); });
// ---------- 從頭到尾 ----------
const only = new Set(['_fake.fake-ship-a']); const A = 'models/sea/fake-ship-a';
test('整條：假船過；沒開 inspect 時不跑', async (t) => { const s = await sand(t); const r = await s.check({ only, base: null, inspect: true }); assert.deepEqual(r.bad, []); assert.match(look(r.rows), /_fake\.fake-ship-a \| .*（工具猜的）/); assert.equal((await s.check({ only, base: null })).rows[0].look, undefined); });
test('整條，抓得到：甲板室浮起來；寫理由放行；理由沒寫不行', async (t) => { const s = await sand(t); s.edit(`${A}/params.json`, (p) => { const b = p.blocks[0]; if (b.at) b.at[1] += 0.6; else { b.y0 += 0.6; b.y1 += 0.6; } }); const go = async () => (await s.check({ only, base: null, inspect: true })).bad.filter((b) => !/meta|hull\.json|sink\.json|write|libVersion|建模工具/.test(b)).join('\n'); assert.match(await go(), /懸空：/); writeJson(s.at(`${A}/checks.json`), { schema: 1, allow: [{ check: 'float', why: '測試' }, { check: 'shards', why: '測試' }, { check: 'left', why: '測試' }, { check: 'loose', why: '測試' }] }); assert.doesNotMatch(await go(), /懸空/); writeJson(s.at(`${A}/checks.json`), { schema: 1, allow: [{ check: 'float' }] }); assert.match(await go(), /checks\.json.*why/); });
test('整條，抓得到：目標 5 級，分區與沉沒資料只做到 3 級', async (t) => { const s = await sand(t); s.edit(`${A}/spec.json`, (x) => { x.targetLevel = 5; }); const bad = (await s.check({ only, base: null, inspect: true })).bad.join('\n'); for (const want of [/照目標等級的資料：目標 5 級，上線前就要有：命中分區至少 12 個/, /進水區至少 18 個/, /切面至少 5 個/, /沉沒情境至少 4 種/]) assert.match(bad, want); });
test('截圖：可動件轉到最小與最大真的不一樣；擺 24 份，繪製次數不變', async (t) => { const s = await sand(t); const g = await buildGallery(s.repo(), { out: s.out, only }); const [r] = await shoot(g.dir, `${s.dir}/shots`, { only, scale: 1, w: 240, h: 150 }); assert.deepEqual(r.more.map((f) => f.match(/-(\w+)\.webp$/)[1]), ['joints', 'crowd']); assert.equal(r.crowd.many, r.crowd.one); assert.ok(r.crowd.own >= 1); const half = (top) => sharp(r.more[0]).extract({ left: 0, top, width: 486, height: 150 }).png().toBuffer(); assert.ok((await differ(await half(0), await half(156))).frac > 0.0005, '轉到底和轉到頭的圖一樣'); });
test('跳過的測試寫得出條數與名字', () => assert.equal(say({ pass: 3, fail: 1, skip: [['大和重建', '沒有 Blender']] }), '模型測試：5 條，過 3、沒過 1、跳過 1\n- 跳過：大和重建（沒有 Blender）'));
// ---------- 遠距層的零件（of） ----------
// 遠距層裡能單獨動的零件（of）：平常版有兩支輪子、一扇掛在輪子底下的門、一個副油箱
const GEAR = { axis: [0, 0, 1], min: -1.5, max: 0 }; const BELLY = [[0, 0, 0], [1, 1, 12]];
function wheels() { const t = plane(); const l = t.doc.getRoot().listNodes().find((n) => n.getName() === 'LOD0'); for (const [n, x] of [['gearML', -1], ['gearMR', 1]]) t.add(t.add(l, n, [], { at: [x, -0.5, 0], extras: GEAR }), `${n}_m`, [[[0, -0.5, 0], [0.2, 1, 0.2]]]); const g = t.doc.getRoot().listNodes().find((n) => n.getName() === 'gearMR'); t.add(g, 'doorMR', [], { at: [0.2, 0, 0], extras: { axis: [0, 0, 1], min: 0, max: 1 } }); t.add(l, 'drop_tank', [[[0, -0.8, 0], [0.4, 0.4, 2]]]); return t.doc; }
const PART = (n, x, extras = {}, m) => [`${n}_m`, { of: n, ...GEAR, ...extras }, [x, -0.5, 0], m]; const TANK = ['tank_m', { of: 'drop_tank' }, [0, 0, 0]];
function away(list, { body = [BELLY], name = 'LOD3', pieces = [] } = {}) { const t = new Toy(); const l = t.root(name); t.add(l, 'all', body); const made = {}; for (const [n, extras, at, m = 'hull', up, off] of list) { const k = t.add(up ? made[up] : l, n, [], { at, extras }); made[n] = k; const b = extras.of === 'drop_tank' ? [[0, -0.8, 0], [0.4, 0.4, 2]] : [[0, -0.5, 0], [0.2, 1, 0.2]]; if (m) t.add(k, `${n}_m`, [[b[0].map((v, i) => v + (off?.[i] || 0)), b[1], m]]); } for (const [n, extras, boxes] of pieces) t.add(l, n, boxes, { extras: { piece: true, ...extras } }); return t.doc; }
const link = (list, cls = 'jet', o) => run('linked', wheels(), away(list, o), cls); const herd = (list, cls = 'jet', o) => run('crowd', away(list, o), cls);
test('遠距層的零件：兩支輪子、門掛在輪子底下、副油箱，做對的不擋；最遠一層只列出畫幾次', () => { const list = [PART('gearML', -1), PART('gearMR', 1), ['doorMR_m', { of: 'doorMR', axis: [0, 0, 1], min: 0, max: 1 }, [0.2, 0, 0], 'hull', 'gearMR_m'], TANK]; assert.deepEqual(link(list).hits, []); const c = herd(list); assert.deepEqual(c.bad, []); assert.match(c.text, /機身 1 次，加上能單獨動的零件 4 件，一共畫 5 次/); });
test('抓得到：of 指到平常版沒有的零件、指到不會動的、同一層兩份、飛機以外寫了 of', () => {
  assert.match(link([PART('gearN', 0)]).bad[0]?.text || '', /LOD3 的零件 gearN：of 指到的零件，平常版沒有/); assert.match(link([['x_m', { of: 'intact' }, [0, 0, 0]]]).bad[0]?.text || '', /只能指到有轉軸的零件或 drop_/);
  assert.match(link([PART('gearML', -1), PART('gearML', -1)]).bad[0]?.text || '', /同一層有兩份指到它/); assert.match(link([TANK, TANK]).bad[0]?.text || '', /同一層有兩份/); for (const cls of ['escort', 'tank', 'gun']) assert.match(link([PART('gearML', -1)], cls).bad[0]?.text || '', /只有飛機的遠距層可以寫 of/);
});
test('抓得到：遠距層的轉軸、位置、上一層和平常版不同；會動卻沒寫 of', () => {
  assert.match(link([PART('gearML', -1, { max: 1 })]).bad[0]?.text || '', /轉軸和平常版不同/); assert.match(link([PART('gearML', -1.2)]).bad[0]?.text || '', /位置差 20 公分/); assert.match(link([['doorMR_m', { of: 'doorMR', axis: [0, 0, 1], min: 0, max: 1 }, [1.2, -0.5, 0]]]).bad[0]?.text || '', /上一層要跟著 gearMR，現在是 機身/); assert.match(link([['gearML_m', GEAR, [-1, -0.5, 0]]]).bad[0]?.text || '', /沒有寫 of/);
});
test('抓得到：最遠一層的零件超過 10 件、用別的材質、機身畫兩次；沒寫 of 的照舊擋；船寫了 of 也照舊算', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => [`p${i}_m`, { of: `p${i}` }, [i, 0, 0]]); assert.deepEqual(herd(many(10)).bad, []); assert.match(herd(many(11)).bad[0]?.text || '', /能單獨動的零件 11 件，最多 10 件/); assert.match(herd([PART('gearML', -1, {}, 'steel')]).bad[0]?.text || '', /有 2 種材質，只准 1 種/);
  assert.match(herd([TANK], 'jet', { body: [BELLY, [[0, 2, 0], [1, 1, 1], 'deck']] }).bad[0]?.text || '', /機身要畫 2 次，只准 1 次/); assert.match(herd([['gearML_m', {}, [0, 0, 0]]]).bad[0]?.text || '', /要畫 2 次，會大量擺放的只准 1 種、1 次/); assert.match(herd([TANK], 'escort').bad[0]?.text || '', /要畫 2 次，會大量擺放的只准/);
});
test('抓得到：零件的網格沒有畫在原位、底下沒有網格、節點轉了方向；副油箱掛錯地方；把整個機身標成副油箱', () => {
  const lean = (off) => [[...PART('gearML', -1).slice(0, 3), 'hull', undefined, off]]; assert.deepEqual(link(lean([0, 0, 0.09])).hits, []); assert.match(link(lean([0.3, 0, 0])).bad[0]?.text || '', /外框差 30 公分.*畫在原位/); assert.match(link([PART('gearML', -1, {}, null)]).bad[0]?.text || '', /底下沒有網格/); assert.match(link([[...TANK, 'hull', undefined, [0, 0, 1]]]).bad[0]?.text || '', /外框差 1 公尺/);
  const far = away([PART('gearML', -1)]); far.getRoot().listNodes().find((n) => n.getExtras().of).setRotation([0, Math.SQRT1_2, 0, Math.SQRT1_2]); assert.match(run('linked', wheels(), far, 'jet').bad[0]?.text || '', /方向或大小和平常版不同/); assert.match(link([PART('gearML', -1), ['tank_m', { of: 'drop_tank' }, [1, 0.5, 0], 'hull', 'gearML_m']]).bad[0]?.text || '', /上一層要跟著 機身，現在是 gearML/);
  const whole = new Toy(); whole.add(whole.root('LOD3'), 'all', [BELLY], { extras: { of: 'drop_tank' } }); assert.match(run('linked', wheels(), whole.doc, 'jet').bad[0]?.text || '', /外框差/);
});
test('切好的塊也可以寫 of，指到平常版的塊，不算在 10 件裡；指錯就擋', () => {
  const body = ['b_m', { of: 'body' }, [BELLY]]; assert.deepEqual(link([PART('gearML', -1)], 'jet', { name: 'LOD1', pieces: [body, ['wingL_m', {}, [[[-3, 0, -1], [5, 0.2, 2]]]]] }).hits, []); for (const of of ['gearML', 'intact', 'nose']) assert.match(link([], 'jet', { pieces: [['b_m', { of }, [BELLY]]] }).bad[0]?.text || '', /要指到平常版切好的塊/); assert.match(link([], 'jet', { pieces: [body, body] }).bad[0]?.text || '', /同一層有兩份/);
  const many = Array.from({ length: 10 }, (_, i) => [`p${i}_m`, { of: `p${i}` }, [i, 0, 0]]); assert.match(herd(many, 'jet', { pieces: [body] }).bad.map((h) => h.text).join(), /機身要畫 2 次/);
});
test('抓得到：輪子收著的飛機被打斷，塊裡（或機身裡）還併著一組放下的輪子', () => {
  const down = [[-1, -1, 0], [0.2, 1, 0.2]]; const go = (o) => link([PART('gearML', -1)], 'jet', { name: 'LOD1', ...o }); assert.match(go({ pieces: [['body_m', {}, [BELLY, down]]] }).bad[0]?.text || '', /LOD1 的零件 gearML：切好的塊 body_m 裡又畫了一份/); assert.match(go({ body: [BELLY, down] }).bad[0]?.text || '', /機身 裡又畫了一份/); assert.deepEqual(go({ pieces: [['body_m', {}, [BELLY]]] }).hits, []);
});
test('只列出、不擋：某一層有寫 of、別的遠距層沒有', () => { const far = away([PART('gearML', -1)], { name: 'LOD1' }); far.getRoot().listScenes()[0].addChild(far.createNode('LOD2')); const { hits, bad } = run('linked', wheels(), far, 'jet'); assert.equal(bad.length, 0); assert.match(hits[0]?.text || '', /gearML：LOD2 沒有寫 of/); });
// ---------- 轉盤（blur） ----------
// 平常版：一根會轉的軸，底下有槳帽與槳葉，旁邊一片轉盤。lod＝做成遠距層（名字加 _m、寫 of）
const SPIN = { axis: [0, 0, -1], min: -1e6, max: 1e6 }; const FAST = { of: 'prop', from: 20, full: 60, hide: 'blade' };
function spinner({ blur = FAST, up = 'root', lod = null, axis = SPIN, more = [] } = {}) { const t = new Toy(); const l = t.root(lod || 'LOD0'); const n = (x) => (lod ? `${x}_m` : x); t.add(l, lod ? 'all' : 'hull', [[[0, 0, 0], [1, 1, 12]]]); const p = t.add(l, n('prop'), [], { at: [0, 0, -6], extras: { ...(lod && { of: 'prop' }), ...axis } }); t.add(p, 'hub', [[[0, 0, 0], [0.3, 0.3, 0.6]]]); t.add(p, lod && blur?.hide ? `blade${lod}` : 'blade', [[[0, 0, 0], [3, 0.2, 0.05]]]); const own = lod && blur?.hide === 'blade' ? { ...blur, hide: `blade${lod}` } : blur; for (const b of [own, ...more]) if (b) t.add(up === 'prop' ? p : l, `disc${b === own ? '' : 2}`, [[[0, 0, -6], [3, 3, 0.02], 'glass']], { extras: { blur: b } }); return t.doc; }
const spins = (near, far = null, cls = 'single') => run('spinning', near, far, cls);
test('轉盤：做對的不擋，近層遠層同一種寫法；沒寫的什麼都不說', () => { assert.deepEqual(spins(spinner(), spinner({ lod: 'LOD3' })).hits, []); assert.deepEqual(spins(spinner({ blur: { of: 'prop', from: 0, full: 1 } })).hits, []); assert.deepEqual(spins(spinner({ blur: null }), spinner({ blur: null, lod: 'LOD1' })).hits, []); });
test('抓得到：轉盤指不到東西、from 不小於 full、掛錯地方、同一根軸兩片、飛機以外', () => {
  const says = (o, cls) => spins(spinner(o), null, cls).bad.map((h) => h.text).join('\n'); const at = (x) => ({ blur: { ...FAST, ...x } });
  assert.match(says(at({ of: 'propX' })), /LOD0 的轉盤 propX：of 指不到會動的零件/); assert.match(says(at({ of: 'hull' })), /of 指不到會動的零件/); assert.match(says({ blur: { from: 1, full: 2 } }), /沒有寫 of/); for (const x of [{ from: 60 }, { from: 80 }, { from: -1 }, { full: undefined }, { from: '20' }]) assert.match(says(at(x)), /from 要小於 full/, JSON.stringify(x));
  assert.match(says(at({ hide: 'hull' })), /hide 指到的 hull，不在這根軸底下/); assert.match(says(at({ hide: 'nope' })), /hide 指到的 nope/); assert.match(says({ up: 'prop' }), /會跟著轉；要掛在外面/); assert.match(says({ more: [{ of: 'prop', from: 1, full: 2 }] }), /同一層有兩片指到它/); assert.match(says({ axis: { ...SPIN, slide: true } }), /滑動的/); for (const cls of ['escort', 'tank']) assert.match(says({}, cls), /先只有飛機可以寫/);
});
test('抓得到：近層有轉盤、遠層沒有；反過來；兩邊開始換的轉速不同', () => {
  const says = (a, b) => spins(spinner(a), spinner({ ...b, lod: 'LOD2' })).bad.map((h) => h.text).join('\n'); assert.match(says({}, { blur: null }), /LOD2 的轉盤 prop：平常版有、這一層沒有/); assert.match(says({ blur: null }, {}), /平常版沒有/); assert.match(says({}, { blur: { ...FAST, from: 30 } }), /轉速和平常版不同/);
});
test('轉盤不算進外形：懸空、遠距層側影、最遠一層的次數與材質都和沒有它一樣', () => {
  const away = { of: 'prop', from: 20, full: 60 }; const both = (o) => [spinner(o), spinner({ ...o, lod: 'LOD3' })]; const [a, b] = both({ blur: away }); const [c, d] = both({ blur: null }); const say = (x) => x.hits.map((h) => h.text); assert.deepEqual(say(run('faraway', a, b, 'single', 5, P)), say(run('faraway', c, d, 'single', 5, P))); assert.deepEqual(say(run('crowd', b, 'single')), say(run('crowd', d, 'single'))); assert.deepEqual(say(run('floating', a, 'LOD0', '', P)), say(run('floating', c, 'LOD0', '', P)));
});
test('轉盤：和葉片在同一個地方，不當成機身裡又畫了一份；真的把葉片併進機身就擋', () => {
  const blades = [1, 2, 3].flatMap((x) => [[[x, 0, 0], [0.6, 0.2, 0.05]], [[-x, 0, 0], [0.6, 0.2, 0.05]]]); const make = (lod, body = []) => { const t = new Toy(); const l = t.root(lod || 'LOD0'); t.add(l, 'all', [BELLY, ...body]); const p = t.add(l, lod ? 'prop_m' : 'prop', [], { at: [0, 0, -6], extras: { ...(lod && { of: 'prop' }), ...SPIN } }); t.add(p, 'blade', blades); t.add(l, 'disc', [[[0, 0, -6], [7, 7, 0.02], 'glass']], { extras: { blur: FAST } }); return t.doc; };
  assert.deepEqual(run('linked', make(), make('LOD3'), 'jet').hits, []); assert.match(run('linked', make(), make('LOD3', blades.map(([c, s]) => [[c[0], c[1], -6], s])), 'jet').bad[0]?.text || '', /機身 裡又畫了一份/);
});
test('抓得到：三個遠距層的槳葉或轉盤同名（載入器會改名）；寫了 of 的可以同名', () => {
  const make = (name, { of = null, disc = (i) => `disc${i}` } = {}) => { const t = new Toy(); for (const i of [1, 2, 3]) { const l = t.root(`LOD${i}`); t.add(l, `all${i}`, [[[0, 0, 0], [1, 1, 12]]]); const p = t.add(l, 'prop_m', [], { at: [0, 0, -6], extras: { of: 'prop', ...SPIN } }); t.add(p, name(i), [[[0, 0, 0], [3, 0.2, 0.05]]], { extras: of ? { of } : {} }); t.add(l, disc(i), [[[0, 0, -6], [3, 3, 0.02], 'glass']], { extras: { blur: { ...FAST, hide: of || name(i) } } }); } return t.doc; };
  const near = spinner(); const say = (far) => spins(near, far).bad.map((h) => h.text).join('\n'); assert.equal(say(make((i) => `blade${i}`)), ''); assert.equal(say(make(() => 'blade_m', { of: 'blade' })), ''); const got = say(make(() => 'blade_m')); for (const l of [1, 2, 3]) assert.match(got, new RegExp(`LOD${l} 的轉盤 prop：hide 指到的 blade_m，這個檔裡不只一個`)); assert.match(say(make((i) => `blade${i}`, { disc: () => 'disc' })), /不只一個節點叫 disc/);
});
test('抓得到：軸只能來回擺、轉盤和軸不掛在同一個會動的零件底下、在切好的塊裡、轉盤裡又一片、空的、換完的轉速不同', () => {
  assert.match(spins(spinner({ axis: { ...SPIN, min: 0, max: 1.5 } })).text, /只能來回擺/); assert.match(spins(spinner(), spinner({ blur: { ...FAST, full: 90 }, lod: 'LOD2' })).text, /轉速和平常版不同/);
  const tilt = (both) => { const t = new Toy(); const l = t.root('LOD0'); const e = t.add(l, 'eng', [[[0, 0, 0], [1, 1, 1]]], { extras: { axis: [1, 0, 0], min: 0, max: 1.5 } }); const p = t.add(e, 'prop', [], { extras: SPIN }); t.add(p, 'blade', [[[0, 0, 0], [3, 0.2, 0.05]]]); t.add(both ? e : l, 'disc', [[[0, 0, 0], [3, 3, 0.02]]], { extras: { blur: FAST } }); return t.doc; }; assert.deepEqual(spins(tilt(true)).hits, []); assert.match(spins(tilt(false)).text, /各走各的/);
  const odd = (change) => { const d = spinner(); const disc = d.getRoot().listNodes().find((n) => n.getName() === 'disc'); change(disc, d); return spins(d).text; }; assert.match(odd((n) => n.setExtras({ ...n.getExtras(), piece: true })), /在切好的塊裡/); assert.match(odd((n) => n.setMesh(null)), /裡面沒有東西可以畫/); assert.match(odd((n, d) => n.addChild(d.createNode('disc9').setExtras({ blur: FAST }).setMesh(n.getMesh()))), /掛在另一片轉盤底下/);
});
// ---------- 遠距層的零件：沒有測試接住的地方 ----------
// 平常版與遠距層都從一張表做：mk({ 名字: [方塊們, 轉軸？, 上一件？] })；機身是 2×2×12 的方塊，右側面在 x＝1
const SLAB = [[0, 0, 0], [2, 2, 12]];
function pair(near, far, { body = [SLAB], pieces = [] } = {}) {
  const make = (root, list, end) => { const t = new Toy(); const l = t.root(root); t.add(l, end ? 'all' : 'intact', end ? body : [SLAB]); if (!end) t.add(l, 'body', [SLAB], { extras: { piece: true } }); const at = {}; for (const [id, boxes, x = {}, up] of list) { const n = t.add(up ? at[up] : l, end ? `${id}_f` : id, [], { extras: end ? { of: id, ...x } : x }); at[id] = n; if (boxes.length) t.add(n, `${id}_m`, boxes); } if (end) for (const [n, x, boxes] of pieces) t.add(l, n, boxes, { extras: { piece: true, ...x } }); return t.doc; };
  return run('linked', make('LOD0', near), make('LOD1', far, true), 'jet');
}
const why = (h) => h.bad.map((x) => x.text).join('；'); const cubes = (n, x = 2, z0 = 0) => Array.from({ length: n }, (_, i) => [[x, 0, z0 + i * 0.5], [0.2, 0.2, 0.2]]);
test('抓得到：轉軸的方向、最小、起點、滑動，和節點的大小，任何一格不同', () => {
  const one = (a, b, more) => { const near = ['gearX', cubes(1), a]; const far = ['gearX', cubes(1), { ...a, ...b }]; return more ? null : why(pair([near], [far])); };
  assert.equal(one(GEAR, {}), ''); for (const b of [{ axis: [0, 1, 0] }, { min: -1.2 }, { max: 0.3 }, { base: 0.2 }, { slide: true }]) assert.match(one(GEAR, b), /轉軸和平常版不同/, JSON.stringify(b));
  const far = away([PART('gearML', -1)]); far.getRoot().listNodes().find((n) => n.getExtras().of).setScale([1.02, 1.02, 1.02]); assert.match(why(run('linked', wheels(), far, 'jet')), /方向或大小和平常版不同/);
});
test('外框最多差多少：小件 5 公分、中間的是最長邊一成、大件到 25 公分為止', () => {
  for (const [long, ok, no] of [[0.2, 0.045, 0.06], [1, 0.09, 0.11], [2, 0.19, 0.21], [6, 0.24, 0.27]]) { const go = (d) => why(pair([['drop_x', [[[3, 0, 0], [0.2, 0.2, long]]]]], [['drop_x', [[[3, 0, d], [0.2, 0.2, long]]]]])); assert.equal(go(ok), '', `${long} 公尺差 ${ok}`); assert.match(go(no), /外框差/, `${long} 公尺差 ${no}`); }
});
test('又併了一份：三成以上才算、只看離機身 20 公分以外的面、不到 8 面不猜', () => {
  const go = (boxes, again) => why(pair([['drop_x', boxes]], [['drop_x', boxes]], { body: [SLAB, ...again] })); const ten = cubes(10, 2, -2); assert.equal(go(ten, ten.slice(0, 2)), '', '兩成'); assert.match(go(ten, ten.slice(0, 4)), /又畫了一份/, '四成');
  const near = [[1.12, 0, 0], [0.04, 1, 1]]; const off = [[1.3, 0, 0], [0.04, 1, 1]]; assert.equal(go([near], [near]), '', '離機身 14 公分以內'); assert.match(go([off], [off]), /又畫了一份/, '離機身 28 公分');
  const stub = (l) => [[1 + l / 2, 0, 0], [l, 0.1, 0.1]]; assert.equal(go([stub(0.4)], [stub(0.4)]), '', '只有 6 面在外面'); assert.match(go([stub(0.8)], [stub(0.8)]), /又畫了一份/, '10 面在外面');
});
test('抓得到：最遠一層同一件零件畫兩次', () => {
  const far = away([PART('gearML', -1)]); const n = far.getRoot().listNodes().find((q) => q.getExtras().of); n.addChild(far.createNode('again').setMesh(n.listChildren()[0].getMesh())); assert.match(run('crowd', far, 'jet').bad[0]?.text || '', /gearML 要畫 2 次，每件只准 1 次/);
});
test('抓得到：零件掛在塊、機身或別的節點底下，引擎不會畫；掛在它跟著的零件底下照過', () => {
  const list = [['gearX', cubes(1), GEAR]]; const door = ['doorX', cubes(1, 3), { axis: [0, 0, 1], min: 0, max: 1 }, 'gearX']; assert.equal(why(pair([...list, door], [...list, door])), '');
  for (const [name, extras] of [['body_m', { piece: true, of: 'body' }], ['intact_m', {}], ['group', {}]]) { const t = new Toy(); const l = t.root('LOD1'); const box = t.add(l, name, [SLAB], { extras }); t.add(t.add(box, 'gearX_f', [], { extras: { of: 'gearX', ...GEAR } }), 'm', cubes(1)); const n = new Toy(); const r = n.root('LOD0'); n.add(r, 'intact', [SLAB]); n.add(r, 'body', [SLAB], { extras: { piece: true } }); n.add(n.add(r, 'gearX', [], { extras: GEAR }), 'gearX_m', cubes(1)); assert.match(why(run('linked', n.doc, t.doc, 'jet')), new RegExp(`掛在 ${name} 底下，引擎不會畫`)); }
});
test('抓得到：摺翼寫了 of，掛在上面的副翼卻沒寫（摺起來副翼留在半空）；兩件都寫就過', () => {
  const fold = ['foldR', cubes(3), GEAR]; const ail = ['ailR', cubes(2, 3), { axis: [1, 0, 0], min: -0.3, max: 0.3 }, 'foldR']; assert.match(why(pair([fold, ail], [fold])), /foldR：平常版底下還掛著 ailR，這一層沒有寫：foldR 一動，ailR 會留在原地/); assert.equal(why(pair([fold, ail], [fold, ail])), '');
});
test('抓得到：塊沒寫 of 時看節點名字（去掉 _m），撞到同一塊一樣擋', () => {
  assert.match(why(pair([], [], { pieces: [['nose_m', { of: 'body' }, [SLAB]], ['body_m', {}, [SLAB]]] })), /同一層有兩份指到它/); assert.equal(why(pair([], [], { pieces: [['body_m', {}, [SLAB]]] })), '');
});
