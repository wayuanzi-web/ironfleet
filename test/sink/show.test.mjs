// 放映：交接連續、不動模擬、備案照順序退、沒有專屬資料也演得完。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { anchor, BLEND, headings, SAY } from '../../engine/fx/sink/index.js';
import { script } from '../../engine/fx/sink/script.js';
import { differs } from '../../engine/fx/sink/judge.js';
import { edit, length } from '../../engine/fx/sink/edit.js';
import { rough, shapeOf } from '../../engine/fx/sink/shape.js';
import { rooms } from '../../engine/fx/sink/rooms.js';
import { generic } from '../../engine/ship/flood/generic.js';
import { sample } from '../../engine/ship/flood/record.js';
import { unit } from '../ship/shots.mjs';
import { doomed, fakeWorker, theatre } from './helm.mjs';
const SHIPS = { yamato: unit('yamato-1945'), shokaku: unit('shokaku-1944-06'), kagero: unit('kagero-1945') }, sinkOf = id => SHIPS[id] ?? null;
const apart = (a, b) => [Math.hypot(...a.pos.map((v, i) => v - b.pos[i])), 2 * Math.acos(Math.min(1, Math.abs(a.rot.reduce((s, v, i) => s + v * b.rot[i], 0)))) * 180 / Math.PI];
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o) && !ArrayBuffer.isView(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };

