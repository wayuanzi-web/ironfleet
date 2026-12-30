// 一群執行緒分著算同一塊共用記憶體：把格子切成一層一層，誰有空誰拿下一層。每一層只寫自己的，所以人數不同、快慢不同，結果都一樣。
import { Worker } from 'node:worker_threads';
/** 每件工作最多帶幾個數字 */
const ARGS = 32;
/**
 * @param {string} file 執行緒跑哪一支（它要自己叫 `serve`） @param {number} bytes 共用記憶體多大 @param {number} hands 幾個執行緒，連自己
 * @param {(mem: SharedArrayBuffer, extra: any) => Readonly<Record<string, (k: number, a: Float64Array) => number | void>>} make 工作有哪些
 * @param {any} extra
 */
export function makeTeam(file, bytes, hands, make, extra) {
  const mem = new SharedArrayBuffer(bytes), wire = new SharedArrayBuffer(64), args = new SharedArrayBuffer(ARGS * 8), sums = new SharedArrayBuffer(4096 * 8), W = new Int32Array(wire), A = new Float64Array(args), S = new Float64Array(sums);
  const jobs = make(mem, extra), names = Object.keys(jobs), mates = Array.from({ length: hands - 1 }, () => new Worker(new URL(file, import.meta.url), { workerData: { mem, wire, args, sums, extra } }));
  for (const m of mates) m.unref();
  return {
    mem, jobs,
    /** 做一件：`n` 層分著做，每層回傳一個數字 @param {string} name @param {number} n @param {readonly number[]} a @returns {Float64Array} */
    run(name, n, a) {
      A.set(a); W[1] = names.indexOf(name); W[2] = n; Atomics.store(W, 3, 0); Atomics.store(W, 4, 0); Atomics.add(W, 0, 1); Atomics.notify(W, 0);
      work(W, A, S, jobs, names); for (let done; (done = Atomics.load(W, 4)) < hands - 1;) Atomics.wait(W, 4, done); return S;
    },
    async close() { W[1] = -1; Atomics.add(W, 0, 1); Atomics.notify(W, 0); await Promise.all(mates.map(m => m.terminate())); },
  };
}
/** @param {Int32Array} W @param {Float64Array} A @param {Float64Array} S @param {any} jobs @param {string[]} names */
function work(W, A, S, jobs, names) { const f = jobs[names[W[1]]], n = W[2]; for (let k; (k = Atomics.add(W, 3, 1)) < n;) S[k] = f(k, A) ?? 0; }
/** 執行緒那一邊：等工作、做、報完成 @param {any} data @param {any} make */
export function serve(data, make) {
  const W = new Int32Array(data.wire), A = new Float64Array(data.args), S = new Float64Array(data.sums), jobs = make(data.mem, data.extra), names = Object.keys(jobs);
  for (let seen = 0; ;) { while (Atomics.load(W, 0) === seen) Atomics.wait(W, 0, seen); seen++; if (W[1] < 0) return; work(W, A, S, jobs, names); Atomics.add(W, 4, 1); Atomics.notify(W, 4); }
}
