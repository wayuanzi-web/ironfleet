// 背景執行緒：一次錄一小段，中間看有沒有更急的插進來。錄好整塊交回去；會斷開的連船艙的頂點一起算好，主畫面不用現算。
import { rooms } from './rooms.js';
import { shapeOf } from './shape.js';
import { buffers, makeTaper } from './tape.js';
/** @type {{ job: import('./tape.js').Job, run: ReturnType<ReturnType<typeof makeTaper>['start']>, ms: number }[]} */ let list = [];
const me = /** @type {any} */ (globalThis), taper = makeTaper(); let going = false;
/** 一段幾小步：手機上大約 20 毫秒 */
const CHUNK = 600;
function turn() {
  list.sort((a, b) => (a.job.rank ?? 9) - (b.job.rank ?? 9)); const x = list[0]; if (!x) { going = false; return; }
  const t = performance.now();
  try { const done = x.run.run(CHUNK); x.ms += performance.now() - t; if (done) { list.shift(); const rec = x.run.rec, more = []; if (rec.bodies.length > 1) { const r = rec.rooms = rooms(shapeOf(x.job.sink)); more.push(r.pos.buffer, r.nor.buffer, r.col.buffer, r.idx.buffer, r.mid.buffer); } me.postMessage({ id: x.job.id, rec, ms: x.ms }, [...buffers(rec), ...more]); } }
  catch (e) { list.shift(); me.postMessage({ id: x.job.id, bad: String(/** @type {any} */ (e)?.message ?? e) }); }
  setTimeout(turn, 0);
}
me.onmessage = (/** @type {MessageEvent} */ e) => {
  const d = e.data;
  if (d.drop !== undefined) { list = list.filter(x => x.job.id !== d.drop); return; }
  if (d.rank !== undefined && d.again) { for (const x of list) if (x.job.id === d.again) x.job.rank = d.rank; return; }
  try { list.push({ job: d.job, run: taper.start(d.job), ms: 0 }); } catch (err) { me.postMessage({ id: d.job.id, bad: String(/** @type {any} */ (err)?.message ?? err) }); }
  if (!going) { going = true; setTimeout(turn, 0); }
};
