// 核心要別人交來的零件（行為、武器、感測、世界）長什麼樣子，和開場前「這一場用到的有沒有都做好」。核心不自己去找，組裝的人（外殼）交進 `makeCore`；同一頁兩場各用各的。
import { LATER } from './commands.js';
import { NOT_YET, READY } from './conditions.js';
import { ACTS } from './timeline.js';
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').World} World */
/** @typedef {import('../public.d.ts').Damage} Damage */
/** @typedef {import('../public.d.ts').DamageResult} DamageResult */
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./shots.js').Shot} Shot */
/** 操縱量。`fire` 多一格 `contact`＝情報的編號：電腦只能用它，寫 `target` 的不會開火；`target` 只給玩家親手的。玩家親手的也可以寫 `contact`（自動鎖定用）：情報裡沒有那一筆就不射。`gun`＝哪一座砲射的（`guns.js`）；有寫的，多久射一次由行為模組自己數。`jettison`＝提早丟掉的武器 @typedef {{ move: any, aim: readonly any[], fire: readonly { weapon: string, target?: number | null, contact?: number, part?: string | null, count?: number, clean?: boolean, aim?: 'eye' | 'radar', muzzle?: string, gun?: import('./guns.js').Gun }[], jettison?: string }} Ctl */
/** 電腦看得到的分隊：命令換好的目的地與目標（情報編號 `contact`），沒有真實位置，也沒有單位編號。`mates`＝自己這一隊還能動的在哪、往哪走 @typedef {{ id: string, index: number, of: number, alert: string, goal: import('./roster.js').Squad['goal'], more: any, mates: readonly import('./guns.js').Mate[] }} Orders */
/**
 * 行為模組自己算出來、核心比對不出來的事：推進 `body.news`，核心當步發成同名的事件，`by`、`credit`、`cause` 由核心補（誘爆算點火的人）。
 * `zone`＝從哪一區來的；`at`、`chargeKg`、`massKg`、`medium` 給有畫面的那幾種（`blast` `crash` `collapse`）；`hurt`＝這一炸波及別人（`blast` 用），自己那一份自己扣。
 * `ram`＝撞上了：`data: { target }` 是撞到誰、`hurt` 是給它的那一下；走傷害接口，不另外發事件。兩邊都受傷的，兩邊各報一筆
 * @typedef {{ kind: 'cookoff-start' | 'cookoff-cancel' | 'chain' | 'crack' | 'capsize' | 'submerge' | 'crash' | 'collapse' | 'blast' | 'ram', data?: any, zone?: string, at?: readonly number[], chargeKg?: number, massKg?: number, medium?: import('../public.d.ts').Medium, hurt?: { power: number, radiusM: number, igniteP?: number, holeM2?: number } }} News
 */
/**
 * 一種動法的行為。沒有內部狀態：全部在 `create` 給的那一包純資料裡。`body`＝單位給大家看的那一份，只在 `pose` 裡填
 * @typedef {object} Behavior
 * @property {(d: { spec: any, at: readonly number[], hdg: number, speed: number, initial: any, carried: import('./carry.js').Carried | null, tables: any, rng: number[], step: number, id: number, more: any }) => any} create 一次配齊全部欄位；`more`＝這一隊開場寫的其他格（`sink` 依打法換的沉沒數字、`formation`、`hpScale`…）；`id`＝自己的單位編號，拿來對情報的 `threat.target`；`step`＝現在第幾步，交給 `openZones()`
 * @property {(s: any, squad: Orders, intel: readonly any[], world: World, skill: import('../public.d.ts').AiSkill, rng: number[], step: number) => any} think
 * @property {(s: any, plan: any, world: World) => Ctl} control
 * @property {(s: any, actions: { held: Record<string, any>, edges: readonly { a: string, v?: any, up?: true }[], target: any, auto: string }, assists: readonly string[], world: World) => Ctl} [fromActions] 沒有座位的不用交。`auto`＝現在開著哪一種駕駛（`level`、`turn`、`waypoint`…，沒開是空字串），操縱由它算；`route`、`helm` 由核心換成電腦照命令開的，不用管
 * @property {(s: any, c: Ctl, world: World, due: boolean) => Ctl} [guard] 每一步都叫；`due`＝這一步要重新看前面，其他步照上一次決定的做
 * @property {(s: any, c: Ctl, world: World, sub: number, subs: number) => void} step
 * @property {(s: any, steps: number, world: World) => void} [float] 船的浮沉，每 3 步一次
 * @property {(s: any, d: Damage, world: World) => DamageResult} hurt 分到哪幾區用 `damage.js` 的 `spread()`，開場用 `openZones()`；恢復（`until`）由核心做
 * @property {(s: any, body: Unit['body']) => void} pose `body.zones` 直接指到自己那一份，不要抄一份。多容易被發現也填在這裡：`body.poses`＝現在的姿態（配 `signature.states`），`body.aux.top`＝現在最高的地方離 `pos` 幾公尺（桅桿、潛望鏡），沒填用外框頂
 * @property {(s: any) => void} [toFine] @property {(s: any) => void} [toCoarse]
 * @property {(s: any) => any} [save] @property {(json: any, x: { spec: any, tables: any }) => any} [restore] 沒給就照抄。`x`＝和 `create` 收到的同一份兵器表與資料表：不必存進檔的（分區清單、砲座、沉沒檔）還原時從這裡拿
 * @property {readonly string[]} [actions] 這種座位用到的每一種寫法，照座位檔：`zone.next`、`special:stunt`、`auto:level`；同一個動作的兩個參數各一筆 @property {(s: any, ref: string, out: any) => void} [keys] 填 `KeyState`：`why`（`none`＝沒有或輪不到）、`at`、`pick`、`next`、`on`。`out.store`＝這個鍵用哪一種彈，剩幾發、裝填、補彈由核心填；`out.contact`＝要打的是情報的哪一筆，已經不在情報裡的由核心填 `no-target`
 * @property {(s: any, ammo: Readonly<Record<string, number>>) => void} [stores] 身上剩幾發：開場、開火、丟掉、補彈以後各叫一次，算掛載多重、挑還有的那一種。不要留著那一包，要的數字抄走
 * @property {(s: any, what: 'power' | 'light' | 'zone' | 'hangar', value: any, step: number) => void} [set] 時間表叫的；`step`＝恢復從第幾步開始數，分區用 `damage.js` 的 `setZone()` 改；`hangar`＝搭載的那一格變了（`empty` `planes` `armed`）
 */
