// 走一場：從整場紀錄開始，問下一步 → 組開場 → 載入 → 打 → 填結果 → 再問，走完就結算。只管順序；往哪走、輸贏由核心判，畫面由 `stage` 演，問玩家由 `ui` 問。
// 不碰網頁：測試不開瀏覽器就能從頭走到尾。順序照 `engine/CONTRACT.md` 第 4 節。
import { chainState, nextStep, outlook, redo, settleChain } from '../core/index.js';
import { STRIKES } from './guard.js';
import { choose, enter, fill, lastSeg, mark, open, openRun, sized } from './run.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').ChainResult} ChainResult */
/** @typedef {import('../public.d.ts').NextStep} NextStep */
/** @typedef {import('../public.d.ts').BattlePort} BattlePort */
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** @typedef {import('../public.d.ts').SaveState} SaveState */
/** @typedef {import('../public.d.ts').SimEvent} SimEvent */
/** @typedef {import('../public.d.ts').FrameInfo} FrameInfo */
/** 走一條鏈的五支：一段的用核心直接給的，好幾段的給 `makeRoute(零件)` 做出來的。`chainState` 給 `buildSetup` 組開場時疊前面幾段用 @typedef {{ nextStep: typeof nextStep, outlook: typeof outlook, redo: typeof redo, settleChain: typeof settleChain, chainState: typeof chainState }} Route */
/**
 * 一段的場面。`open` 收掉以前的東西以後才會叫；`stop`＝演出要模擬停住；`busy`＝還有一段要演，先不結算
 * @typedef {{ start(battle: BattlePort): void, frame(events: readonly SimEvent[], f: FrameInfo): void, end(result: BattleResult): void, close(): void, readonly stop?: boolean, readonly busy?: boolean }} Place
 */
/** 問玩家、給玩家看的。沒給的就照預設走，測試與自動通關用。`failed`＝開不起來：哪一步壞的（`stage.open` 才是抓檔），回真＝再試一次
 * @typedef {{ loading?(run: ChainRun): { set(progress: number): void, close(): void }, failed?(error: unknown, where: 'setup' | 'stage.open' | 'battle' | 'sit' | 'stage.start'): Promise<boolean>, choose?(next: Extract<NextStep, { kind: 'choice' }>, run: ChainRun): Promise<string>, lost?(): Promise<'redo' | 'go'>,
 *   ready?(): void, result?(chain: ChainResult, run: ChainRun): void, broken?(where: string, error: unknown): void }} Ui */
/** idle 沒在打｜load 載入｜fight 打｜between 段與段之間｜result 結算｜broken 壞了，等玩家選重來 @typedef {'idle' | 'load' | 'fight' | 'between' | 'result' | 'broken'} FlowState */
/** 沒帶畫面往前算時，一次算幾步（10 秒） */
const SLICE = 600;
/** 畫面一格最多當成過了幾秒 */
const FRAME = 0.1;
/** 只有一段的鏈 */
export const ALONE = /** @type {Route} */ ({ nextStep, outlook, redo, settleChain, chainState });

/**
 * @typedef {{ readonly campaign: any, build: (run: ChainRun) => BattleSetup, crew: (next: Extract<NextStep, { kind: 'seg' }>, run: ChainRun) => import('./run.js').Crew,
 *   stage: { open(setup: BattleSetup, o: { run: ChainRun, progress: (n: number) => void, broken: (where: string, error: unknown) => void }): Promise<Place> }, battle: (setup: BattleSetup, place: Place, save: SaveState | null) => BattlePort | string,
 *   room?: (setup: BattleSetup, place: Place, run: ChainRun) => import('../public.d.ts').SlotCounts | null, route?: Route, feel?: () => 'arcade' | 'real', autoOf?: (setup: BattleSetup) => readonly string[], fresh?: (run: ChainRun) => ChainRun, save?: Pick<import('../public.d.ts').SaveStore, 'putRun' | 'putBattle' | 'clearBattle'>, marked?: () => unknown, record?: (chain: ChainResult, run: ChainRun, id: string) => void, ui?: Ui, note?: (where: string, error: unknown) => void, draft?: boolean }} FlowOptions
 *   `build`＝`buildSetup()` 包好；`crew`＝這一段誰去、帶什麼；`battle`＝開一場或從存檔接（回傳字串＝接不上的原因）；`room`＝開場量速度，回這一段的名額，沒有要改回 null，重來與接存檔都不再量；`autoOf`＝座位檔的 `auto`；`record`＝記戰績，同一份結果只叫一次；`marked`＝上一次記的是哪一份（`record` 收到的 `id`），存在手機裡，重開頁面才不會再記；`fresh`＝重來這一段以前，把打到一半改過的設定（輔助）寫進紀錄；`draft`＝出錯直接停
 */
