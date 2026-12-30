// 一段的場面：把底座、海與天、地面、外觀、特效、沉沒的演出、按鍵、座位、玩法零件接在一起，照固定順序一格一格演。只讀模擬，不寫回；一段一份，收掉就全部還回去。
import { makeWorld } from '../world/index.js';
import { makeWorldView } from '../world/draw/index.js';
import { makeFx } from '../fx/index.js';
import { makeSink } from '../fx/sink/index.js';
import { openPad } from '../padkit/index.js';
import { expandSeat } from '../padkit/seat.js';
import { cueOf } from './cues.js';
import { guardParts } from './guard.js';
import { makeLooks, mine } from './looks.js';
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').BattlePort} BattlePort */
/** @typedef {import('../public.d.ts').Snapshot} Snapshot */
/** @typedef {import('../public.d.ts').CameraIntent} CameraIntent */
/** @typedef {import('../public.d.ts').Settings} Settings */
/** @typedef {import('../public.d.ts').SeatModule} SeatModule */
/** @typedef {import('../public.d.ts').ModeViewModule} ModeViewModule */
/** @typedef {import('../public.d.ts').SeatApi} SeatApi */
/** @typedef {import('../public.d.ts').Seat} Seat */
/** @typedef {import('../world/index.js').Kit} Kit */
/** 沒有場景的那一種 */
const OPEN = 'open-sea';
/** 特效的四樣資料與火球的圖 @typedef {{ table: any, defaults: any, scale: any, sheet?: (file: string) => Promise<ArrayBuffer> }} FxData */
/**
 * @typedef {{ base: any, look: any, limits: any, root: HTMLElement, pads: { data: import('../padkit/index.js').PadData, files: Record<string, import('../public.d.ts').SeatFile> },
 *   seats: Readonly<Record<string, SeatModule>>, modes?: Readonly<Record<string, ModeViewModule>>, fx: FxData, settings: () => Settings, text: (id: string, args?: import('../public.d.ts').TextArgs) => string,
 *   raw?: (kind: 'hull' | 'sink', unit: string) => any, sinkFile?: (file: string) => Promise<ArrayBuffer>, onPause?: () => void, onHint?: (code: string, action: string) => void, act?: (a: string) => boolean, note: (where: string, error: unknown) => void, draft?: boolean }} StageOptions
 *   `raw`＝船體檔、沉沒檔的原樣（外觀、特效、演出照檔案的寫法讀；`setup.tables` 那一份換過角度、拿掉了外觀），沒給就用組好的那一份；`seats`＝座位 → 座位包；`modes`＝玩法 → 畫面那一半，可以沒有；`act`＝這個動作外殼自己收（收場的鍵），回真就不送模擬
 */

/** 這一段用得到的兵器：開場就在的、會補進來的、載著的 @param {BattleSetup} setup @returns {string[]} */
export function typesOf(setup) {
  const units = /** @type {any} */ (setup.tables).units, out = new Set();
  const add = (/** @type {string} */ id) => { if (out.has(id) || !units[id]) return; out.add(id); for (const c of units[id].carries ?? []) add(c.what); };
  const role = setup.player && setup.roles.find((/** @type {any} */ r) => r.id === setup.player?.role); if (role) add(/** @type {any} */ (role).unit); // 自己排第一個
  for (const g of setup.groups) add(g.unit);
  for (const r of setup.roles) add(/** @type {any} */ (r).unit);
  for (const s of /** @type {any[]} */ (setup.scale ?? [])) for (const q of s.queue ?? []) add(q.unit);
  return [...out];
}
/** 坐著的時候座位的鏡頭；人離開座位、等結果的時候，外殼自己跟拍那一架（沒了就看它最後在的地方）
 * @param {Snapshot} snap @param {number | null} id @param {readonly number[]} last @returns {CameraIntent} */
export function follow(snap, id, last) {
  const u = id === null ? undefined : snap.units.get(id), on = u && u.life !== 'gone' ? { unit: u.id } : { at: /** @type {import('../public.d.ts').Vec3} */ ([last[0], Math.max(12, last[1]), last[2]]) };
  return { mode: 'orbit', on, offset: [0, 10, 70], look: { yaw: 0.5, pitch: -0.18 }, up: 'world', fovDeg: 75, lagSec: 0.6 };
}

