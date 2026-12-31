// 引擎公開接口（0-5c 彙整，0-5d 併入 0-5a 的型別，1-1 落地）。只有宣告，沒有程式。主人 07；怎麼改看 CONTRACT.md 第 9 節。
//
// 怎麼看：
//   【07】＝由 0-5a（docs/plans/07-engine.md）定案的段落；其餘由 0-5c（09-shell-look.md）定案。
//   【何時】＝什麼時候可以叫；【失敗】＝叫錯或做不到時會怎樣。【何時】寫在那一段介面的開頭是通則，某個函式不一樣才在它上面另外寫。沒寫【失敗】＝照【何時】叫就不會失敗，沒有的東西回傳空的或什麼都不做。
//   不在【何時】說的時候叫，是程式錯：開發版直接停並印出來；正式版不做、記一筆。
//   「好幾段的」＝鏈上有兩段以上，或打完還有航程與選擇：誰輸誰贏、累計怎麼疊、什麼時候往下走，正本是 0-5a 第 17 題「好幾段的路線怎麼判」（0-5e 定案），程式在 `engine/core/chain.js`、`tally.js`、`across.js`；這裡只寫每一格放什麼。各工作做到哪裡看〈07-crosscheck〉1.3。
// 不在這裡的：戰役檔、兵器表等檔案格式（正本是 engine/schema/tables/，0-5b）；只在引擎裡用的 Behavior、Weapon（0-5a 第 23 節）。
// 通則：
//   1. modes/、seats/ 只准引用這個檔，彼此不引用。
//   2. 帶 readonly 的都是唯讀；快照只在收到的那一次呼叫裡有效，要留就自己抄。
//   3. 不能用時回傳原因代號（字串），不丟例外；丟例外＝程式錯，由外殼接住，照「失敗表」處理（09-shell-look.md 第 36 題）。
//   4. 單位一律公尺、秒、公斤、弧度；名字帶 Deg（或就叫 deg）的才是度。方位 0＝北、順時針為正。
//      檔案不同：人填的內容檔一律用度、度／秒；模型檔（params.json、zones.src.json、sink.src.json、hull.json、sink.json）用弧度、向左為正。只在 schema/ 載入時換一次，這裡看到的都換好了，檔案裡叫 coneDeg 的換完叫 coneRad。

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
export type DifficultyLevel = "easy" | "normal" | "hard";
/** 難度的六項（0-5a 第 7 題）。行為模組只收到自己那一方的那一份 */
export interface AiSkill {
  readonly reactSec: number; readonly aimErr: number; readonly fireGap: number;
  readonly attackers: { readonly air: number; readonly ship: number; readonly fixed: number; readonly vehicle: number }; readonly arriveGapSec: number;
  readonly intelErr: number;
  readonly decoy: { readonly vsPlayer: number; readonly byEnemy: number };
}
/** `level` 只抄進紀錄與戰績，核心不拿來判斷；友軍固定用普通 */
export interface Difficulty { readonly level: DifficultyLevel; readonly enemy: AiSkill; readonly ally: AiSkill }
export type ModeId = "strike" | "air" | "sub" | "gunnery" | "landing" | "bombing" | "armor" | (string & {});

/** `schema/` 把補丁、接點、`@arms` 全部換好才組成這一包；核心看到的只有數字、座標與代號 */
export interface BattleSetup {
  /** 這一份是從哪一份整場紀錄組出來的（最後一步就是這一段）。抄進存檔、輸入紀錄與戰績；核心只拿來知道現在是哪一段、前面每一段數到多少（最後一段的任務條要連前面的一起算），不拿來改任務 */
  readonly run: ChainRun;
  // —— 怎麼跑
  readonly play: ModeId; readonly seed: number; readonly difficulty: Difficulty;
  /** 這一場實際用的名額；`base/` 量完寫進來，core 只照用 */
  readonly slots: SlotCounts;
  readonly env: Json; readonly world: Json;
  /** 從走過的段帶來的會變的世界；沒有是 null */
  readonly worldState: WorldState | null;
  readonly sides: readonly Json[]; readonly relations: readonly (readonly [SideId, SideId, "enemy" | "ally" | "neutral"])[];
  readonly rules: { readonly friendlyFire: "off" | "warn" | "penalty"; readonly friendlyId: "always" | "by-sensor" };
  /** 用到的兵器、武器、hull、sink（已套參數）、種類表：代號 → 內容 */
  readonly tables: Readonly<Record<string, Readonly<Record<RefId, Json>>>>;
  readonly groups: readonly GroupSetup[];
  /** 幾個分隊合起來叫一個名字：代號 → 分隊。只在這一段有效（好幾段的看 `goal` 的 `names`） */
  readonly sets: Readonly<Record<string, readonly GroupId[]>>;
  readonly lanes: readonly Json[]; readonly events: readonly Json[]; readonly choices: readonly Json[];
  /** 無雙的進場表；沒開是 [] */
  readonly scale: readonly Json[];
  /** 整場無雙換好的設定；沒開是 null。核心照值做，不問是哪一種兵器、幾倍 */
  readonly rampage: RampageSetup | null;
  /** `playerBoost` 算好的表；沒有是 null */
  readonly boost: Json;
  readonly roles: readonly Json[];
  /** 玩家坐哪一個；沒有玩家是 null */
  readonly player: { readonly role: RefId; readonly seat: SeatId; readonly preset: string } | null;
  // —— 勝負
  /** 這一段的任務，換好的那一份：兵器、無雙、變化、題目、難度、挑戰卡的補丁都套了，時間乘數乘了，題目那顆星、`"@角色"` `"@段"` `"@接點"` 都換掉了，核心看不到 `@`。裡面是 `win` `lose` `stars` `partial`，加 `hold`：真＝有要守到收場的條件，不提早贏（0-5a 第 17 題）；`partial` 每一條也有自己的 `hold`。戰鬥中、任務條、收場都只看這一份。鏈只有一段時，鏈自己的 `goal` 也放這裡。
   *  好幾段的（0-5a 第 17 題「好幾段的路線怎麼判」第 1 點）：鏈有自己的任務，而且這一段是最後一步，放整條鏈的任務；鏈沒有自己的任務，放這個角色在這一段的；其他是中間段，沒有輸贏（最後一段後面還有航程或選擇的也是）。這時多幾格，只有一段的不用寫：
   *  `whole` 真＝這是整條鏈的任務，前面的段做到的也算；`mid` 真＝中間段，`win` 是 null、`stars` 是 `[]`；`runs` 真＝中間段裡有要保住的，收場時連敵人已經射出去的也等落地；
   *  `keep` 只跟著 `whole`，三顆星一顆一格：真＝問到別人的事（保住誰、友艦沒沉、敵人沒到），沒打到這一段的收場就走、或才被擊落，這一顆不給；`base` 前面的段用掉幾秒；`cap` 前面留下來的，最多幾顆星；
   *  `hopeless` 選填，戰役檔寫的「已經不可能贏」的條件，只給 `outlook()` 用，不影響輸贏；
   *  `ahead` 這一段後面還有什麼：`"segs"`＝還有段要打、`"steps"`＝只剩航程或選擇、`"none"`＝最後一步。決定 `BattleResult.chain`，和命用完是停還是跑完；沒寫＝`"none"`；
   *  `names` 條件點名的是誰：`sets` 分隊的合稱 → 哪幾隊，這一段自己有的也在（條件寫了 `segment` 的，鍵是 `段:合稱`）；`size` 不在這一段的隊 → 幾個。沒寫＝都在這一段。
   *  合稱只在自己那一段有效。整條路線問的條件（任務、星、題目、步驟的 `when`、選項的 `showIf`、帶入的 `count.when`）用了兩段指不同隊的合稱，一定要寫 `segment`；沒寫的檢查工具擋，核心收到就丟例外，不挑一個。
   *  好幾段的這一整份由核心的 `taskOf` 填好，`schema/` 直接放進來（`engine/core/README.md`「好幾段的鏈」） */
  readonly goal: Json; readonly bar: Json;
  /** 這一段什麼時候收場；一定含時間保底。戰役檔沒寫是 null（什麼時候必填看 0-5b 第 1 題第 4 點）。有沒有自己的 goal、是不是最後一段都可以寫 */
  readonly endWhen: Json;
  /** 這一次輪到的指定打法，已展開；沒有是 null。只給提示、掛載頁、自動鎖定讀；星星看 `goal`，不看這裡 */
  readonly pickedOrder: Json;
  /** 除了這一段的收場以外，之後還會問到的條件，核心一起數，數到多少放進結果的 `tally`。只有一段的：次要戰果與這次的題目問的，都沒有才是 `[]`。好幾段的再加：整條鏈的任務（含 `hopeless`）、步驟的 `when`、選項的 `showIf`、`carry` 的 `count.when`，每一段都列同樣的 */
  readonly watch: readonly Json[];
  readonly chainState: ChainState;
  /** 組開場時沒有套的補丁與選項，一筆一句；沒有就沒有這一格。單獨都對、疊在一起會錯的（它點名的隊、要改的東西被別的補丁拿掉了，命令換了種類還留著舊的格子…），那一格退回前一個有效的寫法；所以補丁不會讓 `buildSetup` 丟例外。戰鬥中才問的題，還沒問到也會先列在這裡。寫的是代號，給除錯與回報用，不直接給玩家看；核心不讀 */
  readonly skipped?: readonly string[];
}
/** 整場無雙裡要由核心做的（0-5a 第 17 題有每一格換到哪裡的表）。其他的開打前就換進別格：倍數在 `scale`，換機在角色的 `onPlayerLost`，不算油在 `fuelRule`，支援次數在 `support` */
export interface RampageSetup {
  /** 玩家用的每一種消耗品（掛架武器、砲彈、魚雷、干擾彈、誘餌、煙幕）→ 打空以後幾秒補滿。0＝不會少（機砲、機槍）。沒列的不補：任務物件（`exempt`）。只管玩家那一架 */
  readonly refillSec: Readonly<Record<RefId, number>>;
  /** 連殺：兩次清掉之間最多隔幾秒 */
  readonly comboSec: number;
  /** 要不要把連殺交給畫面；是 false 時核心照數（條件 `streak` 要用），`RampageView.combo` 給 null */
  readonly showCombo: boolean;
  /** 玩家沒了，隔幾秒換新的 */
  readonly respawnSec: number;
  /** 場長上限，秒。從整條鏈開打算起；`usedSec` 加這一段打了幾秒，到了還沒贏就用 `timeout` 收場。這一段自己的收場以後等彈落地的時間不算；「看結算」出來以後按的也算到了收場 */
  readonly failAfterSec: number;
  /** 前面打完的段一共用掉幾秒（每一段結果的 `step` 減 `waited`，換成秒加起來；核心 `makeRoute` 的 `playedSec` 算好的）；第一段是 0。段間的頁面、過場、暫停不算；重來過的只算留著的那一次 */
  readonly usedSec: number;
}
/** 一個分隊；換好座標的戰役檔欄位（0-5a 第 17 題） */
export interface GroupSetup {
  readonly id: GroupId; readonly side: SideId; readonly unit: RefId; readonly count: number;
  readonly at: Vec3 | readonly Vec3[]; readonly hdg: number; readonly speed: number;
  readonly order: Command | null; readonly standing: Command | null;
  readonly presence: "full" | "backdrop" | "decor"; readonly enter: "start" | "event"; readonly alert: "unaware" | "suspicious" | "alert";
  /** 隊形、開場狀態、開火紀律、換成真的…：照 0-5b 附錄 A〔分隊〕 */
  readonly more: Json;
  /** 進場那一刻才定的位置。寫了，單位就擺在它算出來的地方，每一個各在自己進場的那一步算；沒寫照 `at`。
   *  這時 `at`、`hdg` 還是要填，填 `of` 開場的位置加上同樣的位移、同樣的航向差：電腦還沒看到它時往 `at` 去找，和其他隊一樣只知道開場的地方；所以進場後這一格也不換。不能和 `more.aboard` 一起寫 */
  readonly from?: SpawnPoint;
}
/** 進場點，二選一：`at` 是寫死的一個地方；`offset` 是跟著某一隊，在 `of` 的前方、右邊幾公尺（負＝後、左），照它那一刻的航向轉。
 *  跟著的那一隊有好幾個，照第一個還能打的；都還沒進場，照第一個等著進場的開場擺的地方；都沉了、走了，照第一個最後的位置與航向。跟著的那一隊自己不能也寫 `from`。
 *  好幾個一起進場的，從這一點照隊形往旁邊或往後排。跟著一隊的船，那裡太淺，或離別隊的船（在場的、同一步要進場的、跟著的那一隊）不到 100 公尺，整批往那一隊退，隊形不變；放不下就在它四周找，先後方 */
