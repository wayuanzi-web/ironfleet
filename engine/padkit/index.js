// 操控零件的入口：把座位檔、版面檔、設定、快照接成畫面上的鍵，手指按下去變成動作。只有外殼叫它；座位包與玩法零件走 `api.widget()`。
import { makeInput } from './input.js';
import { listen, tiltSource } from './touch.js';
import { makeSay } from './say.js';
import { css, icon, palette } from './style.js';
import { makeHaptic } from './haptic.js';
import { makeKeys } from './draw/keys.js';
/** @typedef {import('../public.d.ts').Settings} Settings */
/** @typedef {import('../public.d.ts').FrameInfo} FrameInfo */
/** @typedef {import('../public.d.ts').ActionId} ActionId */
/** @typedef {import('../public.d.ts').ActionValue} ActionValue */
/** 四份資料：動作清單、格子表、字級表、兩種版面，加上語言檔
 * @typedef {{ actions: readonly import('./input.js').Def[], cells: Readonly<Record<string, {key: string | null}>>, type: import('./text.js').TypeSheet & {stack: readonly string[]}, layouts: Readonly<Record<string, import('../public.d.ts').LayoutFile>>, lang: import('./text.js').Lang }} PadData */
/** 外殼給的。只有 root、data、spec、settings、port 一定要；其他沒給就少那個功能
 * @typedef {{ root: HTMLElement, data: PadData, spec: import('../public.d.ts').SeatSpec, settings: Settings, port: import('./input.js').Port,
 *   resolve?: import('./input.js').Host['resolve'], gate?: () => number | null, attitude?: () => {yaw: number, pitch: number}, radPerPx?: () => number, watching?: () => boolean,
 *   pick?: import('./input.js').Host['pick'], course?: (x: number) => number,
 *   onHint?: (code: string, a: string, ref: string) => void, onPause?: () => void, onView?: (view: string) => void, onLook?: (yaw: number, pitch: number, end: boolean) => void, onMiss?: (what: string) => void }} PadOptions */
/** 零件共用的那一包 @typedef {{ lang: import('./text.js').Lang, type: PadData['type'], scale: 's' | 'l' | 'xl', pal: import('./style.js').Palette, calm: boolean, say: import('./say.js').Say, input: import('./input.js').Input, layout: import('../public.d.ts').LayoutFile, settings: Settings,
 *   add(tag: string, cls: string): HTMLElement, throttle(): number, gate(): number | null, snap(): import('../public.d.ts').Snapshot | null }} Cx */

