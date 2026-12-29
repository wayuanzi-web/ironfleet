// 收手指、鍵盤、體感 → 動作。純狀態機：座標與時間由外面給，不碰網頁，所以同一份腳本每次結果都一樣。
// 送出的只有「哪個動作、什麼值」，不含座標；換版面、左右對調都送出同一份。
import { bindsAt, place, spotAt } from './layout.js';
import { keysFor, press, splitRef } from './seat.js';
import { angle16, clamp, dirOf, helmValue, KINDS, SENS, step127, stickValue, throttleAt, travelOf, wrap } from './stick.js';

/** @typedef {import('../public.d.ts').SeatSpec} SeatSpec */
/** @typedef {import('../public.d.ts').LayoutFile} LayoutFile */
/** @typedef {import('../public.d.ts').ActionValue} ActionValue */
/** @typedef {import('../public.d.ts').ActionId} ActionId */
/** @typedef {import('../public.d.ts').ActionRef} ActionRef */
/** @typedef {import('../public.d.ts').KeyBind} KeyBind */
/** @typedef {import('../public.d.ts').SteerValue} SteerValue */
/** @typedef {import('./layout.js').Screen} Screen */
/** 手指在做什麼。key 鍵、stick 搖桿、helm 舵盤、slider 油門直條、look 看、left 左半邊（還沒動，不知道是點還是拖）、dead 不理
 * @typedef {{ kind: 'key' | 'stick' | 'helm' | 'slider' | 'look' | 'left' | 'dead', spot: string, x0: number, y0: number, x: number, y: number, t0: number, cx: number, cy: number,
 *   push: number, as: 'stick' | 'direct' | 'circle', gain: number, far: boolean,
 *   ref?: string, a?: string, cell?: string, long?: KeyBind, short?: KeyBind, held?: string, wait?: string, power?: number, level?: number, base?: number, armed?: string, denied?: boolean }} Finger */
/** 外面要給的。`act`、`why` 直接接 `BattlePort` 的
 * @typedef {{ act(a: ActionId, v?: ActionValue, up?: true): string, why(a: ActionRef): string }} Port */
/** @typedef {{ keys(): import('./seat.js').Keys, port: Port,
 *   resolve?(a: ActionId, v: ActionValue | undefined): ActionValue | null | undefined,
 *   throttle?(): number, gate?(): number | null, watching?(): boolean, attitude?(): { yaw: number, pitch: number }, radPerPx?(): number,
 *   pick?(x: number, y: number): ActionValue | null, isTarget?(v: ActionValue): boolean, course?(x: number): number,
 *   cover?(x: number, y: number): boolean, confirm?(a: string): boolean,
 *   hint?(code: string, a: string, ref: string): void, pause?(): void, goto?(view: string): void, look?(yaw: number, pitch: number, end: boolean): void, felt?(what: 'press' | 'deny' | 'long'): void }} Host */
/** @typedef {import('../public.d.ts').Settings['control']} Control */

export const LONG = 0.4; // 長按幾秒
const GUARD = 1; // 換鍵組後幾秒內 W2、W3 不收
const POWER = 0.6; // 按住油門鍵，每秒加多少
const TAP = 10; // 手指動不到幾像素算「點」
const TAP_SEC = 0.35;
const SNAP = 0.035; // 離刻度多近就吸過去（直條高度的幾分之幾）
const RAMP = 5; // 鍵盤當搖桿：每秒走幾個滿格
const DRAG_GAIN = 0.52; // 拖著機槍鍵最多等於搖桿推到這裡，約是滿推三成的轉率（推估，見說明頁）
const LEFT = 0.45; // 經典版面左邊這麼寬可以拖曳
const LOOK = 0.0032; // 拖一像素轉幾弧度（沒給 radPerPx 時）
/** 輸入動作的說明，由 actions.json 來 @typedef {{id: string, input: string, hold?: string}} Def */

