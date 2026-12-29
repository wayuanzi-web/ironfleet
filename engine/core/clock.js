// 時鐘：真實時間 → 這一格要跑幾步。倍率屬於整場，只有這裡改；快轉是每一格多跑幾步，不放大步長，所以倍率與張數不影響結果。
import { STEP } from './geom.js';
/** @typedef {import('../public.d.ts').RateSource} RateSource */
/** @typedef {import('../public.d.ts').RateRequest} RateRequest */
/** 全體的倍率上限、1 倍時最多欠幾步、隔多久沒來當作暫停過（秒）、敵人有動作以後幾秒內不准快轉 */
export const MAX = 8, OWE = 5, GAP = 0.25, CALM = 5;

/**
 * 幾個請求同時在：有 0 就是 0；有小於 1 的取最小；`contact` 在的時候不准大於 1；都沒有才取最大的快轉
 * @param {readonly number[]} wants @param {boolean} contact
 */
export function combine(wants, contact) {
  let lo = 1, hi = 1; for (const w of wants) { if (w < lo) lo = w; if (w > hi) hi = w; }
  return lo < 1 ? lo : contact ? 1 : Math.min(MAX, hi);
}
/**
 * @param {import('../public.d.ts').Limits['guard']} guard
 * @param {{ step: () => number, run: () => boolean, now?: () => number, changed: (rate: number, by: RateSource) => void, note: (text: string) => void }} x `run` 跑一步，回 false＝已經結束
 */
export function makeClock(guard, x) {
  /** @type {{ by: RateSource, want: number, left: number, ease: number }[]} */ let asks = [];
  let rate = 1, /** @type {RateSource} */ by = 'seat', debt = 0, calm = 0, slow = 1, said = 0, seatMax = MAX;
  /** @param {{ by: RateSource, want: number, left: number, ease: number }} a */
  const want = a => { const [lo, hi] = guard.rate[a.by], w = Math.min(a.by === 'seat' ? Math.min(hi, seatMax) : hi, Math.max(lo, a.want)); return a.ease > 0 && a.left < a.ease ? 1 + (w - 1) * Math.max(0, a.left) / a.ease : w; };
  const settle = () => {
    const wants = asks.map(want), r = combine(wants, calm > 0), i = wants.findIndex(w => w === r), who = i >= 0 ? asks[i].by : r === 1 && calm > 0 && asks.length ? 'contact' : by;
    if (r === rate) return; rate = r; by = who; if (r === 0) debt = 0; x.changed(r, who);
  };
  return {
    rate: () => rate,
    /** 誰讓它停住 @returns {RateSource | null} */ pausedBy: () => rate === 0 ? by : null,
    /** 畫面在上一步與這一步之間的哪裡 */ alpha: () => rate === 0 ? 1 : Math.min(1, Math.max(0, debt / STEP)),
    /** 坐著的座位最高幾倍；沒有坐著的不受限，剛才「敵人有動作」也不算了 @param {number | null} m */ seat(m) { seatMax = m ?? MAX; if (m === null) calm = 0; settle(); },
    /** 敵人有動作：快轉收回 1 倍，一陣子內不准再快 */ contact() { calm = CALM; settle(); },
    /** @param {RateRequest} r @returns {() => void} */
    request(r) {
      if (r.by === 'contact' || !guard.rate[r.by] || !Number.isFinite(r.want)) return () => {};
      const a = { by: r.by, want: r.want, left: r.forSec ?? Infinity, ease: r.easeSec ?? 0 }; asks.push(a); settle();
      return () => { if (asks.includes(a)) { asks = asks.filter(b => b !== a); settle(); } };
    },
    /** 一格 @param {number} real 真實過了幾秒 */
    advance(real) {
      if (!(real > 0)) return;
      if (real > GAP) { debt = 0; x.note('隔太久，當作暫停過'); return; }
      calm = Math.max(0, calm - real);
      let ended = false; for (const a of asks) { a.left -= real; if (a.left <= 0) ended = true; } if (ended) asks = asks.filter(a => a.left > 0);
      settle(); if (rate === 0) return;
      debt += real * rate * slow;
      const t0 = x.now?.() ?? 0; let n = 0, full = false;
      while (debt >= STEP - 1e-9) { if (!x.run()) { debt = 0; break; } debt = Math.max(0, debt - STEP); n++; if (x.now && x.now() - t0 >= guard.frameSimMs) { full = debt >= STEP; break; } }
      // 算不完：快轉時先把倍率往下掉；1 倍時最多欠 5 步，其餘丟掉（畫面變慢，步數沒少）
      if (full) { if (rate * slow > 1) slow = Math.max(1 / rate, slow * 0.8); debt = Math.min(debt, OWE * STEP); if (x.step() - said >= 60 || !said) { said = x.step(); x.note(`算不完：這一格跑了 ${n} 步，實際 ${(rate * slow).toFixed(2)} 倍`); } } else slow = Math.min(1, slow * 1.02);
    },
  };
}
