// 引擎公開接口・初稿（0-5c 彙整）。只有宣告，沒有程式。落地成 engine/public.d.ts 以後歸 07。
//
// 怎麼看：
//   【07】【08】＝這一段由 0-5a、0-5b 定案，這裡先照骨架與手冊4 放名稱，讓型別過得了；對不上時以那一份為準。
//   【何時】＝什麼時候可以叫；【失敗】＝叫錯或做不到時會怎樣。沒寫【失敗】＝不會失敗。
// 通則：
//   1. modes/、seats/ 只准引用這個檔，彼此不引用。
//   2. 帶 readonly 的都是唯讀；快照只在收到的那一次呼叫裡有效，要留就自己抄。
//   3. 不能用時回傳原因代號（字串），不丟例外；丟例外＝程式錯，由外殼接住，照「失敗表」處理（09-shell-look.md 第 36 題）。
//   4. 單位一律公尺、秒、公斤、弧度；檔案裡的角度是度（欄位名有 Deg）。

// ════════ 0 基本 ════════
export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
/** 固定步編號，從 0 起。步長見 `BattleClock.stepSec` */
export type Step = number;
export type Vec3 = readonly [x: number, y: number, z: number];
export type Quat = readonly [x: number, y: number, z: number, w: number];
/** 一場之內唯一，不重用 */
export type UnitId = number;
export type ShotId = number;
export type GroupId = string;
export type ZoneId = string;
export type SideId = string;
/** 內容檔的代號，例如兵器、武器、場景。引擎不看內容 */
export type RefId = string;
/** 語言檔的代號。引擎與零件只傳代號，不傳字 */
export type TextId = string;
/** 帶進句子的值；鍵名後面的型別由語言檔規定（08 第 28 題） */
export type TextArgs = Readonly<Record<string, number | string>>;
/** 為什麼不能用。`""`＝能用；`"none"`＝這個單位沒有、或現在輪不到它，那一格留空或換下一個；其他＝鍵變暗，語言檔 `why.<動作>.<原因>` 是那句話 */
export type WhyCode = "" | "none" | (string & {});
/** 效果編號 `族.種類` */
export type FxId = `${FxFamily}.${string}`;
export type FxFamily = "blast" | "fire" | "smoke" | "splash" | "debris" | "dust" | "muzzle" | "trail" | "leak" | "break" | "collapse" | "glow";

// ════════ 1 交戰的進與出 【07】 ════════
export type Arms = "historic" | "breakthrough";
export type RampageLevel = 0 | 2 | 3;
export type Difficulty = "easy" | "normal" | "real";
export type ModeId = "strike" | "air" | "sub" | "gunnery" | "landing" | "bombing" | "armor" | (string & {});

export interface BattleSetup {
  readonly campaign: RefId; readonly scene: RefId; readonly chain: RefId; readonly seg: RefId;
  readonly role: RefId; readonly arms: Arms; readonly rampage: RampageLevel; readonly difficulty: Difficulty;
  readonly loadout: Json; readonly challenges: readonly RefId[]; readonly seed: number;
  readonly play: ModeId; readonly seat: SeatId; readonly preset: string;
  /** 這一場實際用的名額；`base/` 量完寫進來，core 只照用 */
  readonly slots: SlotCounts;
  /** 上一段帶進來的 */
  readonly carry: Json;
  /** 其餘（分隊、時間表、世界…）由 0-5a 第 17 題定 */
  readonly [more: string]: Json | SlotCounts | undefined;
}
export interface SlotCounts {
  readonly factor: number;
  readonly ship: number; readonly air: number; readonly vehicle: number; readonly fixed: number; readonly squad: number;
  readonly attackers: { readonly ship: number; readonly air: number; readonly vehicle: number; readonly fixed: number };
  readonly inflight: { readonly missile: number; readonly bomb: number; readonly torpedo: number };
}
export interface BattleResult {
  readonly outcome: "win" | "lose" | "partial";
  /** 為什麼：語言檔代號與數字，結算那一句用 */
  readonly because: { readonly text: TextId; readonly args: TextArgs };
  readonly stars: readonly [StarResult, StarResult, StarResult];
  readonly carry: Json;
  /** 玩法零件 `ModeRules.end()` 交回來的，給結算頁那張圖用 */
  readonly mode: Json;
  readonly [more: string]: unknown;
}
export interface StarResult { readonly ok: boolean; readonly have?: number; readonly need?: number }