for (const [id, way] of [['yamato', 'cap-left'], ['yamato', 'magazine-2'], ['shokaku', 'stern'], ['kagero', 'cap-left']]) test(`${id}／${way}：交接那一格和模擬的姿態一模一樣，之後每一格都連續`, () => {
  const d = doomed(SHIPS[id], way, { unit: id }); assert.ok(d); const { S, step, notes } = theatre([d.u], { sinkOf }); step(); assert.equal(S.show(1), 'play', notes.join()); assert.equal(S.cine.from, 'tape', notes.join());
  const { rec } = S.ships.get(1), ed = edit(rec, length(SHIPS[id].lengthM, false)), cut = ed.segs.find(s => s.cut)?.f0 ?? 99; let was = d.u, most = [0, 0], whole = true;   // 剪接跳過的那一下本來就不連續，只看到第一次跳以前；快轉的除回去
  const split = () => S.ships.get(1).split;
  for (let i = 0; i < 60 * (BLEND + 2); i++) { const { f } = step(i ? 1 / 60 : 1e-6), u = f.snap.units.get(1); if (!i) { const [m, a] = apart(u, d.u); assert.ok(m < 2e-3 && a < 0.02, `第一格差 ${m} 公尺 ${a} 度`); } whole &&= !split() && S.cine.f < cut; const k = 1 / Math.max(1, ed.speed(S.cine.f)); if (whole) { const [m, a] = apart(u, was); most = [Math.max(most[0], m * k), Math.max(most[1], a * k)]; } was = u; }
  assert.ok(most[0] < 0.6 && most[1] < 0.6, `一格最多跳 ${most}`);
});
test('補差：一開始是全部，兩秒後是零', () => {
  const d = doomed(SHIPS.yamato, 'cap-left'), rec = script({ sink: SHIPS.yamato, verdict: d.u.sink.verdict, heelDeg: headings(d.u).heel, trimDeg: headings(d.u).trim, sinkM: -d.u.pos[1], depth: 400 }), a = anchor(rec, { ...d.u, rot: new Quaternion().setFromEuler(new (class { constructor() { this.isEuler = true; this._x = 0.05; this._y = 0.4; this._z = 0.1; this._order = 'XYZ'; } })()).toArray() }), F = new Float32Array(16); sample(rec, 0, 0, F);
  const raw = () => new Matrix4().fromArray(F).premultiply(a.world()), at = m => new Vector3().setFromMatrixPosition(m), here = new Vector3().fromArray(d.u.pos); assert.ok(at(a.settle(raw(), 0)).distanceTo(here) < 1e-4); assert.ok(at(a.settle(raw(), BLEND)).distanceTo(at(raw())) < 1e-9);
});
test('有演和沒演，模擬的雜湊相同；快照一個字都沒動', () => {
  const go = show => { const d = doomed(SHIPS.yamato, 'magazine-2', { unit: 'yamato' }), t = show && theatre([freeze(d.u)], { sinkOf }), marks = []; if (t) { t.step(); assert.equal(t.S.show(1), 'play'); } for (let i = 0; i < 400; i++) { if (t) t.step(1 / 30); d.F.step(d.s, 400); if (!(i % 20)) marks.push(JSON.stringify(d.F.save(d.s))); } if (t) assert.ok(t.S.stat.ships === 1 && t.played.length > 5); return marks; };
  assert.deepEqual(go(true), go(false));
});
test('放映：時鐘該停、鏡頭給 cine、特效照事件排、放完自己結束；之後船照錄製的樣子留著', () => {
  const d = doomed(SHIPS.kagero, 'cap-left', { unit: 'kagero' }), { S, step, played, snap } = theatre([d.u], { sinkOf }); step(); assert.equal(S.cine, null); assert.equal(S.stop, false); S.show(1); assert.equal(S.stop, true); const dur = S.cine.dur; assert.ok(dur > 20 && dur <= 35.01, `${dur}`);
  const t0 = snap.t, shots = new Set(), said = new Set(); let film = 0; while (S.stop && film < 100) { const { f, cam } = step(1 / 20); film += 1 / 20; if (S.cine) { shots.add(S.cine.shot); if (S.cine.say) said.add(S.cine.say.key); assert.equal(cam.mode, 'cine'); assert.ok(cam.on.at[1] >= 1.5 && cam.on.at.every(Number.isFinite) && cam.fovDeg > 5 && cam.fovDeg < 120); assert.equal(f.snap.player.unit, null); assert.ok(f.snap.t >= snap.t); } }
  assert.ok(Math.abs(film - dur) < 0.2); assert.equal(snap.t, t0, '放映時模擬沒有走'); assert.ok(shots.size >= 3, [...shots].join()); for (const k of said) assert.ok(Object.values(SAY).includes(k)); assert.ok(said.has('sink.split')); assert.ok(played.some(p => p[0] === 'break.hull')); assert.equal(S.camera(), null); step(); assert.equal(S.ships.get(1).split, false, '時鐘停在沉沒那一刻，放完回到那一刻接著沉'); step(6); assert.ok(S.ships.get(1).split); assert.equal(S.show(1), 'play', '可以再看一次'); assert.ok(S.cine.brief && S.cine.dur <= 12.01, '之後是短的'); S.skip(); assert.equal(S.cine, null);
});
test('備案一：三秒還沒錄好先演模擬的姿態，錄好才接手', () => {
  let now = 0; const worker = fakeWorker({ hold: true }), d = doomed(SHIPS.yamato, 'cap-left', { unit: 'yamato' }), { S, step, snap } = theatre([d.u], { sinkOf, worker, clock: () => now }); step(); assert.equal(S.show(1), 'wait'); assert.equal(S.stop, false); assert.equal(S.late(1), false); now = 3.1; assert.equal(S.late(1), true); const { f, cam } = step(); assert.equal(f.snap, snap, '還是模擬自己的那一格'); assert.equal(cam, null); worker.give(); step(); assert.equal(S.stop, true); assert.equal(S.cine.from, 'tape');
});
test('備案二：錄出來和定案不一樣，改用腳本版，照定案的方向與種類演，並且記一筆', () => {
  const d = doomed(SHIPS.yamato, 'cap-left', { unit: 'yamato' }); d.u.sink.verdict = { sinkClass: 'cap-right', also: [] }; const { S, step, notes } = theatre([d.u], { sinkOf }); step(); S.show(1); assert.equal(S.cine.from, 'script'); assert.match(notes.join(), /翻的方向/); assert.equal(differs(d.u.sink.verdict, S.ships.get(1).rec, SHIPS.yamato), ''); const { f } = step(1e-6), [m, a] = apart(f.snap.units.get(1), d.u); assert.ok(m < 2e-3 && a < 0.02, `${m} ${a}`);
});
test('備案三：背景執行緒壞了，整場都照模擬的姿態，不放映也不丟例外；換一場再試', () => {
  const d = doomed(SHIPS.yamato, 'cap-left', { unit: 'yamato' }), t = theatre([d.u], { sinkOf, spawn: () => { throw Error('開不起來'); } }); const { f } = t.step(); assert.equal(f.snap, t.snap); assert.equal(t.S.show(1), 'no'); assert.equal(t.step().f.snap, t.snap); assert.match(t.notes.join(), /開不起來/); t.S.clear(); assert.equal(t.S.queue.dead, false);
  const w = fakeWorker({ hold: true }), k = theatre([d.u], { sinkOf, worker: w }); k.step(); assert.equal(k.S.show(1), 'wait'); w.onerror({ message: '半路壞掉' }); k.step(); assert.equal(k.S.cine, null); assert.equal(k.S.show(1), 'no');
});
test('設定關掉就不放；精簡永遠放短的；一次只放一艘；兩艘時號碼小的先錄', () => {
  const two = [1, 2].map(id => doomed(SHIPS.kagero, 'cap-left', { unit: 'kagero', id, pos: [id * 300, 0, 0] }).u); let mode = 'off'; const { S, step, w } = theatre(two, { sinkOf, mode: () => mode }); step(); assert.equal(S.show(1), 'no'); mode = 'brief'; assert.equal(S.show(1), 'play'); assert.ok(S.cine.dur <= 12.01); assert.equal(S.show(2), 'no');
  const hold = fakeWorker({ hold: true }), k = theatre(two, { sinkOf, worker: hold }); k.step(); k.S.star(2); k.S.star(1); const r = hold.sent.filter(m => m.again); assert.ok(r.find(m => m.again === 1).rank < r.find(m => m.again === 2).rank); assert.ok(w.sent.length >= 2);
});
test('沒做過專屬資料的船：十種沉法都演得完，姿態不壞、交接接得上', () => {
  for (const c of ['cap-left', 'cap-right', 'capsize-explode', 'stern', 'bow', 'even', 'break', 'magazine-1', 'hangar', 'burn-out']) for (const size of [[14, 20, 110], [30, 40, 250], [6, 8, 24]]) {
    const u = { id: 3, unit: 'nobody', group: '', side: '', pos: [0, -1, 0], prevPos: [0, -1, 0], rot: [0, 0.2, 0, Math.sqrt(0.96)], prevRot: [0, 0.2, 0, Math.sqrt(0.96)], vel: [0, 0, 0], zones: {}, life: 'dying', rest: null, parts: {}, aux: {}, sink: { depth: 60, verdict: { sinkClass: c, also: [] } } }, { S, step, notes } = theatre([u], { size: () => size }); step(); assert.equal(S.show(3), 'play'); assert.match(notes.join(), /沒有沉沒檔/); const { f } = step(1e-6); assert.ok(apart(f.snap.units.get(3), u)[0] < 0.01, `${c} ${apart(f.snap.units.get(3), u)}`); let n = 0; while (S.stop && n++ < 2000) { const { f: g } = step(0.1); assert.ok(g.snap.units.get(3).pos.every(Number.isFinite) && g.snap.units.get(3).rot.every(Number.isFinite), c); } assert.equal(S.stop, false, c);
  }
});
test('剪接：片長守得住、時間只往前、錄製的時間與片子的時間來回換算得回來', () => {
  for (const [id, way] of [['yamato', 'magazine-2'], ['shokaku', 'cap-left'], ['kagero', 'cap-left']]) { const d = doomed(SHIPS[id], way, { unit: id }), { S, step } = theatre([d.u], { sinkOf }); step(); S.show(1); const { rec } = S.ships.get(1), L = SHIPS[id].lengthM; for (const brief of [false, true]) { const o = length(L, brief), e = edit(rec, o); assert.ok(e.dur <= o.hi + 0.02 && e.dur > 5, `${id} ${brief} ${e.dur}`); let was = -1; for (let f = 0; f <= e.dur; f += 0.05) { const r = e.map(f); assert.ok(r >= was - 1e-9); was = r; if (e.segs.some(s => Math.abs(s.f0 - f) < 1e-6)) continue; /* 剛好踩在跳過去的那一刻，兩邊都算對 */ assert.ok(Math.abs(e.map(e.inv(r)) - r) < 2e-3, `${id} ${f} ${r} ${e.map(e.inv(r))}`); } } }
});
test('船艙：每一型都生得出來、頂點不壞、索引不越界、同一艘每次一樣', () => {
  for (const s of [...Object.values(SHIPS), generic(rough('a', [16, 20, 120])), generic(rough('b', [5, 7, 20]))]) { const S = shapeOf(s), a = rooms(S), b = rooms(S), n = a.pos.length / 3; assert.ok(a.idx.length > 300); assert.ok(a.pos.every(Number.isFinite)); let top = 0; for (const i of a.idx) top = Math.max(top, i); assert.ok(top < n); assert.deepEqual(a.pos, b.pos); assert.ok(a.idx.length / 3 < 120000, `${a.idx.length / 3} 面`); for (let i = 1; i < a.mid.length; i++) assert.ok(a.mid[i] >= a.mid[i - 1]); }
});
