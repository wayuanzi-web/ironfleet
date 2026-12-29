// 設定頁：有哪些項目只在這張表。改了立刻生效；存檔、套用由外殼做。
/** @typedef {import('../../public.d.ts').Settings} Settings */
/** 一項：`at` 是 Settings 裡的位置；`help`＝每個選項下面有一行說明；`when`＝什麼時候才亮著 @typedef {{ at: string, v: readonly (string | boolean | number)[], help?: true, when?: (s: Settings) => boolean }} Item */
const L3 = /** @type {const} */ (['low', 'mid', 'high']), OFF = /** @type {const} */ ([false, true]), ON = /** @type {const} */ ([true, false]), V4 = /** @type {const} */ ([0, 1, 2, 3]);
/** 選項的字共用一套：同一個意思只寫一次 @param {string} at @param {string | boolean | number} v */
export const valueText = (at, v) => (typeof v === 'boolean' ? `set.v.${v ? 'on' : 'off'}` : typeof v === 'number' ? `set.v.vol.${v}` : /^control\.sens|night$/.test(at) ? `set.v.${v}` : `set.v.${at.split('.').at(-1)}.${v}`);
/** 分頁 → 項目，照手冊6「設定項目」的順序 @type {Readonly<Record<string, readonly Item[]>>} */
export const ITEMS = {
  control: [
    { at: 'control.airLayout', v: ['classic', 'unified'] }, { at: 'control.airInput', v: ['stick', 'circle', 'tilt'] }, { at: 'control.stickAt', v: ['fixed', 'finger'] }, { at: 'control.turnFeel', v: ['arcade', 'real'] }, { at: 'control.mirror', v: OFF },
    { at: 'control.gunDrag', v: ['by-unit', 'on', 'off'] }, { at: 'control.gunRelease', v: ['by-role', 'on', 'off'] }, { at: 'control.holdToToggle', v: OFF }, { at: 'control.autoNextTarget', v: ON },
  ],
  feel: [...['stick', 'look', 'scope', 'turret', 'tilt'].map((k) => ({ at: `control.sens.${k}`, v: L3 })), ...['pitch', 'look', 'tilt'].map((k) => ({ at: `control.invert.${k}`, v: OFF }))],
  assist: [],
  hints: [{ at: 'hints', v: ['by-difficulty', 'full', 'brief', 'alert'] }],
  view: [
    { at: 'view.quality', v: ['auto', 'low', 'standard', 'fine', 'unlimited'], help: true }, { at: 'view.prefer', v: ['quality', 'smooth'], when: (s) => s.view.quality === 'auto' }, { at: 'view.font', v: ['s', 'l', 'xl'] }, { at: 'view.units', v: ['metric', 'period'] },
    { at: 'view.night', v: L3 }, { at: 'view.weaponCam', v: ['off', 'pip', 'full'] }, { at: 'view.killSlow', v: ON }, { at: 'view.sinkCine', v: ['full', 'brief', 'off'] },
  ],
  access: [{ at: 'access.lessFlash', v: ['system', true, false] }, { at: 'access.lessShake', v: ['system', true, false] }, { at: 'access.colorBlind', v: OFF }, { at: 'access.haptic', v: ON }, { at: 'access.soundText', v: ON }],
  sound: ['music', 'sfx', 'alert', 'voice'].map((k) => ({ at: `volume.${k}`, v: V4 })),
  data: [{ at: 'data.saver', v: OFF }],
};
/** @param {any} o @param {string} at */
export const read = (o, at) => at.split('.').reduce((v, k) => v?.[k], o);
/** 位置與值 → 只有那一格的一小份，交給存檔合併 @param {string} at @param {unknown} v @returns {any} */
export const patch = (at, v) => at.split('.').reduceRight((/** @type {any} */ inner, k) => ({ [k]: inner }), v);
/** 資料那一頁的按鈕，有給才出現 */
const DEEDS = /** @type {const} */ (['offline', 'backup', 'perf', 'credits', 'forget']);

/** @param {import('./kit.js').Kit} kit @param {{ get: () => Settings, change: (patch: any) => boolean | void, assists?: readonly { id: string, on: boolean }[], tiltAsk?: () => Promise<boolean>, haptic?: boolean, onTry?: () => void, deeds?: Partial<Record<typeof DEEDS[number], () => void>>, note?: import('./kit.js').Line, onClose?: () => void, tab?: string }} o
 *  change 回傳 false＝沒有存下來（這次照樣生效）；assists＝這個座位有哪些輔助、照角色與難度起始開著沒 */