/** 武器拿到的目標：情報裡的位置、速度與看得出來的類別，不是真的單位（電腦射的是情報估計的，玩家親手的肉眼看得到時才準） @typedef {import('./intel.js').Mark} Mark */
/** 武器拿到的彈：怎麼飛要用的那幾格；射誰、多遠、什麼角度、離誰多近留在核心 @typedef {import('./shots.js').Round} Round */
/** 武器看得到的「誰射的」 @typedef {Pick<Unit, 'id' | 'unit' | 'cls' | 'side' | 'index' | 'body'> & { gun: import('./guns.js').Barrel | null }} Crew `gun`＝哪一座砲，`at` 是世界座標；沒寫的是 null，照單位的中心 */
/** 一種武器 @typedef {object} Weapon
 * @property {(spec: any, from: Crew, to: Mark | null, world: World) => string} [canFire] `""`＝可以
 * @property {(spec: any, from: Crew, to: Mark | null, aim: any, rng: number[], shot: Round) => void} spawn 填 `pos` `vel` 與還能飛幾步 `dies`（步數）
 * @property {(spec: any, shot: Round, to: Mark | null, world: World) => void} step 改 `pos` `vel`。`to`＝會追的（`guidance`、飛彈）才有：導引頭看得到就準，被擋住照射的那一方的情報，都沒有就照最後的往前推；`to.from` 說是哪一種。跟丟以後一直是 `guess`，不會重新認出原來那一個
 * @property {(spec: any, shot: Round, touch: Omit<import('./shots.js').Touch, 'shot'> & { shot: Round }, to: Unit | null, rng: number[]) => Partial<Damage> & { dud?: boolean }} onHit `to`＝真的碰到的那一個
 */
/** 感測：填 `intel.list`（情報，沒有單位編號）與 `intel.who`（情報編號 → 真的是誰，只有核心看；`uid` 是 0、`shot` 有值的是飛著的彈）；`tracks` 是感測自己記的 @typedef {{ list: any[], who: Record<string, { uid: number, shot?: number, eye: boolean, told: string, was?: string | true }>, next: number, tracks: Record<string, any> }} Side */
/** @typedef {{ step: (x: { side: string, index: number, intel: Side, units: readonly Unit[], hostile: (a: string, b: string) => 'enemy' | 'ally' | 'neutral', spec: any, world: World, env: any, step: number, rng: number[], dice: () => number, friendlyId: string, shots: readonly Shot[], unit: (id: number) => Unit, skill: import('../public.d.ts').AiSkill, alertOf: (u: Unit) => string }) => void }} Sense */
/**
 * @typedef {object} Parts
 * @property {Record<string, Behavior>} behaviors 動法的 `kind`，或兵器的 `class` → 行為
 * @property {Record<string, Weapon>} weapons 武器的 `class` → 武器
 * @property {{ create: (x: { setup: BattleSetup, live: any, env: any, step: () => number }) => World }} world
 * @property {Sense} [sense] 沒給＝誰都看不到誰
 * @property {string} engine 引擎版本 @property {string} content 這一場內容的雜湊
 * @property {import('../public.d.ts').Limits} [limits]
 * @property {() => number} [now] 真實毫秒，只拿來看一格算了多久 @property {boolean} [freeze] 快照凍起來，測試用
 * @property {boolean} [marks] 每 600 步記一次整場雜湊，給測試與重播核對；那一步會多好幾毫秒，**正式遊玩要給 `false`**。不影響模擬
 */