// ════════ 2 快照與事件 【07】 ════════
/** 某一固定步的唯讀畫面快照。畫面各塊只讀它，不碰模擬 */
export interface Snapshot {
  readonly step: Step;
  /** 這一段打了幾秒（模擬時間） */
  readonly t: number;
  /** 現在的時間倍率；0＝停住 */
  readonly rate: number;
  readonly units: ReadonlyMap<UnitId, UnitView>;
  readonly shots: ReadonlyMap<ShotId, ShotView>;
  readonly player: PlayerView;
  /** 玩家這一方的共同情報。抬頭顯示、地圖、提示只准讀這一份，不准拿 `units` 裡的敵人來畫標記 */
  readonly intel: Intel;
  readonly rampage: RampageView | null;
  readonly bar: BarView | null;
}
export interface UnitView {
  readonly id: UnitId; readonly unit: RefId; readonly group: GroupId; readonly side: SideId;
  readonly pos: Vec3; readonly rot: Quat; readonly vel: Vec3;
  /** 分區 → 三態與火勢 */
  readonly zones: Readonly<Record<ZoneId, { readonly state: "ok" | "suppressed" | "destroyed"; readonly fire: number }>>;
  readonly life: "ok" | "danger" | "doomed" | "dying" | "gone" | "aground";
  /** 會動的部位（砲塔、起落架、舵面…）：節點名 → 角度或 0–1 */
  readonly parts: Readonly<Record<string, number>>;
  /** 給沉沒演出的狀態；不是船就沒有 */
  readonly sink?: Json;
}
export interface ShotView { readonly id: ShotId; readonly weapon: RefId; readonly by: UnitId; readonly pos: Vec3; readonly vel: Vec3; readonly etaSec?: number }
export interface PlayerView {
  readonly unit: UnitId | null;
  /** 哪幾件事目前由電腦管 */
  readonly auto: readonly AutoPart[];
  /** 座位檔用到的每一個動作現在的樣子。由行為模組與武器算，按鍵零件照畫，不自己猜 */
  readonly keys: Readonly<Partial<Record<ActionId, KeyState>>>;
  readonly target: { readonly unit: UnitId; readonly zone?: ZoneId } | null;
  readonly stat: Readonly<Record<string, number>>;
}
export interface KeyState {
  /** 和 `BattlePort.why()` 同一個值 */
  readonly why: WhyCode;
  /** 語言檔 `key.<動作>@<變體>` 的變體；沒寫用沒有 @ 的那一條 */
  readonly at?: string;
  /** 鍵的第二行 */
  readonly sub?: { readonly n?: number; readonly of?: number; readonly inf?: boolean; readonly sec?: number; readonly text?: TextId };
  /** 裝填圓環 0–1；1＝好了 */
  readonly reload?: number;
  /** 開關類：現在開著嗎 */
  readonly on?: boolean;
  /** 連按切換類：現在選到哪一個、下一個是哪一個 */
  readonly pick?: string; readonly next?: string;
}
export interface RampageView { readonly left: number; readonly batch: number; readonly batches: number | null; readonly nextSec: number | null; readonly waiting: boolean; readonly combo: number }
export interface BarView { readonly text: TextId; readonly args: TextArgs; readonly have: number; readonly need: number; readonly ticks: readonly number[] }
export interface Intel {
  readonly contacts: readonly Contact[];
}
export interface Contact {
  readonly unit: UnitId; readonly level: "unknown" | "suspect" | "confirmed";
  readonly pos: Vec3; readonly errM: number; readonly ageSec: number;
  readonly threat?: { readonly target: UnitId; readonly part?: ZoneId; readonly etaSec: number };
}

/** 事件共同欄位（手冊4 3.13）。最終格式與哪些可以丟由 0-5a 第 21 題定 */
export interface EventBase {
  readonly step: Step;
  readonly who?: UnitId; readonly target?: UnitId; readonly by?: UnitId;
  readonly weapon?: RefId; readonly shot?: ShotId;
  /** 為什麼 */ readonly cause?: string;
  /** 算誰的功勞 */ readonly credit?: UnitId;
  /** 玩家自己按出來的（不是電腦管的砲、不是僚機）；效果照它演最完整的 */ readonly hand?: true;
  /** 有畫面的才有 */ readonly impact?: Impact;
}
/** 每一種事件的 `data`。`EventData[K]` 沒有內容寫成空物件 */
export interface EventData {
  // —— 有畫面的
  /** 砲口位置＝那個單位的 `muzzle` 節點；連發的合併成一筆，`count` 是這一筆幾發 */
  fire: { readonly calMm: number; readonly count: number; readonly muzzle: string };
  hit: { readonly zone?: ZoneId; readonly damage: number };
  blast: { readonly source: "shot" | "timeline" | "cookoff" };
  miss: { readonly distM: number; readonly why: WhyCode };
  ignite: { readonly zone: ZoneId; readonly fire: number };
  "fire-level": { readonly zone: ZoneId; readonly fire: number };
  "cookoff-start": { readonly zone: ZoneId; readonly sec: number };
  "cookoff-cancel": { readonly zone: ZoneId };
  chain: { readonly from: ZoneId; readonly to: ZoneId };
  crack: { readonly stage: "start" | "tear" | "split"; readonly cut: string };
  capsize: { readonly side: "port" | "starboard" };
  submerge: { readonly part: "bow" | "stern" | "whole" };
  crash: { readonly into: "sea" | "ground" | "unit" };
  collapse: { readonly zone: ZoneId };
  // —— 狀態
  zone: { readonly zone: ZoneId; readonly state: "ok" | "suppressed" | "destroyed" };
  life: { readonly life: UnitView["life"]; readonly manner?: string };
  spawn: { readonly batch?: number };
  leave: { readonly why: "withdraw" | "backdrop" | "out-of-bounds" };
  contact: { readonly level: Contact["level"]; readonly to: SideId };
  alert: { readonly level: string };
  // —— 流程
  condition: { readonly id: string; readonly have: number; readonly need: number; readonly ok: boolean };
  /** 招牌瞬間與第二高潮做到一次。照 `mode.json` 的 highlight、second 由 core 判，玩法零件不自己發 */
  signature: { readonly id: string; readonly which: "highlight" | "second"; readonly n: number };
  report: { readonly text: TextId; readonly args: TextArgs; readonly priority: PromptPriority };
  choice: { readonly id: string; readonly picked?: string };
  "player-lost": { readonly then: "end" | "next-unit" | "ai-takeover" | "watch" };
  "seat-in": { readonly seat: SeatId; readonly preset: string };
  rate: { readonly rate: number; readonly by: RateSource };
  "mode-signal": { readonly id: string; readonly data: Json };
  end: { readonly outcome: BattleResult["outcome"] };
}
export type EventKind = keyof EventData;
export type SimEvent = { [K in EventKind]: EventBase & { readonly kind: K; readonly data: EventData[K] } }[EventKind];

