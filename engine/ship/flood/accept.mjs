// 沉沒驗收：改到一艘船的沉沒資料時，照固定的幾種打法各打一局，新舊結果並排看有沒有跑掉。模型管線的 `npm run models -- sinkcheck` 會叫 run()。
// 這裡的沉法只分到「往哪邊翻、頭沉或尾沉、斷、哪座彈藥庫」，夠比新舊；給玩家看的沉法名稱由另一張表（1-7b）判。
import { makeFlood } from './index.js';

const HZ = 20, FIGHT = 420, DEEP = 5000;
/** 打法：每一發［左右, 船長的幾成（負＝船頭）］，每隔幾秒 @type {[string, number, [number, number][]][]} */
const WAYS = [
  ['two', 4, [[-1, -.15], [-1, .2]]], ['left', 6, [[-1, -.2], [-1, .02], [-1, .25], [-1, .02]]], ['right', 6, [[1, -.2], [1, .02], [1, .25], [1, .02]]],
  ['bow', 4, [[-1, -.7], [1, -.7], [-1, -.55], [1, -.55], [-1, -.7], [1, -.7]]], ['stern', 4, [[-1, .7], [1, .7], [-1, .55], [1, .55], [-1, .7], [1, .7]]],
  ['even', 2, [[-1, -.7], [1, -.7], [-1, .6], [1, .6], [-1, .02], [1, .02], [-1, -.55], [1, -.55], [-1, .5], [1, .5]]],
];
const flood = makeFlood({ hz: HZ }), memo = new Map();

/** 打一局：進入沉沒中算沉，再往後看 240 秒是哪一種 @param {any} sink @param {any} tuned @param {number} gap @param {((s: any) => void)[]} shots */
function game(sink, tuned, gap, shots) {
  const s = flood.create(sink, tuned); let i = 0;
  for (let n = 0; n < FIGHT * HZ && s.dyingAt < 0; n++) { if (i < shots.length && n >= i * gap * HZ) shots[i++](s); flood.step(s, DEEP); }
  if (s.dyingAt < 0) return { class: 'afloat', sec: FIGHT };
  const early = s.news.find(n => n.kind === 'cookoff'), a = flood.ahead(s, DEEP); while (!flood.advance(a, 400)); const f = a.facts;
  return { class: early ? `cookoff-${early.magazine}` : s.S.B.length > 1 || f.breakIn >= 0 ? 'break' : Math.abs(f.trimDeg) > Math.abs(f.heelDeg) ? (f.trimDeg < 0 ? 'bow' : 'stern') : f.side ? `capsize-${f.side}` : Math.abs(f.heelDeg) < 5 ? 'even' : f.heelDeg < 0 ? 'heel-port' : 'heel-starboard', sec: Math.round(s.dyingAt * 10) / 10 };
}
/** 一種沉沒參數的全部打法 @param {any} sink @param {any} tuned */
function all(sink, tuned) {
  const key = JSON.stringify([sink, tuned]), had = memo.get(key); if (had) return had; const side = sink.beamWlM / 2, half = sink.lengthM / 2;
  const torpedo = (/** @type {[number, number]} */ [s, z]) => (/** @type {any} */ f) => flood.hole(f, { local: [s * side, sink.knobs?.torpY ?? -4.5, z * half] });
  const bomb = (/** @type {any} */ m) => (/** @type {any} */ f) => { const local = [0, 1e3, (m.z0 + m.z1) / 2]; flood.hole(f, { local, kind: 'deck' }); flood.fire(f, { local }); flood.strike(f, { by: 'bomb', magazine: m.id }); };
  const out = [...WAYS.map(([way, gap, l]) => ({ way, ...game(sink, tuned, gap, l.map(torpedo)) })), ...sink.magazines.map((/** @type {any} */ m) => ({ way: `bombs-${m.id}`, ...game(sink, tuned, 2, [bomb(m), bomb(m), bomb(m)]) }))];
  memo.set(key, out); return out;
}
/** 這一場、這種打法，這艘船在每個分隊各用哪一組十二格，一隊一組、照隊名排；沒有特別寫的就是沉沒檔自己的。兩隊一樣也不併：併了，其中一隊換成別隊那一組就看不出來 @param {any} data 戰役檔 @param {string} id @param {string} arms @param {number} rampage */
function tunings(data, id, arms, rampage) {
  const T = data?.sinkTuning ?? {}, names = new Set(), out = []; const walk = (/** @type {any} */ x) => { if (!x || typeof x !== 'object') return; if (!Array.isArray(x) && x.id && x.unit && (x.unit === id || id.endsWith('.' + x.unit))) names.add(x.id); Object.values(x).forEach(walk); }; walk(data);
  for (const n of [...names].sort()) { const a = T[arms]?.[n], b = arms === 'breakthrough' && rampage ? T.rampage?.[n] : undefined, t = { ...a, ...b, ...((a?.magazine || b?.magazine) && { magazine: { ...a?.magazine, ...b?.magazine } }) }; out.push(t); }
  return out.length ? out : [{}];
}

/** 該有的魚雷打法。和 WAYS 分開寫：打法少了一種，拿這一份一對就知道 */
const MUST = ['two', 'left', 'right', 'bow', 'stern', 'even'];
/** 這一格該有哪幾種打法（有幾組沉沒參數就重複幾次）。檢查拿它數 `run` 交出來的 `ways`，少一種就停 @param {{ sink: any, arms: string, rampage: number, data?: any }} q @returns {string[]} */
export const waysOf = ({ sink, arms, rampage, data }) => tunings(data, sink.id, arms, rampage).flatMap(() => [...MUST, ...sink.magazines.map((/** @type {any} */ m) => `bombs-${m.id}`)]);

/**
 * 一格的結果。`class`＝每一種打法的沉法接起來，`sec`＝各局進入沉沒中的秒數加起來；一種打法變了就看得出來。
 * `data`＝那一場的戰役檔；沒給就只能用沉沒檔自己的參數，`tuned` 會寫 false
 * @param {{ hull?: any, sink: any, campaign?: string, scene?: string, arms: string, rampage: number, data?: any }} q
 * @returns {{ class: string, sec: number, tuned: boolean, ways: { way: string, class: string, sec: number }[] }}
 */
export function run({ sink, arms, rampage, data }) {
  if (!sink) throw Error('沉沒驗收：沒有沉沒資料'); const ways = tunings(data, sink.id, arms, rampage).flatMap(t => all(sink, t));
  return { class: ways.map(w => w.class).join('/'), sec: Math.round(ways.reduce((n, w) => n + w.sec, 0) * 10) / 10, tuned: !!data, ways };
}
