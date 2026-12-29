import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { SKIN, makeCamera } from '../../engine/base/draw/camera.js';
import { makePoses } from '../../engine/base/draw/pose.js';
import { choose, cutsOf, pixels, rankClose, rankSegs } from '../../engine/base/draw/pick.js';
import { fogDepth } from '../../engine/base/draw/fog.js';
import { placesOf, poseMovers } from '../../engine/base/draw/gltf.js';
import { mountsOf, placesOf as pipeline } from '../../tools/models/lib/mounts.mjs';
const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);
const unit = (id, o = {}) => ({ id, unit: 'u', group: 'g', side: 'a', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], prevPos: [0, 0, 0], prevRot: [0, 0, 0, 1], parts: {}, life: 'ok', ...o });
const snap = (step, units, shots = []) => ({ step, units: new Map(units.map(u => [u.id, u])), shots: new Map(shots.map(s => [s.id, s])) });

test('內插：位置、方向、部位、彈；瞬移不滑過去；不在場的收掉', () => {
  const p = makePoses(), half = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1);
  p.update(snap(1, [unit(1, { parts: { t: 0 } }), unit(2)]), 1, 1 / 60);
  p.update(snap(2, [unit(1, { prevPos: [0, 0, 0], pos: [4, 0, 0], vel: [240, 0, 0], rot: half.toArray(), parts: { t: 0.4 } })], [{ id: 9, weapon: 'w', pos: [0, 0, 10], vel: [0, 0, 600] }]), 0.25, 1 / 60);
  const u = p.units.get(1); near(u.pos.x, 1); near(2 * Math.acos(u.rot.w), 0.25); near(u.parts.t, 0.1); near(p.shots.get(9).pos.z, 10 - 600 / 60 * 0.75); assert.equal(p.units.size, 1);
  p.update(snap(3, [unit(1, { prevPos: [4, 0, 0], pos: [5000, 0, 0], vel: [240, 0, 0] })]), 0.25, 1 / 60); near(p.units.get(1).pos.x, 5000);
});
test('內插：部位過了一圈走短的那一邊；同一步畫好幾格不會亂', () => {
  const p = makePoses(); p.update(snap(1, [unit(1, { parts: { t: 3.1 } })]), 1, 1); p.update(snap(2, [unit(1, { parts: { t: -3.1 } })]), 0.5, 1); near(Math.abs(p.units.get(1).parts.t), Math.PI, 0.05);
  p.update(snap(2, [unit(1, { parts: { t: -3.1 } })]), 1, 1); near(Math.cos(p.units.get(1).parts.t), Math.cos(3.1));
});