// ════════ 3 模擬交給效果的物理量（第 47 題） ════════
export type Medium = "air" | "surface" | "under" | "ground" | "skin" | "inside";
export type HitResult = "burst" | "pen" | "no-pen" | "ricochet" | "dud" | "near-miss" | "through";
export type HitWeapon = "gun" | "bomb" | "rocket" | "missile" | "torpedo" | "depth" | "shell" | "flak" | "ram" | "cook-off";
export type MatName = "steel" | "wood" | "concrete" | "sand" | "coral" | "soil" | "mud" | "rock" | "grass" | "water" | "fuel" | "none";
export interface Impact {
  /** 用哪個效果；沒給就照 `defaults.json` 查 */
  readonly fx?: FxId;
  readonly at: Vec3; readonly vel: Vec3; readonly normal: Vec3;
  /** 換算成 TNT 幾公斤；沒有爆炸是 0。無雙加大範圍 k 倍時，這裡已經乘過 k³ */
  readonly chargeKg: number;
  readonly weapon: HitWeapon; readonly result: HitResult; readonly medium: Medium; readonly mat: MatName;
  readonly depthM: number; readonly radiusM: number;
  readonly massKg?: number; readonly fuelKg?: number; readonly fire?: number;
  /** 效果自己的亂數種子，用事件編號算 */
  readonly seed: number;
}

// ════════ 4 時間、存檔、紀錄 ════════
export interface BattleClock { readonly stepSec: number; readonly step: Step; readonly rate: number }
/** 誰在要求改倍率。每一種各有自己的範圍，放 `Limits.guard.rate`，不是全部看座位 */
export type RateSource = "pause" | "seat" | "mode" | "coach" | "choice" | "kill-cam" | "cine" | "contact";
export interface RateRequest {
  readonly by: RateSource; readonly want: number;
  /** 最多維持幾秒（真實時間）；沒寫＝到收回為止 */
  readonly forSec?: number;
  /** 最後幾秒慢慢回到原速 */
  readonly easeSec?: number;
}
/** 交戰存檔的內容 【07 第 20 題】；外殼與 `save/` 只當成一包搬 */
export interface SaveState { readonly engine: string; readonly schema: number; readonly step: Step; readonly setup: BattleSetup; readonly bytes: Uint8Array }
/** 輸入紀錄 【07 第 22 題】 */
export interface InputLog { readonly head: Json; readonly entries: readonly InputEntry[] }
export type InputEntry =
  | { readonly step: Step; readonly kind: "action"; readonly a: ActionId; readonly v?: ActionValue; readonly up?: true }
  | { readonly step: Step; readonly kind: "rate"; readonly rate: number; readonly by: RateSource }
  | { readonly step: Step; readonly kind: "choice"; readonly id: string; readonly picked: string }
  | { readonly step: Step; readonly kind: "seat" | "transit" | "slots" | "command"; readonly v: Json };

// ════════ 5 外殼看到的戰場核心 【07】 ════════
/** 外殼開一場之後拿到的東西。座位包與玩法零件拿不到它，只拿得到各自的 api */
export interface BattlePort {
  readonly clock: BattleClock;
  /** 【何時】外殼的主迴圈。真實過了幾秒 → 跑幾步。【失敗】模擬丟例外：外殼存下輸入紀錄、停這一段、給「重來這一段」 */
  advance(realSec: number): void;
  /** 【何時】每一格畫面一次，`advance` 之後 */
  snapshot(): Snapshot;
  /** 【何時】`advance` 之後；取走這一格累積的事件，照發生順序 */
  drain(): readonly SimEvent[];
  /** 動作排進下一步。【失敗】不能用：不排、回傳原因；仍記一筆「按了但不能用」給教學與測試，不進重播 */
  act(a: ActionId, v?: ActionValue, up?: true): WhyCode;
  why(a: ActionId): WhyCode;
  /** 【失敗】超出那一種來源的範圍：夾到範圍內。回傳的函式叫一次＝收回；重複叫沒事 */
  requestRate(r: RateRequest): () => void;
  answer(choiceId: string, picked: string): void;
  save(): SaveState;
  log(): InputLog;
  /** 【何時】收到 `end` 事件之後。【失敗】還沒結束：回傳 null */
  result(): BattleResult | null;
  close(): void;
}

