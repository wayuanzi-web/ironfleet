// 地形：高度、坡、種類、潮位、建物、彈坑、範圍外、具名範圍。用假島，也拿 repo 裡真的場景檔逐一比對。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { makeWorld } from './index.js';
import { battle, hill, island } from './test/island.js';

const files = island(), kit = makeWorld({ terrain: files }), open = (/** @type {any} */ x = {}) => { const b = battle(x); return { b, w: kit.create(b) }; };
const dig = (/** @type {any} */ b, /** @type {any} */ m) => { b.live.marks.push({ id: b.live.next++, kind: 'crater', ...m }); b.live.rev++; };
const hit = () => ({ hit: false, t: 0, prop: 0 });

test('高度：細的一塊用細的，塊邊接得順，外圈接得上；北在負 z', () => {
  const { w } = open(); for (const [e, n] of [[150, 120], [-380, -200], [300, -250], [-1500, 900], [4000, -3000]]) assert.ok(Math.abs(w.height(e, -n) - hill(e, n)) < 1.2, `${e},${n}`);
  assert.ok(w.height(150, -120) > 75 && w.height(150, 120) < 40); let was = w.height(500, 0); for (let e = 500; e < 7000; e++) { const h = w.height(e, 0); assert.ok(Math.abs(h - was) < 1.5, String(e)); was = h; }
});
test('範圍外 1 公尺與 50 公里：照最近的邊緣，不丟例外', () => {
  const { w } = open(), o = { deg: 9, dir: 9 }; for (const f of [w.height, w.depth, w.ground]) { assert.equal(f(6001, 40), f(6000, 40)); assert.equal(f(56000, 40), f(6000, 40)); assert.equal(f(-9e4, 9e4), f(-6000, 6000)); }
  w.slope(5e4, 5e4, o); assert.equal(o.deg, 0); const h = hit(); w.block([5e4, 100, 0], [5e4, -500, 0], h); assert.equal(h.hit, true); assert.ok(Number.isFinite(w.wave(5e4, 5e4)) && w.sight([-5e4, 10, 0], [-3e4, 10, 0], 'eye') === 1);
});
test('坡度與往下的方向', () => { const { w } = open(), o = { deg: 0, dir: 0 }; w.slope(400, -120, o); assert.ok(o.deg > 10 && o.deg < 40 && o.dir > 1 && o.dir < 2.2, JSON.stringify(o)); w.slope(150, -420, o); assert.ok(Math.abs(o.dir) < .6, '丘的北邊往北下去'); });
test('潮位：漲潮水深一點、沙灘變窄；陸地水深是 0', () => {
  const lo = open({ world: { tideM: -.8 } }).w, hi = open({ world: { tideM: .8 } }).w; let a = 0, b = 0; for (let e = 700; e < 1400; e += 2) { if (lo.ground(e, 0) === 'water') a++; if (hi.ground(e, 0) === 'water') b++; } assert.ok(b > a + 10, `${a} ${b}`);
  assert.ok(Math.abs(hi.depth(1500, 0) - lo.depth(1500, 0) - 1.6) < 1e-9); assert.equal(hi.depth(0, 0), 0); assert.notEqual(hi.ground(0, 0), 'water');
});
test('彈坑：高度、水深、線段、視線都看得到；土堆會擋', () => {
  const { b, w } = open(), h0 = w.height(-300, -50), o = hit(); w.block([-300, h0 + 5, -50], [-300, h0 - 2, -50], o); assert.ok(Math.abs(o.t - 5 / 7) < .01);
  dig(b, { at: [-300, 0, -50], radiusM: 6, depthM: 3 }); assert.ok(Math.abs(w.height(-300, -50) - (h0 - 3)) < 1e-9); assert.equal(w.height(-290, -50), open().w.height(-290, -50)); w.block([-300, h0 + 5, -50], [-300, h0 - 2, -50], o); assert.equal(o.hit, false); assert.ok(w.cover(-300, -50) > .5);
  const s = open(), g = s.w.height(0, 560), p = [-60, g + 2, 560], q = [60, g + 2, 560]; const clear = s.w.sight(p, q, 'eye'); dig(s.b, { at: [0, 0, 560], radiusM: 12, depthM: -8 }); assert.equal(clear, 1); assert.equal(s.w.sight(p, q, 'eye'), 0);
});
test('線段：打到丘的正面；從上面飛過去不算；和一公分一公分走的答案一樣', () => {
  const { w } = open(), o = hit(); w.block([1500, 40, -120], [-1500, 40, -120], o); assert.equal(o.hit, true); assert.equal(o.prop, -1); const x = 1500 - 3000 * o.t; assert.ok(Math.abs(w.height(x, -120) - 40) < .3); w.block([1500, 200, -120], [-1500, 200, -120], o); assert.deepEqual(o, { hit: false, t: 1, prop: -1 });
  let k = 5; const r = () => (k = k * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) { const a = [r() * 1600 - 800, 0, r() * 1600 - 800], c = [r() * 1600 - 800, 0, r() * 1600 - 800]; a[1] = w.height(a[0], a[2]) + 4 + r() * 60; c[1] = w.height(c[0], c[2]) + r() * 20 - 5; w.block(a, c, o); if (o.prop >= 0) continue; let t = 0; for (; t <= 1; t += 1e-4) if (w.height(a[0] + (c[0] - a[0]) * t, a[2] + (c[2] - a[2]) * t) > a[1] + (c[1] - a[1]) * t) break; assert.ok(Math.abs(Math.min(t, 1) - o.t) < .012, `${i} ${t} ${o.t}`); }
});
test('建物：擋彈、回報是哪一棟；轉了角度照轉；沒有碰撞的穿過去；打垮了變矮；附近有哪些', () => {
  const { b, w } = open(), o = hit(), g = w.height(-200, -300), y = g + 6; w.block([-260, y, -300], [-140, y, -300], o); assert.equal(o.prop, 0); const x = -260 + 120 * o.t; assert.ok(x > -212 && x < -205, String(x)); w.block([-160, y, -400], [-40, y, -400], o); assert.equal(o.prop, -1);
  assert.equal(w.sight([-260, y, -300], [-140, y, -300], 'eye'), 0); assert.equal(w.sight([-260, y, -300], [-200, y, -300], 'eye'), 1, '看那棟房子本身，不被它自己擋住');
  b.live.props.push({ id: 0, state: 'destroyed', hp: 0 }); b.live.rev++; w.block([-260, y, -300], [-140, y, -300], o); assert.equal(o.hit, false); w.block([-260, g + 1, -300], [-140, g + 1, -300], o); assert.equal(o.prop, 0);
  const out = [-1, -1, -1, -1]; assert.equal(w.props(-150, -350, 150, out), 2); assert.deepEqual(out, [0, 2, -1, -1]); assert.equal(w.props(-150, -350, 9999, [0]), 1); assert.ok(w.cover(-497, 0) >= .4 && w.cover(-497, 0) > w.cover(-480, 0));
});
test('殘骸會擋', () => { const { b, w } = open({ live: { wrecks: [{ id: 1, unit: 3, name: 'x', at: [2000, -3, 2000], hdg: Math.PI / 2, box: { lo: [-10, -5, -80], hi: [10, 15, 80] }, rest: 'aground' }] } }), o = hit(); w.block([2070, 50, 2000], [2070, -1, 2000], o); assert.equal(o.hit, true); assert.ok(Math.abs(o.t - 38 / 51) < 1e-9); assert.equal(w.sight([2000, 5, 1900], [2000, 5, 2100], 'eye'), 0); b.live.wrecks.length = 0; assert.equal(w.sight([2000, 5, 1900], [2000, 5, 2100], 'eye'), 1); });
test('具名範圍：圓、多邊形、線帶、標籤區；戰場自己寫的優先；沒有這個名字回 false', () => {
  const { w } = open({ world: { anchors: { area_bay: { at: [0, 0], r: 10 } } } }), v = open().w; assert.ok(v.inArea('area_top', 150, -120) && v.inArea('@area_top', 200, -120) && !v.inArea('area_top', 150, 120)); assert.ok(v.inArea('area_bay', -700, 700) && !v.inArea('area_bay', -700, -700));
  assert.ok(w.inArea('area_bay', 0, 0) && !w.inArea('area_bay', -700, 700)); assert.ok(v.inArea('lane_in', 40, 1000) && !v.inArea('lane_in', 60, 1000)); assert.ok(v.inArea('village', -200, -300)); assert.equal(v.inArea('area_none', 0, 0), false);
});
test('浪：陸地是 0，靠岸變小，外海是整個高度', () => { const { b, w } = open(); assert.equal(w.wave(0, 0), 0); let near = 0, far = 0; for (let i = 0; i < 400; i++) { b.clock.n = i * 7; near = Math.max(near, Math.abs(w.wave(1040, 0))); far = Math.max(far, Math.abs(w.wave(3000, 0))); } assert.ok(near > 0 && near < far * .5 && far > .9, `${near} ${far}`); });