export type SpawnPoint =
  | { readonly at: Vec3; readonly hdg: number; readonly speed: number; readonly offset?: undefined }
  | {
    readonly offset: { readonly of: GroupId; readonly fwdM: number; readonly rightM: number };
    /** 和 `of` 的航向差多少，順時針為正；0＝同向 */ readonly turnRad: number;
    /** 飛機的高度，離海面幾公尺；腳下有山就拉高。船寫 0；潛艦寫負的，太淺就停在不碰底的地方；地面單位照地面，不看這一格 */ readonly alt: number;
    readonly speed: number; readonly at?: undefined;
  };
/** 整條鏈到目前為止的累計。只有一段的：`restarts` 是這一段重來過幾次、`chose` 是出擊前選的（戰鬥中選的在結果的 `chose`）、`livesLeft` 是 null、開打前 `counts` 是 `{}`。好幾段的怎麼疊看每一格。單位狀態不在這裡，在 `groups`。**只由 `chainState()` 從整場紀錄疊出來**，不另外存；每一段的結果只寫那一段自己的，所以不會重複加 */
export interface ChainState {
  /** 段的代號 → 重來過幾次（條件 `restarts` 是一段一段問的）；含現在這一段。重來更早的一段時，被清掉的那幾段的次數併進它（`redo()`），所以加起來的總次數只增不減；一段一段問的不保證：重來第一段，第二段的那一筆就跟著清掉了 */
  readonly restarts: Readonly<Record<RefId, number>>;
  /** 玩家還剩幾條，跨段用（`onPlayerLost` 的 `next-seg`）；null＝不限 */
  readonly livesLeft: number | null;
  /** 選擇 → 選項；出擊前、段間、航程途中（`transit.picked`，鍵是那一段航程的 `options`）、戰鬥中（結果的 `chose`）選的都在 */
  readonly chose: Readonly<Record<string, string>>;
  /** 條件的鍵（`condKey()`）→ 打完的段一共做到多少。四種疊法，哪個條件是哪一種看 0-5a 第 17 題「好幾段的路線怎麼判」第 6 點的表：
   *  ①做到就不會變回去的：相加 ②會變回去的：看最後記到的那一段 ③從頭到尾都要的（沒被發現、護航、停火、不准到）：取最差的一段 ④要在同一段裡做到的（連殺；寫了 `sameSalvo` `samePass` `distinct` `pincer` 的）：取最好的一段，不相加。
   *  寫了 `maxRun` 的取最久的一段。同一段走兩次也照這條 */
  readonly counts: Readonly<Record<string, Tally>>;
}
/** 一個條件做到多少。`of`＝總數，`"all"` 與幾成用它算；只問有沒有的，`have` 是 0 或 1、`of` 是 1 */
export interface Tally {
  readonly have: number; readonly of: number;
  /** 數過哪幾個（`UnitResult.same`）。只有 `cleared` 寫：同一個收回船上、下一段又放出來打掉，好幾段疊起來只算一次；只問某一段的照那一段的數 */ readonly who?: readonly string[];
}
/** 整場紀錄：這條鏈從頭到現在選了什麼、走過哪幾步、每一步的結果。**只有這一份**：下一段的 `BattleSetup`、交戰存檔、輸入紀錄的開頭、換版後重開，都從它取。
 *  開戰前決定、整條鏈不換的放外面；一步一步變的放 `path`。純 JSON，格式會升級（`schema`） */
export interface ChainRun {
  readonly schema: number;
  readonly campaign: RefId; readonly scene: RefId; readonly chain: RefId;
  readonly arms: Arms; readonly rampage: RampageLevel; readonly difficulty: DifficultyLevel; readonly challenges: readonly RefId[];
  /** 外殼挑到的變化與題目；重來、重播都照這裡，不看戰績 */
  readonly variants: readonly RefId[]; readonly pickedOrder: RefId | null;
  /** 走過的步，照先後；沒走到、條件不成立的不記。最後一筆就是現在這一步 */
  readonly path: readonly RunStep[];
}
/** `step`＝步驟代號，在一條鏈裡不重複：有寫 `id` 用 `id`，沒寫用 `seg`、`choices`、`transit` 的名字（0-5b 附錄 A〔步驟〕） */
export type RunStep =
  | {
    readonly kind: "seg"; readonly step: RefId; readonly seg: RefId;
    /** 這一段坐哪個角色；沒有玩家是 null。角色、掛載、輔助、名額、種子每一段可以不同 */
    readonly role: RefId | null; readonly loadout: Json; readonly assists: readonly string[];
    readonly seed: number; readonly slots: SlotCounts;
    /** 這一步重來過幾次；重來時被清掉的後面幾段，次數也併進這裡 */
    readonly restarts: number;
    /** 還沒打完是 null */
    readonly result: BattleResult | null;
  }
  | { readonly kind: "choice"; readonly step: RefId; readonly choice: RefId; readonly picked: RefId }
  /** 重播用 `out`，不重算。`picked`：途中問的那一題（航程的 `options`）選了什麼；沒問是 null */
  | { readonly kind: "transit"; readonly step: RefId; readonly transit: RefId; readonly in: Json; readonly out: Json; readonly picked: RefId | null };
/** 接下來走哪一步 */
export type NextStep =
  | { readonly kind: "seg"; readonly step: RefId; readonly seg: RefId; readonly roles: readonly RefId[] }
  /** `options`＝`showIf` 成立的那幾個 */
  | { readonly kind: "choice"; readonly step: RefId; readonly choice: RefId; readonly options: readonly RefId[] }
  | { readonly kind: "transit"; readonly step: RefId; readonly transit: RefId }
  | { readonly kind: "end" };
/** 會變的世界（0-5a 第 13 題）。純資料；`world/` 拿「不變的資料＋它」回答查詢 */
export interface WorldState {
  readonly props: Json; readonly marks: Json; readonly fires: Json; readonly slicks: Json; readonly wrecks: Json;
  readonly areas: Json; readonly grids: Json; readonly networks: Json;
}
export interface SlotCounts {
  readonly factor: number;
  readonly ship: number; readonly air: number; readonly vehicle: number; readonly fixed: number; readonly squad: number;
  readonly attackers: { readonly ship: number; readonly air: number; readonly vehicle: number; readonly fixed: number };
  readonly inflight: { readonly missile: number; readonly bomb: number; readonly torpedo: number };
}
/** 這一段自己的輸贏。`done`＝中間段（`goal` 的 `mid`），不分輸贏，只收場、只記做到多少；整條鏈的輸贏看 `settleChain()`。**鏈只有一段時不會是 `done`，這就是最後的輸贏** */
export type Outcome = "win" | "lose" | "partial" | "done";
/** 這一段是怎麼收場的（0-5a 第 17 題；往不往下走看 `BattleResult.chain`）：
 *  `won` 達成；`failed` 輸的條件成立，或玩家按了「重來」；`over` 打完了（`endWhen`、時間表的 `end: true`、時間保底，或還沒贏玩家就按「返航」「結算」「看結算」）。中間段（`goal` 的 `mid`）提早按的是 `trip`，「看結算」已經出來才按的才是 `over`。彈藥打光、敵人清光都不是收場，只給鍵；
 *  `trip` 這一趟結束：中間段提早按「返航」「結算」，或任何一段還沒贏就被擊落而寫 `next-seg`、還有命（後面沒有段要飛的也是）。中間段與要守到收場的，由模擬接著跑到這一段自己的收場才結束；其他的停手等結果，照條件判輸贏。中間段離開以後那架還是玩家的，被打沉而不再換就改成 `lost`；後面還有步（段、航程、選擇），坐著飛出場外和按「返航」一樣（離場，人和載具都還在，不扣命，下一段接著開），不是玩家沒了；先離開、後來才出現「看結算」再按的，還是 `trip`；中間段已經到了自己的收場、只在等東西落地的，之後才被打沉不算，照原本那一種收；`lost` 玩家沒了、不再換；`timeout` 無雙的場長上限到了；`script-win`、`script-lose` 時間表寫死的 */
