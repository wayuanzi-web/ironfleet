// 用 engine/public.d.ts 寫一個假的玩法零件、座位包、畫質旋鈕：證明接口真的寫得出東西。只過型別，不執行。
import type { ActionValue, CameraIntent, FrameInfo, ModeRules, ModeViewModule, QualityKnob, Seat, SeatModule, SimEvent, UnitId } from "../../../engine/public";

/** 只記結算圖要的數字：每一發命中時離多遠、每趟最近到多近。算不算近身、有沒有贏，由 core 判 */
type Tally = { hits: { step: number; zone: string; distM: number }[]; nearestM: number };
export const rules: ModeRules<Tally> = {
  id: "strike",
  start: () => ({ hits: [], nearestM: 1e9 }),
  onEvent(ctx, s, ev) {
    if (ev.kind !== "hit" || ev.by !== ctx.player || ev.target === undefined || ctx.player === null) return;
    s.hits.push({ step: ev.step, zone: ev.data.zone ?? "", distM: ctx.distance(ctx.player, ev.target) });
    ctx.signal("hits", { n: s.hits.length });
  },
  tick(ctx, s) {
    if (ctx.player === null) return;
    s.nearestM = Math.min(s.nearestM, ...ctx.unitsOf("main").map((u) => ctx.distance(ctx.player as UnitId, u)));
  },
  end: (_ctx, s) => s,
};
export const view: ModeViewModule = {
  id: "strike",
  create(api) {
    const pass = api.widget("passBar", { passes: 2 });
    return {
      load: async () => { await api.scope.audio("ui.pass"); },
      start() {},
      onEvent(ev: SimEvent) {
        // 近身做到幾趟：讀 core 發的 condition 事件，不自己算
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
