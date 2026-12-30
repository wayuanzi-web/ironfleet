// 單位名冊、分隊、陣營、分類名額。這裡只管「有誰、是哪一方、在不在場」，怎麼動、怎麼壞由行為模組算。
import { stream } from './rng.js';
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {'ship' | 'air' | 'vehicle' | 'fixed' | 'squad'} Slot 佔哪一類名額 */
/** 一個單位在核心裡的樣子；欄位在建立時一次配齊，之後不加不刪 @typedef {ReturnType<typeof makeUnit>} Unit */
/** 一個分隊 @typedef {ReturnType<typeof makeSquad>} Squad */

export const SLOTS = /** @type {readonly Slot[]} */ (['ship', 'air', 'vehicle', 'fixed', 'squad']);
/** 兵器的類別 → 佔哪一類名額。潛艦算船 @param {string} cls @returns {Slot} */
export const slotOf = cls => cls === 'sub' ? 'ship' : /** @type {Slot} */ (cls);
const TEN_SEC = 20;

/** @param {{ id: number, index: number, group: number, name: string, side: string, unit: string, spec: any, at: number[], hdg: number, speed: number, presence: string, seed: number, same: string, initial?: any }} d */
function makeUnit(d) {
  const size = d.spec.size ?? { lo: [-5, -5, -5], hi: [5, 5, 5] };
  return {
    id: d.id, index: d.index, group: d.group, name: d.name, side: d.side, unit: d.unit, cls: /** @type {string} */ (d.spec.class), presence: d.presence,
    /** 開場擺哪裡；還沒進場的先記著 */ at: d.at, hdg0: d.hdg, speed0: d.speed,
    /** 進場了沒；`wait`＝排隊等名額 */ entered: false, wait: false, since: 0, /** 進過場沒有：收回船上以後還是真 */ came: false,
    left: /** @type {import('../public.d.ts').Left} */ (null), outWhy: '',
    /** 行為模組填的，核心、世界、快照只讀這一份 */
    body: {
      pos: [...d.at], rot: [0, 0, 0, 1], prevPos: [...d.at], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], hdg: d.hdg, speed: d.speed, heel: 0,
      box: { lo: [...size.lo], hi: [...size.hi] }, reach: Math.hypot(...[0, 1, 2].map(i => Math.max(Math.abs(size.lo[i]), Math.abs(size.hi[i])))),
      life: /** @type {import('../public.d.ts').Life} */ ('ok'), rest: /** @type {import('../public.d.ts').Rest} */ (null), manner: '', cause: '', /** 沒救了的細節（反注水剩多少、往哪邊歪、幾秒後開始沉），進入 `doomed` 那一步填 */ why: /** @type {import('../public.d.ts').EventData['life']['why'] | null} */ (null),
      zones: /** @type {Record<string, { state: import('../public.d.ts').ZoneState, hp: number, hpFrac: number, fire: number }>} */ ({}),
      /** 機體、船體剩幾成 */ hull: 1, fuel: 1, flood: /** @type {any} */ (null), ammo: /** @type {Record<string, number>} */ ({}), hangar: /** @type {'empty' | 'planes' | 'armed' | null} */ (d.initial?.hangar ?? d.spec.hangar ?? null),
      /** 現在的姿態（`periscope`、`surfaced`、`fast`…），配兵器表 `signature.states` */ poses: /** @type {string[]} */ ([]),
      sinkClass: /** @type {string | null} */ (null), also: /** @type {string[]} */ ([]), power: true,
      /** 行為模組要報的事（誘爆、斷裂、翻覆、墜地…），核心發成事件、補上功勞就清空 */ news: /** @type {import('./parts.js').News[]} */ ([]),
      parts: /** @type {Record<string, number>} */ ({}), aux: /** @type {Record<string, number>} */ ({}), /** 進入沉沒中那一步交一次，格子看 `SinkView` */ sink: /** @type {import('../public.d.ts').SinkView | null} */ (null),
    },
    /** 行為模組自己的狀態、想法、操縱量 */ mind: /** @type {any} */ (null), plan: /** @type {any} */ (null), ctl: /** @type {any} */ (null), fine: false,
    ai: stream(d.seed, 'ai' + d.id), dice: stream(d.seed, 'weapon' + d.id),
    /** 回到船上時的分區；再放出來時帶著 */ kept: /** @type {any} */ (null),
    /** 開場帶多少彈 */ carried: /** @type {Record<string, number>} */ ({}), /** 哪一種武器到第幾步才能再射 */ cool: /** @type {Record<string, number>} */ ({}), salvo: 0, /** 最後一次開火是第幾步 */ shotAt: -1e9,
    /** 功勞（`credit.js`）：最後打到它的、最後打傷它的敵人、讓它沒救的、每一區是誰點著的、正在逼它的、最後撞到它的、每一個打中過它的人最後那一下多遠；`script`＝時間表哪一步改過它的分區 */
    last: /** @type {import('./credit.js').Blame | null} */ (null), foe: /** @type {import('./credit.js').Blame | null} */ (null), doom: /** @type {import('./credit.js').Blame | null} */ (null), lit: /** @type {Record<string, import('./credit.js').Blame>} */ ({}), press: /** @type {any} */ (null), ram: /** @type {import('./credit.js').Blame | null} */ (null), shot: /** @type {Record<number, { rel: import('./shots.js').Shot['rel'] | null, ext: import('./shots.js').Shot['ext'] | null }>} */ ({}), script: -1,
    /** 十秒內的高度與俯角，每 30 步一格 */ histAlt: new Float32Array(TEN_SEC).fill(d.at[1]), histDive: new Float32Array(TEN_SEC), histHdg: new Float32Array(TEN_SEC).fill(d.hdg),
    /** 整條鏈裡是哪一個：第一次出現在第幾步、那時的編號；帶到下一段不變 */ same: d.same,
    /** 核心記的：清掉了沒、放飛不了、轉過了、丟彈逃了、打停多久 */ cleared: false, deckOut: false, /** 每一方以為它怎麼了，看 `known.js` */ known: /** @type {Record<string, import('./known.js').Known>} */ ({}), /** 飛行甲板是誰弄壞的 */ deckBy: /** @type {import('./credit.js').Blame | null} */ (null), /** 最後一次被別艘的爆炸燒到：哪一步、哪一艘 */ lick: { step: -1, from: 0 }, turnedAt: -1e9, fled: false, warned: 0,
    /** 上一步的樣子，拿來比對發事件 */ was: { life: 'ok', power: /** @type {boolean | null} */ (null), rest: /** @type {string | null} */ (null), sink: /** @type {string | null} */ (null), also: 0, zones: /** @type {Record<string, string>} */ ({}), fires: /** @type {Record<string, number>} */ ({}) },
  };
}
/** 找跟丟的目標：`of` 找誰、`saw` 認得出來地看到過沒有、`x` `z` 去哪裡看、`been` 看過了沒有、`close` 都遠遠看過一輪了，這一輪要開到旁邊、`by` 最晚找到第幾步、`from` 第幾步開始看得清那裡、`brawl` 第幾步開始先打別的、`turn` 打任何敵人時正在看第幾隊開場的位置（還沒開始都是 −1）；`spots`＝種類對得上、還說不準是不是它就不見了的那幾個：情報編號、在哪、是不是看著它沉的；`alike`＝去它該在的地方以前，已經去看過哪幾個長得像的 */
export const hunt = () => ({ of: '', saw: false, x: 0, z: 0, been: false, close: false, by: -1, from: -1, brawl: -1, turn: -1, spots: /** @type {{ id: number, x: number, z: number, dead: boolean }[]} */ ([]), alike: /** @type {number[]} */ ([]) });
/** 一份命令走到哪 @typedef {{ leg: number, fired: number, ran: number, state: 'active' | 'done' | 'late' | 'failed' }} Progress */
/** @param {{ id: string, index: number, side: string, unit: string, standing: any, order: any, alert: string, more: any }} d */
function makeSquad(d) {
  return { id: d.id, index: d.index, side: d.side, unit: d.unit, members: /** @type {number[]} */ ([]), alert: d.alert, /** 最後一次受到刺激是第幾步 */ stirred: 0, /** 警戒過：不會再退回完全沒防備 */ wary: false, more: d.more,
    standing: d.standing, order: d.order,
    /** 命令走到哪：第幾個轉折點、狀態、從第幾步開始 */ leg: 0, state: /** @type {'active' | 'done' | 'late' | 'failed'} */ ('active'), since: 0, fired: 0, /** 目標跟丟、先放在一邊的命令（`order` 是 null＝預設的那一份）。`rest` 先照預設命令走、`next` 先打下一隊；`tried`＝找過的隊 */ aside: /** @type {({ why: 'rest' | 'next', order: any, hunt: ReturnType<typeof hunt>, tried: string[] } & Progress) | null} */ (null), hunt: hunt(),
    /** 預設命令走到哪，換回去做別的時候先記著 */ rest: /** @type {Progress | null} */ (null), /** 去看過、看不出名堂的光點，和那時認到哪一級 */ no: /** @type {{ id: number, level: number }[]} */ ([]), /** 正在看的那一個光點：最晚看到第幾步、那時射了幾發 */ eye: { id: 0, by: -1, shots: 0 },
    /** 給電腦駕駛看的：要去哪、打誰。由命令算出來 */ goal: { kind: 'none', x: 0, y: 0, z: 0, hdg: NaN, speed: NaN, target: 0, /** 目標在自己這一方情報裡的編號；看不到是 0 */ contact: 0, part: '', away: false, r: 0 } };
}