// ════════ 6 動作、格子、座位檔、版面檔（第 37 題） ════════
/** 動作代號。和 `actions.json` 一字不差；只准新增，不准改名、不准刪 */
export type ActionId =
  // move
  | "steer" | "turn.bow-on" | "turn.beam-on"
  // power
  | "power.down" | "power.up" | "power.auto" | "power.pace" | "power.strafe" | "power.astern" | "power.stop" | "power.quiet" | "power.slow" | "power.half" | "power.full" | "cruise" | "sprint" | "flap" | "brake.air" | "brake.dive" | "stance.prone" | "stance.crouch" | "stance.stand" | "stance.vault"
  // nav
  | "depth.0" | "depth.1" | "depth.2" | "depth.3" | "sail.hold" | "sail.zigzag" | "sail.broadside" | "sail.follow"
  // main
  | "fire.main"
  // second
  | "drop.main" | "drop.tank" | "fire.second" | "assign.heavy"
  // third
  | "fire.third" | "bay" | "lead.auto"
  // fourth
  | "fire.fourth" | "fire.mode" | "sight.source" | "fuze" | "battery.next" | "call"
  // save
  | "save"
  // aim
  | "aim.set" | "aim.hold" | "aim.follow" | "aim.correct" | "dive" | "sea-skim" | "steady" | "link.join" | "link.steer"
  // ammo
  | "ammo.next" | "pattern.next" | "zone.next" | "zone.side" | "guns.next"
  // weaponcam
  | "cam.weapon"
  // look
  | "view.sight" | "sonar.ping" | "view.home" | "view.target" | "view.fore" | "view.port" | "view.aft" | "view.starboard"
  // sys
  | "sys.pause" | "sys.map" | "auto" | "target.next" | "target.main" | "special"
  // deck
  | "gear" | "flap.set" | "hook" | "launch" | "save.goaround" | "auto.finish" | "ship.next" | "deck.leave"
  // tmp
  | "tmp.return" | "tmp.ident" | "tmp.ditch" | "tmp.skip" | "tmp.watch" | "tmp.retry" | "tmp.result" | "tmp.again"
  // gesture
  | "look" | "aim.drag" | "target.pick" | "course.set"
  ;
/** 記進輸入紀錄的值：選到哪一個、連續值、或世界裡的一個方向或位置。不含螢幕座標 */
export type ActionValue = number | string | readonly number[] | SteerValue | { readonly unit: UnitId; readonly zone?: ZoneId } | { readonly shot: ShotId; readonly dir?: Vec3; readonly as?: WeaponCamStyle };
/** 轉向的值：已經過死區、曲線、靈敏度與反轉。x 右為正、y 抬頭為正；`circle` 用 dir（世界方向） */
export interface SteerValue { readonly as: "stick" | "direct" | "tilt" | "circle" | "helm"; readonly x: number; readonly y: number; readonly dir?: Vec3 }
/** 座位檔裡的寫法：`"動作"` 或 `"動作:參數"` */
export type ActionRef = ActionId | `${ActionId}:${string}`;
/** 按下去做什麼。goto＝第一下只切到那個畫面，已經在那個畫面才真的做 */
export type KeyDo = ActionRef | { readonly do: ActionRef; readonly goto: ViewId };
/** first＝由上往下第一個 `why()` 不是 "none" 的；cycle＝每按一下換下一個 */
export type KeyBind = KeyDo | { readonly first: readonly KeyDo[] } | { readonly cycle: readonly KeyDo[] };

export type Cell =
  | "STICK" | "HELM" | "HELM.1" | "HELM.2" | "P1" | "P2" | "P3" | "P4" | "D1" | "D2" | "D3" | "D4"
  | "W1" | "W2" | "W3" | "W4" | "W5" | "W6" | "W7" | "W8" | "V1" | "V2" | "V3" | "V4" | "V5"
  | "S1" | "S2" | "S3" | "S4" | "S5";
export type HudCell = "MAP" | "TAPE" | "PIP" | "STAT" | "BAR" | "RULER" | "HINT" | "AIM";
export type ActionCat = "move" | "power" | "nav" | "main" | "second" | "third" | "fourth" | "save" | "aim" | "ammo" | "weaponcam" | "look" | "sys" | "deck" | "tmp" | "gesture";
export interface ActionDef {
  readonly id: ActionId; readonly cat: ActionCat; readonly cells: readonly (Cell | HudCell | "FREE")[];
  readonly input: "press" | "hold" | "toggle" | "long" | "axis" | "drag" | "pick";
  /** 紀錄記什麼：發生在哪一步、選到哪一個、連續值、只在介面 */
  readonly log: "edge" | "value" | "axis" | "ui" | "axis-if-aim";
  readonly zh: string;
  /** 參數是固定幾種時列出來；`args` 是其他參數的說明 */
  readonly values?: readonly string[]; readonly args?: string;
  /** 按住 0.4 秒改做哪一個 */
  readonly hold?: ActionId;
  /** phase＝只准在階段鍵組；hint＝只准在提示條 */
  readonly only?: "phase" | "hint";
}