const still = { surface: () => 0, ground: () => -100, nearest: () => 100 }, look = (o = {}) => ({ mode: 'chase', on: { at: [0, 0, 0] }, offset: [0, 0, 0], look: { yaw: 0, pitch: 0 }, up: 'world', fovDeg: 60, lagSec: 0, ...o });
const mount = (pos, rot = new Quaternion()) => ({ ...still, mount: () => ({ pos: new Vector3(...pos), rot }) });
test('鏡頭：後上方跟著，順時針為正，近平面夾在 1–8 公尺', () => {
  const c = makeCamera(), v = c.run(look({ on: { unit: 1 }, offset: [0, 4, 15] }), mount([100, 500, 0]), 1 / 60); assert.deepEqual(v.pos.map(x => Math.round(x)), [100, 504, 15]); assert.equal(v.nearM, 8);
  c.reset(); const r = c.run(look({ on: { unit: 1 }, look: { yaw: Math.PI / 2, pitch: 0 }, offset: [0, 0, 10] }), mount([0, 500, 0]), 1 / 60); near(r.pos[0], -10, 1e-6, '往右看，鏡頭在左邊'); const f = new Vector3(0, 0, -1).applyQuaternion(new Quaternion(...r.rot)); near(f.x, 1);
});
test('鏡頭：高速下不會被丟在後面；同一台換畫面 0.25 秒滑過去；換一台直接切', () => {
  const c = makeCamera(), w = { ...still, mount: on => ({ pos: new Vector3(on.unit * 1000 + x, 500, 0), rot: new Quaternion() }) }; let x = 0;
  const i = look({ on: { unit: 1 }, offset: [0, 4, 15], lagSec: 0.15 }); for (let k = 0; k < 120; k++) { x += 5; c.run(i, w, 1 / 60); near(c.view.pos[0], 1000 + x, 1e-6); }
  const j = { ...i, mode: 'cockpit', offset: [0, 1, 0] }; let v = c.run(j, w, 1 / 60); assert.ok(v.pos[2] > 10 && !v.cut); for (let k = 0; k < 15; k++) v = c.run(j, w, 1 / 60); near(v.pos[2], 0, 1e-6); assert.ok(c.run({ ...j, on: { unit: 2 } }, w, 1 / 60).cut);
});
test('鏡頭：從空中到水下來回一百次，沒有一格停在水面線上；也不會穿進地裡', () => {
  const c = makeCamera(); let y = 5, wave = 0, crossed = 0, bad = 0; const w = { ...still, surface: () => wave, mount: () => ({ pos: new Vector3(0, y, 0), rot: new Quaternion() }) };
  for (let k = 0; k < 100 * 120; k++) { y = 5 * Math.cos(k / 120 * Math.PI); wave = 0.4 * Math.sin(k / 37); const v = c.run(look({ on: { unit: 1 }, mode: 'orbit' }), w, 1 / 60); if (Math.abs(v.pos[1] - wave) < SKIN - 1e-9) bad++; if (v.crossed) crossed++; assert.equal(v.medium, v.pos[1] > wave ? 'air' : 'water'); }
  assert.equal(bad, 0); assert.ok(crossed >= 99 && crossed <= 101, `${crossed}`);
  const g = makeCamera(); assert.ok(g.run(look({ on: { unit: 1 } }), { ...mount([0, 10, 0]), ground: () => 30 }, 1 / 60).pos[1] >= 32);
});
test('鏡頭：晃動照距離晚到、減少晃動乘 0.1、壓在目標上減半，而且只轉頭不移動', () => {
  const amp = (o, sec = 0.6) => { const c = makeCamera(), w = mount([0, 100, 0]); c.run(look({ on: { unit: 1 } }), w, 1 / 60); c.shake(1, 0.5, 2); let m = 0, early = 0; for (let k = 0; k < sec * 60 + 60; k++) { const v = c.run(look({ on: { unit: 1 } }), w, 1 / 60, o), a = 1 - Math.abs(v.rot[3]); if (k < 28) early = Math.max(early, a); else m = Math.max(m, a); assert.deepEqual(v.pos, [0, 100, 0]); } assert.equal(early, 0); return Math.sqrt(m); };
  const full = amp({}), calm = amp({ calm: true }), steady = amp({ steady: true }); assert.ok(full > 0.005); near(calm / full, 0.1, 0.02); near(steady / full, 0.5, 0.05);
});
test('鏡頭：掛的東西沒了，停在原地', () => { const c = makeCamera(); c.run(look({ on: { unit: 1 } }), mount([1, 50, 3]), 0.1); const v = c.run(look({ on: { unit: 1 } }), { ...still, mount: () => null }, 0.1); assert.deepEqual(v.pos, [1, 50, 3]); });

