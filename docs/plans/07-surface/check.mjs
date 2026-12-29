// 艦砲提案（06-surface.md 第 4.1、5.2 節）改進設計書的兩條規則，寫成可以跑的：夜間亮度（07-engine.md 第 11 題）、爭到的時間（08-content-format.md 第 5 題 `time-bought`）。
// 設計書的參考，不是引擎：1-3a（感測）、8-2（艦砲）照它寫，把下面的例子改成正式測試，然後刪掉這個資料夾。跑：node docs/plans/07-surface/check.mjs
import { readFileSync } from 'node:fs';
import { begin, closes, guarded, reached, settleOne, tick } from '../../../engine/core/end.js';

/** 夜間的倍率（目標那一邊）。取符合的最大一個，不相加、不相乘 */
export const NIGHT = { dark: 1, moon: 1.75, 'full-moon': 2, 'gun-small': 1.75, 'gun-big': 2.25, silhouette: 2.5, lit: 3 };
export const FLASH_SEC = 3, BIG_GUN_IN = 14;
/** 夜間亮度 @param {{ moon?: 'moon' | 'full-moon', gunIn?: number, gunAgo?: number, silhouette?: boolean, lit?: boolean, rain?: boolean }} t `gunIn` 口徑（吋）、`gunAgo` 幾秒前開砲、`lit` 被燈照／照明彈正下方／自己開燈／著火、`rain` 雨或煙 */
export function night(t) {
  const m = [NIGHT.dark]; if (t.moon) m.push(NIGHT[t.moon]); if (t.silhouette) m.push(NIGHT.silhouette); if (t.lit) m.push(NIGHT.lit);
  if (t.gunIn && (t.gunAgo ?? 0) < FLASH_SEC) m.push(t.gunIn >= BIG_GUN_IN ? NIGHT['gun-big'] : NIGHT['gun-small']);
  return 0.08 * Math.max(...m) * (t.rain ? 0.5 : 1);
}

/** 四種被逼退；`by: 'air'` 是飛機逼它轉的，不算 @typedef {{ ship: string, why: 'turn' | 'slow' | 'guns' | 'shift', from: number, to: number, by?: string }} Push */
export const CAP_SEC = 60, SHIFT_SEC = 20, REST_SEC = 30;
/** 爭到幾艘·秒。同一艘那一秒最多加 1；同一艘、同一個原因一次最多 `cap` 秒，消失滿 30 秒才算下一次 @param {Push[]} list @param {number} [cap] @returns {number} */
export function bought(list, cap = CAP_SEC) {
  let sum = 0; const end = Math.max(0, ...list.map(p => p.to));
  for (const ship of new Set(list.map(p => p.ship))) {
    const used = /** @type {Record<string, { n: number, last: number }>} */ ({});
    for (let s = 0; s < end; s++) {
      let ok = false;
      for (const why of ['turn', 'slow', 'guns', 'shift']) {
        if (!list.some(p => p.ship === ship && p.why === why && p.by !== 'air' && s >= p.from && s < p.to)) continue;
        const u = used[why]; const now = !u || s - u.last > REST_SEC ? { n: 0, last: s } : u;
        now.n++; now.last = s; used[why] = now; if (now.n <= Math.min(cap, why === 'shift' ? SHIFT_SEC : cap)) ok = true;
      }
      if (ok) sum++;
    }
  }
  return sum;
}