export type SeatId = "air" | "bomber" | "sub" | "ship" | "tank" | "infantry" | (string & {});
export type ViewId = string;
export type AimModel = "separate" | "view";
export type AutoPart = "helm" | "guns" | "aa" | "formation";
export interface SeatFile {
  readonly schema: number; readonly seat: SeatId; readonly preset: string;
  /** 從同一個座位包的哪個預設改起；物件逐格蓋、清單整個換、null＝拿掉。最多兩層，展開後才給程式 */
  readonly extends?: string;
  /** 只留位置、還沒有畫面 */
  readonly reserve?: true;
  readonly mover?: "stick" | "helm" | "helm2" | "none";
  readonly aimModel?: AimModel;
  readonly layouts?: readonly LayoutId[]; readonly defaultLayout?: LayoutId;
  readonly keys?: Readonly<Partial<Record<Cell, KeyBind | null>>>;
  readonly phases?: Readonly<Record<string, Readonly<Partial<Record<Cell, KeyBind>>>>>;
  readonly auto?: readonly AutoPart[];
  readonly views?: readonly SeatView[];
  /** `view.sight` 依序切到哪幾個畫面；單位沒有那個裝備的跳過 */
  readonly sight?: readonly ViewId[];
  readonly startView?: ViewId;
  readonly reticle?: readonly string[]; readonly assists?: readonly string[];
  readonly stat?: readonly string[]; readonly bar?: "campaign" | null; readonly ruler?: "altitude" | "range" | null;
  /** 換目標先給誰；沒寫＝離準星最近 */
  readonly targetOrder?: "attacking-escorted" | "most-urgent";
  /** 這個座位自己可以請求的倍率 */
  readonly timeScale?: readonly [min: number, max: number];
  readonly coach?: string;
}
/** `extends` 展開之後；程式只看得到這一種 */
export type SeatSpec = Required<Omit<SeatFile, "extends" | "reserve" | "startView" | "targetOrder">> & Pick<SeatFile, "reserve" | "startView" | "targetOrder">;
export interface SeatView {
  readonly id: ViewId; readonly camera: "chase" | "cockpit" | "orbit" | "scope" | "fixed";
  readonly aimModel?: AimModel; readonly reticle?: string; readonly keys?: Readonly<Partial<Record<Cell, KeyBind>>>;
  readonly filter?: "thermal";
  /** 單位要有這樣裝備才有這個畫面 */
  readonly needs?: string;
}
export type LayoutId = "classic" | "unified";
/** 數字，或只含加減乘除、min、max、aw ah sw sh il ir ib、別格的 .l .t .w .h 的算式 */
export type Len = number | string;
export interface SpotRect {
  readonly l?: Len; readonly r?: Len; readonly t?: Len; readonly b?: Len; readonly st?: Len; readonly sb?: Len;
  readonly cx?: number; readonly cy?: number; readonly w: Len; readonly h: Len;
  readonly round?: true; readonly mover?: string; readonly over?: "aim";
}
export interface LayoutFile {
  readonly schema: number; readonly id: LayoutId; readonly for: readonly SeatId[]; readonly spots: Readonly<Record<string, SpotRect>>;
  /** 預設 → 鍵組 → 位置放哪一格。字串＝和那個預設相同 */
  readonly maps: Readonly<Record<string, string | Readonly<Record<string, Readonly<Record<string, string | readonly string[] | null>>>>>>;
  readonly [more: string]: unknown;
}