/** 合稱互相包含（甲裡有乙、乙裡又有甲）永遠拆不完，先擋下。合稱裡有一隊和自己同名的可以，那是指那一隊 @param {Readonly<Record<string, readonly string[]>>} sets */
export function noLoops(sets) {
  const done = new Set();
  /** @param {string} n @param {string[]} path */
  const walk = (n, path) => {
    if (path.includes(n)) throw Error(`合稱互相包含：${[...path.slice(path.indexOf(n)), n].join(' → ')}。合稱裡只能列分隊`);
    if (!sets[n] || done.has(n)) return; for (const x of sets[n]) if (x !== n) walk(x, [...path, n]); done.add(n);
  };
  for (const n of Object.keys(sets)) walk(n, []);
}

/** 名冊。`S`＝存檔裡的那一塊 `{ units, squads }`；對照表每次從它重建 @param {BattleSetup} setup @param {{ units: Unit[], squads: Squad[] }} S */
export function roster(setup, S) {
  noLoops(setup.sets);
  const squad = new Map(S.squads.map(q => [q.id, q])), cache = /** @type {Map<string, readonly number[]>} */ (new Map());
  const pair = new Map(setup.relations.flatMap(([a, b, r]) => [[a + '|' + b, r], [b + '|' + a, r]]));
  /** 誰是誰的敵人。沒寫的：自己人是盟友，其他是中立 @param {string} a @param {string} b @returns {'enemy' | 'ally' | 'neutral'} */
  const relation = (a, b) => a === b ? 'ally' : /** @type {any} */ (pair.get(a + '|' + b) ?? 'neutral');
  const roles = /** @type {any[]} */ (setup.roles), mine = setup.player ? roleUnit(roles, setup.player.role) : null;
  const side = mine ? squad.get(mine)?.side ?? null : null;
  const by = (/** @type {number} */ id) => S.units[id - 1];
  const r = {
    units: S.units, squads: S.squads, by, relation, squad: (/** @type {string} */ id) => squad.get(id),
    /** 玩家那一方；沒有玩家是 null */ playerSide: side, playerGroup: mine,
    /** 對玩家那一方來說是敵人。沒有玩家的，以名單上第一方為準 @param {string} s */
    hostile: s => relation(side ?? S.squads[0]?.side, s) === 'enemy',
    /** 在場、還沒開始沉或墜 @param {Unit} u */
    here: u => u.entered && u.left === null && u.body.life !== 'gone',
    /** 還能打 @param {Unit} u */
    able: u => u.entered && u.left === null && u.body.life !== 'dying' && u.body.life !== 'gone',
    /**
     * 名字 → 單位編號。收分隊、角色、合稱、`player`、`any`（全部敵人），或它們的清單；沒寫＝`none`。含還沒進場的
     * @param {any} name @param {string} [none] @returns {readonly number[]}
     */
    ids(name, none = 'any') {
      const key = typeof (name ?? none) === 'string' ? name ?? none : JSON.stringify(name), hit = cache.get(key); if (hit) return hit;
      const out = /** @type {Set<number>} */ (new Set());
      for (const n of [name ?? none].flat()) {
        if (n === 'any') { for (const u of S.units) if (r.hostile(u.side) && u.presence !== 'decor') out.add(u.id); continue; }
        if (n === 'player') { if (mine) for (const i of squad.get(mine)?.members ?? []) out.add(i); continue; }
        const list = setup.sets[n] ?? [roleUnit(roles, n) ?? n];
        for (const g of list) { const q = squad.get(roleUnit(roles, g) ?? g); if (!q) throw Error('沒有這一隊：' + g); for (const i of q.members) out.add(i); }
      }
      const l = [...out].sort((a, b) => a - b); cache.set(key, l); return l;
    },
    /** 每一類現在佔了幾個。佈景物不佔；開始沉、開始墜、摧毀的那一刻就讓出來 */
    used() { const n = { ship: 0, air: 0, vehicle: 0, fixed: 0, squad: 0 }; for (const u of S.units) if (u.presence === 'full' && r.able(u)) n[slotOf(u.cls)]++; return n; },
  };
  return r;
}
/** @typedef {ReturnType<typeof roster>} Roster */

