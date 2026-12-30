// 座位的鏡頭：座艙頭低 9 度、看寬 100 度；轉頭、看後面、看目標。
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera } from '../camera.js';
const LOOK = { yaw: 0, pitch: 0, held: false, key: null }, near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} ${b}`);
const frame = (vel = [0, 0, -220], x = {}) => ({ dt: 1 / 60, snap: { units: new Map([[2, { id: 2, pos: [0, 1500, 0], vel }]]), player: { unit: 2, target: null }, intel: { contacts: [] }, ...x } });

test('座艙：眼睛在接點上，頭低 9 度，橫的看寬 100 度，跟著機身', () => {
  const c = makeCamera()(frame(), 2, 'cockpit', LOOK); assert.equal(c.mode, 'cockpit'); assert.deepEqual(c.on, { unit: 2, node: 'eye_pilot' }); assert.equal(c.up, 'body'); assert.equal(c.fovDeg, 100); near(c.look.yaw, 0); near(c.look.pitch * 180 / Math.PI, -9);
});
test('座艙：拖畫面是從低 9 度那裡再轉；看後面、看左右', () => {
  const go = (l) => makeCamera()(frame(), 2, 'cockpit', { ...LOOK, ...l }).look; const a = go({ yaw: 0.5, pitch: 0.3, held: true }); near(a.yaw, 0.5); near(a.pitch, 0.3 - 9 * Math.PI / 180);
  near(go({ key: 'aft' }).yaw, Math.PI); near(go({ key: 'port' }).yaw, -Math.PI / 2); near(go({ key: 'starboard' }).yaw, Math.PI / 2);
});
test('後上方：看目標時轉過去，情報裡沒有目標就看前面；沒有座機也有畫面', () => {
  const x = { player: { unit: 2, target: { unit: 9 } }, intel: { contacts: [{ unit: 9, pos: [5000, 1500, 0] }] } }, cam = makeCamera();
  near(cam(frame(undefined, x), 2, 'main', { ...LOOK, key: 'target' }).look.yaw, Math.PI / 2); near(cam(frame(undefined, { ...x, intel: { contacts: [] } }), 2, 'main', { ...LOOK, key: 'target' }).look.yaw, 0);
  assert.equal(cam(frame(), 2, 'main', LOOK).mode, 'chase'); assert.equal(cam(frame(), null, 'main', LOOK).mode, 'orbit');
});