// ════════ 7 玩法零件（第 36 題） ════════
/** `modes/<類型>/rules.js` 的輸出。模擬那一半：不碰畫面、不用瀏覽器也能跑、不用自己的亂數、狀態全放 S */
export interface ModeRules<S extends Json = Json> {
  readonly id: ModeId;
  /** 這個零件多加的條件。通用條件由 0-5b 第 27 題定、core 執行，不在這裡重做 */
  readonly conditions: Readonly<Record<string, ConditionRule>>;
  /** 【何時】開這一段、第 0 步之前一次；還原存檔時不叫，直接拿存的 S */
  start(ctx: RuleCtx): S;
  /** 【何時】那一步所有事件都定案之後，一件一次。直接改 state */
  onEvent?(ctx: RuleCtx, state: S, ev: SimEvent): void;
  /** 【何時】模擬時間每 0.25 秒一次，不是每步 */
  tick?(ctx: RuleCtx, state: S): void;
  /** 【何時】勝負定案後一次。回傳給結算頁畫圖的資料 */
  end(ctx: RuleCtx, state: S): Json;
}
export interface ConditionRule<P extends Json = Json, S extends Json = Json> {
  /** 【何時】檢查工具與開場各一次。參數錯就回傳一句說明，沒錯回傳 null */
  check(params: P): string | null;
  start(ctx: RuleCtx, params: P): S;
  onEvent?(ctx: RuleCtx, params: P, state: S, ev: SimEvent): void;
  tick?(ctx: RuleCtx, params: P, state: S): void;
  /** 純讀，隨時可叫。`failed`＝已經不可能成立 */
  read(params: P, state: S): { readonly ok: boolean; readonly have: number; readonly need: number; readonly failed?: boolean };
}
/** 規則那一半能叫的。看得到真實狀態，所以只准拿來判條件，不准拿來下命令或給提示 */
export interface RuleCtx {
  readonly setup: BattleSetup; readonly clock: BattleClock; readonly units: Snapshot["units"]; readonly player: UnitId | null;
  /** 兩個單位最近的外殼距離 */
  distance(a: UnitId, b: UnitId): number;
  unitsOf(group: GroupId): readonly UnitId[];
  /** 給自己的畫面那一半一個訊號，會變成 `mode-signal` 事件 */
  signal(id: string, data: Json): void;
}
/** `modes/<類型>/view.js` 的輸出。畫面那一半：可以沒有 */
export interface ModeViewModule { readonly id: ModeId; create(api: PartApi): ViewPart }

// ════════ 8 生命週期與兩種零件共用的 api（第 36、37、41 題） ════════
/** 順序固定：load → start →（onEvent、frame）× N → end → dispose。每一步只叫一次，frame 與 onEvent 除外 */
export interface ViewPart {
  /** 【何時】載入頁。【失敗】拒絕（reject）：載入頁顯示原因與「重試」，這個零件不會被 start */
  load(): Promise<void>;
  /** 【何時】第一格畫面之前；還原存檔時也叫，拿還原那一刻的快照 */
  start(snap: Snapshot): void;
  /** 【何時】每一格畫面，在 frame 之前，事件照發生順序 */
  onEvent(ev: SimEvent): void;
  frame(f: FrameInfo): void;
  end(result: BattleResult): void;
  /** 【何時】換段、離開、失敗後都會叫。只准清自己的狀態；用 api 要來的東西由 `scope` 自動收 */
  dispose(): void;
}
export interface FrameInfo {
  readonly snap: Snapshot;
  /** 上一格到這一格過了幾秒（真實時間），最多 0.1 */
  readonly dt: number;
  /** 畫面內插 0–1 */
  readonly alpha: number;
}
export interface PartApi {
  readonly setup: BattleSetup;
  readonly settings: Settings;
  /** 用 api 要來的檔、聲音、畫面零件都掛在這裡；dispose 之後全部放掉 */
  readonly scope: Scope;
  /** 語言檔取字。【失敗】沒有這一條：回傳代號本身並記一筆，不丟例外 */
  text(id: TextId, args?: TextArgs): string;
  prompt(p: Prompt): void;
  /** 做一個操控零件。種類與參數照手冊6「共用零件」 */
  widget(kind: WidgetKind, params: Json): Widget;
  sound(id: string, o?: SoundOpts): void;
  /** 請求時間倍率。座位包算 `"seat"`，範圍再夾到座位檔的 `timeScale`；玩法零件算 `"mode"`。回傳的函式＝收回；dispose 時自動收回 */
  requestRate(want: number, forSec?: number): () => void;
  /** 世界座標 → 螢幕；在背後回傳 null */
  project(p: Vec3): readonly [x: number, y: number] | null;
}
export type PromptPriority = 1 | 2 | 3 | 4;
export interface Prompt { readonly text: TextId; readonly args?: TextArgs; readonly priority: PromptPriority; readonly sec?: number; readonly tmp?: Extract<ActionId, `tmp.${string}`> }
export type WidgetKind =
  | "layout" | "key" | "segment" | "stick" | "slider" | "helm" | "look" | "aimDrag" | "reticle" | "lead" | "odds" | "path" | "weaponCam" | "scope" | "tape"
  | "map" | "stat" | "prompt" | "danger" | "choice" | "phase" | "coach" | "sheet" | "result" | "factCard" | "cards" | "choiceRow" | "keymap" | "loading" | "cineBar"
  | "input" | "haptic" | "report" | "bar" | "ruler" | "tag" | "retry" | "passBar" | "rangeArc" | "marks" | "waveBar" | "combo" | "scoreCells";
export interface Widget { set(params: Json): void; remove(): void }

