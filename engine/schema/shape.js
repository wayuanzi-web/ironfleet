// 照欄位表查一份資料：型別、必填、不認得的格子、互相指的代號在不在。
// 只看得到一格或一個物件的規則在這裡與 checks/local.js；要看整份檔的在 checks/ 其他檔。
import { OBJECTS, MUST, COMMON, HITS, CONDITIONS, COMMANDS, COMMAND_ALL, ACTIONS, PREFIXES, TIDE, RESERVED, T } from './tables/index.js';
import { LOCAL } from './checks/local.js';

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** 查表一律用這個：名字是 constructor、toString 時，直接查會查到程式語言自己的東西 */
const own = (table, k) => (table && Object.hasOwn(table, k) ? table[k] : undefined);
/** 複製一份純資料。每展開一種玩法就要一份，JSON 那一種寫法慢好幾倍 */
export const clone = (v) => {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(clone);
  const o = {};
  for (const k of Object.keys(v)) if (v[k] !== undefined && k !== '__proto__') o[k] = clone(v[k]);
  return o;
};
const cut = (v, n = 80) => { const s = JSON.stringify(v) ?? '沒寫'; return s.length > n ? `${s.slice(0, n)}…` : s; };
/** 打錯字時猜一個：大小寫、單複數、差一兩個字 */
export function near(word, list) {
  const w = String(word).toLowerCase();
  const far = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const best = [...list].filter((x) => typeof x === 'string').map((x) => [far(w, x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(1, Math.floor(w.length / 4)) ? `，是不是 ${best[1]}` : '';
}
const join = (p, k) => (p ? `${p}.${k}` : String(k));
/** 清單裡那一筆叫什麼：有 id 用 id，不說「第幾筆」 */
const nameIn = (x, i) => (isObj(x) && typeof x.id === 'string' ? x.id : i);

/** 每一種型別怎麼查。types.js 加了一種，這裡也要加 */
export const KINDS = {
  any() {},
  str(t, v, p, c) { if (typeof v !== 'string' || !v) c.want(t, v, p); },
  text(t, v, p, c) { if (typeof v !== 'string' || !v) c.want(t, v, p); else c.texts.set(v, p); },
  bool(t, v, p, c) { if (typeof v !== 'boolean') c.want({ s: 'true 或 false' }, v, p); },
  nul(t, v, p, c) { if (v !== null) c.want(t, v, p); },
  re(t, v, p, c) {
    if (typeof v !== 'string' || !t.re.test(v)) return c.want(t, v, p);
    if (t.ref) c.refer(t.ref, v, p);
    return undefined;
  },
  num(t, v, p, c) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < t.a || v > t.b) c.want(t, v, p);
  },
  int(t, v, p, c) { if (!Number.isInteger(v) || v < t.a || v > t.b) c.want(t, v, p); },
  en(t, v, p, c) { if (!t.v.includes(v)) c.report.bad(p, `只收 ${t.v.map((x) => JSON.stringify(x)).join('、')}，現在是 ${cut(v)}`); },
  list(t, v, p, c) {
    if (!Array.isArray(v)) return c.want({ s: '清單' }, v, p);
    if (v.length < t.min || v.length > t.max) c.report.bad(p, `要 ${t.max === Infinity ? `${t.min} 筆以上` : t.min === t.max ? `剛好 ${t.min} 筆` : `${t.min}–${t.max} 筆`}，現在 ${v.length} 筆`);
    const seen = new Set();
    v.forEach((x, i) => {
      c.check(t.t, x, join(p, nameIn(x, i)));
      if (isObj(x) && typeof x.id === 'string') { if (seen.has(x.id)) c.report.bad(join(p, x.id), '代號重複'); seen.add(x.id); }
    });
    return undefined;
  },
  map(t, v, p, c) {
    if (!isObj(v)) return c.want({ s: '物件' }, v, p);
    for (const k of Object.keys(v)) { if (k in Object.prototype) c.report.bad(join(p, k), `不可以用 ${k} 當名字，程式語言自己要用`); else c.check(t.t, v[k], join(p, k)); }
    return undefined;
  },
  tup(t, v, p, c) {
    if (!Array.isArray(v) || v.length !== t.t.length) return c.want({ s: `${t.t.length} 個值 ${t.s.replaceAll('`', '')}` }, v, p);
    v.forEach((x, i) => c.check(t.t[i], x, join(p, i)));
    return undefined;
  },
  or(t, v, p, c) {
    const fit = t.t.filter((x) => fits(x, v));
    let best = null;
    for (const x of fit) {
      const got = c.report.attempt(() => c.check(x, v, p));
      if (!got.some((y) => y.level === 'bad')) return c.report.put(got);
      best ??= got;
    }
    if (fit.length === 1) return c.report.put(best);
    return c.want(t, v, p);
  },
  arms2(t, v, p, c) {
    if (byArms(v)) for (const k of Object.keys(v)) c.check(t.t, v[k], join(p, k)); else c.check(t.t, v, p);
  },
  o(t, v, p, c) { c.object(t.n, v, p); },
  pos(t, v, p, c) {
    if (typeof v === 'string' && v[0] === '@') c.anchor(v, p);
    else if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => Number.isFinite(x))) c.want({ s: '[東, 北]（公尺）或 "@接點"' }, v, p);
    else if (c.scope && !c.scope.sea) c.report.bad(p, FIXED);
  },
  poss(t, v, p, c) {
    if (Array.isArray(v) && typeof v[0] !== 'number') { if (!v.length) c.want(t, v, p); v.forEach((x, i) => c.check(T.pos, x, join(p, i))); } else c.check(T.pos, v, p);
  },
  path(t, v, p, c) {
    if (typeof v === 'string') return c.anchor(v, p, ['lane_', 'rwy_']);
    if (!Array.isArray(v) || v.length < 2) return c.want({ s: '至少兩個點，或 "@lane_…"、"@rwy_…"' }, v, p);
    if (c.scope && !c.scope.sea) return c.report.bad(p, FIXED);
    v.forEach((x, i) => c.check(T.pos, x, join(p, i)));
    return undefined;
  },
  spots(t, v, p, c) {
    if (typeof v === 'string') { if (v[0] === '@') c.anchor(v, p); else c.want(t, v, p); } else c.check(SPOTS, v, p);
  },
  anchor(t, v, p, c) { if (typeof v !== 'string' || v[0] !== '@') c.want(t, v, p); else c.anchor(v, p, t.p); },
  grp(t, v, p, c) { c.who(v, p, t.solid); },
  grps(t, v, p, c) {
    if (!Array.isArray(v)) return c.who(v, p, t.solid);
    if (!v.length) c.want(t, v, p);
    v.forEach((x, i) => c.who(x, join(p, i), t.solid));
    return undefined;
  },
  after(t, v, p, c) {
    const want = `條件代號、${AFTER.join('、')} 或這一段事件的 id`;
    if (typeof v !== 'string') c.want({ s: want }, v, p);
    else if (!(AFTER.includes(v) || own(CONDITIONS, v) || !c.scope || c.scope.events.has(v))) c.report.miss(p, `要寫${want}，現在是 ${cut(v)}`, v);
  },
  cond(t, v, p, c) { c.condition(v, p); },
  order(t, v, p, c) { c.command(v, p); },
  action(t, v, p, c) { c.action(v, p); },
  patch(t, v, p, c) {
    if (!Array.isArray(v)) return c.want({ s: '補丁清單' }, v, p);
    v.forEach((x, i) => {
      const keys = isObj(x) ? Object.keys(x).sort().join() : '';
      const path = x?.set ?? x?.add ?? x?.remove;
      if (!['set,to', 'add,item', 'remove'].includes(keys) || typeof path !== 'string' || !path) c.report.bad(join(p, i), `一筆補丁只能是 {set, to}、{add, item} 或 {remove}，現在是 ${cut(x)}`);
    });
    return undefined;
  },
  effect(t, v, p, c) {
    if (!Array.isArray(v)) return c.want({ s: '效果清單' }, v, p);
    v.forEach((x, i) => {
      const q = join(p, i);
      if (!isObj(x)) c.want({ s: '一筆效果' }, x, q);
      else if ('goto' in x) {
        if (Object.keys(x).length > 1 || typeof x.goto !== 'string') c.report.bad(q, 'goto 旁邊不能再寫別的，值是步驟代號或 "end"');
        if (i !== v.length - 1) c.report.bad(q, 'goto 只能放最後一筆');
      } else if ('group' in x) {
        if (Object.keys(x).sort().join() !== 'group,order') c.report.bad(q, '改命令要剛好寫 group 與 order');
        else c.within(null, () => c.check(T.order, x.order, join(q, 'order')));
      } else c.check(T.patch, [x], p);
    });
    return undefined;
  },
};
/** 有場景的段，位置一律用接點 */
export const FIXED = '有場景的段不可以寫死座標，用場景的接點 "@…"';
const AFTER = ['first-hit', 'last-hit', 'last-hit-underwater', 'first-shot'];
const SPOTS = T.list(T.or(T.pos, T.o('進場點')), 1);
export const byArms = (v) => isObj(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => k === 'historic' || k === 'breakthrough');

/** 大致對不對：給「或」挑要照哪一種講錯在哪 */
export function fits(t, v) {
  switch (t.k) {
    case 'any': return true;
    case 'str': case 'text': case 'after': return typeof v === 'string';
    case 're': return typeof v === 'string' && t.re.test(v);
    case 'grp': return typeof v === 'string' && v[0] !== '@';
    case 'grps': return typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
    case 'bool': return typeof v === 'boolean';
    case 'nul': return v === null;
    case 'num': case 'int': return typeof v === 'number';
    case 'en': return t.v.includes(v);
    case 'anchor': return typeof v === 'string' && v[0] === '@';
    case 'pos': return (typeof v === 'string' && v[0] === '@') || (Array.isArray(v) && typeof v[0] === 'number');
    case 'poss': case 'path': case 'spots': return Array.isArray(v) || (typeof v === 'string' && v[0] === '@');
    case 'list': return Array.isArray(v) && (!v.length || fits(t.t, v[0]));
    case 'tup': return Array.isArray(v) && v.length === t.t.length;
    case 'patch': case 'effect': return Array.isArray(v);
    case 'or': return t.t.some((x) => fits(x, v));
    case 'o': return isObj(v) && !(t.n !== '打完了' && 'do' in v && !OBJECTS[t.n].do);
    default: return isObj(v);
  }
}

/** 一段裡看得到的名字：分隊、角色、集合、無雙的群 */
export function scopeOf(S, look = {}) {
  const terrain = S.world?.terrain;
  const sea = terrain === 'open-sea';
  const names = new Set([...RESERVED, ...ids(S.groups), ...Object.keys(S.roles ?? {}), ...Object.keys(S.sets ?? {}), ...ids(S.rampage?.scale)]);
  return { seg: S, terrain, sea, names, events: new Set(ids(S.events)), anchors: sea ? { anchors: S.world.anchors ?? {}, sets: {} } : look.anchors?.(terrain) ?? null, tides: sea ? null : look.tides?.(terrain) ?? null };
}
const ids = (l) => (Array.isArray(l) ? l.map((x) => x?.id).filter(Boolean) : []);

/**
 * look：到檔案外面查。每一支都可以不給；給了而查不到就報。
 *   has(種類, 代號)　true／false；一句話＝在，但是不能用；undefined＝這一種還沒辦法查
 *   anchors(場景)　那個場景的 anchors.json　　tides(場景)　潮位名稱表
 *   segment(代號或步驟)　同一份戰役檔裡的段
 *   called(條件, 參數, 路徑, 段)　條件點名的選擇題、部位在不在（checks/parts.js）
 */
export function makeChecker(report, look = {}) {
  const c = {
    report, look, scope: null, texts: new Map(), refs: new Map(), near, scopeOf: (S) => scopeOf(S, look),
    want(t, v, p) { report.bad(p, `要寫${t.s}，現在是 ${cut(v)}`); },
    check(t, v, p) {
      const how = KINDS[t.k];
      if (!how) throw new Error(`欄位表用了沒有的型別：${t.k}`);
      how(t, v, p, c);
    },
    /** 換到另一段的名字底下查 */
    within(scope, run) { const keep = c.scope; c.scope = scope; try { run(); } finally { c.scope = keep; } },
    refer(kind, id, p) {
      if (!c.refs.has(`${kind} ${id}`)) c.refs.set(`${kind} ${id}`, { kind, id, path: p });
      // 不在是 false；在但是不能用，回傳為什麼
      const there = look.has?.(kind, id);
      if (there === false) report.full(p, `${MISSING[kind] ?? '找不到'}：${id}`);
      else if (typeof there === 'string') report.full(p, `${there}：${id}`);
    },
    /** solid＝命令的對象：不收接點 */
    who(v, p, solid) {
      if (typeof v !== 'string' || !v) return c.want(T.grp, v, p);
      if (v[0] === '@' && solid) return report.bad(p, `命令的對象只收分隊、角色、集合，不收接點 ${v}：打一塊地用 attack-area 的 area 或 at，守一個地方用 patrol 的 area 或 hold 的 at，去一個地方用 goto 的 at`);
      if (v[0] === '@') return c.anchor(v, p);
      if (c.scope && !c.scope.names.has(v)) report.miss(p, `這一段沒有叫 ${JSON.stringify(v)} 的分隊、角色或集合${near(v, c.scope.names)}`, v);
      return undefined;
    },
    anchor(v, p, only) {
      const n = v.slice(1);
      if (!/^[a-z0-9_-]+$/.test(n)) return report.bad(p, `${v} 接點名只准小寫英文、數字、底線、減號`);
      const s = c.scope;
      const kind = PREFIXES.find((x) => n.startsWith(x));
      if (kind === TIDE) {
        if (only && !only.includes(TIDE)) return report.bad(p, `${v} 是潮位，這一格要 ${only.map((x) => `@${x}`).join('、')}`);
        if (s?.sea) return report.bad(p, '純海面沒有潮位表，直接寫公尺');
        if (s?.tides && !Object.hasOwn(s.tides, n.slice(TIDE.length))) report.lack(p, `場景 ${s.terrain} 沒有潮位 ${v}${near(n.slice(TIDE.length), Object.keys(s.tides))}`);
        return undefined;
      }
      const inSets = Boolean(s?.anchors?.sets && Object.hasOwn(s.anchors.sets, n));
      if (!kind && !inSets) {
        // 場景的 sets 可以叫任何名字；場景還沒做時不知道有沒有
        if (s && !s.sea && !s.anchors) return report.warn(p, `${v} 不是接點的開頭字，先當成場景 sets 的名字`);
        return report.bad(p, `${v} 不是認得的接點開頭：${PREFIXES.map((x) => `@${x}`).join(' ')}`);
      }
      if (only?.length && !inSets && !only.includes(kind)) return report.bad(p, `${v} 不能用在這一格，要 ${only.map((x) => `@${x}`).join('、')} 開頭的`);
      if (!s) return undefined;
      if (s.sea && !s.anchors.anchors[n]) return report.bad(p, `這一段沒有宣告接點 ${v}，寫進 world.anchors${near(n, Object.keys(s.anchors.anchors))}`);
      if (!s.sea && s.anchors && !inSets && !s.anchors.anchors?.[n]) return report.lack(p, `場景 ${s.terrain} 沒有接點 ${v}${near(n, Object.keys(s.anchors.anchors ?? {}))}`);
      return undefined;
    },
    object(n, v, p) {
      const table = OBJECTS[n];
      if (!table) throw new Error(`欄位表用了沒有的物件：${n}`);
      if (!isObj(v)) return c.want({ s: `物件〔${n}〕` }, v, p);
      const go = () => {
        const before = report.list.length;
        for (const k of Object.keys(v)) {
          if (!own(table, k)) report.bad(join(p, k), `〔${n}〕沒有這一格${near(k, Object.keys(table))}`);
          else if (!(LOCAL[n]?.own ?? []).includes(k)) c.check(table[k][0], v[k], join(p, k));
        }
        for (const [k, [, must]] of Object.entries(table)) if (must === MUST && v[k] === undefined) report.bad(join(p, k), `〔${n}〕必填`);
        // 型別已經錯了、已經講了，後面的規則看不懂就算了；型別都對還壞掉，是檢查自己寫錯，照樣丟出去
        try { LOCAL[n]?.check?.(v, p, c); } catch (e) { if (report.list.length === before) throw e; }
      };
      if (n === '段') c.within(scopeOf(v, look), go); else go();
      return undefined;
    },
    condition(v, p) {
      if (!isObj(v)) return c.want({ s: '條件 {"代號": {參數}}' }, v, p);
      const keys = Object.keys(v);
      const group = ['all', 'any', 'not', 'of'].find((k) => k in v);
      if (group) {
        const allowed = group === 'of' ? ['of', 'atLeast'] : [group];
        const extra = keys.filter((k) => !allowed.includes(k));
        if (extra.length) report.bad(p, `${group} 旁邊不能再寫 ${extra.join('、')}`);
        if (group === 'not') return c.condition(v.not, join(p, 'not'));
        if (!Array.isArray(v[group]) || !v[group].length) return c.want({ s: '條件清單，至少一個' }, v[group], join(p, group));
        if (group === 'of') { c.check(T.int(1), v.atLeast, join(p, 'atLeast')); if (v.atLeast > v.of.length) report.bad(join(p, 'atLeast'), `只有 ${v.of.length} 個條件，不可能成立 ${v.atLeast} 個`); }
        v[group].forEach((x, i) => c.condition(x, join(join(p, group), i)));
        return undefined;
      }
      if (keys.length !== 1) return report.bad(p, `一個條件只能有一個代號，現在是 ${keys.join('、') || '空的'}`);
      const [k] = keys;
      const a = v[k];
      const d = own(CONDITIONS, k);
      const q = join(p, k);
      if (!d) return report.bad(p, `沒有條件 ${JSON.stringify(k)}${near(k, Object.keys(CONDITIONS))}`);
      if (d.later) report.full(q, `條件 ${k} 還沒做（${d.later}）`, /^CAP-/.test(d.later) ? d.later : undefined);
      if (typeof a === 'number') { if (d.bare !== 'sec' || a < 0) report.bad(q, d.bare === 'sec' ? '秒數不可以是負的' : `只有 ${BARE_SEC.join('、')} 可以直接寫數字`); return undefined; }
      if (a === true) { if (d.bare !== true) report.bad(q, '不能只寫 true，要寫參數'); return undefined; }
      if (!isObj(a)) return c.want({ s: '參數物件' }, a, q);
      const args = { ...COMMON, ...d.args, ...(d.hits ? HITS : {}) };
      let scope = c.scope;
      if (typeof a.segment === 'string' && look.segment) {
        const S = look.segment(a.segment);
        if (S) scope = scopeOf(S, look); else report.bad(join(q, 'segment'), `沒有段 ${a.segment}`);
      }
      if (a.maxRun !== undefined && (a.atLeast !== undefined || a.atMost !== undefined)) report.bad(q, 'maxRun（最長一次）不能和 atLeast、atMost（全部加起來）一起寫，分成兩個條件');
      if (a.segment && a.eachSegment) report.bad(q, 'segment 和 eachSegment 只能寫一個');
      c.within(scope, () => {
        for (const x of Object.keys(a)) {
          if (own(args, x)) c.check(args[x], a[x], join(q, x));
          else report.bad(join(q, x), `條件 ${k} 沒有這個參數${near(x, Object.keys(args))}`);
        }
        look.called?.(k, a, q, c.scope?.seg);
      });
      return undefined;
    },
    command(v, p) {
      if (!isObj(v)) return c.want({ s: '命令 {"do": …}' }, v, p);
      const d = Object.hasOwn(COMMANDS, v.do) ? COMMANDS[v.do] : null;
      if (!d) return report.bad(join(p, 'do'), `沒有命令 ${cut(v.do)}${near(v.do, Object.keys(COMMANDS))}`);
      const args = { ...COMMAND_ALL, ...d.args };
      for (const k of Object.keys(v)) {
        if (k === 'do') continue;
        if (own(args, k)) c.check(args[k], v[k], join(p, k));
        else {
          const owner = Object.keys(COMMANDS).filter((x) => own(COMMANDS[x].args, k));
          report.bad(join(p, k), `命令 ${v.do} 沒有這個參數${owner.length ? `，它只能寫在 ${owner.join('、')}` : near(k, Object.keys(args))}`);
        }
      }
      if (v.aheadM !== undefined && v.do === 'goto') {
        if (v.at !== undefined) report.bad(join(p, 'aheadM'), 'at 和 aheadM 只能寫一個');
        if (!/^segments\.[^.]+\.groups\.[^.]+\.order$/.test(p)) report.bad(join(p, 'aheadM'), '「照自己的航向往前走」只能寫在分隊開場的命令，這裡要寫 at');
      }
      for (const k of d.must ?? []) if (v[k] === undefined) report.bad(join(p, k), `命令 ${v.do} 必填`);
      return undefined;
    },
    action(v, p) {
      if (!isObj(v)) return c.want({ s: '動作 {"名稱": 值}' }, v, p);
      const keys = Object.keys(v);
      const names = keys.filter((k) => own(ACTIONS, k));
      // order 旁邊的 to 之類不是動作；兩個都是動作時，第一個算主要的
      const [k] = names;
      if (!k) return report.bad(p, `沒有動作 ${keys.map((x) => JSON.stringify(x)).join('、') || '（空的）'}${near(keys[0] ?? '', Object.keys(ACTIONS))}`);
      const d = ACTIONS[k];
      c.check(d.value, v[k], join(p, k));
      for (const x of keys) {
        if (x === k) continue;
        if (own(d.beside, x)) c.check(d.beside[x], v[x], join(p, x)); else report.bad(join(p, x), `動作 ${k} 旁邊沒有這一格${near(x, Object.keys(d.beside ?? {}))}`);
      }
      if (k === 'order' && v.to === undefined) report.bad(join(p, 'to'), '動作 order 要寫 to（新的命令）');
      return undefined;
    },
  };
  return c;
}
const BARE_SEC = Object.keys(CONDITIONS).filter((k) => CONDITIONS[k].bare === 'sec');
const MISSING = { unit: '還沒有這個兵器的 unit.json', weapon: '還沒有這個武器的資料檔', rule: '還沒有這個規則包', fx: '沒有登記這個效果編號', terrain: '還沒有這個場景', seat: '還沒有這個座位檔' };
