// 主線：一站一站的順序、玩家走到哪、這一站怎麼打。核心不知道有主線，這裡只讀 timeline.json 與進度，不讀戰績、不碰畫面。
// 站的代號＝「戰役/場次」；終戰卡是 END。進度照代號對，不記第幾站，所以改版多一場、少一場、換順序都還在。
import { isObj } from './shape.js';

export const LINE_SCHEMA = 1;
export const END = 'end';
const ARMS = ['historic', 'breakthrough'];
const LEVELS = [0, 2, 3];
const armsOr = (v) => (ARMS.includes(v) ? v : 'breakthrough');
const levelOr = (v) => (LEVELS.includes(v) ? v : 0);

/**
 * 主線的每一站，照順序。kind：main 主線、side 支線（of＝掛在哪一場）、end 終戰卡、epilogue 終戰以後的。
 * no＝第幾場，只數 main；total＝共幾場
 */
export function lineOf(timeline) {
  let no = 0;
  const stations = (timeline.mainline ?? []).map((m) => {
    const kind = m.end ? 'end' : m.epilogue ? 'epilogue' : m.side ? 'side' : 'main';
    return { id: m.end ? END : m.scene, kind, card: m.card, of: m.side ?? null, role: m.role ?? null, arms: m.arms ?? null, no: kind === 'main' ? ++no : null };
  });
  return { stations, total: no };
}
/** 不算支線的下一站；沒有了是空字串。從支線問，就是它掛的那一場的下一站 */
function after(stations, id) {
  const s = stations.find((x) => x.id === id);
  const road = stations.filter((x) => x.kind !== 'side');
  return road[road.findIndex((x) => x.id === (s?.of ?? id)) + 1]?.id ?? '';
}
/** 怎樣算過：贏，或至少 1 顆星。result＝整條鏈的 `ChainResult` */
export const linePassed = (result) => result.outcome === 'win' || result.total >= 1;

/** 開始主線。picks＝玩家選的 { arms, rampage } */
export const startLine = (timeline, picks = {}) => ({ schema: LINE_SCHEMA, arms: armsOr(picks.arms), rampage: levelOr(picks.rampage), at: after(lineOf(timeline).stations, null), ended: false, done: {} });

/**
 * 離開一站，回傳新的進度，不改原本的。how：
 *   { passed: true, arms, rampage }　過了；記下是哪一種組合
 *   { passed: false }　照史實結果往下（支線＝跳過，終戰以後的＝結束主線）；看完終戰卡也用這個
 * 只有離開的是「現在這一站」才往下走；回頭補打舊的站，現在的位置不動。過了的不會變回照史實。
 */
export function markLine(progress, timeline, id, how) {
  const { stations } = lineOf(timeline);
  const s = stations.find((x) => x.id === id);
  if (!s) return progress;
  const next = { ...progress, done: { ...progress.done } };
  if (s.kind === 'end') next.ended = true;
  else if (how.passed) {
    const old = next.done[id] ?? {};
    next.done[id] = { ...old, won: [...new Set([...(old.won ?? []), `${how.arms}/${how.rampage}`])] };
  } else if (s.kind === 'main') next.done[id] = { ...next.done[id], history: true };
  if (progress.at === id) next.at = after(stations, id);
  return next;
}
/**
 * 存著的進度和這一版的主線對一次；沒有、看不懂、比這一版新的回 null（當作還沒開始，不要蓋掉存著的那一份）。
 * 這一版沒有的場，紀錄照留，哪天回來還在。站不見了，從最後一個有紀錄的往下接。
 */
export function fitLine(saved, timeline) {
  if (!isObj(saved) || saved.schema !== LINE_SCHEMA || !isObj(saved.done)) return null;
  const { stations } = lineOf(timeline);
  const done = {};
  for (const [id, d] of Object.entries(saved.done)) {
    if (!id.includes('/') || !isObj(d)) continue;
    const won = Array.isArray(d.won) ? d.won.filter((x) => typeof x === 'string') : [];
    if (won.length || d.history === true) done[id] = { ...(won.length && { won }), ...(d.history === true && { history: true }) };
  }
  const road = stations.filter((x) => x.kind !== 'side');
  const ended = saved.ended === true;
  let { at } = saved;
  if (!(at === '' && ended) && !road.some((x) => x.id === at)) {
    const last = road.findLastIndex((x) => (x.kind === 'end' ? ended : Object.hasOwn(done, x.id)));
    at = road[last + 1]?.id ?? '';
  }
  return { schema: LINE_SCHEMA, arms: armsOr(saved.arms), rampage: levelOr(saved.rampage), at, ended, done };
}
/**
 * 這一站怎麼打。scene＝{ arms: 這一場有哪幾種兵器, ready: 其中做好的 }。
 * why：'' 照選的；'no-such-arms' 這一場沒有那一種；'not-ready' 那一種還沒做好；'card-only' 都還沒做好，只看過場卡（arms 是 null）
 */
export function linePlay(station, progress, scene) {
  const want = station.arms ?? progress.arms;
  const can = scene.arms.filter((a) => scene.ready.includes(a));
  const arms = can.includes(want) ? want : can[0] ?? null;
  return { role: station.role, arms, rampage: progress.rampage, why: arms === want ? '' : !arms ? 'card-only' : scene.arms.includes(want) ? 'not-ready' : 'no-such-arms' };
}
/** 地圖與徽章：每一站 won 自己過的、history 照史實的、none 還沒，終戰卡看過是 seen；ended＝走完，byHand＝主線每一場都自己過 */
export function lineStatus(progress, timeline) {
  const { stations, total } = lineOf(timeline);
  const mark = (s) => (s.kind === 'end' ? (progress.ended ? 'seen' : 'none') : progress.done[s.id]?.won?.length ? 'won' : progress.done[s.id]?.history ? 'history' : 'none');
  const marks = Object.fromEntries(stations.map((s) => [s.id, mark(s)]));
  const won = stations.filter((s) => s.kind === 'main' && marks[s.id] === 'won').length;
  return { marks, won, total, ended: progress.ended, byHand: total > 0 && won === total };
}