const root = new URL('../../packs/', import.meta.url), S = createRequire(import.meta.url)('../../tools/models/scene/viewer/shared.js');
for (const p of readdirSync(root)) for (const id of existsSync(new URL(`${p}/terrain/`, root)) ? readdirSync(new URL(`${p}/terrain/`, root)) : []) test(`真的場景（${p} 第 ${readdirSync(new URL(`${p}/terrain/`, root)).indexOf(id) + 1} 個）：和展示頁算的高度一樣`, () => {
  const dir = new URL(`${p}/terrain/${id}/`, root), info = JSON.parse(readFileSync(new URL('terrain.json', dir), 'utf8')), raw = readFileSync(new URL('height.bin', dir)), height = new Uint8Array(raw).buffer, w = makeWorld({ terrain: { info, height, anchors: JSON.parse(readFileSync(new URL('anchors.json', dir), 'utf8')) } }).create(battle()), blocks = S.decode(info, height), R = info.outer?.radiusM ?? info.radiusM;
  let k = 3; const r = () => ((k = k * 48271 % 2147483647) / 2147483647 * 2 - 1) * R; for (let i = 0; i < 3000; i++) { const e = r() * (i % 2 ? 1 : .2), n = r() * (i % 2 ? 1 : .2); assert.ok(Math.abs(w.height(e, -n) - S.height(blocks, e, n)) < 1e-9); }
});