export function openSettings(kit, o) {
  let tab = o.tab ?? 'control', lost = false;
  /** 某一項下面多寫一句 @type {Map<string, string>} */
  const notes = new Map();
  const tabs = kit.el('div', 'pp-tabs'), page = kit.el('div', 'pp-mid');
  const names = Object.keys(ITEMS).filter((k) => k !== 'assist' || o.assists?.length);
  const sheet = kit.open({ title: 'set.title', mid: [], back: () => { sheet.close(); o.onClose?.(); } });
  sheet.mid.replaceWith(kit.el('div', 'pp-side', [tabs, page]));
  if (o.onTry) { const x = kit.btn({ text: 'set.try', note: 'set.try.note', tap: o.onTry }); sheet.el.querySelector('.pp-top')?.lastElementChild?.before(x); }

  /** @param {string} at @param {unknown} v */
  async function set(at, v) {
    notes.delete(at);
    if (at === 'control.airInput' && v === 'tilt' && !(await o.tiltAsk?.())) { notes.set(at, 'set.note.no-tilt'); draw(); return; } // 拿不到感應器：說明，留在原來的
    lost = o.change(patch(at, v)) === false;
    kit.restyle();
    draw();
  }
  /** @param {Item} it */
  function line(it) {
    const s = o.get(), now = read(s, it.at), off = it.when && !it.when(s), nope = it.at === 'access.haptic' && o.haptic === false;
    const body = kit.choiceRow({
      options: it.v.map((v) => ({ id: String(v), text: it.at === 'data.saver' ? valueText('', v) : v === 'system' ? 'set.v.system' : valueText(it.at, v), ...(it.help && { note: `${valueText(it.at, v)}.note` }), ...((off || nope) && { why: nope ? 'set.note.no-haptic' : 'set.note.auto-only' }) })),
      value: String(now), pick: (id) => { set(it.at, it.v.find((v) => String(v) === id)); }, deny: (why) => { notes.set(it.at, /** @type {string} */ (why)); draw(); },
    });
    const e = kit.row(`set.${it.at}`, body), note = nope ? 'set.note.no-haptic' : notes.get(it.at);
    e.dataset.at = it.at;
    if (off || nope) e.classList.add('dim');
    if (note) e.append(kit.el('p', '', [kit.word(note)]));
    return e;
  }
  /** @param {{ id: string, on: boolean }} a */
  function assist(a) {
    const at = `assist.${a.id}`, now = o.get().assist[a.id] ?? a.on;
    const e = kit.row(`set.assist.${a.id}`, kit.choiceRow({ options: ON.map((v) => ({ id: String(v), text: valueText('', v) })), value: String(now), pick: (id) => { lost = o.change({ assist: { [a.id]: id === 'true' } }) === false; draw(); } }));
    e.dataset.at = at;
    return e;
  }
  /** 清掉教學紀錄要按兩次 */
  let sure = '';
  function draw() {
    const at = /** @type {HTMLElement | null} */ (kit.doc.activeElement), was = [at?.closest('[data-at]')?.getAttribute('data-at') ?? '', at?.dataset?.key ?? ''], y = page.scrollTop;
    tabs.replaceChildren(...names.map((k) => kit.btn({ text: `set.tab.${k}`, on: k === tab, key: `tab.${k}`, tap: () => { tab = k; notes.clear(); sure = ''; page.scrollTop = 0; draw(); } })));
    const deeds = tab === 'data' ? DEEDS.filter((d) => o.deeds?.[d]) : [];
    page.replaceChildren(
      ...(lost ? [kit.el('p', 'pp-bad', [kit.word('set.note.lost')])] : []), ...(tab === 'view' && o.note ? [kit.el('p', 'pp-bad', [kit.word(o.note)])] : []),
      ...(tab === 'assist' ? [kit.el('p', 'pp-dim', [kit.word('set.note.assist')]), ...(o.assists ?? []).map(assist)] : (ITEMS[tab] ?? []).map(line)),
      ...deeds.map((d) => kit.row(`set.data.${d}`, kit.btn({ text: d === 'forget' && sure === d ? 'set.data.sure' : `set.data.${d}.do`, key: d, tap: () => { if (d === 'forget' && sure !== d) { sure = d; draw(); return; } sure = ''; o.deeds?.[d]?.(); draw(); } }), `set.data.${d}.note`)),
    );
    page.scrollTop = y;
    const back = was[0] ? page.querySelector(`[data-at="${was[0]}"] [data-key="${was[1]}"]`) : was[1] ? sheet.el.querySelector(`[data-key="${was[1]}"]`) : null;
    /** @type {HTMLElement | null} */ (back)?.focus({ preventScroll: true });
  }
  draw();
  return { close: sheet.close, redraw: draw, get tab() { return tab; } };
}
