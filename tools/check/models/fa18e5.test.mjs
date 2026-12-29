// F/A-18E 5 級：起落架收得進去、三組輪子同時著地、第一人稱看得出去、分區蓋住外表面、轉軸只有一份數字
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { visible } from '../../models/lib/far.mjs';
import { shapes } from '../../models/patches/fa18e.mjs';
import { EYE, cockpit } from '../../models/patches/fa18e-cockpit.mjs';
import { GROUND, JOINT, TUB, WHEEL } from '../../models/patches/fa18e-form.mjs';
import { swing } from '../../models/patches/fa18e-gear.mjs';
import { FAN } from '../../models/patches/fa18e-hull.mjs';
import { Part, add, cross, dot, len, sub } from '../../models/patches/fa18e-kit.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../../packs/common/${f}`, import.meta.url)));
const hull = read('units/fa18e/hull.json'); const steps = read('models/air/fa18e/patch.json').steps; const S = shapes();
const tris = (P) => [...P.m].flatMap(([mat, s]) => Array.from({ length: s.p.length / 9 }, (_, i) => ({ mat, v: [0, 3, 6].map((k) => s.p.slice(i * 9 + k, i * 9 + k + 3)) })));
const points = (P) => tris(P).flatMap((t) => t.v);
const low = (P, pick = () => true) => points(P).filter(pick).reduce((m, p) => Math.min(m, p[1]), 9);

test('轉軸只有一份數字：patch.json 和外形程式一樣，左右對稱', () => {
  for (const s of steps.filter((q) => q.do === 'joint')) { const [at, axis] = JOINT[s.node]; s.at.forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 2e-4, `${s.node} 的位置`)); s.axis.forEach((v, i) => assert.ok(Math.abs(v - axis[i]) < 2e-4, `${s.node} 的方向`)); }
  for (const k of Object.keys(JOINT).filter((n) => n.endsWith('R'))) { const [a, b] = [JOINT[k][0], JOINT[k.replace(/R$/, 'L')][0]]; assert.deepEqual([-b[0], b[1], b[2]].map((v) => +v.toFixed(4)), a.map((v) => +v.toFixed(4)), `${k} 左右不對稱`); }
});

test('三組輪子同時碰到地面', () => {
  for (const k of ['gearN', 'gearML', 'gearMR']) assert.ok(Math.abs(low(S.moving[k]) - GROUND) < 0.005, `${k} 最低 ${low(S.moving[k]).toFixed(3)}`);
  const fixed = Object.values(S.fixed).reduce((m, P) => Math.min(m, low(P)), 9); assert.ok(fixed > GROUND + 0.3, `機身最低 ${fixed.toFixed(2)}，太靠近地面`);
  assert.ok(Math.abs(WHEEL.main.z - WHEEL.nose.z - 6.05) < 0.06, '前後輪距要照波音標註的 6.05 公尺');
});