/** @param {PadOptions} o */
export function openPad(o) {
  const { root, data, spec, port } = o, doc = root.ownerDocument, win = doc.defaultView ?? window;
  let settings = o.settings;
  /** @type {import('../public.d.ts').Snapshot | null} */
  let snap = null;
  let active = true, now = 0;
  const host = doc.createElement('div'), sheet = doc.createElement('style');
  host.className = 'pk';
  host.innerHTML = `<div class="pk-safe"></div><div class="pk-in"></div><div class="pk-turn">${icon('phone', 64)}<span></span></div>`;
  const [safe, pane, turn] = /** @type {HTMLElement[]} */ ([...host.children]);
  root.append(sheet, host);

  const still = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const system = (/** @type {boolean | 'system'} */ v) => (v === 'system' ? !!still?.matches : v);
  const layoutOf = () => { const id = spec.seat === 'air' ? settings.control.airLayout : spec.defaultLayout; return data.layouts[spec.layouts.includes(id) ? id : spec.defaultLayout]; };
  /** @returns {import('./layout.js').Screen} */
  function screen() {
    const a = host.getBoundingClientRect(), b = safe.getBoundingClientRect();
    return { w: a.width, h: a.height, l: b.left - a.left, r: a.right - b.right, b: a.bottom - b.bottom };
  }
  const keysNow = () => /** @type {import('./seat.js').Keys} */ (snap?.player.keys ?? {});
  const throttle = () => { const p = snap?.player; const u = p?.unit === null || p?.unit === undefined ? undefined : snap?.units.get(p.unit); return p?.stat.throttle ?? u?.aux.throttle ?? 0; };
  const haptic = makeHaptic(() => settings.access.haptic, win.navigator);

  const input = makeInput({
    spec, layout: layoutOf(), screen: screen(), actions: data.actions, cells: data.cells, control: settings.control,
    host: {
      keys: keysNow, port, throttle,
      resolve: o.resolve, gate: o.gate, attitude: o.attitude, radPerPx: o.radPerPx, watching: o.watching, pick: o.pick, course: o.course,
      isTarget: (v) => typeof v === 'object' && 'unit' in v && v.unit === snap?.player.target?.unit && (!v.zone || v.zone === snap?.player.target?.zone),
      hint: (code, a, ref) => o.onHint?.(code, a, ref), pause: () => { input.releaseAll(); o.onPause?.(); }, goto: (v) => pad.goto(v), look: (y, p, end) => o.onLook?.(y, p, end),
      felt: (what) => haptic.buzz(what, now),
    },
  });
  const tilt = tiltSource(win);
  /** @type {Cx} */
  const cx = {
    lang: data.lang, type: data.type, scale: 's', pal: palette(), calm: false, say: makeSay({ lang: data.lang }), input, layout: layoutOf(), settings,
    add(tag, cls) { const e = doc.createElement(tag); e.className = cls; host.insertBefore(e, pane); return e; },
    throttle, gate: () => o.gate?.() ?? null, snap: () => snap,
  };
  const keys = makeKeys(cx);

  /** 樣式、字級、單位、版面照設定重來一次 */
  function restyle() {
    const { view, access } = settings;
    Object.assign(cx, { settings, layout: layoutOf(), scale: view.font, pal: palette(access.colorBlind), calm: system(access.lessFlash), say: makeSay({ lang: data.lang, units: view.units, keyName: keys.nameOf, keyPlace, miss: o.onMiss }) });
    sheet.textContent = css(data.type, { blind: access.colorBlind, calm: cx.calm });
    turn.children[1].textContent = data.lang['ui.turn'] ?? '';
    refit(true);
  }
  const redraw = () => { keys.build(); keys.frame(keysNow()); };
  let was = '';
  function refit(force = false) {
    const s = screen(), size = Object.values(s).join();
    if (size === was && !force) return; // 大小沒變就不要打斷手指
    was = size;
    host.classList.toggle('tall', s.h > s.w);
    if (!s.w || !s.h) return;
    input.refit({ screen: s.h > s.w ? { ...s, w: s.h, h: s.w } : s, layout: cx.layout, control: settings.control });
    redraw();
  }
  /** 這顆鍵在畫面哪一塊（語言代號） @param {string} id */
  function keyPlace(id) {
    const b = keys.boxOf(id), s = host.getBoundingClientRect();
    if (!b) return undefined;
    const third = (/** @type {number} */ v, /** @type {number} */ of, /** @type {string[]} */ n) => n[Math.min(2, Math.floor((v / of) * 3))];
    return `ui.at.${third(b.y + b.h / 2, s.height, ['top', 'mid', 'bottom'])}-${third(b.x + b.w / 2, s.width, ['left', 'mid', 'right'])}`;
  }
  const watch = new ResizeObserver(() => refit());
  watch.observe(host);
  const deaf = listen(pane, input, { active: () => active });
  restyle();

  const pad = {
    input, say: (/** @type {string} */ id, /** @type {import('./say.js').Args} */ args) => cx.say(id, args), haptic, tilt,
    /** 每一格叫一次，在模擬走完之後 @param {FrameInfo} f @param {number} [t] 秒 */
    frame(f, t = win.performance.now() / 1000) {
      snap = f.snap; now = t;
      input.tick(t, settings.control.airInput === 'tilt' && active ? tilt.read(t, { sens: settings.control.sens.tilt, invert: settings.control.invert.tilt }) : null);
      keys.frame(keysNow());
    },
    /** 換畫面。座位檔沒有這一個就不換 @param {string} view */
    goto(view) {
      if (!spec.views.some((v) => v.id === view)) { o.onMiss?.(`沒有這個畫面：${view}`); return; }
      input.view(view); redraw(); o.onView?.(view);
    },
    get view() { return input.now.view; },
    /** 換鍵組；null＝平常那一組 @param {string | null} id */
    phase(id) {
      const next = id ?? 'main';
      if (next !== 'main' && !spec.phases[next]) { o.onMiss?.(`沒有這一組鍵：${next}`); return; }
      input.phase(next, now || win.performance.now() / 1000); redraw();
    },
    /** 收不收手指：暫停、面板開著、過場時關掉，按著的全部放開 @param {boolean} on */
    active(on) { active = on; if (!on) input.releaseAll(); },
    /** 改了設定，立刻生效 @param {Settings} next */
    settings(next) { settings = next; restyle(); },
    refit: () => refit(),
    close() { deaf(); tilt.close(); watch.disconnect(); host.remove(); sheet.remove(); },
  };
  return pad;
}
/** @typedef {ReturnType<typeof openPad>} Pad */