// ════════ 9 座位包（第 37 題） ════════
/** `seats/<座位>/index.js` 的輸出。一個座位包一份程式，多個預設只差座位檔 */
export interface SeatModule { readonly seat: SeatId; create(spec: SeatSpec, api: SeatApi): Seat }
export interface Seat extends ViewPart {
  /** 【何時】每一格，frame 之後。回傳想看哪裡，不直接動鏡頭 */
  camera(f: FrameInfo): CameraIntent;
  /** 【何時】按鍵已經查過 why()、要送出之前。可以補上參數（方向、目標），不能改成別的動作。回傳 null＝不送 */
  resolve?(a: ActionId, v: ActionValue | undefined): ActionValue | null | undefined;
  /** 【何時】`V1`、goto 或回本位時。【失敗】丟例外：留在原來的畫面 */
  viewChanged?(view: ViewId): void;
}
export interface SeatApi extends PartApi {
  readonly view: ViewId;
  goto(view: ViewId): void;
  why(a: ActionId): WhyCode;
  /** 換鍵組。換完 1 秒內 W2、W3 不收。【失敗】座位檔沒有這一組：不換、記一筆 */
  phase(id: string | null): void;
}

// ════════ 10 鏡頭（第 38 題） ════════
export type WeaponCamStyle = "pip" | "full" | "off";
export interface CameraIntent {
  readonly mode: "chase" | "cockpit" | "orbit" | "scope" | "projectile" | "fixed" | "cine";
  /** 掛在哪：單位的節點、彈、或世界的一點 */
  readonly on: { readonly unit: UnitId; readonly node?: string } | { readonly shot: ShotId } | { readonly at: Vec3 };
  readonly offset: Vec3;
  /** 看哪裡：方向（弧度）或世界的一點 */
  readonly look: { readonly yaw: number; readonly pitch: number } | { readonly at: Vec3 };
  /** 地平線跟世界還是跟機身 */
  readonly up: "world" | "body";
  /** 橫向視角（度），放大倍率已經算進去 */
  readonly fovDeg: number;
  /** 跟上要多久（秒），0＝硬接 */
  readonly lagSec: number;
  /** 這一格直接切，不滑過去 */
  readonly cut?: true;
  readonly hideOwn?: true;
  readonly filter?: "thermal";
  /** 晃動倍率，預設照手冊9 的座位表 */
  readonly shake?: number;
}
/** 底座執行之後的真正鏡頭，效果與聲音讀它 */
export interface CameraView { readonly pos: Vec3; readonly rot: Quat; readonly fovDeg: number; readonly medium: "air" | "water"; readonly nearM: number; readonly farM: number }

// ════════ 11 聲音（第 39 題） ════════
export type SoundBus = "music" | "sfx" | "alert" | "voice";
export interface SoundOpts {
  readonly bus?: SoundBus;
  /** 沒寫＝貼在耳邊（介面音） */
  readonly at?: Vec3; readonly follow?: UnitId;
  readonly gain?: number; readonly pitch?: number; readonly loop?: boolean;
  /** 擠滿時誰先停：1 先停、3 不停 */
  readonly priority?: 1 | 2 | 3;
}

// ════════ 12 資產、釋放、記憶體（第 40–42 題） ════════
export type ScopeLevel = "app" | "chain" | "seg";
/** 一包「誰要的東西」。關掉時裡面全部減一次引用，減到 0 才可能真的放掉 */
export interface Scope {
  readonly level: ScopeLevel;
  model(id: RefId, want: ModelTier): Promise<ModelHandle>;
  json(id: string): Promise<Json>;
  audio(id: string): Promise<void>;
  onClose(fn: () => void): void;
  /** 【失敗】重複叫沒事；叫了之後再要東西會被拒絕 */
  close(): void;
}
export type ModelTier = "far" | "near" | "close" | "wreck" | "seat";
export interface ModelHandle {
  readonly id: RefId;
  /** 現在實際拿到哪一層；還沒載到時是比較粗的那一層，不會是空的 */
  readonly tier: ModelTier | "box";
  readonly points: ReadonlyMap<string, Vec3>;
}
export type MemoryKind = "texture" | "mesh" | "target" | "audio" | "sim" | "save" | "code";
export interface MemoryLedger {
  add(kind: MemoryKind, bytes: number, label: string): () => void;
  readonly total: number; readonly limit: number;
  /** 由外殼照順序登記一次：到八成時由上往下叫，每一個回傳放掉幾位元組 */
  onPressure(order: readonly { readonly id: string; free(needBytes: number): number }[]): void;
}

// ════════ 13 畫質（第 42 題） ════════
export type QualityTier = "auto" | "low" | "standard" | "fine" | "unlimited";
export type QualityPrefer = "quality" | "smooth";
/** 「誰先讓」的八步，順序只有一份（手冊4 規定 22） */
export type GiveStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** 每一個能讓的東西登記一個旋鈕；底座照順序轉，不知道它是什麼 */
export interface QualityKnob {
  readonly id: string; readonly step: GiveStep;
  /** 還能讓幾小步 */ left(): number;
  /** 讓一小步。【失敗】做不到就回傳 false，底座換下一個 */ give(): boolean;
  /** 加回一小步。要先在背景準備好才回傳 "done"，還沒好回傳 "wait" */ takeBack(): "done" | "wait" | "full";
}
export interface Limits {
  readonly view: Json; readonly slots: Json;
  readonly guard: { readonly memoryMB: number; readonly stepMs: number; readonly rate: Readonly<Record<RateSource, readonly [number, number]>> };
}