/** @param {FlowOptions} o */
export function makeFlow(o) {
  const route = o.route ?? ALONE, ui = o.ui ?? {}, note = o.note ?? (() => {});
  let run = /** @type {ChainRun | null} */ (null), state = /** @type {FlowState} */ ('idle'), battle = /** @type {BattlePort | null} */ (null), place = /** @type {Place | null} */ (null), chain = /** @type {ChainResult | null} */ (null);
  /** 換了一輪，還在等的那一輪就作廢 */ let turn = 0;
  let setup = /** @type {BattleSetup | null} */ (null), skipping = false, slot = 0, recorded = /** @type {unknown} */ (''), /** 畫面連著壞了幾格 */ bad = 0, /** 存檔為什麼沒接上 */ fell = '', /** 沒了一架，等換好 */ swapped = false;
  /** 誰讓時鐘停住 @type {Map<'pause' | 'cine' | 'seat', () => void>} */ const holds = new Map();

  /** @param {'pause' | 'cine' | 'seat'} by @param {number | null} want null＝收回 */
  function rate(by, want) {
    if (want === null) { holds.get(by)?.(); holds.delete(by); return; }
    if (!holds.has(by) && battle) holds.set(by, battle.requestRate({ by, want }));
  }
  const keep = async () => { if (run) await o.save?.putRun(run); };
  /** 收掉現在這一段的畫面與模擬 */
  function shut() {
    holds.clear(); skipping = false; swapped = false; bad = 0;
    const p = place, b = battle; place = null; battle = null;
    try { p?.close(); } catch (e) { note('stage.close', e); if (o.draft) throw e; } finally { b?.close(); }
  }
  /** 模擬或座位壞了：停下來、存起來，讓玩家選重來 @param {string} where @param {unknown} error */
  function broken(where, error) {
    if (o.draft) throw error;
    if (state === 'broken') return;
    note(where, error); state = 'broken'; ui.broken?.(where, error);
  }
  /** 沒有人選的時候用戰役檔寫的預設；那一個現在選不到就用第一個 @param {Extract<NextStep, { kind: 'choice' }>} next */
  const preset = (next) => { const d = o.campaign.choices?.find((/** @type {any} */ q) => q.id === next.choice)?.default; return next.options.includes(d) ? d : next.options[0]; };
  /** 問下一步，走到要打的那一段或走完 @param {number} my */
  async function walk(my) {
    while (run) {
      const next = route.nextStep(run, o.campaign);
      if (next.kind === 'end') return finish();
      if (next.kind === 'transit') throw new Error(`航程還不會走（CAP-08）：${next.transit}`);
      if (next.kind === 'choice') {
        const picked = ui.choose && next.options.length > 1 ? await ui.choose(next, run) : preset(next);
        if (my !== turn) return;
        run = choose(run, next, picked); await keep(); if (my !== turn) return; continue;
      }
      run = enter(run, next, o.crew(next, run)); await keep(); if (my !== turn) return;
      return play(my, null);
    }
  }
  /** 打最後那一段。先收舊的再載新的：兩份地形不同時在。哪一步壞了都一樣：留在載入頁，給「重試」「回時間線」 @param {number} my @param {SaveState | null} saved */
  async function play(my, saved) {
    if (!run) return;
    let now = run; const card = ui.loading?.(run); let from = saved, where = /** @type {Parameters<NonNullable<Ui['failed']>>[1]} */ ('setup');
    try {
      for (;;) {
        shut(); state = 'load';
        try {
          where = 'setup'; let S = setup = from?.setup ?? o.build(now);
          where = 'stage.open'; const scene = await o.stage.open(S, { run: now, progress: (n) => card?.set(n), broken });
          if (my !== turn) { scene.close(); return; }
          place = scene;
          where = 'battle'; const wide = from || open(now)?.restarts ? null : o.room?.(S, scene, now) ?? null;
          if (wide) { run = now = sized(now, wide); await keep(); if (my !== turn) return; S = setup = o.build(now); }
          const got = o.battle(S, scene, from);
          if (typeof got === 'string') { fell = got; note('save', got); from = null; continue; } // 接不上：從這一段的開頭
          battle = got;
          where = 'sit'; if (!from) sit(S);
          where = 'stage.start'; scene.start(battle); break;
        } catch (e) {
          if (my !== turn) return;
          if (o.draft) throw e;
          note(where, e); shut();
          const again = await ui.failed?.(e, where) ?? false;
          if (my !== turn) return;
          if (!again) { state = 'idle'; return; }
        }
      }
      if (/** @type {FlowState} */ (state) === 'broken') return; // 座位一開始就壞了：卡已經出來，不往下走
      state = 'fight';
      if (!from) void o.save?.putBattle('seg-start', battle.save());
    } finally { card?.close(); }
    ui.ready?.();
  }
  /** 坐進去，再把座位檔寫的那幾件交給電腦 @param {BattleSetup} setup */
  function sit(setup) {
    const me = setup.player, role = me && /** @type {any[]} */ (/** @type {unknown} */ (setup.roles)).find((r) => r.id === me.role), at = run && open(run); if (!battle || !me || !role || !at) return;
    const group = /** @type {{ shareWith?: string }} */ (role).shareWith ?? role.id, unit = [...battle.snapshot().units.values()].find((u) => u.group === group);
    const why = unit ? battle.sit({ unit: unit.id, seat: me.seat, preset: me.preset, assists: at.assists, turnFeel: o.feel?.() ?? 'arcade' }) : 'no-unit';
    if (why) throw new Error(`坐不進去：${why}`);
    battle.step(1); for (const a of o.autoOf?.(setup) ?? []) battle.act('auto', a);
  }
  /** 這一段打完 @param {BattleResult} result */
  async function over(result) {
    const my = ++turn; if (!run) return;
    state = 'between'; place?.end(result);
    run = fill(run, result); await keep(); if (my !== turn) return;
    if (result.chain === 'next' && route.outlook(run, o.campaign) === 'lost' && ui.lost) {
      const pick = await ui.lost(); if (my !== turn) return;
      if (pick === 'redo') return void flow.redo();
    }
    await walk(my);
  }
  function finish() {
    if (!run) return;
    chain = route.settleChain(run, o.campaign); state = 'result';
    const id = mark(run); if (id !== (o.marked?.() ?? recorded)) { recorded = id; o.record?.(chain, run, id); }
    ui.result?.(chain, run);
  }
  const guard = (/** @type {Promise<unknown>} */ p) => p.catch((e) => { broken('flow', e); });

  const flow = {
    get state() { return state; }, get run() { return run; }, get battle() { return battle; }, get place() { return place; }, get chain() { return chain; },
    /** 已經離開（或沒了），在等結果：問核心，不自己記，讀存檔回來才會一樣 */ get left() { return battle?.why('tmp.return') === 'leaving'; },
    /** 中間段：後面還有步 */ get mid() { return !!battle && !!(/** @type {{ mid?: boolean } | null} */ (setup?.goal ?? null))?.mid; },
    /** 開始一條鏈，或接著走一份存著的紀錄（先過 `fitRun`）；`saved`＝打到一半的那一格。回傳那一格為什麼沒接上、改從這一段的開頭；接上了、本來就沒有是空字串 @param {ChainRun} next @param {SaveState | null} [saved] */
    async begin(next, saved = null) { const my = ++turn; shut(); chain = null; fell = ''; run = next; await (open(next) ? play(my, saved) : walk(my)); return fell; },
    /** 場面重開一次，模擬接回同一刻：改了要重開底座才換得掉的設定 */
    async renew() { if (!battle || state !== 'fight') return; const kept = battle.save(), my = ++turn; await guard(play(my, kept)); },
    /** 每一格叫一次 @param {number} dt 真實過了幾秒 */
    frame(dt) {
      const b = battle, p = place; if (!b || !p || (state !== 'fight' && state !== 'between' && state !== 'result')) return;
      const d = Math.min(FRAME, Math.max(0, dt)); let events = /** @type {readonly SimEvent[]} */ ([]);
      if (state === 'fight') {
        rate('cine', p.stop ? 0 : null);
        try { if (skipping) { b.step(SLICE); b.drain(); } else { b.advance(dt); events = b.drain(); } } catch (e) { broken('sim', e); return; }
      }
      try { p.frame(events, { snap: b.snapshot(), dt: d, alpha: b.clock.alpha }); bad = 0; } catch (e) {
        if (o.draft) throw e;
        if (++bad === 1) note('stage.frame', e); // 一格一筆會把前面的擠掉，只記頭一次
        if (bad === STRIKES && state === 'fight') { broken('stage.frame', e); return; }
      }
      // 換了一架、坐回去了：存一次
      if (state === 'fight') { if (events.some((e) => e.kind === 'player-lost' && e.data.next === 'next-unit')) swapped = true; if (swapped && b.snapshot().player.unit !== null) { swapped = false; void flow.keep(); } }
      const r = state === 'fight' && !p.stop && !p.busy ? b.result() : null; if (r) void guard(over(r));
    },
    /** 暫停：時鐘歸零，順便存一份 @param {boolean} on */
    pause(on) { rate('pause', on ? 0 : null); if (on) void flow.keep(); },
    /** 打到一半存一份：暫停、切到背景時叫。兩格輪流寫 */
    async keep() { if (battle && state === 'fight') { slot ^= 1; await o.save?.putBattle(slot ? 'auto-a' : 'auto-b', battle.save()); } },
    /** 返航、結算、結束這一場：同一件事。再按一次＝現在結算。回傳不能按的原因 @returns {string} */
    leave() { if (!battle || state !== 'fight') return 'ended'; return battle.act('tmp.result'); },
    /** 等結果的時候快轉 @param {boolean} on */ fast(on) { rate('seat', on ? 8 : null); },
    /** 不帶畫面算到這一段收場 */ skip() { if (state === 'fight') skipping = true; },
    /** 重來這一段（或走過的某一段）：後面的步清掉 @param {string} [step] */
    redo(step) { const s = step ?? (run && lastSeg(run)?.step); if (!run || !s) return; const my = ++turn; chain = null; run = route.redo(run, s); run = o.fresh?.(run) ?? run; void guard(keep().then(() => my === turn ? play(my, null) : undefined)); },
    /** 整場重來：同樣的選擇，從頭走 */
    again() { if (!run) return; const { campaign, scene, chain: id, arms, rampage, difficulty, challenges, variants, pickedOrder } = run; void guard(flow.begin(openRun({ campaign, scene, chain: id, arms, rampage, difficulty, challenges, variants, order: pickedOrder }))); },
    /** 收掉：`forget`＝連打到一半的也清（離開結算頁、放棄） @param {{ forget?: boolean }} [x] */
    async quit({ forget = false } = {}) { turn++; const kept = forget ? null : flow.keep(); shut(); run = null; chain = null; state = 'idle'; await kept; if (forget) await o.save?.clearBattle(); },
  };
  return flow;
}
/** @typedef {ReturnType<typeof makeFlow>} Flow */
