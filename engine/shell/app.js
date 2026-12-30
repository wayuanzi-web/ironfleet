// 一整頁：首頁 → 戰役頁 → 出擊 → 結算 → 回來。把外殼（打一場）和首頁（選一場）接在一起；內容從哪來由頁面給的 `open()` 決定。
import { fitRun } from '../schema/index.js';
import { nextStep, SAVE_SCHEMA } from '../core/index.js';
import { openSave } from '../save/index.js';
import { expandSeat } from '../padkit/seat.js';
import { playText } from '../padkit/panels/play.js';
import { assistsOf, seatOf } from './assist.js';
import { openFront } from './front/index.js';
import { settle, view } from './front/pick.js';
import { openShell } from './index.js';
import { lastSeg, open as openStep } from './run.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** 讀好的一場：戰役包、這一包內容的雜湊 @typedef {{ campaign: any, content: string }} Pack */
/**
 * @typedef {Omit<import('./index.js').ShellOptions, 'campaign' | 'content' | 'save' | 'home' | 'swap' | 'changed' | 'title'> & {
 *   list: import('./front/index.js').List, open: (campaign: string) => Promise<Pack>, picture?: import('./front/index.js').FrontOptions['picture'], credits?: import('./front/index.js').FrontOptions['credits'], task?: import('./front/index.js').FrontOptions['task'], preview?: boolean, at?: string | null }} AppOptions
 *   `list`＝公開清單；`open`＝讀一場進來，讀過的外殼會記著；`preview`＝試玩頁，存檔和正式的分開；`at`＝一進來就到哪一場的戰役頁
 */

/** @param {AppOptions} o */
export async function openApp(o) {
  const got = /** @type {Map<string, Promise<Pack>>} */ (new Map()), items = o.list.chapters.flatMap((c) => c.scenes); let now = /** @type {Pack | null} */ (null);
  /** 讀過的留著；讀壞的下次再讀 @param {string} id */
  const pack = (id) => { const old = got.get(id); if (old) return old; const p = o.open(id); got.set(id, p); p.catch(() => got.delete(id)); return p; };
  const save = openSave({ engine: o.engine, schema: SAVE_SCHEMA, content: () => now?.content ?? '', onFail: () => shell.unsaved(), preview: !!o.preview });
  const { lang } = o.pads.data, has = (/** @type {string} */ id) => id in lang;
  const shell = openShell({ ...o, save, title, changed: () => { if (!front.el.hidden) front.redraw(); }, home: () => { void home(); }, swap: () => { const r = last; front.show(true); if (r) front.to(r.campaign, r.scene); void waiting(); } });
  let last = /** @type {ChainRun | null} */ (null);

  /** 載入頁與暫停頁寫什麼：場名、你是誰、要做什麼、小心什麼 @param {ChainRun} run */
  function title(run) {
    last = run; const c = /** @type {Pack} */ (now).campaign, s = lastSeg(run), v = view(c, settle(c, { scene: run.scene, role: s?.role ?? undefined, arms: run.arms, rampage: run.rampage, level: run.difficulty }, () => null), { records: [], unit: () => null, has });
    return { title: v.title, brief: v.brief, goal: v.brief.find((x) => x.endsWith('.goal')), ...(v.tag && { tag: v.tag }) };
  }
  /** 直接開打，不經過首頁 @param {import('./run.js').Pick} pick @param {Partial<import('./run.js').Crew> | null} [crew] */
  async function play(pick, crew = null) { now = await pack(pick.campaign); front.show(false); shell.load(now.campaign, now.content); await shell.start(pick, crew); }
  const front = openFront({
    root: o.root, panels: shell.panels, save, list: o.list, picture: o.picture, credits: o.credits, task: o.task, note: (w, e) => { shell.notes.push(`${w}：${e}`); o.note?.(w, e); },
    open: async (id) => (await pack(id)).campaign,
    settings(at) {
      const first = at && at.campaign.chains.find((/** @type {any} */ x) => x.id === view(at.campaign, at.sel, { records: [], unit: () => null, has }).chain)?.steps.find((/** @type {any} */ x) => x.seg);
      const seat = first && seatOf(at.campaign, first.seg, at.sel.role, at.sel.arms); shell.settings(seat ? assistsOf(expandSeat(o.pads.files, seat).assists ?? [], at.sel.level, save.settings().assist) : []);
    },
    go: ({ pick, crew }) => play(pick, crew),
  });

  /** 有沒有打到一半的；清單上沒有的、新版接不上的、已經走完的都不算 @returns {Promise<Pack | null>} */
  async function unfinished() {
    const { run } = await /** @type {any} */ (save).latest(); if (!run || !items.some((x) => x.campaign === run.campaign && x.scene === run.scene && !x.wip)) return null;
    const p = await pack(run.campaign), fit = fitRun(run, p.campaign).run; if (!fit) return null;
    return openStep(fit) || (o.route?.nextStep ?? nextStep)(fit, p.campaign).kind !== 'end' ? p : null;
  }
  async function waiting() {
    try {
      const p = await unfinished(); if (!p) { front.waiting(null); return; }
      const { run } = await /** @type {any} */ (save).latest(), c = p.campaign;
      const item = items.find((x) => x.campaign === c.id && x.scene === run.scene); front.waiting({ ...(item && { item }), title: `${c.text ?? String(c.id).split('.').at(-1)}.title`, note: { text: 'ui.as-is', args: { s: playText(shell.panels.kit, { arms: run.arms, rampage: run.rampage, level: run.difficulty, ...(c.fictional && { fictional: true }) }) } }, async go() {
        now = p; front.show(false); shell.load(c, p.content); const got = await shell.resume(); if (got.at === 'none') { shell.notes.push(`resume：${got.why}`); await home(); }
      } });
    } catch (e) { shell.notes.push(`resume：${e}`); front.waiting(null); }
  }
  async function home() { front.home(); front.show(true); await waiting(); }
  await waiting(); if (o.at) front.to(o.at);
  return { shell, front, save, pack, play, /** 回首頁，順便看有沒有打到一半的 */ home, close() { front.close(); shell.close(); } };
}
/** @typedef {Awaited<ReturnType<typeof openApp>>} App */
