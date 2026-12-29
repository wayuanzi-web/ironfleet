import test from 'node:test';
import assert from 'node:assert/strict';
import { ready, command, condition, action, turn } from './ready.js';
import { OBJECTS } from './tables/index.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} 不是 ${b}`);
const Q = Math.PI / 2;

test('船體：向左為正的弧度，換成順時針；弧度範圍兩端對調', () => {
  const h = ready('hull', { mounts: [{ id: 'T1', yaw: Q, arc: [-0.5, 2] }], joints: { yaw1: { axis: [0, 1, 0], min: -1, max: 2 }, lift: { axis: [1, 0, 0], min: -0.1, max: 0.7 }, slide1: { axis: [0, 1, 0], min: 0, max: 3, slide: true } } });
  near(h.mounts[0].yaw, -Q);
  assert.deepEqual(h.mounts[0].arc, [-2, 0.5]);
  assert.deepEqual([h.joints.yaw1.min, h.joints.yaw1.max], [-2, 1]);
  assert.deepEqual([h.joints.lift.min, h.joints.lift.max], [-0.1, 0.7]);
  // 沿軸滑動的是公尺，不換、不換正負
  assert.deepEqual([h.joints.slide1.min, h.joints.slide1.max], [0, 3]);
});
test('接點：度換弧度，補上那一種接點的預設', () => {
  const { anchors } = ready('anchors', { schema: 1, anchors: { gun_1: { at: [1, 2], hdg: 90 } } });
  near(anchors.gun_1.hdg, Q);
  assert.equal(anchors.gun_1.snap, 'ground');
});
test('命令、條件、動作裡的角度也換；投放高度是公尺，不動', () => {
  near(command({ do: 'goto', at: [0, 0], hdg: 180 }).hdg, Math.PI);
  assert.equal(command({ do: 'attack', target: 'x', releaseM: 300, releaseAltM: 50 }).releaseM, 300);
  // 拿來和投射記錄比大小的門檻留著度
  assert.equal(JSON.stringify(condition({ hit: { group: 'x', angleDeg: [60, 90] } })), '{"hit":{"group":"x","angleDeg":[60,90]}}');
  near(condition({ heel: { group: 'x', atLeast: 90 } }).heel.atLeast, Q);
  near(action({ order: 'g', to: { do: 'goto', at: [0, 0], hdg: 90 } }).to.hdg, Q);
});
test('動法：滾轉率、轉向率是每秒幾度，換成弧度；速度不動', () => {
  const { move } = ready('unit', { move: [{ kind: 'fixed-wing', params: { rollRate: 180, cruise: 100 } }] });
  near(move[0].params.rollRate, Math.PI);
  assert.equal(move[0].params.cruise, 100);
});
test('沒寫的補預設，寫了的不蓋；原來那份不動', () => {
  const file = { id: 'strike', afterWinSec: 90 };
  const m = ready('mode', file);
  assert.equal(m.afterWinSec, 90);
  assert.deepEqual(m.chainRule, { inM: 800, outM: 1500 });
  assert.deepEqual(file, { id: 'strike', afterWinSec: 90 });
});
test('換過的東西裡沒有剩下 …Deg 的格子，除了三個拿來比大小的', () => {
  const left = [];
  for (const [n, o] of Object.entries(OBJECTS)) for (const [k, [t]] of Object.entries(o)) if (/Deg$/.test(k) && t.u !== 'deg' && !(Array.isArray(t.t) && t.t.some((x) => x.u === 'deg')) && t.t?.u !== 'deg') left.push(`${n}.${k}`);
  assert.deepEqual(left, []);
  assert.equal(turn(OBJECTS.標準俯衝.minDeg[0], null), null);
});
test('預設看情況的不亂補：半徑小的場，提醒距離不會變成 25 公里', () => {
  const S = ready('campaign', { segments: [{ id: 'a', world: { terrain: 'open-sea', radiusKm: 10, bounds: {} } }] }).segments[0];
  assert.deepEqual(S.world.bounds, { follow: null });
});
