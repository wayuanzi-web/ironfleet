// 測試共用：在同一個執行緒裡假裝有背景執行緒、照打法打到沉沒中的一艘、一格一格放映。
import { makeSink } from '../../engine/fx/sink/index.js';
import { makeTaper } from '../../engine/fx/sink/tape.js';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { hits, place } from './stage.js';
import { verdictOf } from './verdict.js';
/** 同一支錄製，只是不另開執行緒；`send` 前先存起來，測試自己決定什麼時候給 */
export function fakeWorker({ hold = false } = {}) {
  const T = makeTaper(), wait = [], w = { onmessage: null, onerror: null, sent: [], terminate() {}, postMessage(d) { w.sent.push(d); if (!d.job) return; const go = () => { const copy = structuredClone(d.job); let out; try { const r = T.start(copy); while (!r.run(600)); out = { id: d.job.id, rec: r.rec, ms: 1 }; } catch (e) { out = { id: d.job.id, bad: e.message }; } w.onmessage?.({ data: out }); }; if (hold) wait.push(go); else go(); }, give() { for (const g of wait.splice(0)) g(); } };
  return w;
}
/** 打到沉沒中。回傳單位（快照的樣子）與模擬的那一份；沒沉回 null */
export function doomed(sink, way, { id = 1, unit = 'x', depth = 400, yaw = 0.4, pos = [100, 0, -50] } = {}) {
  const F = makeFlood(), s = F.create(sink, {}), list = hits(way, sink), news = [], p = {}; let i = 0, most = 0;
  for (let n = 0; n < 420 * F.hz && s.dyingAt < 0; n++) { while (i < list.length && n / F.hz >= list[i][0] - 1e-9) { const [, kind, [x, y, z]] = list[i++]; if (kind === 'bomb') { F.hole(s, { local: [x, y, z], kind: 'deck' }); F.fire(s, { local: [x, y, z], by: 'bomb' }); F.strike(s, { by: 'bomb', local: [x, y, z] }); } else F.hole(s, { local: [x, 1.6, z], kind: 'underwater' }); } F.step(s, depth); news.push(...s.news.splice(0)); F.pose(s, p); most = Math.max(most, Math.abs(p.heel)); }
  if (s.dyingAt < 0) return null; const a = F.ahead(s, depth), D = 180 / Math.PI; while (!F.advance(a, 400)); F.pose(s, p);
  const u = { id, unit, group: 'g', side: 'b', pos: [...pos], prevPos: [], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], zones: { mid: { state: 'destroyed', hpFrac: 0, fire: 0.5 } }, life: 'dying', rest: null, parts: {}, aux: {} }; place(u, p, yaw); u.prevPos = [...u.pos]; u.prevRot = u.rot;
  u.sink = { flood: F.save(s), depth, verdict: { sinkClass: verdictOf(sink, list, { heelDeg: p.heel * D, trimDeg: p.trim * D, maxHeelDeg: most * D, news, facts: a.facts }), also: [] } }; return { F, s, u, p };
}
/** 一個快照與放映；`step()` 走一格 */
export function theatre(units, o = {}) {
  const snap = { step: 100, t: 10, rate: 1, units: new Map(units.map(u => [u.id, u])), shots: new Map(), areas: [], player: { unit: 7, target: null } }, notes = [], played = [], w = o.worker ?? fakeWorker();
  const S = makeSink({ sinkOf: () => null, size: () => [14, 20, 110], spawn: () => w, note: (a, b) => notes.push(`${a}：${b}`), play: (id, at, x) => { played.push([id, at, x]); return { stop() { played.push(['停', id]); } }; }, ...o });
  return { S, snap, notes, played, w, step(dt = 1 / 60) { if (!S.stop) { snap.step++; snap.t += dt; } const f = S.before({ snap, dt, alpha: 1 }); return { f, cam: S.camera() }; } };
}
