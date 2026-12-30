// 外殼的入口：一頁叫一次 `openShell()`，拿到「開一條鏈」「暫停」「重來」。它把每一件零件接起來：存檔、面板、底座、外觀、場面、核心；規則不在這裡，要打什麼由戰役包決定，單位怎麼動由交進來的行為、武器、感測決定。
import { buildSetup, fitRun, PATHS, routeParts } from '../schema/index.js';
import * as core from '../core/index.js';
import { openBase } from '../base/index.js';
import { makeLook } from '../base/look/index.js';
import { terrainKind } from '../world/load.js';
import { RECIPES } from '../fx/index.js';
import { expandSeat } from '../padkit/seat.js';
import { openPanels } from '../padkit/panels/index.js';
import { assistsOf, seatOf } from './assist.js';
import { CLOSING } from './cues.js';
import { makeFlow } from './flow.js';
import { boostOf } from './front/pick.js';
import { guardRules } from './guard.js';
import { makeHorde } from './horde.js';
import { entryOf, keyOf, resultOf } from './result.js';
import { aided, lastSeg, open as unfinished, openRun } from './run.js';
import { makeStage } from './stage.js';
import { makeFilm, makeRepair } from './veil.js';
export { makeFlow } from './flow.js';
export { guardParts, guardRules } from './guard.js';
export { openRun } from './run.js';
export { SAVE_SCHEMA } from '../core/index.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').SaveState} SaveState */
/** @typedef {import('../public.d.ts').Settings} Settings */
/** @typedef {import('../padkit/panels/kit.js').Line} Line */
/** 沒有玩法零件的規則：什麼都不記 @type {import('../public.d.ts').ModeRules} */
const PLAIN = { id: /** @type {any} */ ('plain'), start: () => ({}), end: () => null };
/** 核心給 `buildSetup` 用的那幾支；要看前面幾段的那幾支跟著 `route` */
const CORE = { carryIn: core.carryIn, applyCarry: core.applyCarry, howMany: core.howMany };

/**
 * 頁面交進來的。內容（戰役包、座位檔、字、特效表、模型清單）先讀好，外殼不自己抓檔
 * @typedef {{
 *   root: HTMLElement, canvas: HTMLCanvasElement, campaign?: any, engine: string, content?: string, save: import('../public.d.ts').SaveStore, limits?: any,
 *   pads: { data: import('../padkit/index.js').PadData, files: Record<string, import('../public.d.ts').SeatFile> }, fx: import('./stage.js').FxData,
 *   models: { row: import('../base/draw/models.js').Catalog['row'], asset: (file: string) => string, lib?: (id: string) => any }, terrain?: (id: string, file: string) => string,
 *   behaviors: Record<string, import('../core/parts.js').Behavior>, weapons: Record<string, import('../core/parts.js').Weapon>, sense: import('../core/parts.js').Sense,
 *   seats: Readonly<Record<string, import('../public.d.ts').SeatModule>>, modes?: Readonly<Record<string, import('../public.d.ts').ModeViewModule>>, rules?: Readonly<Record<string, import('../public.d.ts').ModeRules>>,
 *   route?: import('./flow.js').Route, crew?: import('./flow.js').FlowOptions['crew'],
 *   home: () => void, swap?: () => void, changed?: () => void, title?: (run: ChainRun) => { title: Line, brief?: readonly Line[], goal?: Line | undefined, tag?: Line }, ready?: () => void, note?: (where: string, detail: unknown) => void, draft?: boolean
 * }} ShellOptions
 *   `campaign`＝`openCampaign()` 給的那一包，可以晚一點用 `shell.load()` 交；`content`＝這一包的雜湊，存檔配不配得上看它；`terrain`＝場景的檔在哪；`route`＝換掉走鏈的規則，測試用；沒給就用核心的，一段、好幾段都走得完；`home`＝「回時間線」去哪，一定要給，不然是空白畫面；`swap`＝結算頁「換武器再打」，沒給就再打一次；`changed`＝玩家改了設定；`draft`＝出錯直接停，測試與草稿用
 */