let bad = 0, n = 0;
const is = (/** @type {string} */ name, /** @type {number} */ got, /** @type {number} */ want) => { n++; const ok = Math.abs(got - want) < 1e-9; if (!ok) bad++; console.log(`${ok ? '對' : '錯'} ${name}${ok ? '' : `：要 ${want}，得到 ${got}`}`); };
// —— 夜間亮度。戰艦暗夜 4 公里看得到，所以公里數＝亮度 ÷ 0.08 × 4
const km = (/** @type {any} */ t) => Math.round(night(t) / 0.08 * 4 * 100) / 100;
is('暗夜', night({}), 0.08); is('暗夜看戰艦幾公里', km({}), 4); is('有月、薄雲', km({ moon: 'moon' }), 7); is('滿月、晴', km({ moon: 'full-moon' }), 8);
is('5 吋剛開砲', km({ gunIn: 5 }), 7); is('16 吋剛開砲', km({ gunIn: 16 }), 9); is('14 吋算大的', km({ gunIn: 14 }), 9); is('8 吋算小的', km({ gunIn: 8 }), 7);
is('開砲滿 3 秒就暗了，大小砲一樣久', km({ gunIn: 16, gunAgo: 3 }), 4); is('剪影', km({ silhouette: true }), 10); is('著火或被燈照', km({ lit: true }), 12);
is('滿月＋開砲＋剪影＋著火：只取最大的', night({ moon: 'full-moon', gunIn: 16, silhouette: true, lit: true }), 0.24); is('滿月時 5 吋開砲，不會更亮', km({ moon: 'full-moon', gunIn: 5 }), 8);
is('雨或煙最後乘一半', night({ lit: true, rain: true }), 0.12);
// 每秒累積（R ÷ d − 1）× 2，滿 1 就發現；亮 3 秒
const seen = (/** @type {number} */ d) => +((km({ gunIn: 16 }) / d - 1) * 2 * FLASH_SEC >= 1);
is('16 吋打一輪，7.7 公里就露餡', seen(7.7), 1); is('16 吋打一輪，7.8 公里不會', seen(7.8), 0);
// —— 爭到的時間
is('一艘轉開 40 秒', bought([{ ship: 'a', why: 'turn', from: 0, to: 40 }]), 40);
is('兩艘同時轉開 40 秒', bought([{ ship: 'a', why: 'turn', from: 0, to: 40 }, { ship: 'b', why: 'turn', from: 0, to: 40 }]), 80);
is('一艘為了躲魚雷轉開二十分鐘，只算 60', bought([{ ship: 'a', why: 'turn', from: 0, to: 1200 }]), 60);
is('同一艘、不同原因，各有各的 60 秒', bought([{ ship: 'a', why: 'turn', from: 0, to: 90 }, { ship: 'a', why: 'guns', from: 90, to: 180 }]), 120);
is('同一秒兩種原因只加 1', bought([{ ship: 'a', why: 'turn', from: 0, to: 30 }, { ship: 'a', why: 'slow', from: 0, to: 30 }]), 30);
is('停 10 秒又轉開：還是同一次', bought([{ ship: 'a', why: 'turn', from: 0, to: 50 }, { ship: 'a', why: 'turn', from: 60, to: 110 }]), 60);
is('隔 40 秒再轉開：算第二次', bought([{ ship: 'a', why: 'turn', from: 0, to: 50 }, { ship: 'a', why: 'turn', from: 90, to: 140 }]), 100);
is('改打護衛艦一次最多 20 秒', bought([{ ship: 'a', why: 'shift', from: 0, to: 50 }]), 20);
is('飛機逼轉的不算', bought([{ ship: 'a', why: 'turn', from: 0, to: 40, by: 'air' }]), 0);
is('飛機逼轉的同時射控也壞了：只算射控', bought([{ ship: 'a', why: 'turn', from: 0, to: 40, by: 'air' }, { ship: 'a', why: 'guns', from: 10, to: 30 }]), 20);
is('一輪魚雷逼開六艘，各 60：滿不了 600', bought('abcdef'.split('').map(ship => /** @type {Push} */ ({ ship, why: 'turn', from: 0, to: 1200 }))), 360);
// —— 樣本：薩馬島三處問的是同一件事
const S = JSON.parse(readFileSync(new URL('../08-samples/samar-1944.json', import.meta.url), 'utf8')), found = /** @type {any[]} */ ([]);
(function walk(/** @type {any} */ v) { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'time-bought') found.push(x); walk(x); } })(S);
is('樣本問了四處：收場、贏、沉沒、任務條', found.length, 4); is('四處都寫一次最多 60 秒、只看重艦', found.filter(x => x.capSec === CAP_SEC && x.group === 'heavies').length, 4);
// —— 收場（06-surface.md 第 5.2、5.3、6、7.2、7.6 節）逐題對：每一場都只有一段，直接叫 `engine/core/end.js` 的 tick，一秒一次
const KINDS = JSON.parse(readFileSync(new URL('../08-conditions.json', import.meta.url), 'utf8'));
/** 打一場。`at`＝哪一件事第幾秒做到幾個（`{ 條件的名字: [[秒, 數量], …] }`，照先後）；條件寫 `id` 就讀那一格，沒寫讀條件的種類
 * @param {{ win: any, lose?: any, stars: any[], endWhen: any, ask?: boolean }} G @param {Record<string, [number, number][]>} at @param {{ leave?: number, lost?: number, how?: 'end' | 'ai-takeover', needs?: any, press?: boolean, shots?: [number, number][] }} [x] `shots`＝哪幾段時間有自己的彈還沒落地 */