test('挑層：近的細、遠的粗、邊界不來回跳、一定有東西', () => {
  const L = [{ tris: 100000 }, { tris: 20000 }, { tris: 4000 }]; assert.equal(choose(L, 6e5, null), L[0]); assert.equal(choose(L, 1e5, null), L[1]); assert.equal(choose(L, 10, null), L[2]); assert.equal(choose(L, 1e9, null), L[0]); assert.equal(choose([], 1, null), null);
  const edge = 20000 * 6; let now = choose(L, edge * 0.99, null), n = 0; for (let k = 0; k < 200; k++) { const t = choose(L, edge * (1 + 0.05 * Math.sin(k)), now); if (t !== now) n++; now = t; } assert.ok(n <= 1, `${n}`); assert.equal(choose(L, edge * 1.2, L[1]), L[0]);
  assert.ok(pixels(130, 500, 1000) > pixels(130, 5000, 1000) * 50);
});
test('近景名額：目標 → 最近 → 剛打中 → 其餘；同一種模型算一個；不限就全開', () => {
  const u = (id, unit, dist, o = {}) => ({ id, unit, dist, big: true, target: false, hitAgo: 1e9, ...o }), l = [u(1, 'a', 100), u(2, 'b', 900, { target: true }), u(3, 'c', 500, { hitAgo: 1 }), u(4, 'd', 300), u(5, 'b', 950), u(6, 'e', 50, { big: false })], ids = n => rankClose(l, n).map(x => x.id);
  assert.deepEqual(ids(1), [2, 5]); assert.deepEqual(ids(2), [2, 1, 5]); assert.deepEqual(ids(3), [2, 1, 3, 5]); assert.deepEqual(ids(null), [2, 1, 3, 4, 5]); assert.deepEqual(ids(0), []);
});
test('近景分段：離鏡頭近的先；換好的併成連續的範圍', () => {
  const s = [{ z0: -100, z1: -40 }, { z0: -40, z1: 20 }, { z0: 20, z1: 90 }]; assert.deepEqual(rankSegs(s, 30, 2), [2, 1]); assert.deepEqual(rankSegs(s, -200, null), [0, 1, 2]);
  assert.deepEqual(cutsOf([s[1], s[0]]), [-100, 20, 1, 0]); assert.deepEqual(cutsOf([s[0], s[2]]), [20, 90, -100, -40]); assert.deepEqual(cutsOf([]), [1, 0, 1, 0]);
});
test('霧：閉式解和一小段一小段加起來一樣', () => {
  const L = [{ density: 1e-3, topM: 80 }, { density: 2e-5, topM: 3000 }];
  for (const [a, b, d] of [[10, 10, 500], [2000, 0, 5000], [5, 900, 4000], [-3, 40, 100], [0, 0.05, 1000], [8000, 7000, 3e4]]) { let s = 0; const n = 20000; for (let i = 0; i < n; i++) { const y = a + (b - a) * (i + 0.5) / n; for (const l of L) s += l.density * Math.exp(-Math.max(y, 0) / l.topM) * d / n; } near(fogDepth(L, a, b, d) / s, 1, 1e-3, `${a}→${b}`); }
});
test('擺放表：和模型管線讀出來的一樣', () => {
  const x = { mounts: { aa: [[1, 2, 3, 0.5, 'z', 't'], [4, 5, 6, 0, 'z', 'd']], ha: [[7, 8, 9, 1, 'z', 'o']] }, placed: JSON.stringify({ rail: [[1, 1, 1, 0.2, 2]] }) }, y = { mounts: [{ id: 'm1', part: 'gun', at: [1, 2, 3], yaw: 1 }] };
  for (const e of [x, y, {}]) { const l = placesOf(e); assert.deepEqual(l.map(q => [q.part, q.at, q.yaw, q.scale]), pipeline(e)); assert.deepEqual(l.filter(q => !q.id.includes('#')).map(q => q.id), mountsOf(e).map(q => q.id)); }
});
test('會動的部位：引擎順時針為正；砲管跟著砲塔；滑動的是公尺', () => {
  const m = (name, up, rest, axis, o = {}) => ({ name, up, rest: new Matrix4().makeTranslation(...rest), axis: new Vector3(...axis), slide: false, flip: 1, base: 0, z: 0, ...o });
  const l = [m('t', -1, [0, 10, -50], [0, 1, 0], { flip: -1 }), m('g', 0, [0, 1, -5], [1, 0, 0]), m('s', -1, [0, 0, 0], [0, 0, 1], { slide: true })], o = poseMovers(l, { t: Math.PI / 2, g: Math.PI / 2, s: 1.5 }, []), tip = new Vector3(0, 0, -10).applyMatrix4(o[1]);
  near(tip.x, 5, 1e-6, '砲塔轉向右舷'); near(tip.y, 21, 1e-6, '砲管抬起來'); near(tip.z, -50, 1e-6); near(new Vector3().applyMatrix4(o[2]).z, 1.5);
});
