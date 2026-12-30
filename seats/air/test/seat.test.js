// 座位包的入口：從外殼的接口拿得到鏡頭、聲音只開一次、羅盤帶標出目標的方位、收得乾淨。
import test from 'node:test';
import assert from 'node:assert/strict';
import { seat } from '../index.js';
test('坐進去、看座艙、標目標、收掉', () => {
  const log = [], tape = { marks: null, set(p) { this.marks = p.marks; }, remove() { log.push('remove'); } }, api = { setup: { tables: { units: { a: { sound: 'engine-jet' } } } }, view: 'cockpit', widget: (k) => { log.push(k); return tape; }, sound: (id) => log.push(id) };
  const snap = { units: new Map([[2, { id: 2, unit: 'a', pos: [0, 900, 0], vel: [0, 0, -200] }]]), player: { unit: 2, target: { unit: 9 } }, intel: { contacts: [{ unit: 9, pos: [4000, 0, 0] }] } }, f = { snap, dt: 1 / 60, alpha: 0 }, s = seat.create({}, api);
  s.start(snap); s.frame(f); s.frame(f); assert.ok(Math.abs(tape.marks[0].deg - 90) < 1e-9); const c = s.camera(f); assert.equal(c.fovDeg, 100); assert.ok(Math.abs(c.look.pitch * 180 / Math.PI + 9) < 1e-9);
  snap.intel.contacts.length = 0; s.frame(f); assert.deepEqual(tape.marks, []); s.dispose(); assert.deepEqual(log, ['tape', 'engine-jet', 'remove']);
});