function play(G, at, x = {}) {
  const goal = /** @type {any} */ ({ ...G, hold: guarded(G.win, KINDS) }); let st = begin(goal), sec = 0;
  const num = (/** @type {string} */ k) => (at[k] ?? []).findLast(e => e[0] <= sec)?.[1] ?? 0;
  /** @param {any} c @returns {boolean} */
  const seen = c => { const k = Object.keys(c)[0], a = c[k]; if (k === 't') return sec >= a; const n = num(a.id ?? k); return ('atLeast' in a ? n >= a.atLeast : true) && ('atMost' in a ? n <= a.atMost : true); };
  for (; sec <= 1800 && !st.ended; sec++) {
    const ends = closes(G.endWhen, st, sec, seen);
    st = tick(st, goal, { sec, seen, own: ends ? (G.ask ? 'ask' : 'end') : null, key: x.leave === sec || (x.press && st.ask !== null) ? 'leave' : null, inflight: !!x.shots?.some(s => sec >= s[0] && sec < s[1]),
      lost: x.lost !== undefined && sec >= x.lost ? x.how ?? 'ai-takeover' : null, needs: x.needs ? seen(x.needs) : true });
  }
  const r = settleOne(goal, /** @type {any} */ (st.ended), seen, { ...st, due: reached(st), since: () => null });
  return `${r.outcome} ${r.stars?.map(s => +s.ok).join('')} ${sec - 1}`;
}
const same = (/** @type {string} */ name, /** @type {string} */ got, /** @type {string} */ want) => { n++; const ok = got === want; if (!ok) bad++; console.log(`${ok ? '對' : '錯'} ${name}：${got}${ok ? '' : `，要 ${want}`}`); };
const some = (/** @type {string} */ id, /** @type {number} */ atLeast, kind = 'hit') => ({ [kind]: { id, atLeast } });

