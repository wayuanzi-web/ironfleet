// 好幾層補丁，單獨都對，疊在一起會有錯：去找已經拿掉的隊、命令換了種類還留著舊的格子、接點不見了。
// 不認補丁怎麼寫，全部套完再照檢查工具的規則看結果：會擋的，拿掉寫它的那一筆，那一格就回到前一個有效的；再看一次，直到沒有錯。
import { expand, layersOf, segsOf, stepId } from './expand.js';
import { pathOf, touches } from './patch.js';
import { makeReport } from './report.js';
import { makeChecker, scopeOf } from './shape.js';
import { T } from './tables/index.js';
import { checkCalled } from './checks/parts.js';
import { checkSegment } from './checks/segments.js';

const byId = (l, id) => l?.find((x) => x.id === id);
/** 這一次的段、整條鏈的任務、步驟的條件，照檢查工具的規則再看一次 */
function scan(file, ch, report, look) {
  const c = makeChecker(report, { ...look, segment: segmentFinder(file), called: (name, a, p, S) => checkCalled(file, S, name, a, p, report, {}) });
  for (const S of segsOf(file, ch)) { c.object('段', S, `segments.${S.id}`); checkSegment(file, S, report, look); }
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
/**
 * 展開好的這一份，檢查會擋的每一個錯：[{ path, spot, miss?, say }]。spot＝哪一格；miss＝點名了、可是不在的那個名字
 * look＝查場景用的（terrain、anchors、tides），看 sceneOf()；沒給就不查場景裡有什麼
 */
export function wrong(file, chain, look = {}) {
  const report = makeReport();
  try { scan(file, byId(file.chains, chain), report, look); } catch (e) { if (!report.count('bad')) report.bad('', `這一份看不下去：${e.message}`); }
  return report.list.filter(stops).map((x) => ({ ...x, spot: x.spot ?? x.path }));
}
/** 開場組不起來的：bad，和場景沒有的接點、潮位。別的 full（條件還沒做…）戰役檔可以先寫，不算 */
const stops = (x) => x.level === 'bad' || Boolean(x.lack);
/** 資料室裡只拿查場景的那幾支：別的檔在不在，包裡本來就不全（效果、座位不收） */
export const sceneOf = ({ terrain, anchors, tides } = {}) => ({ ...(terrain && { terrain }), ...(anchors && { anchors }), ...(tides && { tides }) });
/** 戰鬥中選項的一筆效果，在這一段有沒有會擋的錯。沒有是 null；name＝點名了不在的；own＝不在的就是要改命令的那一隊 */
export function gapOf(S, e, look) {
  const scope = scopeOf(S, look);
  if (e.group !== undefined && !scope.names.has(e.group)) return { name: e.group, say: `這一次沒有 ${e.group}`, own: true };
  if ('set' in e || 'add' in e || 'remove' in e || 'goto' in e) return null;
  return firstBad(scope, (c) => (e.group !== undefined ? c.check(T.order, e.order, 'order') : c.action(e, 'do')));
}
/** 選項出不出現的條件（showIf）點名的，這一段還在不在 */
export const hiddenBy = (S, o, look) => (o.showIf ? firstBad(scopeOf(S, look), (c) => c.check(T.cond, o.showIf, 'showIf')) : null);
function firstBad(scope, run) {
  const report = makeReport();
  const c = makeChecker(report);
  c.within(scope, () => run(c));
  const x = report.list.find(stops);
  return x ? { name: x.miss, say: sayOf(x), own: false } : null;
}
const sayOf = (x) => (x.miss === undefined ? x.say : `這一次沒有 ${x.miss}`);

/** 一條路徑屬於哪一件東西：一個命令、一件事、一個集合、一個條件。同一件分幾筆寫的，要退就一起退 */
function thingOf(path) {
  const k = path.split('.');
  const deep = k[0] === 'chains' ? (k[2] === 'goal' ? 5 : 4)
    : k[0] !== 'segments' ? k.length
      : k[2] === 'groups' ? 5 : k[2] === 'roles' ? (k[4] === 'goal' ? 7 : 5) : k[2] === 'world' ? 5 : ['endWhen', 'env'].includes(k[2]) ? 3 : 4;
  return k.slice(0, deep).join('.');
}
/** 這一次加上去的每一筆，照先後：{ key, layer, thing, alone }。alone＝往清單多加一個沒名字的，各算各的 */
const linesOf = (layers) => layers.flatMap((l) => l.patch.filter((x) => typeof pathOf(x) === 'string').map((x) => {
  const id = 'add' in x ? x.item?.id ?? x.item?.seg : undefined;
  return { key: `${l.name}.${x.n ?? l.patch.indexOf(x)}`, layer: l.name, thing: thingOf(`${l.base}${pathOf(x)}${id === undefined ? '' : `.${id}`}`), alone: 'add' in x && id === undefined };
}));

/**
 * 展開一種玩法，保證沒有檢查會擋的錯（檔案原文自己就有的除外）。回傳 { file, bad, skipped, layers, all }。
 *   bad　兵器、無雙自己那幾層套不上的：檔案寫錯，檢查會擋
 *   skipped　沒套的：{ path: 哪一筆, say, spot?: 哪一格,
 *     back?: 沒有前一個可以退，改成把拿掉東西的那一筆收回來
 *     whole?: 組開場組到一半才發現不行，整個變化（選項、挑戰卡…）都不套；plain?: 再不行，這一次加上去的全部不套。這兩種 path 是那一層 }
 *   layers　這一次加上去、還有套的那幾層，照先後；all　連整層都退掉的也算
 * off＝一開始就整層不套的那幾層（組開場組到一半才發現不行時用），why＝為什麼；look＝查場景用的
 */
export function settle(source, pick, { off = [], why = '這一場組不起來', look = {} } = {}) {
  const extra = layersOf(source, pick).filter((l) => !l.own);
  const all = linesOf(extra);
  const names = [...new Set(extra.map((l) => l.name))];
  const steps = [];
  const inLayer = (l) => all.filter((x) => x.layer === l).map((x) => x.key);
  const dropped = (but) => new Set(steps.filter((s) => s !== but).flatMap((s) => s.keys));
  let plain;
  /** 展開、看有沒有錯。原文就有的不算：退什麼都沒有用 */
  const see = (drop) => {
    const D = expand(source, pick, drop);
    const list = [...D.bad.map((x) => ({ ...x, spot: x.path, stuck: true })), ...wrong(D.file, pick.chain, look)];
    if (list.length) plain ??= new Set(errorsOf(expand(source, pick, new Set(all.map((x) => x.key))), pick, look).map((x) => x.spot));
    return { D, list: list.filter((x) => !plain.has(x.spot)) };
  };
  /** 和這一筆同一層、寫同一件東西的 */
  const together = (key) => {
    const mine = all.filter((x) => x.key === key);
    return [...new Set([key, ...all.filter((x) => !x.alone && mine.some((m) => !m.alone && m.layer === x.layer && touches(m.thing, x.thing))).map((x) => x.key)])];
  };
  const skip = (keys, more) => steps.push({ keys, ...more });
  for (const l of names) if (off.includes(l)) skip(inLayer(l), { layer: l, say: why, [off.length === names.length ? 'plain' : 'whole']: true, fixed: true });
  let now;
  for (let n = 0; ; n++) {
    if (n > all.length) throw new Error(`補丁退了 ${n} 次還有錯：settle() 每次至少要少一筆，是這裡寫壞了`);
    const drop = dropped();
    now = see(drop);
    const { D, list } = now;
    if (!list.length) break;
    const live = all.filter((x) => !drop.has(x.key)).reverse();
    /** 這幾筆裡，少到不能再少、拿掉就沒有這個錯的那幾筆；早套的盡量留。全拿掉也沒用是 null */
    const cure = (among, e) => {
      const cured = (keys) => !see(new Set([...drop, ...keys])).list.some((x) => x.spot === e.spot);
      const alone = among.find((x) => cured(together(x.key)));
      if (alone) return together(alone.key);
      let keys = new Set(among.flatMap((x) => together(x.key)));
      if (!keys.size || !cured(keys)) return null;
      for (const x of [...among].reverse()) {
        const less = new Set([...keys].filter((k) => !together(x.key).includes(k)));
        if (less.size < keys.size && cured(less)) keys = less;
      }
      return [...keys];
    };
    // 套不上的那一筆：前面的層把它要改的東西拿掉或換掉了
    const stuck = list.find((e) => e.stuck);
    if (stuck) { skip(together(stuck.path), { say: stuck.say }); continue; }
    // 點名不在的：寫下那個名字的那一筆
    const named = list.filter((e) => e.miss !== undefined).map((e) => ({ e, by: D.writer(e.spot) })).find(({ by }) => live.some((x) => x.key === by));
    if (named) { skip(together(named.by), { say: sayOf(named.e), spot: named.e.spot }); continue; }
    // 別的錯：寫同一件東西的，從最後一筆找起，拿掉就好了的那幾筆
    const [e] = list;
    const near = cure(live.filter((x) => touches(x.thing, thingOf(e.spot))), e);
    if (near) { skip(near, { say: sayOf(e), spot: e.spot }); continue; }
    // 原來的寫法就要靠它，前一個有效的不存在：把拿掉它的那幾筆收回來。全部拿掉就是原文，原文沒有這個錯，所以一定找得到
    skip(cure(live, e), { say: e.miss === undefined ? `${e.spot}：${e.say}` : `${e.spot} 還要找 ${e.miss}`, spot: e.spot, back: true });
  }
  // 先退的，後來別的也退了就不一定要退：一筆一筆試著放回去
  for (let i = 0; i < steps.length;) {
    const again = steps[i].fixed ? null : see(dropped(steps[i]));
    if (again && !again.list.length) { now = again; steps.splice(i, 1); i = 0; } else i++;
  }
  const { file, bad, lost } = now.D;
  const gone = dropped();
  return {
    file, bad, all: names, layers: names.filter((l) => inLayer(l).some((k) => !gone.has(k))),
    skipped: [
      ...steps.flatMap(({ keys, layer, fixed: _, ...more }) => (layer ? [layer] : keys).map((path) => ({ path, ...more }))),
      ...lost.map((x) => ({ path: x.path, say: `這一次沒有 ${x.name}` })),
    ],
  };
}
const errorsOf = (D, pick, look) => [...D.bad.map((x) => ({ spot: x.path })), ...wrong(D.file, pick.chain, look)];
