// 每一方以為每個單位怎麼了：還在、在船上、沒了。只照這一方看到的記，不照真的；所以真的不一樣、看到的一樣，電腦做的就一樣。
// 開打那一刻的樣子算開打前的簡報，大家都知道（上一段就沉了的、誰在哪艘船上）。放在感測之前跑：剛剛還看著的光點，感測這一步就會收掉。
/** @typedef {import('./roster.js').Unit} Unit */
/**
 * `aboard` 簡報說在那艘船上、`landed` 看著它回到船上、`out` 認出它在外面、`gone` 沒了。`ship`＝哪一艘；`one`＝只知道那一隊少了一個，不知道是哪一個
 * @typedef {{ at: 'aboard' | 'landed' | 'out' | 'gone', ship: number, one: boolean }} Known
 */
const DOWN = new Set(['dying', 'gone']);

/** @param {{ R: import('./roster.js').Roster, I: import('./intel.js').IntelView, sides: readonly string[], ship: (id: number) => number }} x `ship`＝現在在哪一艘上，不在是 0 */
export function openKnown({ R, I, sides, ship }) {
  /** 沉了、離場了、打癱了、回到船上了 @param {Unit} u */
  const off = u => u.left !== null || u.cleared || DOWN.has(u.body.life);
  /** 這一方正看著它，而且說得出是它：2 就是它、1 只知道是那一隊的、0 說不出來 @param {string} side @param {Unit} u */
  function sees(side, u) { const c = I.about(side, u.id); return c && I.eyed(side, c) ? I.exact(c, side) || (I.only(c, u) && R.squads[u.group].members.length === 1) ? 2 : I.only(c, u) ? 1 : 0 : 0; }
  return {
    /** 開打那一刻 */
    start() { for (const u of R.units) { const on = ship(u.id); for (const s of sides) if (off(u)) u.known[s] = { at: 'gone', ship: 0, one: false }; else if (on) u.known[s] = { at: 'aboard', ship: on, one: false }; } },
    /** 每一步 */
    each() {
      for (const u of R.units) {
        const gone = off(u); for (const s of sides) {
          const k = u.known[s]; if (gone ? k?.at === 'gone' && !k.one : !k || k.at === 'out') continue;
          const n = sees(s, u), home = u.left === null && !DOWN.has(u.body.life) && !u.entered;
          if (n && gone) { if (!k || k.at !== 'gone' || n === 2) u.known[s] = { at: home ? 'landed' : 'gone', ship: home ? ship(u.id) : 0, one: n === 1 }; } else if (n) u.known[s] = { at: 'out', ship: 0, one: false };
          // 以為還在船上的，跟著那一艘：看到船沒了，就當它也沒了。後來又看到它在飛，再改回來
          else if (k && (k.at === 'aboard' || k.at === 'landed') && k.ship) { const b = R.by(k.ship).known[s]; if (b?.at === 'gone' && !b.one) u.known[s] = { at: 'gone', ship: 0, one: false }; }
        }
      }
    },
    /** 這一方以為它沒了嗎 @param {string} side @param {Unit} u */
    gone(side, u) { const k = u.known[side]; return k?.at === 'gone' || k?.at === 'landed'; },
    /** 只知道那一隊少了一個，說不出是不是它 @param {string} side @param {Unit} u */
    vague: (side, u) => u.known[side]?.one === true,
    /** 又下命令去打：回到船上的可能又出來了，重新去找 @param {string} side @param {readonly number[]} ids */
    asked(side, ids) { for (const i of ids) { const k = R.by(i).known[side]; if (k?.at === 'landed') { k.at = 'aboard'; k.one = false; } } },
  };
}