export type SegEnd = "won" | "failed" | "over" | "trip" | "lost" | "timeout" | "script-win" | "script-lose";
/** 填進整場紀錄這一步的 `result`。中途離開沒有結果 */
export interface BattleResult {
  readonly outcome: Outcome; readonly step: Step;
  /** `step` 裡有幾步是這一段自己的收場以後在等彈落地：不算進無雙的場長上限。沒有等是 0；提早按離開以後、收場以前的不算在這裡 */
  readonly waited: Step;
  readonly ended: SegEnd;
  /** 整條鏈還走不走。`stop`＝鏈到此為止，`nextStep()` 回 `end`；`next`＝往下問。`stop` 的：只有一段的、最後一步、收場是 `failed` `lost` `timeout` `script-lose`、段有自己的任務而 `outcome` 是 `lose`（`trip` 除外） */
  readonly chain: "next" | "stop";
  /** 為什麼：語言檔代號與數字，結算那一句用 */
  readonly because: { readonly text: TextId; readonly args: TextArgs };
  /** 這一段自己的三顆星；`done` 時是 null。只有一段的就是最後的星 */
  readonly stars: readonly [StarResult, StarResult, StarResult] | null;
  /** 部分達成另給幾顆；沒有是 0。部分達成的條件寫 0 顆的，`outcome` 還是 `lose`，只有結算那一句換成它的 */
  readonly partialStars: 0 | 1 | 2;
  /** 最多幾顆星：電腦接手（`ai-takeover`）而玩家沉沒那一刻 `needs` 沒達到是 1，其他是 3。好幾段的會帶著前面的：前面有一段是 1，後面每一段都是 1 */
  readonly starCap: 1 | 3;
  readonly units: readonly UnitResult[];
  readonly worldState: WorldState;
  /** 分隊 → 進場、沉、落、撤、剩 */
  readonly counts: Readonly<Record<GroupId, { readonly entered: number; readonly sunk: number; readonly down: number; readonly left: number; readonly remain: number; readonly byPlayer: number; readonly byAlly: number }>>;
  /** 這一段數到多少，不含前面的段：條件的鍵（`condKey()`）→ 做到多少。`watch` 每一條都有一筆，照隊分開數的，問好幾隊就一隊一筆；問的分隊不在這一段就不寫。`watch` 是 `[]` 就是 `{}`。
   *  記的是收場那一刻：中間段受了致命傷還沒沉的算沉了。`protect-failed` 記沒保住幾個；寫了 `maxRun` 的記最長一次幾秒 */
  readonly tally: Readonly<Record<string, Tally>>;
  /** 這一段戰鬥中選了什麼：選擇 → 選項 */
  readonly chose: Readonly<Record<string, string>>;
  /** `next-seg` 的角色打完這一段還剩幾條命；不是 `next-seg` 是 null */
  readonly livesLeft: number | null;
  /** 玩法零件 `ModeRules.end()` 交回來的，給結算頁那張圖用 */
  readonly mode: Json;
  /** 關鍵一發、命中時間線要的事件編號 */
  readonly key: readonly number[];
}
/** 活得如何；停在哪種樣子；還在不在場。三格各自獨立（0-5a 第 28 節） */
export type Life = "ok" | "danger" | "doomed" | "dying" | "gone";
export type Rest = "settled" | "capsized" | "drifting" | "aground" | null;
export type Left = "withdrawn" | "not-entered" | "resting" | null;
export interface UnitResult {
  /** `group`：角色的單位寫角色代號，**玩家開或電腦開都一樣**；`shareWith` 的兩個角色是同一個單位，只記一筆，寫被共用的那一個。換過機的（`next-unit`）每一架一筆，最後一架排最後 */
  readonly id: UnitId; readonly group: GroupId; readonly unit: RefId;
  readonly life: Life; readonly rest: Rest; readonly left: Left;
  readonly cause: string | null; readonly by: UnitId | null; readonly credit: UnitId | null;
  readonly pos: Vec3; readonly hdg: number; readonly speed: number;
  readonly zones: Readonly<Record<ZoneId, { readonly state: ZoneState; readonly hp: number }>>;
  readonly flood: Json; readonly heel: number; readonly fires: Json; readonly ammo: Readonly<Record<RefId, number>>; readonly fuel: number;
  readonly hangar: "empty" | "planes" | "armed" | null;
  readonly sinkClass: string | null; readonly also: readonly string[];
  /** 收場這一刻算不算「清掉」（沒了、打停、隊伍失去戰力、提早丟彈逃走、離場、回到船上、停飛沒放出來）；沒寫＝看 `life` 與 `left`。收回又放出來的是 `false`，和條件 `cleared` 記「曾經清掉的」不同 */ readonly cleared?: boolean;
  /** 整條鏈裡是哪一個：帶到下一段（有帶 `alive`）的不變，新的一批、換一架新的是新的。只拿來認是不是同一個，不要拆開讀 */ readonly same?: string;
}
/** 整條鏈的輸贏與星數；戰績、結算頁、主線只認這一份。只有一段的，每一格照抄那一段的 `BattleResult`；好幾段的怎麼來看 `settleChain()` */
export interface ChainResult {
  readonly outcome: "win" | "lose" | "partial";
  readonly because: { readonly text: TextId; readonly args: TextArgs };
  readonly stars: readonly [StarResult, StarResult, StarResult];
  readonly partialStars: 0 | 1 | 2;
  /** 結算頁顯示幾顆：贏了數 `stars`（受 `starCap` 限制），部分達成＝`partialStars`，輸了是 0 */
  readonly total: 0 | 1 | 2 | 3;
  /** 停在哪一步（最後打的那一段） */
  readonly at: RefId;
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
  /** 誰讓它停住；沒停是 null */
  readonly pausedBy: RateSource | null;
  readonly units: ReadonlyMap<UnitId, UnitView>;
  readonly shots: ReadonlyMap<ShotId, ShotView>;
  readonly player: PlayerView;
  /** 玩家這一方的共同情報。抬頭顯示、地圖、提示只准讀這一份，不准拿 `units` 裡的敵人來畫標記 */
  readonly intel: Intel;
  readonly rampage: RampageView | null;
  readonly bar: BarView | null;
  /** 停手等結果中（按了離開、贏了補完戰果、打到這一段自己的收場、玩家沒了）：`why`＝等完會是哪一種收場，`since`＝第幾步開始等；沒在等是 null。離開不能取消，開始等了就等到收場，不會變回 null；外殼還是每一格照讀、不自己記。
   *  兩顆鍵的 `why()`：
   *  還沒按過離開就在等的（贏了、補戰果的時間用完）：兩顆都是空字串，先按一次是離開。離開以後在等的：`tmp.result` 是空字串，再按一次＝「現在結算」，當場照現在的判；`tmp.return` 是 `leaving`。
   *  玩家沒了、不會再贏（`lost`），只在等落地的：兩顆都是 `leaving`。輸贏已定、還在播最後幾秒的：這一格有值，兩顆都是 `ended`。
   *  中間段沒有「現在結算」：離開以後，或被擊落而還有命（`trip`）的，兩顆都是 `leaving`，跑到這一段自己的收場才開始等，在那以前這一格是 null。只有一種例外：這之後才出現「看結算」（`end-ask`），`tmp.result` 變回空字串，按了就是到了這一段的收場，馬上停手 */
  readonly closing: { readonly why: SegEnd; readonly since: Step } | null;
  /** 會動的遮蔽區：雲洞、雨、煙。`at` 是漂到現在的位置 */
  readonly areas: readonly { readonly id: string; readonly kind: "rain" | "cloud-hole" | "smoke" | "dust"; readonly at: Vec3; readonly radiusM: number; readonly topM: number }[];
  /** 這一刻的環境：海況、雲、能見度、風…，格子和 `BattleSetup.env` 一樣，但時間表會在途中改它，所以畫面（天、海、雲）讀這一份，不讀開場那一份。核心一定會給；不是核心給的假快照可以不寫，沒寫就照開場的 */
  readonly env?: Json;
  /** 會變的世界的版本號；變了畫面才重讀 `world`。只在同一場裡比：開了新的一場、讀了存檔，一律重讀 */
  readonly worldRev: number;
  /** 會變的世界：彈坑、建物、著火的地方、海面油火、船骸。直接指到核心那一份，只能讀 */
  readonly world: WorldView;
}
/** 畫面讀的會變的世界（0-5a 第 13 題）。內容變了，`Snapshot.worldRev` 一定跟著變。除了 `props`，`id` 在一場之內不重用 */
export interface WorldView {
  /** 建物與佈景物：只列狀態變過的，沒列的照場景原樣。`id` 是場景裡的編號，`hp` 是剩幾成（0–1） */
  readonly props: readonly { readonly id: number; readonly state: ZoneState; readonly hp: number }[];
  /** 地上的痕跡。`kind`：`crater` 彈坑；`depthM` 是往下幾公尺，負的是隆起 */
  readonly marks: readonly { readonly id: number; readonly kind: string; readonly at: Vec3; readonly radiusM: number; readonly depthM: number }[];
  /** 著火的地方。`until` 是第幾步熄，null 是不會自己熄。船、飛機身上的火不在這裡，讀 `UnitView.zones` */
  readonly fires: readonly { readonly id: number; readonly at: Vec3; readonly radiusM: number; readonly until?: Step | null }[];
  /** 海面上的油；`burning` 是正在燒 */
  readonly slicks: readonly { readonly id: number; readonly at: Vec3; readonly radiusM: number; readonly burning: boolean; readonly until?: Step | null }[];
  /** 坐底、擱淺、翻覆擱底的船。`type` 兵器代號，`name` 分隊，`rot` 姿態，`hdg` 航向（弧度），`box` 外形盒。
   *  `unit` 是這一段的單位編號：那一艘還在 `units` 裡的，畫 `units` 那一艘，不要再畫一次；同一艘只有一筆。前一段帶來的是 null，照這裡畫。
   *  這裡連沒被發現的敵艦也有，只給畫面畫船骸：地圖、標記、提示不准拿它來標敵艦，標敵艦只讀 `intel` */
  readonly wrecks: readonly { readonly id: number; readonly unit: UnitId | null; readonly type: RefId; readonly name: GroupId; readonly at: Vec3; readonly rot: Quat; readonly hdg: number; readonly box: { readonly lo: Vec3; readonly hi: Vec3 }; readonly rest: Exclude<Rest, "drifting" | null> }[];
}
export interface UnitView {
  readonly id: UnitId; readonly unit: RefId; readonly group: GroupId; readonly side: SideId;
  readonly pos: Vec3; readonly rot: Quat; readonly vel: Vec3;
  /** 上一步的，給畫面內插 */
  readonly prevPos: Vec3; readonly prevRot: Quat;
  /** 分區 → 三態與火勢 */
  readonly zones: Readonly<Record<ZoneId, { readonly state: ZoneState; readonly hpFrac: number; readonly fire: number }>>;
  readonly life: Life; readonly rest: Rest;
  /** 會動的部位（砲塔、起落架、舵面…）：節點名 → 角度或 0–1；模型的關節寫了 `slide` 的（座艙罩往後滑）是公尺，畫面沿著軸平移、不要轉 */
  readonly parts: Readonly<Record<string, number>>;
  /** 依種類的輔助值（0-5a 第 2 題 `aux`）：油門、G、舵、橫傾、深度… */
  readonly aux: Readonly<Record<string, number>>;
  /** 給沉沒演出的船況。`life` 是 `dying` 而且行為模組交了才有；沒有就不演，照 `pos`、`rot` 畫 */
  readonly sink?: SinkView;
}
/** 進入沉沒中那一刻的船況。行為模組交一次，之後整包不變，讀檔後還在；只給畫面演沉沒，不准拿來判輸贏或寫回去 */
export interface SinkView {
  /** 浮沉模組存出來的那一包（`save()`），拿去錄完整的沉沒。沒有就照 `verdict` 演腳本版 */
  readonly flood?: Json;
  /** 水深幾公尺：一個數，或 [船首, 舯, 船尾] */
  readonly depth: number | readonly [number, number, number];
  /** 模擬的定案，和事件 `sink-verdict`、`UnitResult` 的 `sinkClass`、`also` 同一個；演出不准和它不同 */
  readonly verdict: { readonly sinkClass: string; readonly also: readonly string[] };
  /** 進入沉沒中的時刻，這一段開場起算的秒數（和 `Snapshot.t` 同一個鐘） */
  readonly at: number;
}
export interface ShotView { readonly id: ShotId; readonly weapon: RefId; readonly by: UnitId; readonly pos: Vec3; readonly vel: Vec3; readonly etaSec?: number }
export interface PlayerView {
  readonly unit: UnitId | null;
  /** 哪幾件事目前由電腦管 */
  readonly auto: readonly AutoPart[];
  /** 座位檔用到的每一種寫法，加上長按的那幾個（`ActionDef.hold`）與收場的三顆（`tmp.return`、`tmp.result`、`tmp.retry`）現在的樣子。**名字照座位檔原本的寫法**：寫 `"special:stunt"` 就有 `"special:stunt"` 這一筆，寫 `"zone.next"` 就是 `"zone.next"`；同一個動作的兩個參數各一筆，各有各的 `why`。由行為模組與武器算，按鍵零件照畫，不自己猜。每 6 步更新一次，按下那一刻另算 */
  readonly keys: Readonly<Partial<Record<ActionRef, KeyState>>>;
  readonly target: { readonly unit: UnitId; readonly zone?: ZoneId } | null;
  readonly stat: Readonly<Record<string, number>>;
}
/** 一顆鍵現在的樣子。按下去送出 `act(動作, 值)`，值照這個順序拿第一個有的：這一種寫法自己那一筆的 `next` → 寫法裡的參數 → 動作那一筆的 `next` → `pick`。都沒有就不帶值，或由座位的 `resolve` 補（方向、目標） */
export interface KeyState {
  /** 和 `BattlePort.why()` 同一個值 */
  readonly why: WhyCode;
  /** 語言檔 `key.<動作>@<變體>` 的變體；沒寫用沒有 @ 的那一條。`ActionDef.text` 是 `at` 的動作沒有那一條，一定要填 */
  readonly at?: string;
  /** 鍵的第二行。無雙會自己補的、本來就用不完的：`inf` 是 true；打空等補彈時 `sec` 是還要幾秒、`reload` 是圓環 */
  readonly sub?: { readonly n?: number; readonly of?: number; readonly inf?: boolean; readonly sec?: number; readonly text?: TextId };
  /** 裝填圓環 0–1；1＝好了 */
  readonly reload?: number;
  /** 現在開著、正在做嗎。座位檔寫成 `cycle` 的，由它看出現在是哪一個：同一時間只有一個是 true，都不是就從第一個開始 */
  readonly on?: boolean;
  /** 現在選到哪一個；`save`、`call` 這種由單位決定做哪一種的，是現在按下去會做的那一種。`ActionDef.text` 是 `pick` 的動作，鍵上印的字跟著它，一定要填 */
  readonly pick?: string;
  /** 按下去會換成哪一個；動作列了 `ActionDef.values` 的，一定是其中一個。開關填兩個裡的另一個，不一定叫 `on`、`off`（彈艙門是 `open`、`shut`，起落架是 `down`、`up`）。帶參數的開關（`auto:level`）開著時填 `off`，沒開時不用填，送的就是那個參數。其他開關、連按切換的一定要填，紀錄記的就是它 */
  readonly next?: string;
}
/** `left`＝全部還剩幾個；一群一筆：下一批幾秒後、從哪個方向（0＝北，度） */
export interface RampageView {
  readonly left: number;
  /** 連殺：現在連到幾個、還剩幾秒要接上、一共幾秒（`RampageSetup.comboSec`）。這一場不顯示是 null */
  readonly combo: { readonly count: number; readonly leftSec: number; readonly ofSec: number } | null;
  /** 離場長上限還有幾秒，前面的段用掉的已經扣了；最小 0 */
  readonly timeLeftSec: number;
  readonly groups: readonly {
    readonly group: GroupId; readonly total: number; readonly cleared: number; readonly entered: number;
    readonly batch: number; readonly batches: number; readonly state: "countdown" | "standby" | "idle";
    readonly nextSec: number | null; readonly fromDeg: number | null;
  }[];
}
export interface BarView { readonly text: TextId; readonly args: TextArgs; readonly have: number; readonly need: number; readonly ticks: readonly number[] }
export interface Intel {
  readonly contacts: readonly Contact[];
}
/** 位置是估計值，帶誤差、會過期。`unit` 只有玩家這一方現在親眼看得到時才有 */
export interface Contact {
  readonly id: number; readonly unit?: UnitId; readonly type?: string;
  readonly level: "unknown" | "suspect" | "confirmed";
  readonly pos: Vec3; readonly vel?: Vec3; readonly errM: number; readonly ageSec: number;
  readonly bearingOnly: boolean; readonly by: readonly ("eye" | "radar" | "sonar")[]; readonly count: number;
  readonly threat?: { readonly target: UnitId; readonly part?: ZoneId; readonly etaSec: number };
}