/** @param {ShellOptions} o */
export function openShell(o) {
  const limits = o.limits ?? core.limits, route = o.route ?? /** @type {import('./flow.js').Route} */ (core.makeRoute(/** @type {any} */ (routeParts()))), { save, pads, root } = o, settings = () => save.settings(), lang = pads.data.lang, notes = /** @type {string[]} */ ([]);
  const say = (/** @type {any} */ d) => /** @type {string} */ (d?.message ? [d.message, d.id ?? '', d.cause?.message ?? ''].filter(Boolean).join(' ') : typeof d === 'string' ? d : JSON.stringify(d) ?? '');
  const note = (/** @type {string} */ where, /** @type {unknown} */ d) => { notes.push(`${where}：${say(d)}`); if (notes.length > 200) notes.shift(); o.note?.(where, d); };
  const panels = openPanels({ root, data: pads.data, settings, onMiss: (w) => note('text', w) }), kit = panels.kit, text = (/** @type {string} */ id, /** @type {any} */ args) => kit.say(id, args);
  const raw = (/** @type {'hull' | 'sink'} */ kind, /** @type {string} */ id) => campaign?.files[PATHS[kind](id) ?? ''] ?? null, sizeOf = (/** @type {string} */ id) => { const s = raw('hull', id)?.size; return s && s.hi.map((/** @type {number} */ v, /** @type {number} */ i) => v - s.lo[i]); };
  let campaign = o.campaign ?? null, content = o.content ?? '', chosen = /** @type {Partial<import('./run.js').Crew> | null} */ (null);
  const weights = () => campaign.files[PATHS.score()] ?? { win: 1000, star: 500 };
  /** 停著的原因：暫停頁、倒數、離開畫面。清空了才走 @type {Set<string>} */ const held = new Set();
  let stage = /** @type {ReturnType<typeof makeStage> | null} */ (null), stopCount = /** @type {(() => void) | null} */ (null), page = /** @type {{ close(): void } | null} */ (null), tick = 0, last = 0, closed = false, before = /** @type {import('../public.d.ts').RecordEntry | null | undefined} */ (undefined), saved = true;

  const calm = () => { const v = settings().access.lessShake; return v === 'system' ? matchMedia('(prefers-reduced-motion: reduce)').matches : v; };
  let base = /** @type {ReturnType<typeof openBase>} */ (/** @type {unknown} */ (null)), opened = '';
  /** 只有重開底座才換得掉的設定 */ const deep = () => JSON.stringify([settings().view.quality, settings().data.saver]);
  /** 開底座、外觀、場面。畫質、省流量改了就整套重開一次，模型從瀏覽器的快取再讀 */
  function boot() {
    stage?.close(); base?.close(); stage = null; const look = makeLook({ body: (id) => raw('hull', id), lib: o.models.lib, wind: () => stage?.air() ?? null });
    base = openBase({
      canvas: o.canvas, limits, tier: settings().view.quality, saver: settings().data.saver, volume: settings().volume, look, sounds: RECIPES, calm, note,
      catalog: { row: o.models.row, size: sizeOf, points: (id) => { const p = raw('hull', id)?.points; return p && Object.fromEntries(Object.entries(p).map(([k, v]) => [k, /** @type {any} */ (v).at])); } }, asset: o.models.asset,
      ...(o.terrain && { kinds: (/** @type {any} */ p) => ({ terrain: terrainKind({ ...p, url: o.terrain }) }) }),
      life: {
        hold: () => { hold('life', true); return () => hold('life', false); }, save: () => { void flow.keep(); },
        say: (s, left) => { repair.say(s, left); if (s === 'away' || s === 'wait') { pause(); base.life.resume(); } else if (s === 'dead') void flow.keep(); },
      },
      tag: () => (/** @type {any} */ (flow.place))?.pad?.prompt({ text: 'ui.tag.memory', priority: 5 }),
    });
    opened = deep();
    return stage = makeStage({
      base, look, limits, root, pads, seats: o.seats, modes: o.modes, fx: o.fx, settings, text, raw, sinkFile: async (f) => { const r = await fetch(o.models.asset(f)); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.arrayBuffer(); },
      onPause: () => pause(), act: (a) => { if (!CLOSING.includes(/** @type {any} */ (a))) return false; if (a === 'tmp.retry') flow.redo(); else flow.leave(); return true; }, note, draft: o.draft,
    });
  }
  const repair = makeRepair(kit, { ask: panels.ask, reload: () => location.reload() });
  boot();
  const leaveBar = panels.leaving((what) => { if (what === 'fast') flow.fast(true); else if (what === 'skip') flow.skip(); else flow.leave(); });

  const film = makeFilm(kit, {
    skip: () => /** @type {any} */ (flow.place)?.sink.skip(),
    turn(on) { const p = /** @type {any} */ (flow.place); leaveBar.close(); p?.show(!on); p?.active(!on && !held.size && flow.state === 'fight'); },
  });

  /** 無雙那一條 */ const horde = makeHorde(kit);

  // —— 停與走 ——
  /** @param {string} why @param {boolean} on */
  function hold(why, on) {
    if (on) held.add(why); else held.delete(why);
    const stop = held.size > 0; flow.pause(stop); /** @type {any} */ (flow.place)?.active(!stop && flow.state === 'fight'); base.sound.quiet(stop);
  }
  /** 倒數三秒再走。暫停時改了要重開底座的設定，先換好、接回同一刻，再倒數 */
  function go() {
    if (flow.state === 'fight' && deep() !== opened) { void flow.renew(); return; }
    if (held.has('turn')) { hold('page', false); return; } // 還直的拿著：等轉回來
    stopCount?.(); hold('page', true); stopCount = panels.countdown(() => { stopCount = null; hold('page', false); });
  }
  /** 直的拿：停著；轉回來倒數再走，有別的頁開著就等那一頁 @param {boolean} on */
  function upright(on) {
    if (on === held.has('turn')) return; if (on && stopCount) { stopCount(); stopCount = null; held.delete('page'); }
    hold('turn', on); if (!on && !page && flow.state === 'fight') go();
  }
  function shutPage() { stopCount?.(); stopCount = null; const p = page; page = null; p?.close(); }
  const playOf = (/** @type {ChainRun} */ r) => ({ arms: r.arms, rampage: r.rampage, level: r.difficulty, ...(campaign.fictional && { fictional: true }) });
  function pause() {
    const run = flow.run; if (!run || flow.state !== 'fight' || page) return;
    stopCount?.(); stopCount = null; hold('page', true); const about = o.title?.(run);
    const seg = lastSeg(run), task = /** @type {any} */ (/** @type {any} */ (flow.place)?.setup.goal)?.text, many = run.path.filter((s) => s.kind === 'seg').length > 1, close = (/** @type {() => void} */ f) => () => { page = null; f(); };
    page = panels.pause({
      play: playOf(run), ...(task && lang[task] ? { goal: task } : about?.brief && { goal: about.goal ?? about.brief[0], notes: about.brief.filter((l) => l !== (about.goal ?? about.brief?.[0])) }), resume: close(go), restart: close(() => flow.again()), ...(many && seg && { redo: close(() => flow.redo()) }), settings: () => openSettings(),
      end: close(() => { flow.leave(); hold('page', false); }), home: close(() => leaveAll()), report: () => panels.report(report()),
    });
  }
  /** 這一段的座位有哪些輔助、開著沒 @param {string} seg @param {string | null} role @param {ChainRun} run */
  const aids = (seg, role, run) => { const seat = seatOf(campaign, seg, role, run.arms); return assistsOf((seat && expandSeat(pads.files, seat).assists) || [], run.difficulty, settings().assist); };
  const helped = (/** @type {{ id: string, on: boolean }[]} */ list) => list.filter((a) => a.on).map((a) => a.id);
  /** 設定頁；`assists`＝還沒開打時由戰役頁給 @param {readonly { id: string, on: boolean }[]} [assists] */
  function openSettings(assists) {
    const run = flow.run, seg = run && lastSeg(run), setup = /** @type {any} */ (flow.place)?.setup, pad = /** @type {any} */ (flow.place)?.pad;
    panels.settings({ get: settings, change, assists: seg ? aids(seg.seg, seg.role, run) : assists ?? [], haptic: !!pad?.haptic.supported, ...(pad && setup && { tiltAsk: () => pad.tilt.ask() }) });
  }
  /** 改設定：存起來，現在這一場馬上照新的 @param {any} patch */
  function change(patch) { saved = true; save.setSettings(patch); base.sound.volume(settings().volume); /** @type {any} */ (flow.place)?.restyle(); o.changed?.(); return saved; }
  const report = () => [`${o.engine} ${content}`, JSON.stringify({ state: flow.state, run: flow.run, base: base.stat }), ...notes.slice(-30)].join('\n');
  /** 拿掉蓋在場面上的 */
  const clear = () => { leaveBar.close(); film.close(); repair.close(); horde.close(); };
  /** 離開這一場。打到一半的留著，下次接著打；`forget`＝打完了、在結算頁離開才清 @param {{ forget?: boolean, to?: (() => void) | undefined }} [x] */
  function leaveAll({ forget = false, to = o.home } = {}) { shutPage(); clear(); void flow.quit({ forget }).then(() => { stage?.close(); held.delete('page'); base.sound.quiet(false); to?.(); }); }

  // —— 走一條鏈 ——
  const makeOne = (/** @type {unknown} */ place) => core.makeCore({ behaviors: o.behaviors, weapons: o.weapons, sense: o.sense, world: /** @type {any} */ (place).kit, engine: o.engine, content, limits, marks: false, now: () => performance.now() });
  const rulesOf = (/** @type {import('../public.d.ts').BattleSetup} */ setup) => guardRules(o.rules?.[setup.play] ?? PLAIN, { draft: o.draft, note });
  /** 戰役檔替這一段放寬的名額 @param {string | undefined} seg */ const budgetOf = (seg) => campaign.segments.find((/** @type {any} */ x) => x.id === seg)?.budget ?? [];
  const flow = makeFlow({
    get campaign() { return campaign; }, route, draft: o.draft, note, save, feel: () => settings().control.turnFeel,
    stage: { open: (setup, x) => (deep() === opened && stage ? stage : boot()).open(setup, x) },
    build: (run) => { const s = buildSetup(run, campaign, /** @type {any} */ ({ ...CORE, ...route })); for (const x of /** @type {any} */ (s).skipped ?? []) note('setup', x); return s; },
    crew: o.crew ?? ((next, run) => {
      const was = lastSeg(run), want = chosen ?? was, role = want?.role && next.roles.includes(want.role) ? want.role : next.roles[0] ?? null;
      return { seed: (Math.random() * 2 ** 31) | 0, slots: core.grant(core.openSlots(limits.guard.stepMs, limits), budgetOf(next.seg)), role, loadout: want?.role === role ? want?.loadout ?? null : null, assists: helped(aids(next.seg, role, run)) };
    }),
    fresh: (run) => { const s = unfinished(run); return s ? aided(run, helped(aids(s.seg, s.role, run))) : run; },
    room(setup, place, run) {
      try { const b = makeOne(place).createBattle(setup, rulesOf(setup)); try { return core.grant(core.openSlots(core.trial(b, () => performance.now()), limits), budgetOf(lastSeg(run)?.seg)); } finally { b.close(); } } catch (e) { note('room', e); if (o.draft) throw e; return null; }
    },
    battle(setup, place, from) {
      const made = makeOne(place), rules = rulesOf(setup); return from ? made.restoreBattle(from, rules) : made.createBattle(setup, rules);
    },
    autoOf: (setup) => { const p = setup.player, s = p && expandSeat(pads.files, `${p.seat}/${p.preset}`); return s?.auto ?? []; },
    // 「最後記過哪一份」存在進度裡：停在結算頁關掉再接回來，不會再記一次
    marked: () => /** @type {any} */ (save.progress()).recorded,
    record(chain, run, id) { before = save.records().find((r) => r.key === keyOf(run)) ?? null; saved = true; save.addRecord(entryOf(chain, run, { weights: weights(), engine: o.engine, fictional: !!campaign.fictional, at: new Date().toISOString() })); save.setProgress({ recorded: id }); },
    ui: {
      loading(run) {
        shutPage(); clear(); const t = o.title?.(run) ?? { title: `${lead(campaign)}.title` };
        const card = panels.loading({ title: t.title, ...(t.brief && { brief: t.brief }), ...(t.tag && { tag: t.tag }), what: 'load.wait', progress: 0, retry: () => again(true), back: () => { again(false); leaveAll(); } });
        page = asking = card; return { set: (n) => card.set({ progress: n, fail: undefined }), close() { if (page === card) page = null; card.close(); } };
      },
      /** 抓不到檔才說網路；別的壞法說開不起來，原因在 `notes`、「回報問題」裡 */
      failed: (e) => new Promise((done) => { again = done; asking?.set({ fail: ['net', 'hash'].includes(/** @type {any} */ (e)?.why) ? 'load.fail' : 'load.broken' }); }),
      ready() { go(); o.ready?.(); },
      /** 題目、選項、預設、倒數幾秒都照戰役檔；出擊前不倒數 */
      choose: (next, run) => new Promise((done) => {
        const q = campaign.choices.find((/** @type {any} */ x) => x.id === next.choice), sec = q.seconds === undefined ? (run.path.length ? 20 : 0) : q.seconds ?? 0; shutPage(); hold('page', true);
        const goal = o.title?.(run).goal; page = panels.ask({ title: q.title, ...(goal && { text: goal }), ...(sec && { sec }), pick: (id) => { page = null; hold('page', false); done(id); }, options: next.options.map((id) => { const x = q.options.find((/** @type {any} */ y) => y.id === id); return { id, text: x.text, ...(x.cost && { note: x.cost }), best: id === q.default }; }) });
      }),
      lost: () => new Promise((done) => { panels.lost({ redo: () => done('redo'), go: () => done('go') }); }),
      result(chain, run) {
        leaveBar.close(); horde.close(); const many = run.path.filter((s) => s.kind === 'seg').length > 1;
        const best = before === undefined ? save.records().find((r) => r.key === keyOf(run)) ?? null : before; before = undefined; // 接回來的：這一次沒有記，拿存著的那一筆
        const card = panels.result(resultOf(chain, run, { text: lead(campaign), weights: weights(), has: (id) => id in lang, best, saved, fictional: !!campaign.fictional, goal: /** @type {any} */ (flow.place)?.setup.goal?.stars, boost: boostLine(run) }), {
          again: () => { page = null; flow.again(); }, swap: () => { page = null; if (o.swap) leaveAll({ forget: true, to: o.swap }); else flow.again(); }, home: () => { page = null; leaveAll({ forget: true }); }, ...(many && chain.outcome !== 'win' && { redo: () => { page = null; flow.redo(); } }), report: () => panels.report(report()),
        }); page = card;
      },
      broken() { shutPage(); hold('page', true); page = panels.ask({ title: 'ask.broken', text: 'ask.broken.text', options: [{ id: 'redo', text: 'lost.redo', best: true }, { id: 'home', text: 'ui.home' }], pick: (id) => { page = null; if (id === 'redo') flow.redo(); else leaveAll(); } }); },
    },
  });
  let again = (/** @type {boolean} */ _v) => {}, asking = /** @type {{ set(x: any): void, close(): void } | null} */ (null);

  /** 無雙加成那一句，照最後打的那一段 @param {ChainRun} run */
  function boostLine(run) { const s = lastSeg(run); return s?.role ? boostOf(campaign, /** @type {any} */ ({ scene: run.scene, role: s.role, arms: run.arms, rampage: run.rampage })).map((l) => kit.word(l)).join('、') : ''; }

  // —— 每一格 ——
  /** 走一格；自己有一支每格叫一次的，測試也可以自己叫 @param {number} dt 真實過了幾秒 */
  function frame(dt) {
    flow.frame(dt); const b = flow.battle; film.frame(/** @type {any} */ (flow.place)?.sink.cine ?? null);
    if (b && flow.state === 'fight' && !flow.place?.stop) { const snap = b.snapshot(); leaveBar.set({ closing: snap.closing, why: (a) => b.why(a), left: flow.left, mid: flow.mid }); horde.frame(snap.closing ? null : snap); }
    else horde.frame(null);
  }
  const loop = (/** @type {number} */ t) => { if (closed) return; tick = requestAnimationFrame(loop); const dt = last ? (t - last) / 1000 : 0; last = t; frame(dt); };

  // 直的還是橫的看這一塊的長寬，和按鍵層同一個算法
  const shape = new ResizeObserver(() => { const r = root.getBoundingClientRect(); if (r.width && r.height) upright(r.height > r.width); }); shape.observe(root);

  const shell = {
    /** 改畫質會換一份，用的時候現拿 */ get base() { return base; }, get stage() { return stage; }, route, flow, panels, text, notes, frame, pause, go, report, settings: openSettings,
    /** 換一包內容：首頁選了另一場時叫，不能正在打 @param {any} next `openCampaign()` 給的 @param {string} hash 這一包內容的雜湊 */
    load(next, hash) { if (flow.run) throw new Error('還在打，不能換內容'); campaign = next; content = hash; },
    /** 開始一條鏈 @param {import('./run.js').Pick} pick @param {Partial<import('./run.js').Crew> | null} [crew] 選好的角色與掛載；沒給用這一段的第一個角色與戰役檔的掛載 */
    start(pick, crew = null) { chosen = crew; return flow.begin(openRun(pick)); },
    /**
     * 接著打。`at`＝接到哪裡：`here` 同一刻、`seg` 從這一段的開頭（或段與段之間）、`none` 沒得接。`why`＝為什麼不是同一刻的代號，本來就停在段間、結算的是空字串。
     * 退回開頭而且有原因的，畫面會提示一句；內容換過、丟掉了什麼，一樣一筆寫進 `notes`
     * @returns {Promise<{ at: 'here' | 'seg' | 'none', why: string }>}
     */
    async resume() {
      const got = await /** @type {any} */ (save).latest(); if (!got.run) return { at: 'none', why: got.why || 'none' };
      const fit = fitRun(got.run, campaign), run = /** @type {ChainRun | null} */ (fit.run); for (const x of fit.dropped) note('run', x);
      if (!run) return { at: 'none', why: 'gone' };
      chosen = null; const why = (await flow.begin(run, got.save)) || (got.save || !unfinished(run) || got.why === 'none' ? '' : got.why);
      if (why) { note('resume', why); /** @type {any} */ (flow.place)?.pad?.prompt({ text: 'hint.resume', priority: 1 }); }
      return { at: got.save && !why ? 'here' : 'seg', why };
    },
    /** 存檔說「存不進去」的時候叫（`openSave({ onFail })`）：設定頁、結算頁會寫 */ unsaved() { saved = false; },
    /** 開始自己每一格走 */ run() { if (!tick) { last = 0; tick = requestAnimationFrame(loop); } },
    /** 這一頁不玩了：全部還回去 */ close() { closed = true; cancelAnimationFrame(tick); shape.disconnect(); shutPage(); clear(); void flow.quit(); stage?.close(); panels.close(); base.close(); },
  };
  return shell;
}
/** 字的代號開頭：戰役代號去掉包名 @param {any} campaign */
const lead = (campaign) => campaign.text ?? String(campaign.id).split('.').at(-1);
/** @typedef {ReturnType<typeof openShell>} Shell */
