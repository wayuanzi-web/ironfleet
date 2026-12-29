// 鏡頭：座位包只說「想看哪裡」，這裡執行。平滑、晃動、避開地面與水面、近遠平面都在這裡，別人不准碰鏡頭。
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
/** @typedef {import('../../public.d.ts').CameraIntent} CameraIntent */
/** @typedef {import('../../public.d.ts').CameraView} CameraView */
/** 外面世界看多遠；水面上下多少公尺之內不准停；離地至少幾公尺；換鏡頭最多滑多久 */
export const FAR = 60000, SKIN = 0.6, CLEAR = 2, BLEND = 0.25;
const { min, max, exp, abs, PI, sin, tan, atan } = Math;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => min(b, max(a, v));
const RAD = PI / 180;
/** 引擎的方向順時針為正，畫面的 Y 軸逆時針為正，所以反過來 @param {number} yaw @param {number} pitch @param {Quaternion} out */
export const lookQuat = (yaw, pitch, out) => out.setFromEuler(E.set(pitch, -yaw, 0, 'YXZ'));
const E = new Euler(0, 0, 0, 'YXZ'), M = new Matrix4(), UP = new Vector3(0, 1, 0);
const base = new Quaternion(), turn = new Quaternion(), want = new Quaternion(), off = new Vector3(), at = new Vector3(), aim = new Vector3(), tmp = new Vector3();
/** 橫向視角 → 直向 @param {number} fovDeg @param {number} aspect */
export const tallFov = (fovDeg, aspect) => 2 * atan(tan(fovDeg * RAD / 2) / aspect) / RAD;

/**
 * 掛著的東西在哪：`pos`、`rot`；`size` 半徑，算近平面用
 * @typedef {{ pos: Vector3, rot: Quaternion }} Mount
 * @typedef {{ mount: (on: CameraIntent['on']) => Mount | null, surface: (x: number, z: number) => number, ground: (x: number, z: number) => number, nearest: (pos: Vector3) => number }} Around
 */