/** @param {{ spec: SeatSpec, layout: LayoutFile, screen: Screen, actions: readonly Def[], cells: Readonly<Record<string, {key: string | null}>>, control: Control, host: Host }} o */
export function makeInput({ spec, layout, screen, actions, cells, control, host }) {
  const defs = Object.fromEntries(actions.map((d) => [d.id, d]));
  /** @type {Record<string, string[]>} 鍵盤的鍵 → 格 */
  const board = {};
  for (const [c, d] of Object.entries(cells)) if (d.key && !['WASD', 'AD'].includes(d.key)) (board[d.key.toUpperCase()] ??= []).push(c);
  let phase = 'main', view = spec.startView ?? 'main', switched = -Infinity, now = 0;
  /** @type {string | null} */
  let tmp = null, ready = true; // 提示條現在帶的臨時鍵、收不收
  /** @type {Record<string, import('./layout.js').Box>} */
  let boxes = {};
  /** @type {ReturnType<typeof bindsAt>} */
  let slots = [];
  /** @type {Map<string | number, Finger>} */
  const fingers = new Map();
  /** @type {Map<string, string>} 按一下開、再按一下關的：動作 → 位置 */
  const latched = new Map();
  /** @type {Set<string>} */
  const arrows = new Set(); // 現在按著的方向鍵
  let kx = 0, ky = 0;
  /** @type {SteerValue | null} */
  let steer = null;
  let aim = { yaw: 0, pitch: 0 };
  let tilted = false;

  const flip = () => control.mirror;
  const map = () => (layout.drag ? drag(layout, spec.preset) : undefined);
  const refit = () => { boxes = place(layout, screen, { mover: spec.mover, flip: flip() }); slots = bindsAt(layout, spec, { phase, view }); };
  const model = () => spec.views.find((v) => v.id === view)?.aimModel ?? spec.aimModel;
  const at = (/** @type {string} */ spot, /** @type {string} */ how) => slots.find((s) => s.spot === spot && s.how === how);
  refit();

  // —— 送出 ——
  /** @param {string} a @param {ActionValue} [v] @param {true} [up] */
  const act = (a, v, up) => host.port.act(/** @type {ActionId} */ (a), v, up);
  /** 問一次能不能用；不能就說原因 @param {string} ref @param {boolean} [quiet] */
  function ask(ref, quiet) {
    const code = host.port.why(/** @type {ActionRef} */ (ref));
    if (code && code !== 'none' && !quiet) { host.hint?.(code, splitRef(ref).id, ref); host.felt?.('deny'); }
    return code;
  }
  /** 現在這一格按下去是什麼；W2、W3 剛換組時不收 @param {Finger} f @param {KeyBind} bind @param {boolean} [quiet] @returns {boolean} 真的送了 */
  function fire(f, bind, quiet) {
    const go = press(bind, host.keys());
    if (!go) return false;
    f.ref = go.ref; f.a = go.a;
    if (go.a === 'sys.pause') { host.pause?.(); return true; }
    if ((f.cell === 'W2' || f.cell === 'W3') && now - switched < GUARD) { if (!quiet) { host.hint?.('phase-guard', go.a, go.ref); host.felt?.('deny'); } return false; }
    const code = ask(go.ref, quiet);
    f.denied = !!code;
    if (code) return false;
    if (go.goto && go.goto !== view) { goto(go.goto); return true; }
    if (host.confirm && !host.confirm(go.a)) return false; // 不能取消的，再按一次才算
    const v = host.resolve ? host.resolve(/** @type {ActionId} */ (go.a), go.v) : go.v;
    if (v === null) return false;
    act(go.a, v);
    if (defs[go.a]?.input === 'hold') {
      if (control.holdToToggle) latched.set(go.a, f.spot); else f.held = go.a;
    }
    return true;
  }
  /** @param {Finger} f 放開按住的那一個 */
  const letGo = (f) => { if (f.held) { act(f.held, undefined, true); f.held = undefined; } };
  /** @param {string} next */
  function goto(next) { if (next !== view) { host.goto?.(next); } }

  // —— 轉向 ——
  /** @param {SteerValue['as']} as @param {number} x @param {number} y @param {import('../public.d.ts').Vec3} [dir] */
  function setSteer(as, x, y, dir) {
    if (steer && steer.as === as && steer.x === x && steer.y === y && String(steer.dir) === String(dir)) return;
    if (!steer && !x && !y && !dir) return; // 還在死區裡，沒動過
    steer = { as, x, y, ...(dir && { dir }) };
    act('steer', steer);
  }
  function endSteer() { if (steer) { steer = null; act('steer', undefined, true); } }
  const flying = () => [...fingers.values()].find((f) => (f.kind === 'stick' || f.kind === 'helm') && !(f.gain < 1));
  /** 誰在管轉向：先按的那一支搖桿 → 拖著的機槍鍵 → 鍵盤 → 體感 */
  const boss = () => flying() ?? [...fingers.values()].find((f) => f.gain < 1 && f.far);
  /** @param {Finger} f */
  function steerFrom(f) {
    if (boss() !== f) return;
    if (f.kind === 'helm') return setSteer('helm', helmValue(f.x - f.cx, f.push), 0);
    if (f.as === 'circle') {
      const k = LOOK * SENS[control.sens.stick], s = control.invert.pitch ? -1 : 1;
      const yaw = (f.base ?? 0) + (f.x - f.cx) * k, pitch = clamp((f.level ?? 0) - (f.y - f.cy) * k * s, -1.4, 1.4);
      return setSteer('circle', 0, 0, dirOf(yaw, pitch));
    }
    const v = stickValue(f.x - f.cx, f.y - f.cy, { kind: f.as === 'direct' ? 'direct' : 'simple', push: f.push, sens: control.sens.stick, invert: control.invert.pitch });
    setSteer(f.as === 'direct' ? 'direct' : 'stick', Math.round(v.x * f.gain) || 0, Math.round(v.y * f.gain) || 0);
  }
  /** @param {Finger} f @param {'stick' | 'direct'} kind @param {number} push */
  function grab(f, kind, push) {
    if (flying()) { f.kind = 'dead'; return; }
    f.kind = 'stick'; f.push = push; f.as = kind;
    if (control.airInput === 'circle' && spec.seat === 'air') { f.as = 'circle'; const n = host.attitude?.() ?? aim; f.base = n.yaw; f.level = n.pitch; }
    steerFrom(f);
  }

  // —— 看與瞄 ——
  /** @param {number} dx @param {number} dy */
  function lookBy(dx, dy) {
    const w = spec.views.find((v) => v.id === view);
    const level = w?.camera === 'scope' ? control.sens.scope : model() === 'view' ? control.sens.turret : control.sens.look;
    const k = (host.radPerPx?.() ?? LOOK) * SENS[level];
    const [yaw, pitch] = [dx * k, -dy * k * (control.invert.look ? -1 : 1)];
    if (model() !== 'view') { host.look?.(yaw, pitch, false); return; } // 只動視線，不進紀錄
    if (host.keys()['aim.hold']?.on) { host.look?.(yaw, pitch, false); return; } // 定住了：砲不動，只轉頭
    aim = { yaw: wrap(aim.yaw + yaw), pitch: clamp(aim.pitch + pitch, -1.5, 1.5) };
    act('look', [angle16(aim.yaw), angle16(aim.pitch)]);
  }
  /** 空白處點一下：點到東西就鎖它；點的是現在的目標＝看目標 @param {Finger} f */
  function tap(f) {
    const v = host.pick?.(f.x, f.y);
    if (v === null || v === undefined) return;
    if (host.isTarget?.(v)) { const k = keysFor(spec, phase, view).V3; if (k) fire({ ...f, cell: 'V3' }, k); return; }
    if (!ask('target.pick')) act('target.pick', v);
  }

  // —— 油門 ——
  /** @param {Finger} f @param {number} v 0–1 */
  function power(f, v) {
    const q = Math.round(clamp(v, 0, 1) * 127);
    const was = Math.round((f.power ?? 0) * 127);
    if (q === was) return;
    act(q > was ? 'power.up' : 'power.down', q / 127);
    f.power = q / 127;
  }
  const gate = () => host.gate?.() ?? null;
  const detents = () => {
    const s = layout.slider, slot = s && slots.find((x) => x.how === 'slider' && x.cell === s.detent);
    if (!s || !slot) return [];
    const b = slot.bind, all = typeof b === 'object' && 'cycle' in b ? b.cycle : typeof b === 'object' && 'first' in b ? b.first : [b];
    return all.slice(0, s.detents.length).map((k, i) => ({ at: s.detents[i], ref: typeof k === 'string' ? k : k.do }));
  };
  /** @param {Finger} f */
  function slide(f) {
    const h = boxes[f.spot].h, dy = f.y0 - f.y;
    if (!f.far) return;
    const s = clamp((f.level ?? 0) + dy / h, 0, 1);
    f.armed = detents().find((d) => Math.abs(d.at - s) <= SNAP)?.ref;
    power(f, throttleAt(s, gate()));
  }

  // —— 手指 ——
  /** @param {string | number} id @param {number} x @param {number} y @param {number} t 秒 */
  function down(id, x, y, t) {
    now = t;
    if (fingers.has(id)) up(id, t, true);
    if (host.cover?.(x, y)) return; // 大圖蓋在上面，它自己處理了
    let spot = spotAt(boxes, x, y);
    if (spot === 'HINT' && !(tmp && inTmp(x, y))) spot = 'FREE';
    /** @type {Finger} */
    const f = { kind: 'look', spot, x0: x, y0: y, x, y, t0: t, cx: x, cy: y, push: 72, as: 'stick', gain: 1, far: false };
    fingers.set(id, f);
    const b = boxes[spot];
    if (spot === 'STICK') {
      if (control.airInput === 'tilt' && spec.seat === 'air') return; // 體感時那一塊用來轉頭
      if (control.stickAt === 'fixed') { f.cx = b.x + b.w / 2; f.cy = b.y + b.h / 2; }
      f.push = b.w / 2; f.spot = 'STICK';
      return grab(f, 'stick', f.push);
    }
    if (spot === 'HELM') { f.kind = 'helm'; f.cx = b.x + b.w / 2; f.push = b.w / 2 - 14; if (flying() !== f) f.kind = 'dead'; return steerFrom(f); }
    if (layout.slider?.spot === spot && at(spot, 'slider')) {
      f.kind = 'slider';
      if (ask('power.up')) { f.kind = 'dead'; return; }
      f.power = host.throttle?.() ?? 0; f.level = travelOf(f.power, gate());
      return;
    }
    if (spot === 'FREE') {
      const side = flip() ? screen.w - x : x;
      if (map() && side < screen.w * LEFT && control.airInput !== 'tilt') f.kind = 'left';
      return;
    }
    keyDown(f, spot);
  }
  /** @param {Finger} f @param {string} spot @param {ReturnType<typeof bindsAt>[number]} [slot] 鍵盤直接給格 */
  function keyDown(f, spot, slot) {
    f.kind = 'key';
    if (spot === 'HINT' && tmp) { f.cell = 'HINT'; if (ready) fire(f, /** @type {KeyBind} */ (tmp)); return; }
    if (spot === 'TAPE') { const v = host.course?.(f.x); if (v !== undefined && !ask('course.set')) act('course.set', v); return; }
    const watch = host.watching?.() ? at(spot, 'weapon-cam') : undefined;
    const s = slot ?? watch ?? at(spot, 'press') ?? at(spot, 'tap');
    if (!s) { f.kind = 'dead'; return; }
    f.cell = s.cell;
    const go = press(s.bind, host.keys());
    if (!go) { f.kind = 'dead'; return; }
    f.ref = go.ref; f.a = go.a;
    const more = defs[go.a]?.hold, held = slot ? undefined : at(spot, 'hold')?.bind;
    f.long = watch ? undefined : /** @type {KeyBind | undefined} */ (more) ?? held;
    if (f.long) { f.short = s.bind; return; } // 有長按的：短按等放開才送
    if (go.a === 'power.up' || go.a === 'power.down') {
      if (ask(go.ref)) return;
      f.power = host.throttle?.() ?? 0; f.level = f.power;
      power(f, f.power + (go.a === 'power.up' ? 0.02 : -0.02));
      f.held = undefined; f.base = f.power;
      return;
    }
    if (go.a === 'fire.main') {
      f.gain = canDrag() ? DRAG_GAIN : 1; f.push = 72;
      if (late()) { f.wait = 'release'; if (ask(go.ref)) f.wait = undefined; return; }
    }
    const on = latched.get(go.a);
    if (on !== undefined) { latched.delete(go.a); act(go.a, undefined, true); return; }
    const sent = fire(f, s.bind);
    if (sent) host.felt?.('press');
    else if (f.denied && defs[go.a]?.input === 'hold') { f.wait = 'ready'; f.short = s.bind; } // 按著等裝填好，好了就開始
  }
  /** 機槍鍵可以拖嗎：分開型看設定與機型，視線型一律可以（拖＝瞄） */
  const canDrag = () => spec.seat === 'air' && spec.mover === 'stick' && (control.gunDrag === 'on' || (control.gunDrag === 'by-unit' && !spec.reticle.includes('hud')));
  /** 放開才射嗎 */
  const late = () => control.gunRelease === 'on' ? model() === 'view' : control.gunRelease === 'by-role' && spec.seat === 'tank';

  /** @param {string | number} id @param {number} x @param {number} y @param {number} t */
  function move(id, x, y, t) {
    now = t;
    const f = fingers.get(id);
    if (!f) return;
    const [dx, dy] = [x - f.x, y - f.y];
    f.x = x; f.y = y;
    const far = Math.hypot(x - f.x0, y - f.y0);
    if (f.kind === 'left' && far > TAP) { const how = map() === 'direct' ? 'direct' : 'stick'; grab(f, how, how === 'direct' ? KINDS.direct.push : 72); }
    if (f.kind === 'stick' || f.kind === 'helm') return steerFrom(f);
    if (f.kind === 'slider') { if (!f.far && Math.abs(y - f.y0) > 12) { f.far = true; f.y0 = y; } return slide(f); }
    if (f.kind === 'look') { if (!f.far && far > TAP) { f.far = true; return lookBy(x - f.x0, y - f.y0); } if (f.far) lookBy(dx, dy); return; }
    if (f.kind === 'key' && f.a === 'fire.main') {
      if (model() === 'view') { if (f.far || far > TAP) { lookBy(f.far ? dx : x - f.x0, f.far ? dy : y - f.y0); f.far = true; } } else if (f.gain < 1 && (f.far || far > TAP)) { f.far = true; if (boss() === f) steerFrom(f); }
    }
  }
  /** @param {string | number} id @param {number} t @param {boolean} [cancelled] 系統取消、跳出暫停：只放開，不算按下 */
  function up(id, t, cancelled = false) {
    now = t;
    const f = fingers.get(id);
    if (!f) return;
    const mine = boss() === f;
    fingers.delete(id);
    if (mine) { const next = boss(); if (next) steerFrom(next); else if (!arrows.size) endSteer(); }
    const quick = !f.far && Math.hypot(f.x - f.x0, f.y - f.y0) <= TAP && t - f.t0 <= TAP_SEC;
    if (f.kind === 'look' && f.far && model() !== 'view') host.look?.(0, 0, true);
    if (!cancelled) {
      if (f.kind === 'key' && f.long && f.short) { fire(f, f.short); if (!f.denied) host.felt?.('press'); } else if (f.wait === 'release' && f.ref) { fire(f, /** @type {KeyBind} */ (f.ref)); host.felt?.('press'); }
      if ((f.kind === 'look' || f.kind === 'left') && quick) tap(f);
      if (f.kind === 'slider') {
        const b = boxes[f.spot], s = clamp((b.y + b.h - f.y) / b.h, 0, 1);
        const ref = f.far ? f.armed : quick ? detents().find((d) => Math.abs(d.at - s) * b.h <= 22)?.ref : undefined;
        if (ref && !host.keys()[ref]?.on) fire(f, /** @type {KeyBind} */ (ref));
      }
    }
    letGo(f);
  }

  /** 全部放開：跳出暫停、切到背景、換版面、換畫面大小 */
  function releaseAll() {
    for (const id of [...fingers.keys()]) up(id, now, true);
    for (const a of latched.keys()) act(a, undefined, true);
    latched.clear(); arrows.clear(); kx = ky = 0; tilted = false;
    endSteer();
  }

  /** 每一格叫一次：長按、按住的油門、等裝填、鍵盤搖桿 @param {number} t @param {{x: number, y: number} | null} [tilt] 體感這一刻的值 */
  function tick(t, tilt = null) {
    const dt = clamp(t - now, 0, 0.1);
    now = Math.max(now, t);
    for (const f of [...fingers.values()]) {
      if (f.kind !== 'key') continue;
      if (f.long && f.short && t - f.t0 >= LONG - 1e-6) {
        const bind = f.long;
        f.short = undefined;
        if (fire(f, bind)) host.felt?.('long');
      } else if (f.wait === 'ready' && f.short && f.a) {
        const go = press(f.short, host.keys());
        if (go && go.a === f.a && !ask(go.ref, true) && fire(f, f.short, true)) f.wait = undefined;
      }
      if (f.base !== undefined && (f.a === 'power.up' || f.a === 'power.down')) { f.base = clamp(f.base + (f.a === 'power.up' ? POWER : -POWER) * dt, 0, 1); power(f, f.base); }
    }
    if (boss()) return;
    const [wx, wy] = [(arrows.has('D') ? 1 : 0) - (arrows.has('A') ? 1 : 0), (arrows.has('S') ? 1 : 0) - (arrows.has('W') ? 1 : 0)];
    if (arrows.size || kx || ky) {
      const go = (/** @type {number} */ v, /** @type {number} */ w) => (v < w ? Math.min(w, v + RAMP * dt) : Math.max(w, v - RAMP * dt));
      kx = go(kx, wx); ky = go(ky, spec.mover === 'stick' ? wy : 0);
      if (!arrows.size && !kx && !ky) endSteer();
      else if (spec.mover === 'stick') setSteer(spec.seat === 'air' ? 'direct' : 'stick', step127(kx), step127(spec.seat === 'air' ? ky * (control.invert.pitch ? -1 : 1) : -ky));
      else if (spec.mover === 'helm') setSteer('helm', step127(kx), 0);
    } else if (control.airInput === 'tilt' && spec.seat === 'air' && tilt) { tilted = true; setSteer('tilt', tilt.x, tilt.y); } else if (tilted) { tilted = false; endSteer(); }
  }

  /** 鍵盤。code 是 `KeyboardEvent.key`；重複觸發的不要送進來 @param {string} key @param {boolean} isDown @param {number} t @returns {boolean} 有用到這顆鍵 */
  function key(key, isDown, t) {
    now = Math.max(now, t);
    const k = key === ' ' ? 'SPACE' : key.toUpperCase();
    if ('WASD'.includes(k) && k.length === 1) {
      if (spec.mover === 'helm2') { if (isDown && (k === 'A' || k === 'D')) boardKey(k === 'A' ? 'HELM.1' : 'HELM.2', k, t); else up(`k:${k}`, t); return true; }
      if (isDown) arrows.add(k); else arrows.delete(k);
      return true;
    }
    const list = board[k];
    if (!list) return false;
    if (!isDown) { up(`k:${k}`, t); return true; }
    const keys = keysFor(spec, phase, view);
    for (const cell of list) {
      if (cell === 'HINT') { if (tmp) boardKey('HINT', k, t); continue; }
      const bind = keys[cell];
      if (bind) boardKey(cell, k, t, { spot: slots.find((s) => s.cell === cell)?.spot ?? cell, cell, how: 'press', bind });
    }
    return true;
  }
  /** @param {string} spot @param {string} k @param {number} t @param {ReturnType<typeof bindsAt>[number]} [slot] */
  function boardKey(spot, k, t, slot) {
    if (fingers.has(`k:${k}`)) return;
    /** @type {Finger} */
    const f = { kind: 'key', spot: slot?.spot ?? spot, x0: 0, y0: 0, x: 0, y: 0, t0: t, cx: 0, cy: 0, push: 72, as: 'stick', gain: 1, far: false };
    fingers.set(`k:${k}`, f);
    keyDown(f, spot, slot);
  }

  /** 臨時鍵在提示條裡靠外那一頭 @param {number} x @param {number} y */
  const inTmp = (x, y) => { const b = tmpBox(boxes.HINT, flip()); return !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; };

  return {
    down, move, up: (/** @type {string | number} */ id, /** @type {number} */ t) => up(id, t), cancel: (/** @type {string | number} */ id, /** @type {number} */ t) => up(id, t, true), key, tick, releaseAll,
    /** 換畫面大小、版面、設定：手指全部放開 @param {{screen?: Screen, layout?: LayoutFile, control?: Control}} n */
    refit(n) { releaseAll(); ({ screen, layout, control } = { screen, layout, control, ...n }); refit(); },
    /** 換鍵組。按住不放的先放開；1 秒內 W2、W3 不收 @param {string} next @param {number} t */
    phase(next, t) { if (next === phase) return; for (const [id, f] of [...fingers]) if (f.kind === 'key' && f.cell !== 'W1') up(id, t, true); phase = next; switched = t; refit(); },
    /** 畫面真的換過去了（由座位說） @param {string} next */
    view(next) { if (next === view) return; view = next; slots = bindsAt(layout, spec, { phase, view }); },
    /** 提示條帶的臨時鍵；null＝沒有。剛跳出來的先不收 @param {string | null} ref @param {boolean} [ok] */
    tmp(ref, ok = true) { tmp = ref; ready = ok; },
    /** 視線型：把瞄準方向設成這裡（坐上去、換畫面時） @param {{yaw: number, pitch: number}} v 弧度 */
    aim(v) { aim = { ...v }; },
    get canDrag() { return canDrag(); },
    /** 給畫面看的 */
    get now() { return { boxes, slots, phase, view, steer, aim, control, detents: detents(), tmp, fingers: [...fingers.values()], latched: [...latched.values()] }; },
  };
}
/** 這個預設左半邊拖曳是哪一種搖桿；沒有就 undefined @param {LayoutFile} layout @param {string} preset */
function drag(layout, preset) {
  let n = preset;
  for (let i = 0; i < 5 && typeof layout.maps[n] === 'string'; i++) n = /** @type {string} */ (layout.maps[n]);
  return layout.drag?.[n];
}
/** 臨時鍵多大：提示條靠外 72 寬 @param {import('./layout.js').Box | undefined} hint @param {boolean} flip */
export const tmpBox = (hint, flip) => (hint ? { x: flip ? hint.x : hint.x + hint.w - 72, y: hint.y, w: 72, h: hint.h } : null);
/** @typedef {ReturnType<typeof makeInput>} Input */
/** @typedef {Input['now']} InputNow */