/** 事件共同欄位（手冊4 3.13）。`id` 遞增、一場不重用；`score`＝記分與條件用、永遠不丟，`show`＝只給表現、太多時可以丟（0-5a 第 21 題） */
export interface EventBase {
  readonly id: number; readonly step: Step;
  /** 這一步之內的時刻 0–1 */ readonly tau: number;
  readonly class: "score" | "show";
  readonly who?: UnitId; readonly target?: UnitId;
  /** 誰打的。沒有人打的（自己撞的、燒掉的、時間表安排的）寫它自己，這時沒有 `credit` */ readonly by?: UnitId;
  readonly weapon?: RefId; readonly shot?: ShotId;
  /** 為什麼 */ readonly cause?: string;
  /** 算誰的功勞 */ readonly credit?: UnitId;
  /** 玩家自己按出來的（不是電腦管的砲、不是僚機）；效果照它演最完整的 */ readonly hand?: true;
  /** 投射那一刻的記錄；命中與落空才有 */ readonly release?: Release;
  /** 有畫面的才有 */ readonly impact?: Impact;
}
/** 沒打中的原因 */
export type MissWhy = "dud" | "short" | "long" | "wide" | "decoyed" | "intercepted" | "lost-lock" | "out-of-range";
/** 每一種事件的 `data`。`EventData[K]` 沒有內容寫成空物件 */
export interface EventData {
  // —— 有畫面的
  /** 砲口位置＝那個單位的 `muzzle` 節點；連發的合併成一筆，`count` 是這一筆幾發 */
  fire: { readonly calMm: number; readonly count: number; readonly muzzle: string };
  hit: { readonly zone?: ZoneId; readonly damage: number };
  blast: { readonly source: "shot" | "timeline" | "cookoff" };
  miss: { readonly distM: number; readonly why: MissWhy };
  /** `from`＝火從哪一個單位燒過來；自己被打著的是 null */
  ignite: { readonly zone: ZoneId; readonly fire: number; readonly from: UnitId | null };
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
  zone: { readonly zone: ZoneId; readonly state: ZoneState };
  /** `why` 只有進入 `doomed` 時有：反注水剩多少、往哪邊歪、推算幾秒後開始沉 */
  life: { readonly life: Life; readonly rest: Rest; readonly manner?: string; readonly why?: { readonly counterFloodLeftM3: number; readonly side: "port" | "starboard" | null; readonly etaSec: number } };
  /** `also`＝定案時同時符合的其他沉法；之後才側翻另記 `capsized-late` */
  "sink-verdict": { readonly sinkClass: string; readonly also: readonly string[] };
  "friendly-hit": { readonly damage: number };
  intercepted: { readonly shot: ShotId };
  /** `from`＝從哪一艘放出來的 */
  spawn: { readonly batch?: number; readonly from?: UnitId };
  /** `aboard`＝回到母艦上：和離場一樣算清掉，但之後還可能再放出來 */
  leave: { readonly why: "withdraw" | "backdrop" | "out-of-bounds" | "aboard" };
  contact: { readonly level: Contact["level"]; readonly to: SideId };
  "contact-lost": { readonly contact: number; readonly to: SideId };
  alert: { readonly level: "unaware" | "suspicious" | "alert" };
  "order-state": { readonly state: "active" | "done" | "late" | "failed"; readonly why: string };
  "forced-turn": { readonly deg: number; readonly attacking?: UnitId };
  jettison: { readonly store: RefId };
  promote: { readonly to: "full" | "backdrop" };
  // —— 流程
  condition: { readonly id: string; readonly have: number; readonly need: number; readonly ok: boolean };
  /** 招牌瞬間與第二高潮做到一次。照 `mode.json` 的 highlight、second 由 core 判，玩法零件不自己發 */
  signature: { readonly id: string; readonly which: "highlight" | "second"; readonly n: number };
  report: { readonly text: TextId; readonly args: TextArgs; readonly priority: PromptPriority };
  choice: { readonly id: string; readonly picked?: string };
  /** `afterSteps`＝幾步以後換新的；無雙照 `RampageSetup.respawnSec` */
  "player-lost": { readonly next: "end" | "next-unit" | "ai-takeover" | "watch"; readonly afterSteps: number; readonly livesLeft: number | null };
  "seat-in": { readonly seat: SeatId; readonly preset: string };
  "seat-out": { readonly seat: SeatId };
  /** 重武器全空、而且沒有彈在飛時發一次 */
  dry: { readonly do: string };
  /** 一趟結束 */
  pass: { readonly n: number; readonly hits: number };
  "bounds-warn": { readonly level: "warn" | "return" | "leave" };
  wave: { readonly group: GroupId; readonly state: "called" | "standby"; readonly sec: number };
  rate: { readonly rate: number; readonly by: RateSource };
  "mode-signal": { readonly id: string; readonly data: Json };
  /** 可以看結算了：模擬照跑，玩家按 `tmp.result` 才真的結束；一直沒按，`Limits.guard.askSec` 後自己結束 */
  "end-ask": { readonly outcome: Outcome };
  end: { readonly outcome: Outcome };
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
/** `alpha`＝畫面在上一步與這一步之間的位置 0–1 */
export interface BattleClock { readonly stepSec: number; readonly step: Step; readonly rate: number; readonly alpha: number }
/** 誰在要求改倍率。`contact`（敵人有動作）只有核心自己用，玩家不在座位上（等結果、玩家沒了）或敵人清光時不請求，所以快轉不會被收回；過場停時鐘用 `cine`、`want: 0`。每一種各有自己的範圍，放 `Limits.guard.rate`，不是全部看座位 */
export type RateSource = "pause" | "seat" | "mode" | "coach" | "choice" | "kill-cam" | "cine" | "contact";
export interface RateRequest {
  readonly by: RateSource; readonly want: number;
  /** 最多維持幾秒（真實時間）；沒寫＝到收回為止 */
  readonly forSec?: number;
  /** 最後幾秒慢慢回到原速 */
  readonly easeSec?: number;
}
/** 交戰存檔的內容 【07 第 20 題】；外殼與 `save/` 只當成一包搬。引擎、格式、內容任一不同就作廢；這時不讀這一包（舊格式不保證讀得懂），改讀外殼另外存的整場紀錄（`SaveStore.getRun()`），從這一段的開頭重開 */
export interface SaveState { readonly engine: string; readonly schema: number; /** 這一場內容檔的雜湊 */ readonly content: string; readonly step: Step; readonly setup: BattleSetup; readonly bytes: Uint8Array }
/** 輸入紀錄 【07 第 22 題】 */
export interface InputLog { readonly head: InputHead; readonly entries: readonly InputEntry[] }
/** 紀錄的開頭。`run`＋同一版內容＝同一份 `BattleSetup`（`buildSetup`；`setupHash` 核對）。開打以前決定的都在 `run`，`entries` 只記開打以後的 */
export interface InputHead { readonly engine: string; readonly content: string; readonly setupHash: string; readonly run: ChainRun }
export type InputEntry =
  | { readonly step: Step; readonly kind: "action"; readonly a: ActionId; readonly v?: ActionValue; readonly up?: true }
  | { readonly step: Step; readonly kind: "command"; readonly c: Command }
  /** 坐進去寫 `who`；自動分工換手寫 `auto` */
  | { readonly step: Step; readonly kind: "seat"; readonly who?: SitRequest; readonly auto?: Readonly<Partial<Record<AutoPart, "player" | "ai">>> }
  | { readonly step: Step; readonly kind: "leave" }
  | { readonly step: Step; readonly kind: "rate"; readonly rate: number; readonly by: RateSource }
  /** 戰鬥中的選擇（時間表的 `choice`）；開打前的在整場紀錄 */
  | { readonly step: Step; readonly kind: "choice"; readonly id: string; readonly picked: string }
  | { readonly step: Step; readonly kind: "skip"; readonly to: Step }
  /** 背景單位互換、運算保護 */
  | { readonly step: Step; readonly kind: "promote"; readonly unit: UnitId; readonly to: "full" | "backdrop" }
  /** 備註，不影響結果 */
  | { readonly step: Step; readonly kind: "note"; readonly text: string };

// ════════ 5 外殼看到的戰場核心 【07】 ════════
export interface SitRequest { readonly unit: UnitId; readonly seat: SeatId; readonly preset: string; readonly assists: readonly string[]; readonly turnFeel: "arcade" | "real" }
/** 外殼開一場之後拿到的東西。座位包與玩法零件拿不到它，只拿得到各自的 api。【何時】`createBattle` 或 `restoreBattle` 之後、`close` 之前，都在主迴圈裡叫，不准在事件處理裡回頭叫 */
export interface BattlePort {
  readonly clock: BattleClock;
  /** 【何時】外殼的主迴圈，每一格一次；背景分頁不叫。真實過了幾秒 → 跑幾步。【失敗】模擬丟例外：外殼存下輸入紀錄、停這一段、給「重來這一段」 */
  advance(realSec: number): void;
  /** 【何時】每一格畫面一次，`advance` 之後 */
  snapshot(): Snapshot;
  /** 【何時】`advance` 之後；取走這一格累積的事件，照發生順序 */
  drain(): readonly SimEvent[];
  /** 動作排進下一步。暫停頁的「結束這一場」也走這裡，和 `tmp.result` 同一件事；同一顆可以再按一次，意思由核心定。`v` 是 `ActionDef.values` 裡的字時，能不能用看 `why("動作:v")` 那一種，沒列出來的看 `why("動作")`。【失敗】不能用：不排、回傳原因；仍記一筆「按了但不能用」給教學與測試，不進重播 */
  act(a: ActionId, v?: ActionValue, up?: true): WhyCode;
  /** 現在能不能用這個動作。`"動作:參數"` 問的是那一種參數（`"special:deck"` 和 `"special:stunt"` 各有答案）；沒帶參數問的是現在按下去會做的那一種。座位檔只寫了 `"zone.next"`、沒有單獨寫那一種參數的，問 `"zone.next:bow"` 等於問 `"zone.next"`，不因為沒有自己那一筆就回 "none"；只單獨寫了別種參數、沒有寫那個動作本身的才是 "none"；`act` 收不收也照這個答案。收場的三顆（`tmp.return`、`tmp.result`、`tmp.retry`）不看有沒有坐在座位上：離開以後、玩家沒了以後照樣問得到、按得到。【失敗】其他的沒有坐在座位上、座位沒有這個動作：回傳 "none" */
  why(a: ActionRef): WhyCode;
  /** 【失敗】超出那一種來源的範圍：夾到範圍內。回傳的函式叫一次＝收回；重複叫沒事 */
  requestRate(r: RateRequest): () => void;
  /** 【何時】收到 `choice` 事件、玩家選好之後。【失敗】那一題已經過期或沒有這個選項：不理，照預設選項走 */
  answer(choiceId: string, picked: string): void;
  /** 下一步的邊界生效。【失敗】不能坐、不在同一方：回傳原因 */
  sit(r: SitRequest): WhyCode;
  /** 電腦接手，沿用這一隊的命令。下一步生效；沒有坐著時叫沒事 */
  leave(): void;
  /** 【失敗】不認得的命令、分隊不在：回傳原因 */
  command(c: Command): WhyCode;
  /** 【何時】不帶畫面往前跑 n 步：量速度、快跑、測試。回傳真的跑了幾步；已經結束就停 */
  step(n: number): number;
  /** 【何時】兩次 `advance` 之間；`end` 之後也可以。回傳自己的一份，之後不會變 */
  save(): SaveState;
  /** 【何時】任何時候。從這一段第 0 步到現在；還原的從存檔裡接下去 */
  log(): InputLog;
  /** 【何時】收到 `end` 事件之後。【失敗】還沒結束：回傳 null */
  result(): BattleResult | null;
  /** 核心自己報的記憶體（位元組），給記帳用 */
  memoryBytes(): number;
  /** 【何時】換段、離開。之後其他函式都不准再叫；重複叫沒事 */
  close(): void;
}
// —— 走一條鏈：規則在 0-5a 第 17 題（只有一段的，和「好幾段的路線怎麼判」）；「只有一段」＝鏈只有一個 `seg`，而且是最後一步。每一種情形的答案在 `test/core/single.test.js`、`chain.test.js`、`chain-battle.test.js`。
// 好幾段的要先把補丁、接點換成內容，那是 `schema/` 的事，所以這六支（`nextStep` `judge` `settleChain` `chainState` `outlook` `redo`）由組裝的人（`shell/`）用核心的 `makeRoute(零件)` 做出來再公開，名稱與簽名照下面；外殼不用管。沒有接零件的那幾支只走得動只有一段的，碰到好幾段的丟例外，不自己猜一種走法。
// 外殼照這個順序叫，全是純函式，同樣的輸入得到同樣的輸出。`campaign`＝打包好的戰役檔與它用到的資料檔
/** 【core/】【何時】一場剛開始（`path` 是空的），或最後一步已經做完。只有一段的：照順序問出擊前的選擇（`when` 不成立的跳過，選項有 `goto` 就跳到那一步）→ 那一段 → 有結果了就是 `end`。好幾段的：從最後一步往後找第一個 `when` 成立的；選了帶 `goto` 的就從那一步找起，`goto` 寫 `end` 就是走完。最後一段的結果寫 `chain: "stop"`，或後面沒有成立的步了，就是 `end`。回 `end` 就叫 `settleChain`。【失敗】最後一段還沒有結果：程式錯，丟例外 */
export declare function nextStep(run: ChainRun, campaign: Json): NextStep;
/** 【core/】一個條件現在成不成立，開打前、段與段之間用。沒寫＝成立。只有一段的：出擊前只問得到 `chose`，問別的丟例外（檢查工具先擋）。好幾段的：讀整場紀錄疊出來的 `ChainState`、最近一次的結果與之後的航程；沒有任何一段數過的條件不成立。【何時】同 `nextStep` */
export declare function judge(when: Json, run: ChainRun, campaign: Json): boolean;
/** 【core/】整條鏈的輸贏與星數，**只有這一個地方出**。鏈只有一段：照抄那一段的 `BattleResult`，不重判。好幾段的（0-5a 第 17 題「好幾段的路線怎麼判」第 5 點）：最後一步是段而且打到了，照抄那一段；鏈有任務、停在別的地方，這時才判這一次，半路停下來的不會贏、只看部分達成（無雙的場長上限到了而前面已經達標、又不是要守到收場的，算贏）；鏈沒有任務，看最後打的那一段，戰役檔寫每段平均的（`stars: "average"`），贏了的星數改取各段的平均，小數捨去、至少一顆；還沒走到有任務的那一段就停了，是輸。任何一段的 `starCap` 是 1，整條最多一顆。【何時】`nextStep` 回 `end` 之後，記戰績之前。【失敗】一段都沒打，或還沒走到 `end`：程式錯，丟例外；檢查工具保證每一條路線都判得出來 */
export declare function settleChain(run: ChainRun, campaign: Json): ChainResult;
/** 【core/】把整場紀錄疊成累計。怎麼疊看 `ChainState` 每一格的說明。【何時】`buildSetup` 裡、判段間條件與整條鏈時。純函式，疊幾次都一樣 */
export declare function chainState(run: ChainRun, campaign: Json): ChainState;
/** 【core/】條件的鍵：條件本身的文字，參數照字母排，拿掉要多少（`atLeast` `atMost` `atLeastFrac` `atMostFrac`）與看哪一段（`segment` `eachSegment`）。同一件事問不同數量，只數一次。照隊分開數的（擊沉、命中、保住這一類，名單是 `engine/core/tally.js` 的 `BY_GROUP`）點名好幾隊、或寫分隊的合稱（`BattleSetup.sets`）時，先拆成一隊一條再各叫一次，一隊一個鍵；要在同一段裡做到的與寫了 `maxRun` 的不拆。【何時】數 `tally` 與讀 `tally` 時 */
export declare function condKey(cond: Json): string;
/** 【core/】後面還有段時，整條鏈還贏不贏得了。`lost`＝已經不可能，外殼立刻講，並問「重來這一段（建議）／繼續打完」；`open`＝還有機會、看不出來，或後面沒有段了，什麼都不出。寧可少說，不可以說錯；只影響這一句話，不影響輸贏。【何時】一段的結果填進整場紀錄之後、`nextStep` 之前 */
export declare function outlook(run: ChainRun, campaign: Json): "open" | "lost";
/** 【core/】重來走過的一段：那一段的結果清成 null，它後面每一步（段、選擇、航程）都拿掉，前面的不動；`restarts` 加 1，被拿掉的那幾段的次數也併進來。回傳新的一份，不改原本的。只有一段的也用它。【何時】那一段打完之後：段後那張卡、結算頁按「重來」，或戰鬥中按「重來」收到 `end` 之後。模擬丟例外、給「重來這一段」時也可以，那時 `result` 還是 null。接著叫 `buildSetup`，不叫 `nextStep`。【失敗】`step` 不是走過的一段：程式錯，丟例外 */
export declare function redo(run: ChainRun, step: RefId): ChainRun;
/** 【core/】算一段航程（0-5a 第 18 題）：輸入照戰役檔〔航程〕加上出發時的單位，輸出每個單位的油、引擎、受損、有沒有跟上，與到達的時刻、位置。整包記進那一步的 `in`、`out`。【何時】`nextStep` 回 `transit` 之後；有 `options` 的先問完玩家，選項改過 `in` 才算。同樣的輸入與種子得到同樣的輸出 */
export declare function transit(input: Json): Json;
/** 【core/】段與段之間只跑浮沉：一艘船過了 `sec` 秒變成怎樣。`finish`＝損管把還能注的反注水注完；`none`＝不注。【何時】`buildSetup` 裡，`carry[].between.floodSec` 有寫時 */
export declare function settle(ship: Json, sec: number, counterFlood: "finish" | "none"): Json;
/** 【schema/】一場戰役連同它指到的兵器、武器、場景、規則，收成一包：戰役檔多一格 `files`（路徑 → 內容）。`read`＝路徑 → 內容，沒有這個檔回 `undefined`；`others`＝還要找哪幾個包。`weapons`＝穿越自己配掛載時選得到的武器代號，由外殼給；沒給就只有這一場指到的。清單裡不存在的略過，不丟例外。【何時】打包內容時做一次，開打時只讀這一包。【失敗】沒有這一場：丟例外 */
export declare function openCampaign(read: (path: string) => Json | undefined, id: string, others?: readonly string[], weapons?: readonly string[]): Json;
/** 【schema/】組出最後一步的 `BattleSetup`。帶入照 `carry` 指的段，找最近走過的那一步。`core` 是核心的純函式，由外殼傳進去：`settle` 只跑段間的浮沉（`between.floodSec`）；段有寫 `carry` 的才要 `carryIn`、`applyCarry`、`howMany`；有好幾段、或打完那一段還有步驟的鏈，還要核心 `makeRoute(routeParts())` 做出來的那一包：`taskOf`、`watchList`、`holdsBefore`、`playedSec`，`chainState` 也用它的（整包攤開放進來就好），少了丟例外、說少哪幾支。`carryIn` 收到的 `campaign` 是套好補丁的戰役檔，沒有 `files`；要回傳 `{ groups, world, numbers }`：分隊或角色 → 帶進來的（沒走過前段的 `skipped` 是真，這一個是真假值，和 `BattleSetup.skipped` 那一串字同名不同事；`initial` 是檔案的寫法，這裡會換成弧度再交給 `applyCarry`）、`WorldState` 的幾格、`count` 的 `as` → 數字。自己配的掛載有掛不上的（武器不在包裡、沒有那個掛點、掛點不收這一種），不丟例外：拿掉，寫在 `roles[].more.missing`，一樣一句。`campaign` 是 `openCampaign` 給的那一包，不是單獨的戰役檔。【何時】最後一筆是 `seg`、`result` 是 null。【失敗】內容缺東西：丟例外，外殼照「失敗表」回載入頁 */
export declare function buildSetup(run: ChainRun, campaign: Json, core: { readonly judge: typeof judge; readonly chainState: typeof chainState; readonly settle: typeof settle; readonly carryIn?: (run: ChainRun, campaign: Json, core: { readonly settle?: typeof settle; readonly holds?: (when: Json) => boolean; readonly full?: (unit: RefId, ammo: Readonly<Record<RefId, number>>) => number }) => Json; readonly applyCarry?: <G extends { readonly id: string; more: any }>(group: G, carried: any) => G; readonly howMany?: (count: Json, numbers: Readonly<Record<string, number>>) => number; readonly taskOf?: (run: ChainRun, campaign: Json) => Json; readonly watchList?: (run: ChainRun, campaign: Json) => readonly Json[]; readonly holdsBefore?: (run: ChainRun, campaign: Json) => (when: Json) => boolean; readonly playedSec?: (run: ChainRun) => number }): BattleSetup;
/** 【schema/】把存著的整場紀錄升到這一版，再和這一版內容對一次。【何時】每次從存檔讀出來。`campaign`＝`openCampaign` 給的那一包。`dropped`＝丟掉、換掉了什麼（變化、挑戰卡、題目、選項、走過的步、掛載、武器），一樣一句。選項不在了、新版多問了一題：用新版的預設；掛載、題目不在了：改成 null。`run` 不是 null 的，`buildSetup` 就組得出來；好幾段、有航程的鏈例外，現在還不會接。【失敗】紀錄壞掉、升不上來，或場次、場景、鏈、最後一步、它的段或角色已經不在：`run` 是 null，回到該場開頭 */
export declare function fitRun(saved: Json, campaign: Json): { readonly run: ChainRun | null; readonly dropped: readonly string[] };
/** 【schema/】好幾段的路線：核心 `makeRoute()` 要的四樣零件（套好補丁的戰役檔、換好的任務、接點換名字、條件表）。【何時】一頁做一次：`const route = makeRoute(routeParts())`，走鏈用它，也整包放進 `buildSetup` 的 `core` */
export declare function routeParts(): Json;
// —— 主線：核心不知道有主線。`timeline`＝那一包的 `timeline.json`（升到現在這一版的）。進度是普通的 JSON，外殼放在 `SaveStore.setProgress({ line })`，讀出來先過 `fitLine`。`setProgress` 是一格一格疊上去，不會清掉舊的：玩家重新開始，要先存 `{ line: null }`，再存 `startLine` 給的那一份
/** 主線的一站。`id`＝「戰役/場次」，終戰卡是 `end`；`of`＝支線掛在哪一場；`no`＝第幾場，只有 `main` 有；`arms` 是 null＝用玩家開始主線時選的，`role` 是 null＝那一場的預設 */
export interface LineStation { readonly id: string; readonly kind: "main" | "side" | "end" | "epilogue"; readonly card: TextId; readonly of: string | null; readonly role: RefId | null; readonly arms: Arms | null; readonly no: number | null }
/** 主線進度。`at`＝現在這一站，空字串＝沒有下一站了；`ended`＝看過終戰卡，就是走完；`done` 照場次代號記：`won`＝自己過的是哪幾種組合（「兵器/無雙幾倍」），`history`＝照史實結果往下過 */
export interface LineProgress { readonly schema: number; readonly arms: Arms; readonly rampage: RampageLevel; readonly at: string; readonly ended: boolean; readonly done: Readonly<Record<string, { readonly won?: readonly string[]; readonly history?: true }>> }
/** 【schema/】主線的每一站，照順序；`total`＝共幾場，只數主線的。【何時】都可以，純函式 */
export declare function lineOf(timeline: Json): { readonly stations: readonly LineStation[]; readonly total: number };
/** 【schema/】開始主線。沒選＝穿越、無雙關。【何時】`fitLine` 回 null，或玩家重新開始（先 `setProgress({ line: null })` 清掉舊的，再存這一份） */
export declare function startLine(timeline: Json, picks?: { readonly arms?: Arms; readonly rampage?: RampageLevel }): LineProgress;
/** 【schema/】離開一站，回傳新的一份，不改原本的。【何時】過了，或玩家按「照史實結果繼續」；沒過又還沒按的不要叫。`passed: false`＝照史實結果往下（支線＝跳過，終戰以後的＝結束主線），看完終戰卡也用它。離開的是現在這一站才往下走，回頭補打不動位置；過了的不會變回照史實 */
export declare function markLine(progress: LineProgress, timeline: Json, id: string, how: { readonly passed: true; readonly arms: Arms; readonly rampage: RampageLevel } | { readonly passed: false }): LineProgress;
/** 【schema/】存著的進度和這一版的主線對一次。【何時】每次從存檔讀出來。【失敗】沒有、看不懂、比這一版新：回傳 null，當作還沒開始 */
export declare function fitLine(saved: Json, timeline: Json): LineProgress | null;
/** 【schema/】這一站怎麼打。【何時】過場頁打開時。`scene.arms`＝這一場有哪幾種兵器，`ready`＝其中做好的。`why` 不是空字串就要告訴玩家：`no-such-arms` 這一場沒有選的那一種、`not-ready` 那一種還沒做好，都已經換成另一種；`card-only` 都還沒做好，只看過場卡就往下，`arms` 是 null */
export declare function linePlay(station: LineStation, progress: LineProgress, scene: { readonly arms: readonly Arms[]; readonly ready: readonly Arms[] }): { readonly role: RefId | null; readonly arms: Arms | null; readonly rampage: RampageLevel; readonly why: "" | "no-such-arms" | "not-ready" | "card-only" };
/** 【schema/】主線怎樣算過：贏，或至少 1 顆星。【何時】`settleChain` 之後 */
export declare function linePassed(result: ChainResult): boolean;
/** 【schema/】地圖與徽章。【何時】都可以，純函式。`marks`：站的代號 → `won` 自己過的、`history` 照史實的、`seen` 終戰卡看過了、`none` 還沒；`ended`＝走完；`byHand`＝主線每一場都自己過，支線與終戰以後的不算 */
export declare function lineStatus(progress: LineProgress, timeline: Json): { readonly marks: Readonly<Record<string, "won" | "history" | "seen" | "none">>; readonly won: number; readonly total: number; readonly ended: boolean; readonly byHand: boolean };
/** 【何時】外殼組好 `BattleSetup` 之後；同一份可以開好幾場，互不影響。【失敗】`BattleSetup` 是 `schema/` 查過的，缺東西＝程式錯，丟例外；外殼照「失敗表」回載入頁 */
export declare function createBattle(setup: BattleSetup, rules: ModeRules): BattlePort;
/** 【何時】接著打、背景快跑、測試。【失敗】引擎、格式或內容版本不合，或存檔壞掉：回傳原因，不丟例外 */
export declare function restoreBattle(save: SaveState, rules: ModeRules): BattlePort | WhyCode;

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
  | "tmp.return" | "tmp.ident" | "tmp.ditch" | "tmp.skip" | "tmp.watch" | "tmp.retry" | "tmp.result" | "tmp.again" | "tmp.ahead"
  // gesture
  | "look" | "aim.drag" | "target.pick" | "course.set"
  ;
/** 記進輸入紀錄的值：選到哪一個、連續值、或世界裡的一個方向或位置。不含螢幕座標 */
export type ActionValue = number | string | readonly number[] | SteerValue | { readonly unit: UnitId; readonly zone?: ZoneId } | { readonly shot: ShotId; readonly dir?: Vec3; readonly as?: WeaponCamStyle };
/** 轉向的值：已經過死區、曲線、靈敏度與反轉，而且量化過（搖桿 −127–127，方向是兩個 16 位元整數）。x 右為正、y 抬頭為正；`circle` 用 dir（世界方向） */
export interface SteerValue { readonly as: "stick" | "direct" | "tilt" | "circle" | "helm"; readonly x: number; readonly y: number; readonly dir?: Vec3 }
/** 座位檔裡的寫法：`"動作"` 或 `"動作:參數"` */
export type ActionRef = ActionId | `${ActionId}:${string}`;
/** 按下去做什麼。goto＝第一下只切到那個畫面，已經在那個畫面才真的做 */
export type KeyDo = ActionRef | { readonly do: ActionRef; readonly goto: ViewId };
/** first＝由上往下第一個 `why()` 不是 "none" 的；cycle＝每按一下換下一個，現在是哪一個看各自 `KeyState.on`。鍵上印的是這一下會做的那一個 */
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
  /** 參數是固定幾種時列出來，送出的值一定是其中一個；`args` 是其他參數的說明 */
  readonly values?: readonly string[]; readonly args?: string;
  /** 按住 0.4 秒改做哪一個 */
  readonly hold?: ActionId;
  /** 沒有單獨一條鍵名的動作，字跟著 `KeyState` 哪一格走：`at`＝武器或畫面的變體（`key.fire.main@gun`）、`pick`＝選到的那一種（`key.save.flare`）。沒寫＝有自己的字，那兩格可以不填 */
  readonly text?: "at" | "pick";
  /** phase＝只准在階段鍵組；hint＝只准在提示條 */
  readonly only?: "phase" | "hint";
}
/** 格子表（`engine/schema/pad/cells.json`）的一格，全部角色共用。`cats` 只准放哪一類動作；`maxChars` 第一行最多幾個字；`always` 意思永遠不變；`hud` 只顯示、不是鍵 */
export interface CellDef {
  readonly mean: string; readonly cats: readonly ActionCat[]; readonly maxChars: number; readonly key: string | null;
  readonly common?: true; readonly always?: true; readonly hud?: true;
}
/** 鍵上第一行准印的一條（`engine/schema/pad/labels.json`）。字在語言檔，代號是 `key.<動作>[.<參數>][@<at>]`；不在表上的不准印。`at`：`wide`＝版面檔寫了 `label` 的寬鍵、`unlock`＝有保險先解除，其他由單位、武器或畫面決定 */
export interface KeyLabel { readonly act: ActionRef; readonly at?: string; readonly cells: readonly (Cell | "HINT")[] }
/** 鍵上第二行准印的一條。`max`＝帶入的數字最大到多少，量寬度用 */
export interface KeySub { readonly id: TextId; readonly cells: readonly Cell[]; readonly max?: Readonly<Record<string, number>> }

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
/** 數字，或只含加減乘除、括號、min、max、aw ah sw sh il ir ib、別格的 .l .r .t .b .w .h 的算式。單位是像素 */
export type Len = number | string;
/** 一個位置。l r t b＝離安全區四邊多遠；st sb＝離螢幕上下緣（不扣安全區）；cx cy＝離螢幕正中多遠。左右對調由程式鏡射，不另寫 */
export interface SpotRect {
  readonly l?: Len; readonly r?: Len; readonly t?: Len; readonly b?: Len; readonly st?: Len; readonly sb?: Len;
  readonly cx?: number; readonly cy?: number; readonly w: Len; readonly h: Len;
  /** 只有這種移動方式才有這個位置 */
  readonly mover?: "stick" | "helm" | "helm2";
  /** 圓的。`reach`＝離中心多遠以內按下都算（重疊的地方以鍵優先） */
  readonly round?: true; readonly reach?: number;
  /** 准許蓋到準星區下緣 24 像素 */
  readonly over?: "aim";
  /** 這個位置比較寬，先找鍵名的這個變體 */
  readonly label?: string;
}
/** 位置 → 放哪一格。`"W7:bow"`＝那一格加參數（一格連按的拆成三顆）；一串＝合成一個（油門直條）；null＝空著 */
export type SpotMap = Readonly<Record<string, string | readonly string[] | null>>;
/** 沒有自己位置的格改用什麼：`tap` 點那裡、`hold` 按住那裡 0.4 秒、`weapon-cam` 看武器時那個位置變成這一格、`again` 再點一次現在的目標、`release` 放開就會做。`for`＝只有這幾份對照表 */
export interface SpotInstead { readonly cell: Cell; readonly how: "tap" | "hold" | "weapon-cam" | "again" | "release"; readonly spot: string; readonly for?: readonly string[] }
export interface LayoutFile {
  readonly schema: number; readonly id: LayoutId; readonly note?: string; readonly for: readonly SeatId[]; readonly spots: Readonly<Record<string, SpotRect>>;
  /** 預設 → 鍵組 → 哪個位置放哪一格。沒列的位置放同名格；`main` 以外只寫不同的。字串＝和那個預設相同 */
  readonly maps: Readonly<Record<string, string | Readonly<Record<string, SpotMap>>>>;
  readonly instead?: readonly SpotInstead[];
  /** 油門直條：`down` `up` 兩格合成一條；`detent` 那一格的第 n 個選項是直條上 `detents[n]` 高度（0–1）的吸附刻度 */
  readonly slider?: { readonly spot: string; readonly down: Cell; readonly up: Cell; readonly detent: Cell; readonly detents: readonly number[] };
  /** 左半邊拖曳是哪一種搖桿：對照表 → 直接操縱、簡易搖桿 */
  readonly drag?: Readonly<Record<string, "direct" | "stick">>;
}

