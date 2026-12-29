// 排隊錄製：只開一個背景執行緒，決定勝負的先錄。執行緒壞了就整場不錄，畫面照模擬的姿態演。
/** @typedef {import('./tape.js').Job} Job */
/** 錄製中的一件。`state`：wait 還在錄、ready 好了、broken 這一件錄不出來 @typedef {{ id: number, job: Job, state: 'wait' | 'ready' | 'broken', rec: any, at: number, ms: number, why: string }} Take */
/** 等這麼久還沒好，先演模擬的姿態 */
export const LATE = 3;
/** 用打包器或原生模組都認得的寫法 */
const spawnHere = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

/** @param {{ spawn?: () => any, clock?: () => number, note?: (what: string, detail: unknown) => void }} [o] `clock`＝秒 */
export function makeQueue({ spawn = spawnHere, clock = () => performance.now() / 1000, note = () => {} } = {}) {
  /** @type {Map<number, Take>} */ const all = new Map(); /** @type {any} */ let w = null; let dead = false;
  /** @param {string} why */
  function broke(why) { if (dead) return; dead = true; note('沉沒錄製', `背景執行緒壞了，這一場照模擬的姿態演：${why}`); try { w?.terminate?.(); } catch { /* 已經沒了 */ } w = null; for (const t of all.values()) if (t.state === 'wait') { t.state = 'broken'; t.why = why; } }
  function open() {
    if (w || dead) return; try { w = spawn(); } catch (e) { broke(String(/** @type {any} */ (e)?.message ?? e)); return; }
    w.onmessage = (/** @type {any} */ e) => { const d = e.data, t = all.get(d.id); if (!t || t.state !== 'wait') return; if (d.bad) { t.state = 'broken'; t.why = d.bad; note('沉沒錄製', `第 ${d.id} 艘錄不出來：${d.bad}`); } else { t.rec = d.rec; t.ms = d.ms ?? 0; t.state = 'ready'; } };
    w.onerror = (/** @type {any} */ e) => { e?.preventDefault?.(); broke(e?.message || '沒有說原因'); }; w.onmessageerror = () => broke('資料傳不過去');
  }
  return {
    get dead() { return dead; }, all,
    /** 先開好執行緒，第一艘才不用等它載入 */ warm: open,
    /** @param {Job} job @returns {Take} */
    ask(job) {
      const was = all.get(job.id); if (was) return was; const t = /** @type {Take} */ ({ id: job.id, job, state: 'wait', rec: null, at: clock(), ms: 0, why: '' }); all.set(job.id, t); open();
      if (dead) { t.state = 'broken'; t.why = '背景執行緒壞了'; return t; }
      try { w.postMessage({ job }); } catch (e) { broke(String(/** @type {any} */ (e)?.message ?? e)); } return t;
    },
    /** 這一艘變成最急的 @param {number} id @param {number} rank */
    rank(id, rank) { const t = all.get(id); if (t && t.state === 'wait') { t.job.rank = rank; w?.postMessage({ again: id, rank }); } },
    late: (/** @type {Take} */ t) => t.state === 'wait' && clock() - t.at > LATE,
    /** @param {number} id */
    drop(id) { const t = all.get(id); if (!t) return; all.delete(id); if (t.state === 'wait') w?.postMessage({ drop: id }); },
    /** 換一場：全部不要；執行緒壞過的，下一場再試一次 */
    clear() { for (const id of [...all.keys()]) this.drop(id); dead = false; },
    close() { all.clear(); try { w?.terminate?.(); } catch { /* 已經沒了 */ } w = null; dead = true; },
  };
}
