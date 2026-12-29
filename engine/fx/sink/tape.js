// 把一艘船從沉沒那一刻起錄成演出：完整自由度、每秒 60 小步。背景執行緒和測試走同一支，兩邊錄出來一樣。只讀傳進來的副本，不碰模擬。
import { makeFlood } from '../../ship/flood/index.js';
import { recorder } from '../../ship/flood/record.js';
/** 錄好的一卷：每 0.1 秒一筆。`P` 位置與轉向、`K` 速度、`W` 水線、`G` 整艘（橫傾、縱傾、下沉、進水、進水時鐘、有沒有電）、`fl` 每一艙多少水、`ev` 事件 @typedef {any} Tape */
/**
 * 一件錄製。遊戲裡給 `flood`（`makeFlood().save()` 的輸出，已經含那一場的參數）；從頭錄一個情境給 `hits`、`knobs`
 * @typedef {{ id: number, sink: any, flood?: any, hits?: any[], knobs?: Record<string, any>, depth: number | readonly [number, number, number], rank?: number, stop?: boolean }} Job `rank` 小的先錄；`stop`＝全部停在海底就收工
 */
/** 最多同時幾塊；最多錄幾秒；沉到看不見以後再錄幾秒 */
export const MOST = 20, LONG = 240, AFTER = 3;

export function makeTaper() {
  const F = makeFlood({ hz: 60 });
  return {
    /** 開一卷。叫 `run(幾小步)`，錄完回 true；`rec` 是成品 @param {Job} job */
    start(job) {
      const P = F.kind(job.sink); let from = null, o = job.knobs ?? {};
      if (job.flood) {
        const s = F.restore(job.flood, job.sink); from = s.S ?? P.init(s.set.o, []);
        for (const b of from.B) if (b.kind !== 'turret') { b.V[0] = b.V[2] = 0; }   // 船往前走由模擬管，這裡只錄怎麼沉
        o = { v0: 0, tMax: LONG, endHold: AFTER, ...job.knobs, lock3: 0, sweep: 0 };
      }
      const boom = (from?.MG ?? []).filter((/** @type {any} */ g) => g.st).map((/** @type {any} */ g) => g.id), R = /** @type {any} */ (recorder(P, o, job.hits ?? [], from, MOST, job.depth)), stop = job.stop ?? !!job.flood; let still = 0, seen = -1;
      R.rec.before = { boom, broke: R.S.B.length > 1 || !!R.S.cr };   // 交接以前就發生的：哪幾座彈藥庫爆了、斷了沒
      return {
        rec: /** @type {Tape} */ (R.rec),
        /** @param {number} steps */
        run(steps) {
          if (stop && !R.done && R.rec.n !== seen) {   // 坐底停住的不必錄滿：每一塊都碰底、幾乎不動，連續 6 秒
            const all = R.S.B.filter((/** @type {any} */ b) => b.alive && b.kind !== 'turret'), quiet = all.length && all.every((/** @type {any} */ b) => b.bt > 0 && Math.hypot(b.V[0], b.V[1], b.V[2]) < .25 && Math.hypot(b.W[0], b.W[1], b.W[2]) < .02);
            still = quiet ? still + (R.rec.n - Math.max(0, seen)) * R.rec.dt : 0; seen = R.rec.n; if (still >= 6) R.S.o.tMax = R.S.t - R.rec.t0;
          }
          return R.run(steps);
        },
      };
    },
  };
}
/** 一口氣錄完（測試、沒有背景執行緒的工具用） @param {Job} job @returns {Tape} */
export function tape(job) { const r = makeTaper().start(job); while (!r.run(600)); return r.rec; }
/** 傳給另一個執行緒時整塊交過去，不複製 @param {Tape} rec */
export const buffers = rec => [rec.P, rec.K, rec.W, rec.G, rec.fl].map(a => a.buffer);