/** 成績的一格。`times`＝無雙幾倍，取星最多、再取倍數高的那一次；沒打過是 0 顆、不寫倍數 */
export interface ScoreCell { readonly stars: 0 | 1 | 2 | 3; readonly times?: 2 | 3 }
/** 一種兵器的兩格：`off` 無雙關、`on` 無雙開。`wip`＝還在製作中，寫「—」不畫空星 */
export interface ScorePair { readonly off: ScoreCell; readonly on: ScoreCell; readonly wip?: true }
/** 零件 `scoreCells`（成績四格）吃的資料。左 `historic`、右 `breakthrough`；沒有的那一欄給 null，不留空格。
 * `shape`：`grid` 兩行兩欄（首頁大卡、時間線卡、結算）、`arms` 兵器卡下緣兩行（一張卡只給自己那一欄）、`row` 一行（戰績頁）。
 * `fictional`＝這一場是假想的，左欄不寫「史」。`now`＝這次打的（或現在選的）那一格亮、其他暗；沒給就全亮。`room`＝字能用多寬（像素）：長的「史無 ★☆☆ ×2」有一格放不下，整塊一起換短的「史無 1★ ×2」 */
export interface ScoreCellsParams {
  readonly shape: "grid" | "arms" | "row"; readonly historic: ScorePair | null; readonly breakthrough: ScorePair | null;
  readonly fictional?: true; readonly now?: { readonly arms: Arms; readonly rampage: boolean }; readonly room: number; readonly scale?: Settings["view"]["font"];
}