// ════════ 14 爆炸與特效（第 47 題） ════════
export interface FxHost {
  /** 【何時】每一格、畫面更新前。只收有畫面的事件，其他不理 */
  onEvents(evs: readonly SimEvent[], snap: Snapshot): void;
  frame(f: FrameInfo, cam: CameraView): void;
  /** 時間表的 `fx` 動作與場景接點用。【失敗】找不到編號：draft 用同一族的替身、完整檢查擋下、正式版用內建閃光，都記一筆 */
  play(id: FxId, at: Vec3, o?: { readonly sec?: number | null; readonly unit?: UnitId; readonly point?: string; readonly chargeKg?: number; readonly seed?: number }): FxHandle;
  readonly knob: QualityKnob;
  readonly cost: { readonly particles: number; readonly tris: number; readonly draws: number };
}
export interface FxHandle { stop(): void }

// ════════ 15 設定與紀錄（第 43 題） ════════
export type Level3 = "low" | "mid" | "high";
export type Volume = 0 | 1 | 2 | 3;
export interface Settings {
  readonly v: 1;
  readonly control: {
    readonly airLayout: LayoutId; readonly airInput: "stick" | "circle" | "tilt"; readonly stickAt: "fixed" | "finger"; readonly turnFeel: "arcade" | "real";
    readonly mirror: boolean; readonly gunDrag: "by-unit" | "on" | "off"; readonly gunRelease: "by-role" | "on" | "off"; readonly holdToToggle: boolean; readonly autoNextTarget: boolean;
    readonly sens: { readonly stick: Level3; readonly look: Level3; readonly scope: Level3; readonly turret: Level3; readonly tilt: Level3 };
    readonly invert: { readonly pitch: boolean; readonly look: boolean; readonly tilt: boolean };
  };
  /** 沒有那一條＝照角色與難度的起始值 */
  readonly assist: Readonly<Record<string, boolean>>;
  readonly hints: "by-difficulty" | "full" | "brief" | "alert";
  readonly view: {
    readonly quality: QualityTier; readonly prefer: QualityPrefer; readonly font: "s" | "l" | "xl"; readonly units: "metric" | "period"; readonly night: Level3;
    readonly weaponCam: WeaponCamStyle; readonly killSlow: boolean; readonly sinkCine: "full" | "brief" | "off";
  };
  readonly access: { readonly lessFlash: "system" | boolean; readonly lessShake: "system" | boolean; readonly colorBlind: boolean; readonly haptic: boolean; readonly soundText: boolean };
  readonly volume: Readonly<Record<SoundBus, Volume>>;
  readonly data: { readonly saver: boolean };
}
export interface RecordEntry {
  readonly key: string; readonly arms: Arms; readonly rampage: RampageLevel; readonly stars: 0 | 1 | 2 | 3; readonly score: number;
  readonly ammo: null | "standard" | "plus" | "infinite"; readonly assists: readonly string[]; readonly challenges: readonly string[]; readonly fictional: boolean; readonly engine: string;
  readonly comboMax?: number; readonly at: string;
}
export interface SaveStore {
  settings(): Settings;
  /** 改了立刻生效並存。【失敗】存不進去：這次開著的仍有效，設定頁寫「這支手機沒有存下來」 */
  setSettings(patch: Json): Settings;
  records(): readonly RecordEntry[];
  addRecord(r: RecordEntry): void;
  /** 進度：學過哪些動作、每一場上次選了什麼、圖鑑 */
  progress(): Json; setProgress(patch: Json): void;
  putBattle(slot: "auto" | "seg-start", s: SaveState): Promise<boolean>;
  /** 【失敗】沒有、壞掉、版本不合：回傳 null 與原因 */
  getBattle(slot: "auto" | "seg-start"): Promise<{ readonly save: SaveState | null; readonly why: WhyCode }>;
  exportCode(): Promise<string>;
  importCode(code: string): Promise<WhyCode>;
}

// ════════ 16 世界、行為、武器、內容檔 【07】【08】 ════════
// 只放骨架有的名稱。玩法零件與座位包用不到裡面；0-5a、0-5b 寫好後由 0-5d 換成真的。
export interface World { readonly draft: "0-5a 第 13 題" }
export interface Behavior { readonly draft: "0-5a 第 4–9 題" }
export interface Weapon { readonly draft: "0-5a 第 8、10、12 題" }
export interface Damage { readonly draft: "0-5a 第 8 題" }
export interface Controls { readonly draft: "0-5a 第 5 題" }
export interface Command { readonly draft: "0-5a 第 3 題" }
export interface CampaignFile { readonly draft: "0-5b 第 23 題" }
export interface UnitFile { readonly draft: "0-5b 第 24 題" }
export interface HullFile { readonly draft: "0-5b 第 25 題" }
export interface SinkFile { readonly draft: "0-5b 第 25 題" }
export interface ModeFile { readonly draft: "0-5b 第 27 題" }
export interface TerrainFile { readonly draft: "0-5b 第 31、46 題" }
