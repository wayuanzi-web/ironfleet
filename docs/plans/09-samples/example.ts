// 用 public.d.ts 寫一個假的玩法零件、座位包、畫質旋鈕：證明接口真的寫得出東西。只過型別，不執行。
import type { ActionValue, CameraIntent, ConditionRule, FrameInfo, ModeRules, ModeViewModule, QualityKnob, Seat, SeatModule, SimEvent, UnitId } from "./public";

/** 條件 close：在 inM 內命中算一趟，離開 outM 才算下一趟 */
type CloseP = { inM: number; outM: number; passes: number };
type CloseS = { inside: boolean; hitThisPass: boolean; done: number };
const close: ConditionRule<CloseP, CloseS> = {
  check: (p) => (p.outM > p.inM ? null : "outM 要比 inM 大"),
  start: () => ({ inside: false, hitThisPass: false, done: 0 }),
  onEvent(ctx, p, s, ev) {
    if (ev.kind !== "hit" || ev.by !== ctx.player || ev.target === undefined || ctx.player === null) return;
    if (ctx.distance(ctx.player, ev.target) <= p.inM && s.inside && !s.hitThisPass) { s.hitThisPass = true; s.done++; }
  },
  tick(ctx, p, s) {
    if (ctx.player === null) return;
    const d = Math.min(...ctx.unitsOf("main").map((u) => ctx.distance(ctx.player as UnitId, u)));
    if (d <= p.inM) s.inside = true;
    else if (d > p.outM) { s.inside = false; s.hitThisPass = false; }
  },
  read: (p, s) => ({ ok: s.done >= p.passes, have: s.done, need: p.passes }),
};
export const rules: ModeRules<{ hits: number }> = {
  id: "strike",
  conditions: { close },
  start: () => ({ hits: 0 }),
  onEvent(ctx, s, ev) { if (ev.kind === "hit" && ev.by === ctx.player) { s.hits++; ctx.signal("hit-map", { zone: ev.data.zone ?? "" }); } },
  end: (_ctx, s) => ({ hits: s.hits }),
};
export const view: ModeViewModule = {
  id: "strike",
  create(api) {
    const pass = api.widget("passBar", { passes: 2 });
    return {
      load: async () => { await api.scope.audio("ui.pass"); },
      start() {},
      onEvent(ev: SimEvent) {
        if (ev.kind === "condition" && ev.data.id === "close") pass.set({ have: ev.data.have, need: ev.data.need });
        if (ev.kind === "signature") api.prompt({ text: "hint.signature", args: { n: ev.data.n }, priority: 2, sec: 2 });
      },
      frame() {}, end() {}, dispose() {},
    };
  },
};
export const seat: SeatModule = {
  seat: "air",
  create(spec, api): Seat {
    let yaw = 0;
    const reticle = api.widget("reticle", { style: spec.reticle[0] ?? "iron" });
    return {
      load: async () => {}, start() {}, onEvent() {}, end() {}, dispose() {},
      frame(f: FrameInfo) { yaw *= 1 - f.dt; reticle.set({ rate: f.snap.rate, reload: f.snap.player.keys["fire.main"]?.reload ?? 1 }); },
      camera(f): CameraIntent {
        const me = f.snap.player.unit;
        const on = me === null ? { at: [0, 100, 0] as const } : { unit: me };
        return api.view === "cockpit"
          ? { mode: "cockpit", on, offset: [0, 0, 0], look: { yaw, pitch: 0 }, up: "body", fovDeg: 75, lagSec: 0 }
          : { mode: "chase", on, offset: [0, 4, 15], look: { yaw, pitch: 0 }, up: "world", fovDeg: 60, lagSec: 0.15 };
      },
      resolve(a, v): ActionValue | undefined { return a === "cam.weapon" && v === undefined ? "pip" : v; },
    };
  },
};
export const knob: QualityKnob = { id: "close-ups", step: 2, left: () => 1, give: () => true, takeBack: () => "full" };