test('起落架收到底，整組都在機腹蒙皮以內', () => {
  // 蒙皮＝機身加上關起來的艙門（模型裡艙門的零位就是打開，所以先轉回去）
  const joints = steps.filter((q) => q.do === 'joint'); const far = (s) => (Math.abs(s.min) > Math.abs(s.max) ? s.min : s.max); const shut = (s) => swing(S.moving[s.node], ...JOINT[s.node], far(s));
  const doors = joints.filter((q) => /^door/.test(q.node)).map(shut); const gears = joints.filter((q) => /^gear/.test(q.node)); const lids = gears.map((s) => { const P = shut(s); const Q = new Part(); for (const t of tris(P)) if (t.mat === 'skin') Q.tri('skin', ...t.v); return Q; });
  const skin = [S.fixed.body, ...doors, ...lids].flatMap((P) => tris(P).filter((t) => t.mat === 'skin').map(({ v: [a, b, c] }) => ({ a, b, c, x0: Math.min(a[0], b[0], c[0]), x1: Math.max(a[0], b[0], c[0]), z0: Math.min(a[2], b[2], c[2]), z1: Math.max(a[2], b[2], c[2]) })));
  const floor = (x, z) => { let y = Infinity; for (const { a, b, c, x0, x1, z0, z1 } of skin) { if (x < x0 || x > x1 || z < z0 || z > z1) continue; const D = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(D) < 1e-9) continue; const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / D; const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / D; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) y = Math.min(y, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])); } return y; };
  for (const s of gears) {
    let worst = [9]; let n = 0; for (const t of tris(shut(s))) { if (t.mat === 'skin') continue; const [x, y, z] = t.v[0]; const y0 = floor(x, z); if (Number.isFinite(y0)) { n++; if (y - y0 < worst[0]) worst = [y - y0, x, y, z, t.mat]; } }
    assert.ok(n > 200, `${s.node} 只比到 ${n} 點`); assert.ok(worst[0] > -0.02, `${s.node} 收起來凸出蒙皮 ${(-worst[0] * 100).toFixed(1)} 公分，在 ${worst.slice(1).join('、')}`);
  }
});

// 面上每 3 公分取一點
const spread = (T, step = 0.03) => T.flatMap(({ mat, v: [a, b, c] }) => { const n = Math.max(1, Math.min(60, Math.ceil(Math.max(len(sub(a, b)), len(sub(b, c)), len(sub(a, c))) / step))); const out = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) out.push({ mat, p: a.map((x, k) => (x * (n - i - j) + b[k] * i + c[k] * j) / n) }); return out; });
const sweep = (node) => { const s = steps.find((q) => q.do === 'joint' && q.node === node); return Array.from({ length: 9 }, (_, i) => { const a = s.min + ((s.max - s.min) * i) / 8; return { a, P: swing(S.moving[node], ...JOINT[node], a) }; }); };

test('進氣道是空的：機身、輪艙、放下到收起的主輪都沒有伸進去', () => {
  const wall = tris(S.fixed.body).filter((t) => t.mat === 'duct'); assert.ok(wall.length > 400, '找不到進氣道內壁'); const memo = new Map();
  const cut = (side, k) => { const id = `${side}${k}`; if (!memo.has(id)) { const z = k * 0.02 + 0.001; memo.set(id, wall.filter((t) => t.v[0][0] * side > 0).map(({ v }) => v.flatMap((a, i) => { const c = v[(i + 1) % 3]; if ((a[2] - z) * (c[2] - z) >= 0) return []; const t = (z - a[2]) / (c[2] - a[2]); return [[a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]]; })).filter((q) => q.length === 2)); } return memo.get(id); };
  const hit = (x, y, L) => { let n = 0; for (const [a, c] of L) if (a[1] > y !== c[1] > y && a[0] + ((y - a[1]) / (c[1] - a[1])) * (c[0] - a[0]) > x) n++; return n % 2 === 1; };
  // 只算面向進氣道中間的：進氣口外殼的背面單面畫、從裡面看不到，它在這裡是用來封住機身和進氣口之間的縫
  const faces = ({ mat, v: [a, b, c] }) => mat !== 'skin' || dot(cross(sub(b, a), sub(c, a)), [Math.sign(a[0]) * FAN.x - a[0], (FAN.y - a[1]) * 0.5, 0]) > 0;
  // 四周 3 公分都還在裡面才算伸進去：貼著內壁外面的不算
  const deep = ([x, y, z]) => { if (z < 0.1 || z > FAN.z - 0.3) return false; const L = cut(Math.sign(x) || 1, Math.round(z * 50)); return [[0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]].every(([u, w]) => hit(x + u, y + w, L)); };
  assert.ok(deep([FAN.x, FAN.y, 2.3]) && deep([-FAN.x, FAN.y, 2.3]) && !deep([0, FAN.y, 2.3]), '進氣道的剖面量錯了');
  for (const [name, P] of [['機身', S.fixed.body], ...['gearMR', 'gearML', 'gearN'].flatMap((n) => sweep(n).map(({ a, P: Q }) => [`${n} 轉到 ${a.toFixed(2)}`, Q])), ...['doorMR', 'doorML'].flatMap((n) => sweep(n).map(({ a, P: Q }) => [`${n} 轉到 ${a.toFixed(2)}`, Q]))]) {
    const bad = spread(tris(P).filter((t) => t.mat !== 'duct' && faces(t))).filter((q) => deep(q.p)); assert.equal(bad.length, 0, `${name}有 ${bad.length} 點在進氣道裡，例如 ${bad[0]?.mat} ${bad[0]?.p.map((v) => v.toFixed(2))}`);
  }
});

