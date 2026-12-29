// 操控零件的入口：把座位檔、版面檔、設定、快照接成畫面上的鍵，手指按下去變成動作。只有外殼叫它；座位包與玩法零件走 `api.widget()`。
import { makeInput } from './input.js';
import { listen, tiltSource } from './touch.js';
import { makeSay } from './say.js';
import { css, icon, palette } from './style.js';
import { makeHaptic } from './haptic.js';
import { makeKeys } from './draw/keys.js';
import { makeHud } from './draw/hud.js';
import { makeCoach } from './coach.js';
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
 *   project?: (p: import('../public.d.ts').Vec3) => readonly [number, number] | null, nameOf?: (type: string) => string | undefined, mains?: () => readonly number[], viewYaw?: () => number, level?: () => 'easy' | 'normal' | 'hard',
 *   onHint?: (code: string, a: string, ref: string) => void, onPause?: () => void, onView?: (view: string) => void, onLook?: (yaw: number, pitch: number, end: boolean) => void, onMiss?: (what: string) => void }} PadOptions */
/** 零件共用的那一包 @typedef {{ lang: import('./text.js').Lang, type: PadData['type'], scale: 's' | 'l' | 'xl', pal: import('./style.js').Palette, calm: boolean, say: import('./say.js').Say, input: import('./input.js').Input, layout: import('../public.d.ts').LayoutFile, settings: Settings,
 *   spec: import('../public.d.ts').SeatSpec, keys: ReturnType<typeof makeKeys>, buzz(kind: import('./haptic.js').Buzz): void,
 *   add(tag: string, cls: string): HTMLElement, throttle(): number, gate(): number | null, snap(): import('../public.d.ts').Snapshot | null }} Cx */