/** 角色坐的是哪一隊：共用的（`shareWith`）找被共用的那一個；不是角色回 null @param {any[]} roles @param {string} id @returns {string | null} */
export function roleUnit(roles, id) { const r = roles.find(x => x.id === id); return r ? r.shareWith ? roleUnit(roles, r.shareWith) : r.id : null; }

/** 開場建好全部單位（含還沒進場的），編號從 1 開始，照名單先後 @param {BattleSetup} setup @param {any} units 兵器表 @returns {{ units: Unit[], squads: Squad[] }} */
export function enlist(setup, units) {
  const S = { units: /** @type {Unit[]} */ ([]), squads: /** @type {Squad[]} */ ([]) };
  const roles = /** @type {any[]} */ (setup.roles).filter(r => !r.shareWith && (r.ifNotChosen !== 'absent' || r.id === roleUnit(/** @type {any[]} */ (setup.roles), setup.player?.role ?? '')));
  const all = [...setup.groups, ...roles.map(r => ({ id: r.id, side: r.side, unit: r.unit, count: 1, at: r.start.at, hdg: r.start.hdg ?? 0, speed: r.start.speed ?? 0, order: r.order ?? null, standing: r.order ?? null, presence: 'full', enter: 'start', alert: 'alert', more: { initial: r.initial ?? {}, ...r.more } }))];
  for (const g of all) {
    const spec = units[g.unit], more = /** @type {any} */ (g.more ?? {}); if (!spec) throw Error('兵器表沒有 ' + g.unit);
    if (S.squads.some(q => q.id === g.id)) throw Error('兩隊同名：' + g.id);
    const now = setup.run.path.length - 1, q = makeSquad({ id: g.id, index: S.squads.length, side: g.side, unit: g.unit, standing: structuredClone(g.standing), order: structuredClone(g.order), alert: g.alert, more: structuredClone(more) });
    S.squads.push(q);
    for (let i = 0; i < g.count; i++) {
      const u = makeUnit({ id: S.units.length + 1, index: S.units.length, group: q.index, name: g.id, side: g.side, unit: g.unit, spec, at: place(g, i), hdg: more.hdgs?.[i] ?? g.hdg, speed: g.speed, presence: g.presence, seed: setup.seed, same: more.carried?.[i]?.same ?? `${now}:${S.units.length + 1}`, initial: more.initial });
      S.units.push(u); q.members.push(u.id);
    }
  }
  return S;
}
/** 第幾個擺哪裡：有給一串位置就照它；只給一個的，照隊形的間隔往旁邊（橫隊）或往後（縱隊）排 @param {any} g @param {number} i */
function place(g, i) {
  if (Array.isArray(g.at[0])) { const p = g.at[i]; if (!p) throw Error(`${g.id} 有 ${g.count} 個，位置只有 ${g.at.length} 個`); return [...p]; }
  const [right, back] = station(g.more?.formation, i, g.count), s = Math.sin(g.hdg), c = Math.cos(g.hdg);
  return [g.at[0] + c * right - s * back, g.at[1], g.at[2] + s * right + c * back];
}
const DIAG = Math.SQRT1_2;
/** 七種隊形：第 i 個（從 0 算）離參考點往右、往後幾公尺，間隔是 m，共 n 個 @type {Record<string, (m: number, i: number, n: number, f: any) => [number, number]>} */
const SHAPES = {
  column: (m, i) => [0, m * i],
  line: (m, i) => [m * i, 0],
  /** 一個接一個在前一個的右後方 45 度 */ echelon: (m, i) => [m * i * DIAG, m * i * DIAG],
  /** 帶頭的在尖端，單數在右後、雙數在左後 */ vee: (m, i) => { const r = Math.ceil(i / 2) * m * DIAG; return [i % 2 ? r : -r, r]; },
  /** 幾條縱隊並排，先排滿第一橫列；`cols` 沒寫照數量開平方 */ convoy: (m, i, n, f) => { const c = Math.max(1, f?.cols ?? Math.ceil(Math.sqrt(n))); return [i % c * m, Math.floor(i / c) * m]; },
  /** 一個接一個在後面，每個再往右挪半個間隔：前後看得到彼此 */ stair: (m, i) => [m * i * 0.5, m * i * Math.sqrt(0.75)],
  /** 參考點是圓心，`m` 是半徑，第 0 個在正前方，順時針平均分。只有一個、又沒寫圍著誰的就在圓心；比圓上多的排在後面 */ ring: (m, i, n, f) => i >= n ? [0, m * (i - n + 2)] : n < 2 && !f?.around ? [0, 0] : [m * Math.sin(2 * Math.PI * i / n), -m * Math.cos(2 * Math.PI * i / n)],
};
/** 隊形裡第幾個位置（從 0 算，共 `n` 個），離參考點往右、往後各幾公尺。參考點：圓陣是圓心，其他是第 0 個。開場擺位置、`follow` 的 `slot`、行為模組保持隊形都用這一份；沒寫種類的當橫隊 @param {any} f @param {number} i @param {number} [n] @returns {[number, number]} */
export const station = (f, i, n = i + 1) => { const [r, b] = (SHAPES[f?.type] ?? SHAPES.line)(f?.spacingM ?? 60, i, n, f); return [r + 0, b + 0]; };