test('前輪從放下到收起，從駕駛的眼睛都看不到它穿進座艙', () => {
  const eyes = [[0, 0, 0], [0.15, 0, 0], [-0.15, 0, 0], [0, 0.05, -0.15]].map((d) => add(EYE, d)); // 頭會左右、往前移
  const T = [cockpit(), S.fixed.body, S.fixed.nose].flatMap(tris).filter((t) => t.v.some((v) => v[2] < -2.5 && v[2] > -6.5)).map(({ v: [a, b, c] }) => ({ a, e: sub(b, a), f: sub(c, a) }));
  const hidden = (o, p) => { const d = sub(p, o); return T.some(({ a, e, f }) => { const h = cross(d, f); const D = dot(e, h); if (Math.abs(D) < 1e-12) return false; const s = sub(o, a); const u = dot(s, h) / D; if (u < 0 || u > 1) return false; const q = cross(s, e); const w = dot(d, q) / D; if (w < 0 || u + w > 1) return false; const t = dot(f, q) / D; return t > 0.02 && t < 0.999; }); };
  let n = 0; for (const { a, P } of sweep('gearN')) for (const { mat, p } of spread(tris(P), 0.04)) { if (p[1] < TUB.floor - 0.02) continue; n++; for (const o of eyes) assert.ok(hidden(o, p), `前輪轉到 ${a.toFixed(2)}，${mat} 在 ${p.map((v) => v.toFixed(2))} 看得到`); }
  assert.ok(n > 0, '前輪沒有一點高過座艙地板，這條檢查就沒有比到東西');
});

test('兩片方向舵左右都能偏，同向是偏航、反向是外張', () => {
  const [l, r] = ['rudL', 'rudR'].map((n) => steps.find((q) => q.do === 'joint' && q.node === n)); for (const s of [l, r]) assert.ok(s.min < -0.4 && s.max > 0.4, `${s.node} 只能往一邊偏`); assert.ok(Math.abs(l.min + r.max) < 1e-9 && Math.abs(l.max + r.min) < 1e-9, '左右的範圍不對稱');
  const tail = (n, a) => { const P = points(swing(S.moving[n], ...JOINT[n], a)); const z = Math.max(...P.map((p) => p[2])); const Q = P.filter((p) => p[2] > z - 0.3); return Q.reduce((s, p) => s + p[0], 0) / Q.length; };
  const move = (n, a) => Math.sign(tail(n, a) - tail(n, 0)); assert.equal(move('rudL', 0.4), move('rudR', 0.4), '同一個角度兩片要往同一邊'); assert.equal(move('rudL', -0.4), -move('rudL', 0.4));
});

test('第一人稱看得出去：自己的頭盔和面罩沒有朝著眼睛的面', () => {
  assert.deepEqual(hull.eyes.pilot.at, EYE);
  const near = tris(S.moving.cockpit).filter((t) => t.v.every((v) => len(sub(v, EYE)) < 0.2 && v[1] > 0.7)); assert.ok(near.length > 50, '頭盔不見了');
  const block = near.filter((t) => dot(cross(sub(t.v[1], t.v[0]), sub(t.v[2], t.v[0])), sub(EYE, t.v[0])) > 1e-9); assert.equal(block.length, 0, `有 ${block.length} 面擋在眼睛前面`);
});