/** @param {PadOptions} o */
export function openPad(o) {
  const { root, data, spec, port } = o, doc = root.ownerDocument, win = doc.defaultView ?? window;
  let settings = o.settings;
  /** @type {import('../public.d.ts').Snapshot | null} */
  let snap = null;
  let active = true, now = 0;
  /** @type {import('./coach.js').Coach | null} */
  let coach = null;
  let glowTo = 0;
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
  const keysNow = () => {
    const k = /** @type {import('./seat.js').Keys} */ (snap?.player.keys ?? {}), t = input.now.tmp;
    if (coach) return taught(k);
    return t && !k[t] ? { ...k, [t]: { why: port.why(/** @type {ActionId} */ (t)) } } : k; // 快照只有收場的三顆，其他臨時鍵當場問
  };
  /** 教學中：沒亮著的鍵說「先照亮著的鍵做」；「跳過」是教學自己的，不送模擬 @param {import('./seat.js').Keys} k @returns {import('./seat.js').Keys} */
  const taught = (k) => ({ ...Object.fromEntries(Object.entries(k).map(([ref, s]) => [ref, !s || coach?.allows(ref) || s.why === 'none' ? s : { ...s, why: 'coach' }])), 'tmp.skip': { why: '' } });
  /** 模擬前面多一關：教學看玩家做了什麼 @type {import('./input.js').Port} */
  const gatePort = {
    why: (ref) => (coach && !coach.allows(ref) ? 'coach' : ref === 'tmp.skip' && coach ? '' : port.why(ref)),
    act(a, v, up) {
      if (coach && a === 'tmp.skip') { if (!up) coach.skip(); return ''; }
      const no = port.act(a, v, up);
      if (!no) coach?.act(a, v, up);
      return no;
    },
  };
  const throttle = () => { const p = snap?.player; const u = p?.unit === null || p?.unit === undefined ? undefined : snap?.units.get(p.unit); return p?.stat.throttle ?? u?.aux.throttle ?? 0; };
  const haptic = makeHaptic(() => settings.access.haptic, win.navigator);

  const input = makeInput({
    spec, layout: layoutOf(), screen: screen(), actions: data.actions, cells: data.cells, control: settings.control,
    host: {
      keys: keysNow, port: gatePort, throttle,
      resolve: o.resolve, gate: o.gate, attitude: o.attitude, radPerPx: o.radPerPx, watching: o.watching,
      pick: (x, y) => (o.pick ? o.pick(x, y) : hud.pick(x, y)), course: (x) => (o.course ? o.course(x) : hud.course(x)),
      cover(x, y) { const c = snap && hud.chart(x, y, snap); if (!c) return false; if (!gatePort.why(c.a)) gatePort.act(c.a, c.v); return true; },
      isTarget: (v) => typeof v === 'object' && 'unit' in v && v.unit === snap?.player.target?.unit && (!v.zone || v.zone === snap?.player.target?.zone),
      hint: (code, a, ref) => { const id = `why.${a}.${code}`, sec = keysNow()[ref]?.sub?.sec; hud.hints.push({ text: data.lang[id] === undefined ? `why.${code}` : id, priority: 2, ...(sec !== undefined && { args: { t: sec } }) }, now); o.onHint?.(code, a, ref); }, pause: () => { input.releaseAll(); o.onPause?.(); }, goto: (v) => pad.goto(v), look: (y, p, end) => { coach?.look(y, p); o.onLook?.(y, p, end); },
      felt: (what) => haptic.buzz(what, now),
    },
  });
  const tilt = tiltSource(win);
  /** @type {Cx} */
  const cx = {
    lang: data.lang, type: data.type, scale: 's', pal: palette(), calm: false, say: makeSay({ lang: data.lang }), input, layout: layoutOf(), settings, spec, keys: /** @type {any} */ (null), buzz: (kind) => { haptic.buzz(kind, now); },
    add(tag, cls) { const e = doc.createElement(tag); e.className = cls; host.insertBefore(e, pane); return e; },
    throttle, gate: () => o.gate?.() ?? null, snap: () => snap,
  };
  /** 提示多寡：第一次照難度給 */
  const level = () => (settings.hints !== 'by-difficulty' ? settings.hints : { easy: 'full', normal: 'brief', hard: 'alert' }[o.level?.() ?? 'normal']);
  const hud = makeHud(cx, { project: o.project, nameOf: o.nameOf, mains: o.mains, viewYaw: o.viewYaw, attitude: o.attitude, level: () => /** @type {'full' | 'brief' | 'alert'} */ (level()) });
  const keys = (cx.keys = makeKeys(cx));

  /** 樣式、字級、單位、版面照設定重來一次 */
  function restyle() {
    const { view, access } = settings;
    Object.assign(cx, { settings, layout: layoutOf(), scale: view.font, pal: palette(access.colorBlind), calm: system(access.lessFlash), say: makeSay({ lang: data.lang, units: view.units, keyName: keys.nameOf, keyPlace, miss: o.onMiss }) });
    sheet.textContent = css(data.type, { blind: access.colorBlind, calm: cx.calm });
    turn.children[1].textContent = data.lang['ui.turn'] ?? '';
    refit(true);
  }
  const redraw = () => { keys.build(); keys.frame(keysNow()); const s = screen(); hud.resize(s.w, s.h); };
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
    const at = input.now.boxes, b = id === 'steer' ? at.STICK ?? at.HELM : keys.boxOf(id) ?? (id.startsWith('power.') ? at.SLIDER : undefined), s = host.getBoundingClientRect();
    if (!b) return undefined;
    const third = (/** @type {number} */ v, /** @type {number} */ of, /** @type {string[]} */ n) => n[Math.min(2, Math.floor((v / of) * 3))];
    return `ui.at.${third(b.y + b.h / 2, s.height, ['top', 'mid', 'bottom'])}-${third(b.x + b.w / 2, s.width, ['left', 'mid', 'right'])}`;
  }
  let said = '';
  /** @param {import('../public.d.ts').Snapshot} s @param {number} t */
  function teach(s, t) {
    const v = coach?.tick({ view: input.now.view, keys: s.player.keys, stat: s.player.stat }, t);
    if (!v) return;
    keys.light(v.phase === 'do' ? v.step.light : []); keys.mute(true);
    if (said !== v.text) { hud.hints.clear(said); said = v.text; }
    hud.hints.push({ text: v.text, priority: 3, sec: 1, tmp: 'tmp.skip' }, t);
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
      if (coach) teach(f.snap, t);
      if (glowTo && t > glowTo) { glowTo = 0; keys.light(null); }
      hud.frame(f.snap, t);
      keys.frame(keysNow());
    },
    /** 座位包、玩法零件的 `api.widget`、`api.prompt` @param {string} kind @param {import('../public.d.ts').Json} params */
    widget: (kind, params) => hud.widget(kind, params),
    /** @param {import('../public.d.ts').Prompt} p @param {number} [t] */
    prompt: (p, t = now) => hud.hints.push(p, t),
    /** 收回臨時鍵 @param {string} [tmp] */
    unprompt: (tmp) => hud.hints.drop(tmp),
    hud,
    /** 開始教學；步驟的寫法在說明頁「教學」。`event` 由外殼把模擬的事件轉過來 @param {Parameters<typeof makeCoach>[0]} c @returns {{ event(e: Readonly<Record<string, unknown>>): void, skip(): void, quit(): void }} */
    coach(c) {
      const me = makeCoach({ ...c, end: (...a) => { coach = null; keys.light(null); keys.mute(false); hud.hints.drop('tmp.skip'); hud.hints.clear(said); said = ''; c.end?.(...a); } });
      coach = me; input.releaseAll();
      return { event: (e) => me.event(e), skip: () => me.skip(), quit: () => me.quit() };
    },
    /** 把全部的鍵亮幾秒：很久沒玩這個座位時 @param {number} [sec] */
    glow(sec = 5) { glowTo = now + sec; keys.light('all'); },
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
