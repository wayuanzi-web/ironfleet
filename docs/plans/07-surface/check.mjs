// 艦砲提案（06-surface.md 第 4.1、5.2 節）改進設計書的兩條規則，寫成可以跑的：夜間亮度（07-engine.md 第 11 題）、爭到的時間（08-content-format.md 第 5 題 `time-bought`）。
// 設計書的參考，不是引擎：1-3a（感測）、8-2（艦砲）照它寫，把下面的例子改成正式測試，然後刪掉這個資料夾。跑：node docs/plans/07-surface/check.mjs
import { readFileSync } from 'node:fs';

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
is('樣本問了三處', found.length, 3); is('三處都寫一次最多 60 秒、只看重艦', found.filter(x => x.capSec === CAP_SEC && x.group === 'heavies').length, 3);
console.log(bad ? `${bad} 項不對` : `全部對：${n} 項`); process.exitCode = bad ? 1 : 0;
