// 照腳本打一段、走一條鏈（0-5e）：給 check.mjs、walk.mjs 用的替身戰場。單位的狀態是寫死的，**什麼時候結束、誰贏都由真的 `tick`、`endSegment`、`settleChain` 判**。
import { tick, begin, closes, leaves } from '../../../engine/core/end.js';
import { STEP_SEC } from '../../../test/core/goal-of.mjs';
import { taskOf, watchList, chainState, cells, tallyOf, enough, seenNow, endSegment, nextStep, outlook, settleChain, carryIn, resolved, unitOf, lostAs } from './chain.mjs';

export const byId = (l, id) => l?.find(x => x.id === id), nameOf = c => Object.keys(c)[0], argsOf = c => { const a = c[nameOf(c)]; return a && typeof a === 'object' ? a : {}; };
const ofArms = (x, run) => x && (x.historic || x.breakthrough) ? x[run.arms] : x;
/** 本來就滿的：沒人動它就是全部都在 */
const FULL = ['protect', 'hull', 'fuel', 'usable', 'survive', 'undetected', 'escort', 'cease-fire', 'deny-arrival'];
/** 把腳本寫的換成一格計數。數字＝做到幾個（`escape`、`pinned` 是幾秒，和條件要的比）；`[做到, 總共]`；函式先拿時間算 */
function count(c, group, spec, t, S, down, before) {
  const name = nameOf(c), a = argsOf(c), G = group && byId(S.groups, group); if (group && group !== 'player' && !G && !S.roles[group]) return undefined;
  const size = G ? typeof G.count === 'object' ? 2 : G.count ?? 1 : 1; if (name === 'player-lost') return { have: +down, of: 1 }; if (name === 'survive') return { have: +!down, of: 1 };
  if (typeof spec === 'function') { const x = spec(c, group, t, size); if (name === 'protect' && before) x.have = Math.min(x.have, before.have); if (name === 'protect-failed' && before) x.have = Math.max(x.have, before.have); return x; }
  const as = name === 'protect-failed' ? 'protect' : name; let v = spec[`${as}:${group}`] ?? spec[as]; if (typeof v === 'function') v = v(t, a); if (v === undefined) return name === 'protect' && before ? before : name === 'protect-failed' ? before ?? { have: 0, of: size } : { have: FULL.includes(name) ? size : 0, of: size };   // 前面的段沉了的不會回來
  if (name === 'protect-failed') { const [h, of] = Array.isArray(v) ? v : [v, size]; return { have: of - h, of }; }   // 記的是沒保住幾個
  if (Array.isArray(v)) return { have: v[0], of: v[1] }; if (typeof a.sec === 'number') return { have: +(v >= a.sec), of: 1 }; return { have: +v, of: Math.max(size, 1) };
}
/**
 * 打最後一步那一段。`act`：
 *   `live`＝條件 → 做到多少，或一支函式全包；`own`＝`end`、`ask` 直接指定（不寫就算 `endWhen`）；`lost`＝第幾秒被擊落；`needs`；`leave` `now` `retry`＝第幾秒按；`timeUp`＝第幾秒場長上限到
 *   `shots`＝自己的武器在飛的時段 `[從, 到]`；`foe`＝敵人的；`hit`＝最後一次命中第幾秒；`doom`＝`{隊: [受致命傷, 沉]}`；`ev`＝事件 → 第幾秒；`fuel`、`dt`
 */
