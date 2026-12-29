// 好幾層補丁疊在一起，會有人去找已經被拿掉的隊。不認補丁怎麼寫，全部套完再看結果：
// 最後的命令、時間表、集合、條件裡點名的，不在就拿掉寫它的那一筆，那一格就回到前一個有效的；再看一次，直到都找得到。
import { expand, layersOf, pickOf, segsOf, stepId } from './expand.js';
import { makeReport } from './report.js';
import { makeChecker, scopeOf } from './shape.js';
import { T } from './tables/index.js';
import { calledNames } from './checks/segments.js';

const byId = (l, id) => l?.find((x) => x.id === id);
/** 這一次的段、整條鏈的任務、步驟的條件，點名了誰不在。put(checker) 真的去查，錯誤進它的 report */
function look(file, ch, c) {
  const segs = segsOf(file, ch);
  for (const S of segs) { c.object('段', S, `segments.${S.id}`); calledNames(S, `segments.${S.id}`, c.report); }
  checkChain(file, ch, c);
}
/** 整條鏈的任務與步驟的條件：點名的隊，至少一段要有 */
export function checkChain(file, ch, c) {
  const scopes = segsOf(file, ch).map((S) => scopeOf(S));
  const all = { terrain: null, sea: false, anchors: null, tides: null, names: new Set(scopes.flatMap((s) => [...s.names])), events: new Set(scopes.flatMap((s) => [...s.events])) };
  c.within(all, () => {
    if (ch.goal) c.object('目標四格', ch.goal, `chains.${ch.id}.goal`);
    ch.steps.forEach((s, i) => { if (s.when) c.check(T.cond, s.when, `chains.${ch.id}.steps.${i}.when`); });
  });
}
/** 段的代號，或步驟代號 → 那一段 */
export function segmentFinder(file) {
  const seg = (id) => file.segments?.find?.((s) => s?.id === id);
  return (id) => seg(id) ?? seg(file.chains?.flatMap?.((c) => c?.steps ?? []).find((s) => s && stepId(s) === id)?.seg);
}
/** 展開好的這一份，點名了誰不在：[{ path, spot, miss, say }] */
export function missing(file, ch) {
  const report = makeReport();
  look(file, ch, makeChecker(report, { segment: segmentFinder(file) }));
  return report.list.filter((x) => x.miss !== undefined);
}
/** 選項的一筆效果（命令、時間表的動作）在這一段少了誰。都在是 null；own＝少的就是要改命令的那一隊 */
export function gapOf(S, e) {
  const scope = scopeOf(S);
  if (e.group !== undefined && !scope.names.has(e.group)) return { name: e.group, own: true };
  if ('set' in e || 'add' in e || 'remove' in e || 'goto' in e) return null;
  const report = makeReport();
  const c = makeChecker(report);
  c.within(scope, () => (e.group !== undefined ? c.check(T.order, e.order, 'order') : c.action(e, 'do')));
  const x = report.list.find((y) => y.miss !== undefined);
  return x ? { name: x.miss, own: false } : null;
}

/**
 * 展開一種玩法，點名的隊保證都在。回傳 { file, bad, skipped }。
 *   bad　單獨套也套不上的：檔案自己寫錯，檢查會擋
 *   skipped　沒套的那幾筆：{ path: 哪一筆, say, spot?: 哪一格, back?: 沒有前一個可以退，改成把那一隊留著 }
 */
export function settle(source, pick) {
  const drop = new Set();
  const skipped = [];
  const optional = layersOf(source, pick).filter((l) => !l.own);
  const keys = optional.flatMap((l) => l.patch.map((x, i) => `${l.name}.${x.n ?? i}`)).reverse();
  const ch = byId(source.chains, pick.chain);
  const skip = (path, more) => { drop.add(path); skipped.push({ path, ...more }); };
  for (;;) {
    const D = expand(source, pick, drop);
    // 前面的層把它要改的東西拿掉或換掉了
    const stuck = D.bad.find((x) => keys.includes(x.path) && !alone(source, pick, x));
    if (stuck) { skip(stuck.path, { say: stuck.say }); continue; }
    const gone = D.bad.length ? null : missing(D.file, ch).map((x) => ({ x, by: D.writer(x.spot) }));
    const late = gone?.find((y) => keys.includes(y.by) && !drop.has(y.by));
    if (late) { skip(late.by, { say: `這一次沒有 ${late.x.miss}`, spot: late.x.spot }); continue; }
    // 原來的寫法就點了它的名，前一個有效的不存在：把拿掉它的那一筆收回來
    const back = gone?.length && keys.find((k) => !drop.has(k) && !missing(expand(source, pick, new Set([...drop, k])).file, ch).some((x) => x.miss === gone[0].x.miss));
    if (back) { skip(back, { say: `${gone[0].x.spot} 還要找 ${gone[0].x.miss}`, spot: gone[0].x.spot, back: true }); continue; }
    return { file: D.file, bad: D.bad, skipped: [...skipped, ...D.lost.map((x) => ({ path: x.path, say: `這一次沒有 ${x.name}` }))] };
  }
}
/** 這一層自己套，是不是就有同一個錯 */
function alone(source, pick, { path, say }) {
  const only = (l, id) => l.filter((x) => path.startsWith(id(x)));
  const one = pickOf(pick.chain, pick.arms, pick.rampage, {
    walked: pick.walked, difficulty: path.startsWith('byDifficulty.') ? pick.difficulty : 'normal', order: /\.orders\.[^.]+\.patch\.\d+$/.test(path) ? pick.order : null,
    variants: only(pick.variants, (v) => `variants.${v}.patch.`), challenges: only(pick.challenges, (c) => `challenges.${c}.patch.`), choices: only(pick.choices, ([q, o]) => `choices.${q}.options.${o}.effect.`),
  });
  return expand(source, one).bad.some((x) => x.path === path && x.say === say);
}
