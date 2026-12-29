// 搖桿、舵盤、油門、體感：手指位移 → 動作的值。純計算。數字照經典版（來源見 docs/from-classic/sources/09-padkit.md）。
/** 設定的低、中、高（手冊6「設定項目」） */
export const SENS = { low: 0.65, mid: 1, high: 1.45 };
/** @typedef {keyof typeof SENS} Level */
/** @param {number} v @param {number} a @param {number} b */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** 量化成 −127–127 的整數，紀錄才會逐位相同 @param {number} v −1–1 */
export const step127 = (v) => Math.round(clamp(v, -1, 1) * 127) || 0;

/** 死區與曲線 @param {number} v @param {number} dead @param {number} pow */
export const curve = (v, dead, pow) => {
  const a = Math.abs(v);
  return a <= dead ? 0 : Math.sign(v) * ((a - dead) / (1 - dead)) ** pow;
};
/** 兩種搖桿：simple＝簡易（往上推＝抬頭）；direct＝直接操縱（往下拉＝抬頭）。push＝推到底幾像素 */
export const KINDS = { simple: { dead: 0.1, pow: 1.4, up: -1 }, direct: { dead: 0.08, pow: 2, up: 1, push: 95 } };
/** 手指離中心多遠 → 轉向的值：x 右為正、y 抬頭為正，都是整數。靈敏度改的是曲線彎多少，推到底永遠是滿的，所以三種都用得到全部範圍
 * @param {number} dx @param {number} dy 往下為正 @param {{kind: keyof typeof KINDS, push: number, sens?: Level, invert?: boolean}} o */
export function stickValue(dx, dy, { kind, push, sens = 'mid', invert = false }) {
  const k = KINDS[kind];
  const far = Math.max(1, Math.hypot(dx, dy) / push);
  const p = k.pow / SENS[sens];
  return { x: step127(curve(dx / push / far, k.dead, p)), y: step127(curve(dy / push / far, k.dead, p) * k.up * (invert ? -1 : 1)) || 0 };
}
/** 舵盤：離中心多遠 → −127–127，右為正；放開就回正 @param {number} dx @param {number} full 滿舵在離中心幾像素 */
export const helmValue = (dx, full) => step127(curve(clamp(dx / full, -1, 1), 0.12, 1));

/** 油門桿走到哪 ↔ 油門。有後燃器的，0.78–0.88 是「不開後燃的最大」那一段平台，推過去才是後燃 @param {number} s 0–1 @param {number | null} gate 平台是油門多少；null＝沒有後燃器，直線 */
export const throttleAt = (s, gate) => (gate === null ? s : s <= 0.78 ? (s / 0.78) * gate : s < 0.88 ? gate : gate + ((s - 0.88) / 0.12) * (1 - gate));
/** @param {number} t @param {number | null} gate */
export const travelOf = (t, gate) => (gate === null ? t : t <= gate ? (t / gate) * 0.78 : 0.88 + ((t - gate) / (1 - gate)) * 0.12);

/** 方向存成 16 位元整數：一圈 65536 格，一格約 0.0055 度 @param {number} rad */
export const angle16 = (rad) => { const n = Math.round((rad / (2 * Math.PI)) * 65536) % 65536; return (n > 32767 ? n - 65536 : n < -32768 ? n + 65536 : n) || 0; };
/** @param {number} n */
export const radOf = (n) => (n / 65536) * 2 * Math.PI;
/** 方位（0＝北 −z，順時針為正）與俯仰 → 世界方向，先量化再算，所以同一格永遠是同一個方向 @param {number} yaw @param {number} pitch @returns {[number, number, number]} */
export function dirOf(yaw, pitch) {
  const [y, p] = [radOf(angle16(yaw)), radOf(angle16(pitch))];
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
}
/** 兩個方位差多少，−π–π @param {number} a */
export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** 體感：拿著手機左右傾＝轉彎、前後傾＝俯仰。`center()` 把現在的拿法當成水平。讀數是 `accelerationIncludingGravity` */
export function makeTilt() {
  /** @type {{x: number, y: number, z: number} | null} */
  let f = null;
  /** @type {{sign: number, turn: number, side: number, lean: number} | null} */
  let zero = null;
  return {
    center() { zero = null; f = null; },
    /** @param {{x: number, y: number, z: number}} g @param {number} screenDeg 螢幕轉了幾度 @param {number} dt 秒 @param {{sens?: Level, invert?: boolean}} [o] */
    read(g, screenDeg, dt, { sens = 'mid', invert = false } = {}) {
      const a = (screenDeg * Math.PI) / 180;
      const now = { x: g.x * Math.cos(a) + g.y * Math.sin(a), y: -g.x * Math.sin(a) + g.y * Math.cos(a), z: g.z };
      const k = 1 - Math.exp(-clamp(dt, 1 / 240, 0.1) / 0.07);
      f = f ? { x: f.x + (now.x - f.x) * k, y: f.y + (now.y - f.y) * k, z: f.z + (now.z - f.z) * k } : now;
      const sign = zero ? zero.sign : f.y + f.z < 0 ? -1 : 1;
      const [x, y, z] = [f.x * sign, f.y * sign, f.z * sign];
      const [len, flat] = [Math.hypot(x, y, z) || 9.81, Math.hypot(x, y)];
      const [turn, side, lean] = [Math.atan2(-x, y), Math.asin(clamp(-x / len, -1, 1)), Math.atan2(z, flat)];
      zero ??= { sign, turn, side, lean };
      const t = clamp((flat / len - 0.18) / 0.27, 0, 1);
      const w = t * t * (3 - 2 * t); // 手機越躺平，越改看左右傾
      const roll = (w * wrap(turn - zero.turn) + (1 - w) * (side - zero.side)) / 0.8;
      const pitch = -(lean - zero.lean) / 0.5;
      return { x: step127(curve(clamp(roll, -1, 1), 0.05, 1.5 / SENS[sens])), y: step127(curve(clamp(pitch, -1, 1), 0.07, 1.15 / SENS[sens]) * (invert ? -1 : 1)) };
    },
  };
}