const inside = (q, c) => {
  const p = c.map((v, i) => v - q.at[i]); if (q.shape === 'box') return p.every((v, i) => Math.abs(v) <= q.size[i] / 2 + 0.02); if (q.shape === 'sphere') return Math.hypot(...p) <= q.r;
  const t = q.to.map((v, i) => v - q.at[i]); const k = Math.max(0, Math.min(1, dot(p, t) / dot(t, t))); return Math.hypot(...p.map((v, i) => v - t[i] * k)) <= q.r;
};
test('打得到的外表面，97% 以上在某一個分區裡', () => {
  const P = Object.values(S.fixed).concat(Object.entries(S.moving).filter(([k]) => !/^(gear|door|hook)/.test(k)).map(([, v]) => v)); const flat = P.flatMap((q) => tris(q).flatMap((t) => t.v.flat())); let all = 0; let out = 0;
  for (const i of visible(flat)) { const [a, b, c] = [0, 3, 6].map((k) => flat.slice(i * 9 + k, i * 9 + k + 3)); const s = len(cross(sub(b, a), sub(c, a))) / 2; all += s; if (!hull.zones.some((z) => inside(z, a.map((v, k) => (v + b[k] + c[k]) / 3)))) out += s; }
  assert.ok(all > 250, `外表面只有 ${all.toFixed(0)} 平方公尺`); assert.ok(out / all < 0.03, `${((out / all) * 100).toFixed(1)}% 不在任何分區`);
});

test('穿越武器全開：現代彈藥每一種都掛得上，900 公斤級炸彈與反艦飛彈至少五個掛點', () => {
  const CLASS = ['gun', 'bomb', 'rocket', 'missile', 'torpedo', 'depth', 'shell', 'flak', 'store']; const S1 = Object.entries(hull.stations);
  for (const [n, s] of S1) for (const k of s.kinds) assert.ok(CLASS.includes(k), `掛點 ${n} 的 ${k} 不是兵器表的 class，檢查工具會把每一種武器都擋掉`);
  const arms = read('models/air/ord-modern/refs.json').dims.map((d) => ({ name: d.item.split('：')[0], kind: d.item.includes('炸彈') ? 'bomb' : 'missile', kg: Number(d.value.split(/[、–]/).at(-1)) })); assert.ok(arms.length >= 9);
  for (const w of arms) { const on = S1.filter(([, s]) => s.kinds.includes(w.kind) && s.maxKg >= w.kg); assert.ok(on.length >= 2, `${w.name}（${w.kg} 公斤）只掛得上 ${on.length} 個掛點`); if (/2,000 磅|反艦/.test(w.name)) assert.ok(on.length >= 5, `${w.name} 只掛得上 ${on.length} 個`); }
});

test('受損樣板齊：左右成對，中線副油箱拿得下來，拿掉以後中線掛點底下是空的', () => {
  for (const [what, set] of [['破口', hull.breaches], ['會掉的零件', hull.drops]]) for (const [id, x] of Object.entries(set)) { const q = id.replace(/_([lr])(?=_|$)/, (_, s) => `_${s === 'l' ? 'r' : 'l'}`); if (q === id) continue; assert.ok(set[q], `${what} ${id} 少了對稱的 ${q}`); assert.ok(Math.abs(set[q].at[0] + x.at[0]) < 0.05 && Math.abs(set[q].at[1] - x.at[1]) < 0.05, `${what} ${id} 和 ${q} 不對稱`); }
  const t = hull.drops.tank; assert.ok(t, '中線副油箱要拿得下來'); const c = hull.stations.center.at; assert.ok(c.every((v, i) => v > t.lo[i] && v < t.hi[i]), '中線掛點要在副油箱的位置'); assert.ok(t.hi[1] < -0.9 && t.lo[1] > -1.8, '副油箱不可以連機腹一起拿走');
});