/** @param {Parts} parts @param {any} spec @returns {Behavior} */
export const behaviorOf = (parts, spec) => parts.behaviors[spec.move?.[0]?.kind] ?? parts.behaviors[spec.class];
/** 走遍一包資料裡每一個物件 @param {any} v @param {(o: any) => void} f */
export function walk(v, f) { if (Array.isArray(v)) for (const x of v) walk(x, f); else if (v && typeof v === 'object') { f(v); for (const x of Object.values(v)) walk(x, f); } }
/** 條件裡的每一片葉子 @param {any} c @param {(name: string, a: any) => void} f */
export function eachLeaf(c, f) {
  if (!c) return; const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null); if (l) { for (const x of l) eachLeaf(x, f); return; } if (c.not) return eachLeaf(c.not, f);
  const k = Object.keys(c)[0], a = c[k]; f(k, a); if (k === 'sequence') for (const s of a.steps) eachLeaf(s, f); if (k === 'undetected' && a?.until && a.until !== 'end') eachLeaf(a.until, f);
}
/** 只看現在這一段的條件，先後固定（存檔靠這個先後）。整條鏈的任務與中間段的不在這裡，由 `across.js` 連前面的段一起看 @param {any} setup @param {any} role @param {any} mode */
export function conditionsOf(setup, role, mode) {
  const g = setup.goal?.whole || setup.goal?.mid ? {} : setup.goal ?? {}, lost = role?.onPlayerLost, bars = /** @type {any[]} */ ([]); walk(setup.events, o => { if (o.bar) bars.push(o.bar.show); });
  return [g.win, g.lose, ...(g.stars ?? []), ...(g.partial ?? []).map((/** @type {any} */ p) => p.when), setup.endWhen, ...setup.events.map((/** @type {any} */ e) => e.when), setup.bar?.show, ...bars, lost?.needs, lost?.until === 'end' ? null : lost?.until, ...[role?.onDry ?? []].flat().map((/** @type {any} */ d) => d.when), ...highs(role, mode).map(h => h.c.when)].filter(Boolean);
}
/** 招牌瞬間與第二高潮 @param {any} role @param {any} mode @returns {{ which: 'highlight' | 'second', c: any }[]} */
export const highs = (role, mode) => /** @type {any} */ ([['highlight', role?.highlight ?? mode.highlight], ['second', role?.second ?? mode.second]].filter(x => x[1]?.when).map(([which, c]) => ({ which, c })));

/** 用到還沒做的，一樣一行；空的才開得了場 @param {any} setup @param {Parts} parts @param {any} role @param {any} mode @returns {string[]} */
export function notYet(setup, parts, role, mode) {
  const out = /** @type {string[]} */ ([]), units = setup.tables.units ?? {};
  if (setup.lanes?.length) out.push('來襲走廊 lanes（CAP-11）'); if (setup.scale?.length) out.push('無雙的進場表 scale（CAP-95）');
  for (const g of setup.groups) { if (g.presence === 'backdrop' || g.more?.promote) out.push(`${g.id}：背景單位（CAP-17）`); }
  for (const id of new Set([...setup.groups, ...setup.roles.filter((/** @type {any} */ r) => !r.shareWith)].map(g => g.unit))) { const s = units[id]; if (!s) out.push('兵器表沒有 ' + id); else if (!behaviorOf(parts, s)) out.push(`${id}：沒有 ${s.move?.[0]?.kind ?? s.class} 這種行為`); }
  for (const [id, w] of Object.entries(setup.tables.weapons ?? {})) if (/** @type {any} */ (w).class !== 'store' && !parts.weapons[/** @type {any} */ (w).class]) out.push(`${id}：沒有 ${/** @type {any} */ (w).class} 這種武器`);
  if (role?.onPlayerLost?.do === 'next-unit' && role.onPlayerLost.when === 'now') out.push('玩家沒了當場換一架 next-unit（CAP-06 的後半）');
  walk([setup.groups, setup.events, setup.roles, setup.choices], o => { if (LATER.includes(o.do)) out.push('命令 ' + o.do); });
  for (const e of setup.events) for (const a of [e.do].flat()) if (!Object.keys(a).some(k => ACTS.includes(k))) out.push(`${e.id}：時間表動作 ${Object.keys(a)[0]}`);
  for (const c of setup.choices) for (const o of c.options) for (const e of o.effect ?? []) if (e.set || e.add || e.remove || e.goto) out.push(`${c.id}：戰鬥中的選項只能下命令或做時間表的動作`);
  const g = setup.goal ?? {}, kinds = (/** @type {string} */ k) => { if (NOT_YET[k]) out.push(`條件 ${k}（${NOT_YET[k]}）`); else if (!READY.includes(k)) out.push('不認得的條件 ' + k); };
  for (const c of [...setup.watch ?? [], g.win, g.lose, ...(g.stars ?? []), ...(g.partial ?? []).map((/** @type {any} */ p) => p.when), ...(g.watch ?? [])]) eachLeaf(c, kinds);
  for (const c of conditionsOf(setup, role, mode)) eachLeaf(c, (k, a) => { kinds(k); if (a?.segment !== undefined || a?.eachSegment !== undefined) if (a.segment !== setup.run.path.at(-1)?.seg) out.push(`條件 ${k} 問別的段：收場、時間表、段自己的任務只看得到這一段`); });
  return [...new Set(out)];
}
