// 背景下載：開打後才開始，照下載計畫一批一批抓；數「現在佔用」與「整場累計」。固定畫質檔與省流量到了上限就停，自動與不限只看記憶體。
/** 一批。`when`：開打就抓、靠近那一隊（或選成目標）、那一隊進入致命傷、段與段之間
 * @typedef {{ seg: string, when: 'start' | 'between' | { near: string, withinM: number } | { doomed: string }, bytes: number, files: readonly string[] }} Batch */
/** @typedef {{ chain: string, before: { bytes: number, files: readonly string[] }, batches: readonly Batch[] }} Plan */
/** 看得到的情況。`nearM`＝離那一隊最近幾公尺（沒有是 Infinity）；`target`＝玩家選的目標是哪一隊
 * @typedef {{ seg: string, state: 'load' | 'fight' | 'between', nearM: (group: string) => number, target: string | null, doomed: (group: string) => boolean }} Now */

/** 這一批現在該不該抓 @param {Batch} b @param {Now} now */
export function due(b, now) {
  if (b.when === 'between') return now.state === 'between' && b.seg === now.seg;
  if (now.state !== 'fight' || b.seg !== now.seg) return false;
  if (b.when === 'start') return true;
  if ('near' in b.when) return now.target === b.when.near || now.nearM(b.when.near) <= b.when.withinM;
  return now.doomed(b.when.doomed);
}

/** 一個要在背景抓的東西。`rank` 小的先，`Infinity`＝還不到時候；`run` 做完回傳放掉的函式，做不到就拒絕
 * @typedef {{ key: string, bytes: number, rank: () => number, run: (signal: AbortSignal) => Promise<void>, state: 'wait' | 'run' | 'held' | 'off' | 'failed', stop: AbortController, again: number }} Job */
/**
 * @param {{ holdMB: number, totalMB: number, room: (bytes: number) => boolean, parallel?: number, now?: () => number }} parts `room`＝記憶體還放不放得下；`now`＝秒
 */
export function makeBackground({ holdMB, totalMB, room, parallel = 2, now = () => performance.now() / 1000 }) {
  const HOLD = holdMB * 1048576, TOTAL = totalMB * 1048576;
  /** @type {Map<string, Job>} */
  const jobs = new Map();
  let open = false, capped = true, running = 0, hold = 0, total = 0, peak = 0, over = false;
  const fits = (/** @type {number} */ bytes) => (!capped || (hold + bytes <= HOLD && total + bytes <= TOTAL));
  function pump() {
    if (!open) return;
    const list = [...jobs.values()].filter(j => j.state === 'wait' || (j.state === 'failed' && now() >= j.again)).map(j => ({ j, r: j.rank() })).filter(x => x.r !== Infinity).sort((a, b) => a.r - b.r);
    for (const { j } of list) {
      if (running >= parallel) return;
      // 放不下的跳過，後面比較小的說不定可以；記下來給畫面角落的提示與回報用
      if (!room(j.bytes) || !fits(j.bytes)) { over = true; continue; }
      start(j);
    }
  }
  /** @param {Job} j */
  function start(j) {
    j.state = 'run'; j.stop = new AbortController(); running++; hold += j.bytes; total += j.bytes; peak = Math.max(peak, hold);
    j.run(j.stop.signal).then(() => { if (j.state === 'run') j.state = 'held'; }, () => {
      if (j.state !== 'run') return;
      // 抓不到：安靜地留在現在這一層，20 秒後的下一個時機再試；沒抓到的不算進累計
      j.state = 'failed'; j.again = now() + 20; hold -= j.bytes; total -= j.bytes;
    }).finally(() => { running--; pump(); });
  }
  return {
    /** @param {string} key @param {number} bytes @param {() => number} rank @param {(signal: AbortSignal) => Promise<void>} run */
    want(key, bytes, rank, run) {
      const was = jobs.get(key); if (was && was.state !== 'off') return;
      jobs.set(key, { key, bytes, rank, run, state: 'wait', stop: new AbortController(), again: 0 }); pump();
    },
    /** 不要了，或已經放掉：佔用減下來，累計不減 @param {string} key */
    drop(key) {
      const j = jobs.get(key); if (!j) return;
      if (j.state === 'run' || j.state === 'held') hold -= j.bytes;
      j.state = 'off'; j.stop.abort(); jobs.delete(key);
    },
    /** 開打：背景才開始抓 */
    begin() { open = true; pump(); },
    /** 載入頁、換段、存檔中：不開新的，正在抓的抓完 */
    pause() { open = false; },
    /** 新的一條鏈：累計歸零 */
    reset() { total = hold; peak = hold; over = false; },
    /** 固定畫質檔或省流量才守那兩個數字 @param {boolean} on */
    cap(on) { capped = on; pump(); },
    pump,
    /** @param {string} key */
    state: key => jobs.get(key)?.state || 'off',
    get stat() { return { hold, total, peak, running, over, waiting: [...jobs.values()].filter(j => j.state === 'wait').length }; },
  };
}
