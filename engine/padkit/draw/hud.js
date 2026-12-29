// 抬頭顯示的總管：兩張畫布（每格重畫的、每秒 10 次的）、提示條、零件清單。資料只吃快照的共同情報。
import { sizeOf, widthOf } from '../text.js';
import { makePen } from './paint.js';
import { put } from './keys.js';
import * as O from './overlay.js';
import * as M from './gauges.js';
import { hits, makeMarks } from '../marks.js';
import { bearing, dangers, NOW_SEC } from '../danger.js';
import { makeHints } from '../hints.js';
import { checkWidget } from '../widgets.js';
/** @typedef {import('../index.js').Cx} Cx */
/** @typedef {import('../../public.d.ts').Snapshot} Snapshot */
/** @typedef {import('../../public.d.ts').Contact} Contact */
/** @typedef {{ kind: string, p: Record<string, any>, at: number }} Entry */
const SLOW = 0.1;

/** @param {Cx} cx @param {{ project?: (p: import('../../public.d.ts').Vec3) => readonly [number, number] | null, nameOf?: (type: string) => string | undefined, mains?: () => readonly number[], viewYaw?: () => number, attitude?: () => {yaw: number, pitch: number}, level: () => 'full' | 'brief' | 'alert' }} o */
export function makeHud(cx, o) {
  // 會動的在下、固定的在上：標記、瞄準鏡的黑邊不會蓋到狀態、任務條、小圖
  const liveEl = /** @type {HTMLCanvasElement} */ (cx.add('canvas', '')), slowEl = /** @type {HTMLCanvasElement} */ (cx.add('canvas', ''));
  const slow = makePen(slowEl, cx.type), live = makePen(liveEl, cx.type), hintEl = cx.add('div', 'pk-h');
  const picker = makeMarks(), hints = makeHints(o.level);
  /** @type {Set<Entry>} */
  const list = new Set();
  let w = 0, h = 0, drawnSlow = -1, scopeK = 0, was = 0, hintWas = '';
  /** @type {ReturnType<typeof M.map>} */
  let mapAt;
  /** @type {import('../marks.js').Rect[]} */
  let avoid = [];
  /** 按鍵的框：大圖要讓開 @type {import('../marks.js').Rect[]} */
  let keyBoxes = [];
  let rim = O.rimOf(844, 390, []);
  let heading = 0, big = false, now = 0;
  const spec = cx.spec, project = o.project ?? (() => null);
  const of = (/** @type {string} */ kind) => [...list].filter((e) => e.kind === kind).map((e) => e.p);
  const one = (/** @type {string} */ kind) => Object.assign({}, ...of(kind));
  const view = () => spec.views.find((v) => v.id === cx.input.now.view);

  /** 這一方是誰、我在哪 @param {Snapshot} snap */
  function me(snap) {
    const u = snap.player.unit === null ? undefined : snap.units.get(snap.player.unit), yaw = snap.player.stat.heading !== undefined ? (snap.player.stat.heading * Math.PI) / 180 : o.attitude?.().yaw ?? 0;
    return { u, yaw, own: u?.pos ?? [0, 0, 0] };
  }
  /** 敵人只看情報；自己人從快照拿（自己人在哪本來就知道） @param {Snapshot} snap @param {ReturnType<typeof me>} m */
  function contacts(snap, m) {
    const mates = /** @type {Contact[]} */ ([]);
    for (const x of snap.units.values()) if (m.u && x.side === m.u.side && x.id !== m.u.id && x.life !== 'gone') mates.push({ id: -x.id, unit: x.id, level: 'confirmed', pos: x.pos, vel: x.vel, errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1 });
    const ours = new Set(mates.map((c) => c.unit));
    return { all: [...snap.intel.contacts.filter((c) => c.unit === undefined || !ours.has(c.unit)), ...mates], isAlly: (/** @type {Contact} */ c) => c.unit !== undefined && ours.has(c.unit) };
  }

  /** 提示條 @param {number} t @param {import('../layout.js').Box | undefined} box */
  function hint(t, box) {
    const { p, tmp, ready } = hints.at(t);
    cx.input.tmp(tmp, ready);
    const text = p ? cx.say(p.text, p.args) : '', sig = `${text}|${p?.priority}|${!!tmp}`;
    if (sig === hintWas || !box) return;
    hintWas = sig;
    hintEl.className = p ? `pk-h on p${p.priority}` : 'pk-h';
    if (!p) return;
    const flip = cx.input.now.control.mirror, b = tmp ? { ...box, w: box.w - 80, x: flip ? box.x + 80 : box.x } : box, room = b.w - 18;
    let px = sizeOf(cx.type, 'hint', cx.scale);
    // 一行放不下就兩行；兩行還放不下才縮
    while (px > 12 && (Math.ceil((widthOf(cx.type, text, px) * 1.06) / room) * px * 1.2 > b.h - 4)) px -= 1;
    put(hintEl, b); hintEl.style.fontSize = `${px}px`; hintEl.textContent = text;
  }

  return {
    hints,
    /** 畫面大小、版面、字級變了 @param {number} nw @param {number} nh */
    resize(nw, nh) {
      w = nw; h = nh;
      const ratio = Math.min(3, liveEl.ownerDocument.defaultView?.devicePixelRatio ?? 1);
      slow.resize(w, h, ratio); live.resize(w, h, ratio);
      const { boxes, slots } = cx.input.now;
      avoid = [...new Set([...slots.map((s) => s.spot), 'MAP', 'STAT', 'BAR', 'RULER', 'TAPE', 'HINT'])].map((n) => boxes[n]).filter(Boolean);
      keyBoxes = [...new Set(slots.filter((s) => s.spot !== 'STICK').map((s) => s.spot))].map((n) => boxes[n]).filter(Boolean);
      rim = O.rimOf(w, h, boxes.PIP ? [...avoid, boxes.PIP] : avoid);
      drawnSlow = -1; hintWas = '';
    },
    /** @param {Snapshot} snap @param {number} t */
    frame(snap, t) {
      const dt = Math.min(0.1, Math.max(0, t - was)); was = now = t;
      const { boxes } = cx.input.now, m = me(snap), c = contacts(snap, m), target = snap.player.target?.unit ?? null, mains = o.mains?.() ?? [];
      heading = (m.yaw * 180) / Math.PI;
      const face = o.viewYaw?.() ?? m.yaw;
      big = !!snap.player.keys['sys.map']?.on;
      const s = { pen: live, cx, w, h, boxes, t, project, rim };
      live.clear(w, h);
      const cam = one('weaponCam'), full = cam.mode === 'full';
      const sc = one('scope'), scoped = sc.on ?? view()?.camera === 'scope';
      scopeK = Math.min(1, Math.max(0, scopeK + (scoped ? dt : -dt) / 0.2));
      O.scope(s, sc, scopeK);
      if (!full && !big) {
        for (const p of of('path')) O.path(s, p);
        const px = sizeOf(cx.type, 'num', cx.scale), mk = one('marks');
        if (o.project && mk.show !== false) O.marks(s, picker.pick({
          contacts: c.all, own: m.own, target, mains, isAlly: c.isAlly, project, screen: { w, h }, aim: boxes.AIM, avoid, t, bearing: (p) => bearing(m.own, p, face), ...(mk.limits && { limits: mk.limits }),
          label: (x, dist, sec) => [(x.type && x.level === 'confirmed' ? o.nameOf?.(x.type) : undefined) ?? '', sec === null ? cx.say('hud.mark', { d: dist }) : cx.say('hud.mark.sec', { d: dist, t: sec })],
          size: (lines) => ({ w: Math.max(...lines.map((l) => live.width(l, px))) + 2, h: lines.length * (px + 2) }),
        }));
        for (const p of of('lead')) O.lead(s, p);
        const ret = one('reticle');
        O.reticle(s, { style: view()?.reticle ?? spec.reticle[0], ...ret });
        of('odds').forEach((p, i) => O.odds(s, p, i, !!ret.lights));
      }
      // 紅弧：共同情報裡正要打自己的，加上座位另外給的
      const raw = c.all.filter((x) => x.threat && x.threat.target === snap.player.unit).map((x) => ({ deg: bearing(m.own, x.pos, face), sec: x.threat?.etaSec ?? 0, count: x.count, kind: x.type }));
      for (const p of of('danger')) for (const x of p.from) raw.push({ count: 1, sec: 9, ...x });
      const red = dangers(raw);
      if (!big) O.danger(s, red);
      cx.keys.mark('W5', red.some((d) => d.sec <= NOW_SEC) ? 'now' : null);
      /** @type {{deg: number, kind: string, blink?: boolean}[]} */
      const pins = [...of('tape').flatMap((p) => p.marks)];
      for (const x of c.all) if (x.threat && x.threat.target === snap.player.unit) pins.push({ deg: heading + bearing(m.own, x.pos, m.yaw), kind: 'danger' }); else if (x.unit !== undefined && (x.unit === target || mains.includes(x.unit))) pins.push({ deg: heading + bearing(m.own, x.pos, m.yaw), kind: 'target' });
      if (!big) O.tape(s, heading, pins);
      if (cam.mode) O.weaponCam(s, cam);
      if (t - drawnSlow >= SLOW || t < drawnSlow) {
        drawnSlow = t;
        const q = { ...s, pen: slow };
        slow.clear(w, h);
        const mp = one('map'), args = { contacts: c.all, own: m.own, yaw: m.yaw, target, isAlly: c.isAlly };
        M.map(q, mp, { ...args, big: null });
        const room = big ? M.bigMap(w, h, keyBoxes) : null, free = (/** @type {string} */ n) => !room || !boxes[n] || !hits(room, boxes[n]); // 被大圖切到一半的就先不畫
        if (free('STAT')) M.stat(q, spec.stat, snap.player.stat, one('stat').cells ?? {});
        const b = of('bar').at(-1) ?? snap.bar;
        if (b && spec.bar && free('BAR')) M.bar(q, b);
        if (spec.ruler && free('RULER')) for (const p of of('ruler')) M.ruler(q, p);
        M.tags(q, [...list].filter((e) => e.kind === 'tag' && !(e.p.which === 'memory' && t - e.at > 6)).map((e) => e.p));
        mapAt = room ? M.map(q, mp, { ...args, big: room }) : undefined;
      }
      hint(t, boxes.HINT);
    },
    /** 座位包、玩法零件要一個零件 @param {string} kind @param {import('../../public.d.ts').Json} params @returns {import('../../public.d.ts').Widget} */
    widget(kind, params) {
      /** @type {Entry} */
      const e = { kind, p: checkWidget(kind, params), at: now };
      const apply = () => { if (kind === 'prompt') hints.push(/** @type {any} */ (e.p), now); else if (kind === 'key') cx.keys.mark(e.p.cell, e.p.look ?? null); else if (kind === 'haptic') cx.buzz(e.p.kind); else if (kind === 'reticle' && e.p.style && !O.RETICLES.includes(e.p.style)) throw new Error(`沒有 ${e.p.style} 這種準星`); };
      apply(); list.add(e); drawnSlow = -1;
      return {
        set(next) { e.p = checkWidget(kind, next); apply(); },
        remove() { list.delete(e); if (kind === 'prompt') hints.clear(e.p.text); if (kind === 'key') cx.keys.mark(e.p.cell, null); drawnSlow = -1; },
      };
    },
    /** 點到哪個目標 @param {number} x @param {number} y */
    pick(x, y) { const m = picker.at(x, y); return m && m.c.unit !== undefined ? { unit: m.c.unit } : null; },
    /** 羅盤帶上點的是幾度 @param {number} x */
    course(x) { const b = cx.input.now.boxes.TAPE; return b ? (((Math.round(heading + ((x - b.x - b.w / 2) / b.w) * O.SPAN) % 360) + 360) % 360) : 0; },
    /** 大圖開著時點在圖上：點到光點＝換目標，其他＝指定航向。回傳 null＝沒點在圖上 @param {number} x @param {number} y @param {Snapshot} snap @returns {{a: 'target.pick' | 'course.set', v: import('../../public.d.ts').ActionValue} | null} */
    chart(x, y, snap) {
      const b = M.bigMap(w, h, keyBoxes);
      if (!big || !mapAt || !hits(b, { x, y, w: 0, h: 0 })) return null;
      const c = contacts(snap, me(snap)), at = mapAt;
      const near = c.all.filter((k) => k.unit !== undefined && !c.isAlly(k)).map((k) => ({ k, d: Math.hypot(at.to(k.pos)[0] - x, at.to(k.pos)[1] - y) })).filter((k) => k.d < 22).sort((p, q) => p.d - q.d)[0];
      return near?.k.unit !== undefined ? { a: 'target.pick', v: { unit: near.k.unit } } : { a: 'course.set', v: Math.round(at.deg(x, y)) % 360 };
    },
    get big() { return big; },
    /** 給測試看：這一格畫了哪些標記 */
    marks: picker,
  };
}
/** @typedef {ReturnType<typeof makeHud>} Hud */