/** @param {StageOptions} o */
export function makeStage(o) {
  const { base, look } = o, AIR = { x: 0, y: 0, z: 0 }; let chain = /** @type {any} */ (null), n = 0, blow = /** @type {((out: typeof AIR) => void) | null} */ (null);
  return {
    /** 鏡頭那裡現在的風，公尺／秒；沒在打是 null。交給外觀的 `wind` */ air() { if (!blow) return null; blow(AIR); return AIR; },
    /** 開一段。拒絕＝載不下來，已經要來的會先還掉 @param {BattleSetup} setup @param {{ progress: (n: number) => void, broken: (where: string, error: unknown) => void }} x */
    async open(setup, { progress, broken }) {
      const T = /** @type {any} */ (setup.tables), W = /** @type {any} */ (setup.world), id = `seg-${++n}`, off = /** @type {(() => void)[]} */ ([]);
      chain ??= base.scope.open('chain'); const seg = chain.open('seg'); base.phase(id, 'load');
      /** 收掉：後開的先收，一個壞了不擋別的 */
      const shut = () => { base.phase(id, 'between'); for (const f of off.splice(0).reverse()) try { f(); } catch (e) { o.note('stage.close', e); } seg.close(); };
      try { return await build(); } catch (e) { shut(); throw e; }

      async function build() {
        const { root } = o, glass = root.ownerDocument.createElement('div'), settingsNow = o.settings, settings = settingsNow(), tier = settings.view.quality === 'auto' ? 'unlimited' : settings.view.quality, types = typesOf(setup); let got = 0;
        const kit = /** @type {Kit} */ (W.terrain && W.terrain !== OPEN ? await seg.take('terrain', W.terrain) : makeWorld({ terrain: null }));
        await Promise.all(types.map(async (t) => { await seg.model(t, 'near'); progress(++got / (types.length + 1)); }));

        // —— 世界：查詢那一半自己另開一份，讀快照裡那一份會變的世界，和模擬用的分開 ——
        let snap = /** @type {Snapshot | null} */ (null);
        const live = { get areas() { return snap?.areas ?? []; }, get marks() { return snap?.world?.marks ?? []; }, get props() { return snap?.world?.props ?? []; }, get fires() { return snap?.world?.fires ?? []; }, get slicks() { return snap?.world?.slicks ?? []; }, get wrecks() { return snap?.world?.wrecks ?? []; }, grids: {}, networks: {} };
        const ask = kit.create({ setup, live, env: setup.env, step: () => snap?.step ?? 0 }), tide = typeof W.tideM === 'number' ? W.tideM : 0;
        const surface = () => tide, ground = kit.ground ? ask.height : () => -1e4, wind = ask.wind;
        let eye = /** @type {readonly number[]} */ ([0, 0, 0]);
        const rawOf = (/** @type {'hull' | 'sink'} */ kind) => (/** @type {string} */ t) => o.raw?.(kind, t) ?? T[`${kind}s`][t] ?? null;
        const view = makeWorldView({ kit, setup, rings: o.limits.view.sceneRings, tier, note: o.note }); off.push(() => { base.world(null); view.dispose(); });
        base.world(view, { surface, ground });
        blow = (out) => { wind(eye[0], eye[1], eye[2], out); }; off.push(() => { blow = null; });

        // —— 特效與沉沒 ——
        const calm = () => ({ flash: soft(settingsNow().access.lessFlash), shake: soft(settingsNow().access.lessShake), buzz: settingsNow().access.haptic });
        const fx = makeFx({
          scene: base.scene, table: o.fx.table, defaults: o.fx.defaults, scale: o.fx.scale, sheet: o.fx.sheet, fog: base.view.fog, shared: view.shared, gl: base.view.renderer, light: view.light, lamps: base.lamps, own: base.cuts,
          unit: (t) => T.units[t], hull: rawOf('hull'), weapon: (t) => T.weapons[t], surface, ground, wind, sound: base.sound, shake: (s, i, d) => base.camera.shake(s, i, d), buzz: (ms) => { root.ownerDocument.defaultView?.navigator.vibrate?.(ms); }, calm,
          tier: o.limits.view.tiers[tier].fx, world: () => snap?.world ?? null, ledger: base.ledger, note: o.note,
        }); off.push(() => fx.dispose());
        const sink = makeSink({ base, look, sinkOf: rawOf('sink'), size: (t) => sizeOf(T.units[t]), body: rawOf('hull'), play: (e, at, x) => fx.play(/** @type {any} */ (e), at, x), water: (p) => fx.water?.push(p, eye), solid: { surface, ground }, mode: () => settingsNow().view.sinkCine, note: o.note, file: o.sinkFile }); off.push(() => sink.dispose());
        sink.warm();

        // —— 座位與玩法零件 ——
        const me = setup.player, spec = me && expandSeat(o.pads.files, `${me.seat}/${me.preset}`), rates = new Set();
        let battle = /** @type {BattlePort | null} */ (null), pad = /** @type {import('../padkit/index.js').Pad | null} */ (null), seat = /** @type {Seat | null} */ (null), last = /** @type {readonly number[]} */ ([0, 100, 0]), mineId = /** @type {number | null} */ (null), active = false;
        const looks = spec && makeLooks({ spec, goto: (v) => pad?.goto(v), view: () => pad?.view ?? 'main' });
        off.push(() => { for (const f of rates) f(); rates.clear(); pad?.close(); });
        /** 兩種零件共用的那幾支 @param {'seat' | 'mode'} by */
        const api = (by) => /** @type {import('../public.d.ts').PartApi} */ ({
          setup, get settings() { return settingsNow(); }, scope: seg, text: o.text, prompt: (p) => pad?.prompt(p),
          widget(kind, params) { if (!pad) throw new Error('沒有玩家坐的位子，畫面零件沒地方放'); return /** @type {import('../public.d.ts').Widget} */ (/** @type {unknown} */ (pad.widget(kind, params))); },
          sound: (s, x) => { base.sound.play(s, x); }, project: (p) => base.project(p),
          requestRate(want, forSec) { const f = battle?.requestRate({ by, want, ...(forSec !== undefined && { forSec }) }) ?? (() => {}); rates.add(f); return () => { rates.delete(f); f(); }; },
        });
        const seatApi = () => /** @type {SeatApi} */ (Object.defineProperties(api('seat'), Object.getOwnPropertyDescriptors({
          get view() { return pad?.view ?? 'main'; }, get look() { return looks?.look ?? { yaw: 0, pitch: 0, held: false, key: null }; },
          goto: (/** @type {string} */ v) => pad?.goto(v), why: (/** @type {string} */ a) => why(a), phase: (/** @type {string | null} */ p) => pad?.phase(p),
        })));
        const why = (/** @type {string} */ ref) => (looks && mine(ref) ? looks.why(ref) : battle?.why(/** @type {any} */ (ref)) ?? 'none');
        const own = () => (mineId === null ? undefined : snap?.units.get(mineId));
        const goal = JSON.stringify(/** @type {any} */ (setup.goal)?.win ?? null);
        /** 主要目標：贏的條件點名的那幾隊 */
        const mains = () => [...(snap?.units.values() ?? [])].filter((x) => goal.includes(`"${x.group}"`)).map((x) => x.id);
        // 按鍵層先開好、先藏著：座位包與玩法零件在 `create`、`load` 就能做畫面零件
        glass.style.cssText = 'position:absolute;inset:0;visibility:hidden'; root.prepend(glass); off.push(() => glass.remove());
        if (spec && looks) { pad = openPad({
          root: glass, data: o.pads.data, spec, settings: settingsNow(), port: { act: (a, v, up) => press(a, v, up), why }, resolve: (a, v) => (seat?.resolve ? seat.resolve(/** @type {any} */ (a), /** @type {any} */ (v)) : v),
          gate: () => { const p = T.units[own()?.unit ?? '']?.move?.[0]?.params; return p?.thrustMaxN > p?.thrustMilN ? 0.85 : null; }, nameOf: (t) => o.text(`unit.${t}`), mains: () => mains(), level: () => setup.difficulty.level,
          project: (p) => base.project(p), attitude: () => face(own()), viewYaw: () => looks.look.yaw, onPause: o.onPause, onHint: o.onHint, onView: (v) => { try { seat?.viewChanged?.(v); } catch (e) { o.note('seat.viewChanged', e); } }, onLook: (y, p, end) => looks.drag(y, p, end), onMiss: (w) => o.note('pad', w),
        }); pad.active(false); }
        const list = /** @type {import('./guard.js').Named[]} */ ([]);
        if (me) { const mod = o.seats[me.seat]; if (!mod || !spec) throw new Error(`沒有座位包 ${me.seat}`); seat = mod.create(spec, seatApi()); list.push({ name: `seat.${me.seat}`, part: seat, vital: true }); }
        const mode = o.modes?.[/** @type {string} */ (setup.play)]; if (mode) list.push({ name: `mode.${mode.id}`, part: mode.create(api('mode')) });
        const parts = guardParts(list, { draft: o.draft, note: o.note, broken }); off.push(() => parts.dispose());
        await parts.load(); progress(1);
        while (fx.warm()) await new Promise((r) => setTimeout(r, 0)); // 聲音一份一份先算好，第一次爆炸才不會卡一下

        /** 畫面那幾件壞了：連著 3 格就關掉，戰鬥照打 */
        const extra = guardParts([{ name: 'fx', part: still((f, ev) => { fx.light(view.light); fx.onEvents(ev, f.snap); fx.frame(f, seen); }) }], { draft: o.draft, note: o.note, broken }), queue = /** @type {import('../public.d.ts').SimEvent[]} */ ([]);
        let seen = /** @type {any} */ (null), awaited = /** @type {number | null} */ (null);
        /** @param {(f: import('../public.d.ts').FrameInfo, ev: readonly import('../public.d.ts').SimEvent[]) => void} f @returns {import('../public.d.ts').ViewPart} */
        function still(f) { return { load: async () => {}, start() {}, onEvent(e) { queue.push(e); }, frame(x) { f(x, queue.splice(0)); }, end() {}, dispose() {} }; }

        const place = {
          kit, view, fx, sink, parts, get pad() { return pad; }, get seat() { return seat; }, setup, id,
          /** 演出要模擬停住 */ get stop() { return sink.stop; },
          /** 主要目標沉了，片子還在錄：結算等它 */ get busy() { return awaited !== null; },
          /** 開打：第一格之前。讀存檔也走這裡 @param {BattlePort} b */
          start(b) {
            battle = b; snap = b.snapshot(); mineId = snap.player.unit;
            glass.style.visibility = ''; pad?.active(active); parts.start(snap); base.phase(id, 'fight'); base.tell({ stepSec: b.clock.stepSec }); place.frame([], { snap, dt: 0, alpha: 1 }, true);
          },
          /** 收不收手指 @param {boolean} on */ active(on) { active = on; pad?.active(on); },
          /** 放片子的時候整層收起來 @param {boolean} on */ show(on) { glass.style.visibility = on ? '' : 'hidden'; },
          /** 改了設定 */ restyle() { pad?.settings(settingsNow()); },
          /** @param {readonly import('../public.d.ts').SimEvent[]} events @param {import('../public.d.ts').FrameInfo} f @param {boolean} [full] 地面一次算齊 */
          frame(events, f, full = false) {
            snap = f.snap; if (snap.player.unit !== null) mineId = snap.player.unit; const u = own(); if (u) last = [...u.pos];
            parts.frame(events, f);
            const f2 = sink.before(f); finale(events); const sat = snap.player.unit !== null && !snap.closing;
            seen = base.look(f2, sink.camera() ?? (sat ? camera(f2) : null) ?? follow(snap, mineId, last)); eye = seen.pos;
            if (full) view.frame(f2.snap.t, base.view.cam, { env: snap.env, areas: snap.areas, world: snap.world, worldRev: snap.worldRev, full: true });
            for (const e of events) { const c = cueOf(e, setup, mineId); if (c) pad?.prompt(c); }
            sink.draw(f2); extra.frame(events, f2); base.paint(f2);
            if (pad && looks) pad.frame({ ...f, snap: looks.show(snap) });
          },
          /** @param {import('../public.d.ts').BattleResult} r */ end(r) { active = false; pad?.active(false); parts.end(r); },
          close: shut,
        };
        /** 決定勝負的那一艘沉了：先錄它、錄好就放；等太久就不等，照模擬的樣子結算 @param {readonly import('../public.d.ts').SimEvent[]} events */
        function finale(events) {
          for (const e of events) if (e.kind === 'sink-verdict' && e.who !== undefined && awaited === null && mains().includes(e.who)) { sink.star(e.who); if (sink.show(e.who) === 'wait') awaited = e.who; }
          if (awaited !== null && (sink.stop || !sink.cine || sink.late(awaited))) { if (!sink.stop) sink.skip(); awaited = null; }
        }
        /** 座位的鏡頭；丟例外算座位壞了 @param {import('../public.d.ts').FrameInfo} f */
        function camera(f) { try { return seat?.camera(f) ?? null; } catch (e) { if (o.draft) throw e; broken('seat.camera', e); return null; } }
        /** 鍵按下去：外殼的、收場的、其他給模擬 @param {string} a @param {any} [v] @param {true} [up] @returns {string} */
        function press(a, v, up) { base.sound.unlock?.(); if (looks && mine(a)) return looks.act(a, v, up); if (!up && o.act?.(a)) return ''; return battle?.act(/** @type {any} */ (a), v, up) ?? 'none'; }
        return place;
      }
    },
    /** 整條鏈都收：離開這一場 */
    close() { chain?.close(); chain = null; },
  };
}
/** 「跟系統」問瀏覽器 @param {boolean | 'system'} v */
const soft = (v) => (v === 'system' ? !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches : v);
/** 外形盒 → [寬, 高, 長] @param {any} unit @returns {number[] | undefined} */
export const sizeOf = (unit) => (unit?.size ? unit.size.hi.map((/** @type {number} */ v, /** @type {number} */ i) => v - unit.size.lo[i]) : undefined);
/** 機頭朝哪 @param {import('../public.d.ts').UnitView | undefined} u */
function face(u) {
  if (!u) return { yaw: 0, pitch: 0 }; const [x, y, z, w] = u.rot, fx = -2 * (x * z + w * y), fy = -2 * (y * z - w * x), fz = -(1 - 2 * (x * x + y * y));
  return { yaw: Math.atan2(fx, -fz), pitch: Math.asin(Math.max(-1, Math.min(1, fy))) };
}
/** @typedef {ReturnType<typeof makeStage>} Stage */
/** @typedef {Awaited<ReturnType<Stage['open']>>} Scene */