export function fight(run, P, act = {}, afterWin = 15) {
  const cur = run.path.at(-1), B = resolved(run, P), S = byId(B.segments, cur.seg), R = S.roles[unitOf(S, cur.role)], goal = taskOf(run, P), watch = [...watchList(run, P), ...[goal.win, goal.lose, ...goal.stars, ...(goal.partial ?? []).map(p => p.when)].flatMap(c => leaves(c)).filter(c => !('win' in c))];
  const loss = run.rampage ? { do: 'next-unit', when: 'now', lives: null } : ofArms(R.onPlayerLost, run), before = loss?.when === 'next-seg' ? chainState(run, P).livesLeft ?? loss.lives : null, left = before === null ? null : before - (act.lost !== undefined ? 1 : 0);
  const how = act.how ?? lostAs(loss, left, run, P), spec = act.live ?? {}, flying = (l, t) => !!l && t >= l[0] && t < l[1], doom = Object.entries(act.doom ?? {});
  /** `end`＝中間段收場那一刻：受了致命傷的就算沉了 */
  const rows = [...new Map([...watch, ...leaves(S.endWhen).filter(x => !('t' in x || 'win' in x || 'inflight' in x))].flatMap(c => cells(c, run, P)).map(x => [x.key, { ...x, k: nameOf(x.leaf), old: run.path.findLast(s => s.kind === 'seg' && s.result?.tally[x.key])?.result.tally[x.key] }])).values()];
  const table = (t, end) => { const out = {}; for (const x of rows) {
    const { k, old } = x, v = count(x.leaf, x.group, spec, t, S, act.lost !== undefined && t >= act.lost, old && { ...old }); if (!v) continue; 
    for (const [g, [hurt, sunk]] of doom) if (x.group === g && ['sink', 'destroy', 'cleared', 'doomed', 'tonnage', 'protect', 'protect-failed'].includes(k)) { const n = act.tons ?? 1, on = t >= (k === 'doomed' || k.startsWith('protect') || end || argsOf(x.leaf).countDoomed ? hurt : sunk); if (on) v.have += k === 'protect' ? -1 : k === 'tonnage' ? n : 1; }
    out[x.key] = v; } return out; };
  /** `endWhen`：只看這一段；時間與在飛的由戰場給 */
  const closing = (t, st, tab) => closes(S.endWhen, st, t, c => 't' in c ? (typeof c.t === 'number' ? t >= c.t : t - (act.ev?.[c.t.after] ?? Infinity) >= c.t.sec) : c.inflight ? c.inflight.by === 'player' ? !flying(act.shots, t) : !flying(act.foe, t) : enough(c, tallyOf(c, [{ seg: cur.seg, tally: tab }], run, P)), afterWin);
  const hard = Math.max(...[S.endWhen, ...(S.endWhen?.any ?? [])].map(c => typeof c?.t === 'number' ? c.t : -1)), dt = act.dt ?? 1;
  let st = begin(goal), t = 0; const at = k => act[k] !== undefined && t >= act[k] && t < act[k] + dt;
  for (; ; t += dt) {
    if (t > 2500) throw Error(`${cur.step} 收不了場`);
    const tab = table(t, false);
    st = tick(st, goal, { sec: t, seg: cur.seg, seen: seenNow(run, P, tab), since: k => act.ev?.[k] ?? null, own: act.own ? act.own(t) : closing(t, st, tab) ? 'end' : null, segSec: hard > 0 ? hard : undefined, key: at('now') ? 'now' : at('leave') ? 'leave' : at('retry') ? 'retry' : null,
      lost: act.lost !== undefined && t >= act.lost ? how : null, timeUp: act.timeUp !== undefined && t >= act.timeUp, needs: act.needs, inflight: flying(act.shots, t), foe: flying(act.foe, t), hitAgo: act.hit !== undefined && t >= act.hit ? t - act.hit : undefined, sinking: g => doom.some(([x, [hurt, sunk]]) => (!g || [g].flat().some(y => y === x || S.sets?.[y]?.includes(x))) && t >= hurt && t < sunk) }, afterWin);
    if (st.ended) break;
  }
  const keys = new Set(watch.flatMap(c => cells(c, run, P)).map(x => x.key)), tally = Object.fromEntries(Object.entries(table(t, !!goal.mid)).filter(([k]) => keys.has(k))), gone = act.lost !== undefined && t >= act.lost, units = [...S.groups.map(g => g.id), ...Object.keys(S.roles).filter(r => !S.roles[r].shareWith)].map((group, id) => ({ id, group, life: (group === unitOf(S, cur.role) && gone) || act.gone?.includes(group) ? 'gone' : 'ok', rest: null, left: null, zones: { at: cur.step, n: run.path.length }, flood: {}, heel: 0, fires: [], ammo: { at: cur.step }, fuel: act.fuel ?? 0.5, speed: 0, cause: null }));
  const out = endSegment(st, tally, run, P, k => act.ev?.[k] ?? null);
  return { st, sec: t, wonAt: st.wonAt, result: { ...out, step: Math.round(t / STEP_SEC), units, livesLeft: left, chose: act.chose ?? {}, worldState: {} } };
}
export const open = (run, n, role) => ({ ...run, path: [...run.path, { kind: 'seg', step: n.step, seg: n.seg, role: role ?? n.roles[0], loadout: null, assists: [], seed: 1, slots: null, restarts: 0, result: null }] });
/** 走一條鏈：字串＝選哪個，`{transit: 油}`＝航程，物件＝打一段；函式＝收到現在的紀錄，回傳改過的（例如重來） */
export function play(P, run, script) {
  const segs = [], outs = []; let end = null;
  for (const act of script) {
    if (typeof act === 'function') { run = act(run); continue; }
    const last = run.path.at(-1), again = last?.kind === 'seg' && !last.result, n = again ? { kind: 'seg', ...last, roles: [last.role] } : nextStep(run, P); if (n.kind === 'end') throw Error('已經結束了，腳本還有');
    if (typeof act === 'string') { if (n.kind !== 'choice') throw Error(`${n.step} 不是選擇`); if (!n.options.includes(act)) throw Error('沒有這個選項 ' + act); run = { ...run, path: [...run.path, { kind: 'choice', step: n.step, choice: n.choice, picked: act }] }; continue; }
    if ('transit' in act) { const me = run.path.findLast(s => s.kind === 'seg'); run = { ...run, path: [...run.path, { kind: 'transit', step: n.step, transit: n.transit, in: {}, out: { units: me ? [{ group: unitOf(byId(P.file.segments, me.seg), me.role), fuel: act.transit }] : [] }, picked: act.picked ?? null }] }; continue; }
    if (n.kind !== 'seg') throw Error(`${n.step} 不是段，是 ${n.kind}`);
    const r0 = again ? run : open(run, n, act.role), into = carryIn(r0, P), f = fight(r0, P, act); segs.push({ step: n.step, ...f, into });
    run = { ...r0, path: [...r0.path.slice(0, -1), { ...r0.path.at(-1), result: f.result }] }; outs.push(outlook(run, P));
  }
  const n = nextStep(run, P); if (n.kind === 'end') end = settleChain(run, P);
  return { run, next: n, segs, outs, end };
}