// ════════ 7 玩法零件（第 36 題） ════════
/** `modes/<類型>/rules.js` 的輸出。模擬那一半：只記結算圖要的數字，**不判條件、不判勝負**（那是 core）。不碰畫面、不用瀏覽器也能跑、不用自己的亂數、狀態全放 S */
export interface ModeRules<S extends Json = Json> {
  readonly id: ModeId;
  /** 【何時】開這一段、第 0 步之前一次；還原存檔時不叫，直接拿存的 S */
  start(ctx: RuleCtx): S;
  /** 【何時】那一步所有事件都定案之後，一件一次。直接改 state */
  onEvent?(ctx: RuleCtx, state: S, ev: SimEvent): void;
  /** 【何時】每 15 步（模擬時間 0.25 秒）一次，不是每步 */
  tick?(ctx: RuleCtx, state: S): void;
  /** 【何時】勝負定案後一次。回傳給結算頁畫圖的資料。【失敗】丟例外：結算少那張圖，輸贏不變 */
  end(ctx: RuleCtx, state: S): Json;
}
/** 規則那一半能叫的。看得到真實狀態，所以只准拿來記數字，不准拿來下命令或給提示。【何時】只在 `ModeRules` 四個函式裡面叫，不准留著以後叫 */
export interface RuleCtx {
  readonly setup: BattleSetup; readonly clock: BattleClock; readonly units: Snapshot["units"]; readonly player: UnitId | null;
  /** 兩個單位最近的外殼距離。【失敗】有一個不在場：回傳 Infinity */
  distance(a: UnitId, b: UnitId): number;
  /** 還在場的。【失敗】沒有這一隊：回傳空的 */
  unitsOf(group: GroupId): readonly UnitId[];
  /** 給自己的畫面那一半一個訊號，會變成 `mode-signal` 事件。內容不准有敵人的真實位置。【失敗】超過 2 KB：丟掉、記一筆 */
  signal(id: string, data: Json): void;
}
/** `modes/<類型>/view.js` 的輸出。畫面那一半：可以沒有。`create`【何時】這一段的載入頁一次。【失敗】丟例外：當作 `load` 被拒絕 */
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
  /** 【何時】每一格畫面一次。【失敗】丟例外：照「失敗表」停用這個零件，戰鬥繼續 */
  frame(f: FrameInfo): void;
  /** 【何時】收到 `end` 事件、結算頁出來之前一次；中途離開不叫 */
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
/** 兩種零件都拿得到的。【何時】`create` 之後、`dispose` 之前；`prompt`、`widget`、`project`、`requestRate` 要等 `start` */
export interface PartApi {
  readonly setup: BattleSetup;
  readonly settings: Settings;
  /** 用 api 要來的檔、聲音、畫面零件都掛在這裡；dispose 之後全部放掉 */
  readonly scope: Scope;
  /** 語言檔取字。【失敗】沒有這一條：回傳代號本身並記一筆，不丟例外 */
  text(id: TextId, args?: TextArgs): string;
  /** 排進提示佇列，照優先序顯示。同一句還在畫面上就不重複 */
  prompt(p: Prompt): void;
  /** 做一個操控零件。種類與參數照手冊6「共用零件」。【失敗】不認得的種類、參數不合：丟例外（程式錯） */
  widget(kind: WidgetKind, params: Json): Widget;
  /** 【失敗】還沒載到、載不到、聲道滿：不響、不擋、記一筆 */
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
/** 【何時】`remove` 之前；`dispose` 時自動收 */
export interface Widget { set(params: Json): void; remove(): void }

// ════════ 9 座位包（第 37 題） ════════
/** `seats/<座位>/index.js` 的輸出。一個座位包一份程式，多個預設只差座位檔。`create`【何時】這一段的載入頁一次。【失敗】丟例外：當作 `load` 被拒絕 */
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
  /** 【何時】`start` 之後。【失敗】座位檔沒有這個畫面、單位沒有那樣裝備：不換、記一筆 */
  goto(view: ViewId): void;
  /** 和 `BattlePort.why()` 同一個值。【何時】`start` 之後 */
  why(a: ActionRef): WhyCode;
  /** 換鍵組；null＝回到預設那一組。【何時】`start` 之後。換完 1 秒內 W2、W3 不收。【失敗】座位檔沒有這一組：不換、記一筆 */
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
/** 一包「誰要的東西」。關掉時裡面全部減一次引用，減到 0 才可能真的放掉。【何時】`close` 之前；多半在 `load()` 裡叫，打到一半也可以 */
export interface Scope {
  readonly level: ScopeLevel;
  // 三個都先重試 3 次（隔 1、2、4 秒）、雜湊不對繞過快取再抓一次，都做完才算失敗。`close` 之後才叫、或抓到一半被關：拒絕，原因 "closed"，是正常收場、不記錯（第 41 題）
  /** 【失敗】連最粗的那一層都拿不到：拒絕，載入頁給「重試」。有粗的就先給，細的抓不到不拒絕，把手的 `tier` 停在現在這一層，背景再試 */
  model(id: RefId, want: ModelTier): Promise<ModelHandle>;
  /** 【失敗】抓不到、讀不懂：拒絕。在 `load()` 裡讓它往外丟，載入頁給「重試」 */
  json(id: string): Promise<Json>;
  /** 【失敗】不拒絕：改用合成的聲音，沒有合成的就不出聲，記一筆 */
  audio(id: string): Promise<void>;
  /** 關掉時叫一次，後登記的先叫。【失敗】`fn` 丟例外：記一筆，其他的照叫 */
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
/** 【何時】外殼開起來之後都可以叫 */
export interface MemoryLedger {
  /** 記一筆；回傳的函式＝放掉那一筆，重複叫沒事 */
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
/** 每一個能讓的東西登記一個旋鈕；底座照順序轉，不知道它是什麼。【何時】登記之後、`dispose` 之前，由底座叫，一秒最多幾次 */
export interface QualityKnob {
  readonly id: string; readonly step: GiveStep;
  /** 還能讓幾小步 */ left(): number;
  /** 讓一小步。【失敗】做不到就回傳 false，底座換下一個 */ give(): boolean;
  /** 加回一小步。要先在背景準備好才回傳 "done"，還沒好回傳 "wait" */ takeBack(): "done" | "wait" | "full";
}
/** 上限檔 `engine/core/limits.json`。`view` 含 `sceneRings`（0-5b 第 46 題）、自動調整、下載 */
export interface Limits {
  readonly view: Json;
  readonly slots: SlotCounts & { readonly autoOpenMax: number; readonly pools: Readonly<Record<string, number>>; readonly world: Readonly<Record<string, number>> };
  /** `aheadPerStep`＝船往後預跑時每步跑幾小步；算進內容雜湊，每一支手機都一樣，不看裝置 */
  readonly guard: { readonly memoryMB: number; readonly stepMs: number; readonly frameSimMs: number; readonly showEventsPerStep: number; readonly aheadPerStep: number; /** 停手以後等船傷有結果，最多幾秒（模擬時間） */ readonly settleSec: number; /** 最後一次命中之後，先看幾秒才算「不會再變」 */ readonly quietSec: number; /** 一段沒有自己寫時間時，最長幾秒 */ readonly segMaxSec: number; /** 「看結算」沒按，幾秒後自己結束 */ readonly askSec: number; readonly rate: Readonly<Record<RateSource, readonly [number, number]>> };
}

// ════════ 14 爆炸與特效（第 47 題） ════════
/** 【何時】外殼的主迴圈，換段之間不叫 */
export interface FxHost {
  /** 【何時】每一格、畫面更新前。只收有畫面的事件，其他不理 */
  onEvents(evs: readonly SimEvent[], snap: Snapshot): void;
  /** 【何時】每一格一次，`onEvents` 之後、畫之前 */
  frame(f: FrameInfo, cam: CameraView): void;
  /** 時間表的 `fx` 動作與場景接點用。【失敗】找不到編號：draft 用同一族的替身、完整檢查擋下、正式版用內建閃光，都記一筆 */
  play(id: FxId, at: Vec3, o?: { readonly sec?: number | null; readonly unit?: UnitId; readonly point?: string; readonly chargeKg?: number; readonly seed?: number }): FxHandle;
  readonly knob: QualityKnob;
  readonly cost: { readonly particles: number; readonly tris: number; readonly draws: number };
}
/** 停止再生新的，已經出來的自己淡掉。【何時】任何時候，重複叫、關掉以後再叫都沒事 */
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
/** 自動存檔兩格輪流寫，加這一段開頭一格。整場紀錄另外一格，不在這裡 */
export type BattleSlot = "auto-a" | "auto-b" | "seg-start";
/** 【何時】外殼開起來、讀完存檔之後都可以叫；只有外殼拿得到。試玩頁和正式版的名字開頭不同，互不影響（第 43 題） */
export interface SaveStore {
  /** 補齊預設值的一整份 */
  settings(): Settings;
  /** 改了立刻生效並存。【失敗】存不進去：這次開著的仍有效，設定頁寫「這支手機沒有存下來」 */
  setSettings(patch: Json): Settings;
  /** 每個戰績鍵一筆；沒有就是空的 */
  records(): readonly RecordEntry[];
  /** 【何時】整條鏈打完一次。比原來那一格差就不蓋。【失敗】存不進去：這次開著的仍有效、提示一句 */
  addRecord(r: RecordEntry): void;
  /** 進度：學過哪些動作、每一場上次選了什麼、圖鑑 */
  progress(): Json;
  /** 【失敗】同 `setSettings` */
  setProgress(patch: Json): void;
  /** 【失敗】空間不夠、瀏覽器不給存：回傳 false，不丟例外；戰鬥繼續，提示一句 */
  putBattle(slot: BattleSlot, s: SaveState): Promise<boolean>;
  /** 【失敗】沒有、壞掉、版本不合：回傳 null 與原因 */
  getBattle(slot: BattleSlot): Promise<{ readonly save: SaveState | null; readonly why: WhyCode }>;
  /** 存整場紀錄。【何時】每走一步：選完、航程算完、一段開打之前、一段打完、按重來。同一筆交易裡清掉三格交戰存檔，所以存檔一定配得上紀錄。【失敗】同 `putBattle` */
  putRun(run: ChainRun): Promise<boolean>;
  /** 拿出來的是原樣，要先過 `fitRun` 才能用。【何時】首頁問「接著打」時。【失敗】沒有、壞掉：回傳 null 與原因 */
  getRun(): Promise<{ readonly run: Json; readonly why: WhyCode }>;
  /** 清掉三格交戰存檔與整場紀錄。【何時】離開結算頁、玩家放棄 */
  clearBattle(): Promise<void>;
  /** 備份碼：設定、戰績、進度；不含打到一半的 */
  exportCode(): Promise<string>;
  /** 【失敗】不是備份碼、壞掉、比這一版新：回傳原因，原來的一格都不動 */
  importCode(code: string): Promise<WhyCode>;
}

// ════════ 16 世界、操縱量、命令、傷害 【07】 ════════
// 引擎各資料夾之間的約定，玩法零件與座位包只用得到 Command 與 Release。
/** 【何時】模擬的固定步裡，`BattleSetup` 組好之後任何一步；只讀、不改任何東西，同一步問幾次都一樣。
 *  【失敗】超出場景範圍：當成同一種地的延伸（純海面＝開闊海；有場景＝最近的邊緣），不丟例外。有 `out` 的寫進去、不新建物件 */
export interface World {
  /** 地面高（公尺），含彈坑；海底是負值 */
  height(x: number, z: number): number;
  /** 坡度（度）與坡向（弧度，往下的方向） */
  slope(x: number, z: number, out: { deg: number; dir: number }): void;
  /** 含潮位的水深；陸地是 0 */
  depth(x: number, z: number): number;
  /** 地面種類的代號；水面是 "water" */
  ground(x: number, z: number): string;
  /** 掩體 0–1 */
  cover(x: number, z: number): number;
  /** 半徑內的建物編號寫進 `out`，回傳幾個；放不下的不寫，`out` 不加長 */
  props(x: number, z: number, radiusM: number, out: number[]): number;
  /** 直線打不打得到地形、建物、殘骸。沒擋到：`hit` 是 false、`t` 是 1、`prop` 是 −1 */
  block(a: Vec3, b: Vec3, out: { hit: boolean; t: number; prop: number }): void;
  /** 視線：0（擋住）–1 */
  sight(a: Vec3, b: Vec3, kind: "eye" | "radar" | "lock" | "sound"): number;
  /** 這一步的浪高（公尺，對平均水面）；陸地是 0 */
  wave(x: number, z: number): number;
  /** 公尺／秒 */
  wind(x: number, y: number, z: number, out: { x: number; y: number; z: number }): void;
  /** 多亮 0–1，含火光與探照燈。夜間＝0.08 × 倍率；月光、開砲的閃光、照明彈、探照燈、火光等的倍率取最大的一個，不相加、不相乘（0-5a 第 11 題的表） */
  light(x: number, y: number, z: number): number;
  /** 【失敗】沒有這個區域：回傳 false；名字在 `schema/` 就查過了 */
  inArea(name: string, x: number, z: number): boolean;
}
export interface AirMove {
  readonly mode: "bankG" | "direct" | "alpha";
  readonly bank: number; readonly n: number; readonly roll: number; readonly pitch: number; readonly alpha: number;
  readonly rollRate: number; readonly rollFirst: boolean; readonly nMin: number; readonly urgent: boolean; readonly push: number;
  readonly throttle: number; readonly brake: boolean; readonly gear: boolean; readonly flaps: boolean; readonly hook: boolean;
  readonly yaw: number; readonly steer: number;
}
export interface ShipMove { readonly throttle: number; readonly rudder: number }
export interface SubMove extends ShipMove { readonly depthM?: number; readonly planes?: number; readonly blow: boolean; readonly scope: number; readonly silent: boolean }
export interface LandMove { readonly throttle: number; readonly steer: number; readonly brake: boolean; readonly recover: boolean }
export interface SquadMove { readonly to: Vec3; readonly posture: "move" | "fire" | "pinned" }
export interface Controls {
  readonly move: AirMove | ShipMove | SubMove | LandMove | SquadMove;
  readonly aim: readonly { readonly mounts: string; readonly at: Vec3; readonly lead: boolean }[];
  readonly fire: readonly { readonly weapon: RefId; readonly target: UnitId | null; readonly part: ZoneId | null }[];
}
export type CommandKind =
  | "goto" | "follow-route" | "follow" | "patrol" | "escort" | "attack" | "attack-area" | "intercept" | "set-depth" | "convoy"
  | "retreat" | "withdraw" | "hold" | "launch" | "unload" | (string & {});
export interface Command {
  readonly to: GroupId | readonly GroupId[]; readonly do: CommandKind;
  readonly target?: GroupId; readonly part?: ZoneId; readonly side?: "left" | "right" | "any";
  readonly with?: readonly GroupId[]; readonly arriveAt?: number | null; readonly releaseWith?: GroupId | null;
  readonly spotter?: string | null; readonly spreadNoSpotter?: number; readonly speedFrac?: number;
  readonly ifTargetGone?: "next" | "standing" | "nearest" | "leave";
  /** 只給 `attack`：離目標多遠投（公尺，和 `Release.rangeM` 同一種量法）。沒寫＝電腦駕駛自己決定 */
  readonly releaseM?: number;
  /** 只給 `attack`：在多高投（公尺，和 `Release.altM` 同一種量法）。沒寫＝電腦駕駛自己決定 */
  readonly releaseAltM?: number;
  readonly [more: string]: Json | undefined;
}
export type DamageKind = "pierce" | "blast" | "frag" | "underwater" | "burn" | "ram";
/** 投射那一刻記在彈上，條件清單的篩選都讀這裡 */
export interface Release {
  readonly step: Step; readonly rangeM: number; readonly aboveM: number; readonly aspectDeg: number;
  readonly pass: number; readonly salvo: number; readonly clean: boolean; readonly aim: "eye" | "radar";
  /** 投射那一刻的高度；投彈前 5 秒內最大的俯角（度） */ readonly altM: number; readonly diveDeg: number;
}
export interface Damage {
  readonly step: Step; readonly tau: number; readonly target: UnitId;
  /** 世界座標：打在哪、彈往哪走、打到的那一面 */ readonly at: Vec3; readonly dir: Vec3; readonly normal: Vec3;
  /** 目標自己的座標（右、上、後）：打在哪、彈往哪走、打到的那一面。分到哪一區看這三格。被波及的，`local` 是爆點，`localDir` 朝它中心 */
  readonly local: Vec3; readonly localDir?: Vec3; readonly localNormal?: Vec3;
  readonly kind: DamageKind; readonly power: number; readonly radiusM: number; /** 命中時照飛行距離內插；null＝不看裝甲 */ readonly penMm: number | null; readonly holeM2: number; readonly igniteP: number;
  readonly chargeKg: number; readonly massKg: number; readonly fuelKg: number;
  readonly by: UnitId; readonly side: SideId; readonly weapon: RefId; readonly shot: ShotId;
  readonly cause: string; readonly credit: UnitId; readonly hand?: true; readonly release: Release;
}
export interface DamageResult {
  readonly result: HitResult; readonly killed: boolean; readonly cause: string;
  readonly zones: readonly { readonly zone: ZoneId; readonly from: ZoneState; readonly to: ZoneState }[];
}
export type ZoneState = "ok" | "suppressed" | "destroyed";