// 薩馬島：航母 ≥4、時間條 ≥360 艘·秒（600 的六成）、自己逼退 ≥1；時間到（5:30）問「看結算」。`cve`＝還剩幾艘
const TB = { 'time-bought': { atLeast: 360 } }, SAMAR = { win: { all: [some('cve', 4, 'protect'), some('push', 1, 'forced-turn'), TB] }, lose: { 'protect-failed': { id: 'gone', atLeast: 3 } }, stars: [{ win: true }, some('cve', 5, 'protect'), some('torp', 1)], endWhen: { t: 330 }, ask: true };
const sea = { cve: /** @type {[number, number][]} */ ([[0, 6]]), push: /** @type {[number, number][]} */ ([[200, 1]]), 'time-bought': /** @type {[number, number][]} */ ([[250, 360]]), torp: /** @type {[number, number][]} */ ([[260, 1]]) };
same('薩馬島：三樣都做到，時間到按「看結算」', play(SAMAR, sea, { press: true }), 'win 111 331');
same('薩馬島：沒按「看結算」，90 秒後自己收，結果一樣', play(SAMAR, sea), 'win 111 420');
same('薩馬島：時間到只有 359（不到六成），算輸', play(SAMAR, { ...sea, 'time-bought': [[250, 359]] }, { press: true }), 'lose 000 331');
same('薩馬島：什麼都不做、隊友拖到 360，自己沒逼退過，算輸', play(SAMAR, { ...sea, push: [] }, { press: true }), 'lose 000 331');
same('薩馬島：先做滿、航母後來只剩 3 艘，當場輸', play(SAMAR, { ...sea, cve: [[0, 6], [300, 3]], gone: [[300, 3]] }), 'lose 000 300');
same('薩馬島：剩 4 艘，贏但沒有第二顆星', play(SAMAR, { ...sea, cve: [[0, 6], [300, 4]], gone: [[300, 2]] }, { press: true }), 'win 101 331');
same('薩馬島：第 1 秒離場，輸', play(SAMAR, sea, { leave: 1 }), 'lose 000 1');
same('薩馬島：三樣都做到了才離場，沒守到收場，還是輸', play(SAMAR, sea, { leave: 300 }), 'lose 000 300');
same('薩馬島：自己沉的時候不到六成，隊友接手做滿，贏，最多一顆星', play(SAMAR, sea, { lost: 220, needs: TB, press: true }), 'win 100 331');
same('薩馬島：自己沉的時候已滿六成，三顆星照判', play(SAMAR, sea, { lost: 270, needs: TB, press: true }), 'win 111 331');
// 第一夜：兩艘戰艦都停下或轉開、機場沒被砲轟（要守）、自己中過或逼退過；兩艘都停下就收
const NIGHT1 = { win: { all: [{ 'deny-arrival': { id: 'in', atMost: 0 } }, { any: [some('hitBB', 1), some('push', 1, 'forced-turn')] }] }, lose: { reach: { id: 'in', atLeast: 1 } }, stars: [{ win: true }, { survive: { id: 'dead', atMost: 0 } }, some('near', 15)], endWhen: { any: [some('stopped', 2, 'disabled'), { t: 900 }] } };
same('第一夜：第二艘戰艦停下的那一秒就收，不用等 5 分鐘', play(NIGHT1, { hitBB: [[90, 3]], near: [[100, 15]], stopped: [[120, 1], [215, 2]] }), 'win 111 215');
same('第一夜：一艘走到陣位，當場輸', play(NIGHT1, { hitBB: [[90, 3]], stopped: [[120, 1]], in: [[300, 1]] }), 'lose 000 300');
same('第一夜：兩艘都是隊友擋下的，輸', play(NIGHT1, { stopped: [[215, 2]] }), 'lose 000 215');
same('第一夜：自己沉了、電腦接手擋下，贏，沒有「活著脫離」', play(NIGHT1, { hitBB: [[90, 3]], near: [[100, 15]], dead: [[150, 1]], stopped: [[215, 2]] }, { lost: 150 }), 'win 101 215');
same('第一夜：中了一發就走，沒守到，輸', play(NIGHT1, { hitBB: [[90, 3]], stopped: [[215, 2]] }, { leave: 95 }), 'lose 000 95');
// 第二夜：霧島停下、沒到陣位、自己中過；玩家沉了就結束，不接手
const NIGHT2 = { win: { all: [some('stopped', 1, 'disabled'), { 'deny-arrival': { id: 'in', atMost: 0 } }, some('hitBB', 1)] }, lose: { reach: { id: 'in', atLeast: 1 } }, stars: [{ win: true }, some('sister', 40, 'hull'), { undetected: { id: 'seen', atMost: 0 } }], endWhen: { any: [{ all: [some('stopped', 1, 'disabled'), some('hitBB', 1)] }, { t: 900 }] } };
same('第二夜：霧島停下就收，三顆星', play(NIGHT2, { sister: [[0, 60]], hitBB: [[60, 2]], stopped: [[190, 1]] }), 'win 111 190');
same('第二夜：等到開燈才打，姊妹艦掉到四成以下，沒有第二顆星', play(NIGHT2, { sister: [[0, 60], [80, 35]], hitBB: [[100, 2]], stopped: [[230, 1]] }), 'win 101 230');
same('第二夜：霧島停下以前自己沉了，輸', play(NIGHT2, { sister: [[0, 60]], hitBB: [[60, 2]], stopped: [[190, 1]] }, { lost: 150, how: 'end' }), 'lose 000 150');
// 蘇里高驅逐艦長：中一枚就贏；「撤出」放在第二、第三顆星，所以中了以後才沉的是贏、一顆星
const DD = { win: some('hitBB', 1), lose: { reach: { id: 'in', atLeast: 1 } }, stars: [{ win: true }, { all: [some('hp', 50, 'hull'), some('out', 1, 'escape')] }, { all: [{ undetected: { id: 'seen', atMost: 0 } }, some('out', 1, 'escape')] }], endWhen: { any: [some('out', 1, 'escape'), { t: 600 }] } };
same('蘇里高艦長：放完按離開，等魚雷到，再等船開出去', play(DD, { hp: [[0, 90]], hitBB: [[290, 1]], out: [[340, 1]] }, { leave: 100, shots: [[87, 291]] }), 'win 111 340');
same('蘇里高艦長：魚雷還在水裡自己就沉了，後來中，贏、一顆星', play(DD, { hp: [[0, 90], [200, 0]], hitBB: [[290, 1]] }, { lost: 200, needs: some('hitBB', 1), shots: [[87, 291]] }), 'win 100 290');
same('蘇里高艦長：中了以後沒撤出就沉，贏、一顆星', play(DD, { hp: [[0, 90], [310, 0]], hitBB: [[290, 1]] }, { lost: 310, needs: some('hitBB', 1), shots: [[87, 291]] }), 'win 100 310');
// 蘇里高主砲手：山城停下就贏；誤擊一次扣第三顆星，兩次當場輸
const BB = { win: { all: [some('stopped', 1, 'disabled'), some('hitBB', 1)] }, lose: { any: [{ not: { 'no-friendly-fire': { id: 'oops', atMost: 1 } } }, { reach: { id: 'in', atLeast: 1 } }] }, stars: [{ win: true }, some('early', 1, 'straddle'), { 'no-friendly-fire': { id: 'oops', atMost: 0 } }], endWhen: { t: 292 } };
const big = { hitBB: /** @type {[number, number][]} */ ([[57, 1]]), early: /** @type {[number, number][]} */ ([[57, 1]]), stopped: /** @type {[number, number][]} */ ([[180, 1]]) };
same('蘇里高主砲手：山城停下，三顆星都定了，當場收', play(BB, big, { shots: [[165, 206]] }), 'win 111 180');
same('蘇里高主砲手：第二顆星還差空中那一輪，等它落地', play(BB, { ...big, early: [[205, 1]] }, { shots: [[165, 206]] }), 'win 111 205');
same('蘇里高主砲手：誤擊過一次，贏但沒有第三顆星', play(BB, { ...big, oops: [[100, 1]] }), 'win 110 180');
same('蘇里高主砲手：誤擊兩次，當場輸', play(BB, { ...big, oops: [[100, 1], [140, 2]] }), 'lose 000 140');
// 沖繩防空：撐到最後一架有結果（22 架都 `cleared`，撞上的也算），自己至少 1 架；不看時鐘
const OKI = { win: { all: [{ survive: { id: 'dead', atMost: 0 } }, some('mine', 1, 'shoot-down')] }, lose: { any: [some('dead', 1, 'sink'), some('mute', 1, 'destroy')] }, stars: [{ win: true }, { 'damage-taken': { id: 'crash', atMost: 2 } }, some('mine', 8, 'shoot-down')], endWhen: some('raid', 22, 'cleared') };
const sky = { mine: /** @type {[number, number][]} */ ([[60, 1], [240, 8]]), crash: /** @type {[number, number][]} */ ([[90, 1], [308, 2]]), raid: /** @type {[number, number][]} */ ([[300, 21], [308, 22]]) };
same('沖繩：5:00 不收，最後一架 5:08 有結果才收', play(OKI, sky), 'win 111 308');
same('沖繩：最後一架撞上，是第三次，沒有第二顆星', play(OKI, { ...sky, crash: [[90, 1], [120, 2], [308, 3]] }), 'win 101 308');
same('沖繩：撐到最後但一架都不是自己打的，輸', play(OKI, { ...sky, mine: [] }), 'lose 000 308');
same('沖繩：船沉，當場輸', play(OKI, { ...sky, dead: [[200, 1]] }, { lost: 200, how: 'end' }), 'lose 000 200');
same('沖繩：打下 8 架就走，沒撐到最後，輸', play(OKI, sky, { leave: 250 }), 'lose 000 250');
console.log(bad ? `${bad} 項不對` : `全部對：${n} 項`); process.exitCode = bad ? 1 : 0;