export function makeCamera() {
  const pos = new Vector3(), rot = new Quaternion();
  // 平滑的是「掛的方向」與「相對的位置」，不是世界座標：不然每秒 300 公尺的東西會把鏡頭丟在後面
  const frame = new Quaternion(), arm = new Vector3(), head = new Quaternion(), fromArm = new Vector3(), fromRot = new Quaternion();
  let fov = 60, fromFov = 60, blend = 1, key = '', unit = '', side = 0, t = 0, first = true;
  /** @type {{ size: number, at: number, end: number }[]} */
  let shakes = [];
  /** @type {CameraView & { crossed: boolean, cut: boolean }} */
  const view = /** @type {any} */ ({ pos: [0, 0, 0], rot: [0, 0, 0, 1], fovDeg: 60, medium: 'air', nearM: 1, farM: FAR, crossed: false, cut: true });

  return {
    view,
    /** 效果回報：晃多大（0–1）、幾秒後到、晃多久 @param {number} size @param {number} inSec @param {number} sec */
    shake(size, inSec = 0, sec = 0.6) { shakes.push({ size: clamp(size, 0, 1), at: t + inSec, end: t + inSec + sec }); if (shakes.length > 24) shakes.shift(); },
    reset() { first = true; shakes = []; side = 0; key = ''; },
    /**
     * 每一格一次。`calm`：設定「減少晃動」乘 0.1；`steady`：準星壓在目標上，晃動減半
     * @param {CameraIntent} want_ @param {Around} world @param {number} dt @param {{ calm?: boolean, steady?: boolean }} [o]
     */
    run(want_, world, dt, { calm = false, steady = false } = {}) {
      t += dt;
      const i = want_, m = world.mount(i.on); if (!m) return view; // 掛的東西沒了：停在原地，由座位包決定看哪裡
      const on = i.on, who = 'unit' in on ? `u${on.unit}` : 'shot' in on ? `s${on.shot}` : 'at';
      const k = `${i.mode}|${who}|${'unit' in on ? on.node || '' : ''}`;
      const swap = k !== key, cut = first || !!i.cut || (swap && who !== unit);
      key = k; unit = who; first = false;

      // 1 掛的方向：地平線跟世界時只留航向
      base.copy(m.rot);
      if (i.up === 'world') { tmp.set(0, 0, -1).applyQuaternion(base); if (tmp.x * tmp.x + tmp.z * tmp.z > 1e-4) base.setFromAxisAngle(UP, Math.atan2(-tmp.x, -tmp.z)); else base.copy(frame); }
      if (cut || i.lagSec <= 0) frame.copy(base); else frame.slerp(base, 1 - exp(-3 * dt / i.lagSec));

      // 2 看哪裡、站在哪裡。機外的繞著它轉；眼睛固定的（座艙、鏡筒、定點）只轉頭
      const eye = i.mode === 'cockpit' || i.mode === 'scope' || i.mode === 'fixed', L = i.look;
      off.fromArray(i.offset);
      if ('at' in L) {
        aim.fromArray(L.at); at.copy(m.pos);
        if (eye) off.applyQuaternion(frame); else { M.lookAt(at, aim, UP); off.applyQuaternion(turn.setFromRotationMatrix(M)); }
        M.lookAt(tmp.copy(at).add(off), aim, i.up === 'body' ? upOf(frame) : UP); want.setFromRotationMatrix(M);
      } else {
        lookQuat(L.yaw, L.pitch, turn); want.copy(frame).multiply(turn); off.applyQuaternion(eye ? frame : want);
      }

      // 3 進出鏡筒、換畫面：同一個單位 0.25 秒滑過去；換單位直接切
      if (cut) { blend = 1; arm.copy(off); head.copy(want); fov = i.fovDeg; }
      else {
        if (swap) { blend = 0; fromArm.copy(arm); fromRot.copy(head); fromFov = fov; }
        if (blend < 1) { blend = min(1, blend + dt / BLEND); const s = blend * blend * (3 - 2 * blend); arm.lerpVectors(fromArm, off, s); head.copy(fromRot).slerp(want, s); fov = fromFov + (i.fovDeg - fromFov) * s; }
        else { arm.copy(off); head.copy(want); fov += (i.fovDeg - fov) * (1 - exp(-dt * 16)); if (abs(fov - i.fovDeg) < 0.01) fov = i.fovDeg; }
      }
      pos.copy(m.pos).add(arm); rot.copy(head);

      // 4 不穿地、不停在水面線上：要過去就一格切過去。鏡筒（潛望鏡）例外，浪打上來由遮罩演
      let crossed = false;
      if (i.mode !== 'cine') {
        const low = world.ground(pos.x, pos.z), sea = world.surface(pos.x, pos.z), wet = sea > low;
        if (!eye) pos.y = max(pos.y, low + CLEAR);
        if (wet && i.mode !== 'scope') {
          const d = pos.y - sea;
          if (!side || cut) side = d >= 0 ? 1 : -1;
          else if (d * side < -SKIN) { side = -side; crossed = true; }
          if (d * side < SKIN) pos.y = sea + side * SKIN;
        } else { const s = pos.y >= sea ? 1 : -1; crossed = !!side && s !== side && wet && !cut; side = wet ? s : 1; }
      }

      // 5 晃動：只轉頭，不移動位置，所以不會晃進地裡
      let amp = 0;
      shakes = shakes.filter(s => s.end > t);
      for (const s of shakes) if (t >= s.at) amp += s.size * (s.end - t) / (s.end - s.at);
      amp = min(1, amp) * (i.shake ?? 1) * (calm ? 0.1 : 1) * (steady ? 0.5 : 1) * min(1, fov / 60);
      if (amp > 0) { E.set(amp * 0.02 * (sin(t * 61) + sin(t * 97 + 1)), amp * 0.02 * (sin(t * 71 + 2) + sin(t * 113 + 3)), amp * 0.03 * sin(t * 53 + 4), 'YXZ'); rot.multiply(turn.setFromEuler(E)); }

      const v = /** @type {any} */ (view);
      v.pos = [pos.x, pos.y, pos.z]; v.rot = [rot.x, rot.y, rot.z, rot.w]; v.fovDeg = fov; v.medium = side < 0 ? 'water' : 'air';
      v.nearM = clamp(world.nearest(pos) / 2, 1, 8); v.farM = FAR; v.crossed = crossed; v.cut = cut || crossed;
      return view;
    },
  };
}
/** @param {Quaternion} q */
const upOf = q => tmp2.set(0, 1, 0).applyQuaternion(q);
const tmp2 = new Vector3();
