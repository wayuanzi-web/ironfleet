// 玩家兵器加強（CAP-95）：開場算好的六格乘在玩家那一架的武器上。只換玩家自己用的那一份武器表，別人的、原來的表都不動；不知道為什麼要加強，表上寫幾倍就幾倍。
/** 一種武器的六格 @typedef {{ damage: number, blast: number, shellSpeed: number, reload: number, salvo: number, aimAssist: number }} Cells */
/** 速度跟著加的：靠初速或航速飛的。自己有動力的飛彈、靠重力掉的炸彈不加 */
const QUICK = new Set(['gun', 'flak', 'shell', 'rocket', 'torpedo']);
/** 按住連射的，一次就是一發，不多射；要更密用 `reload` */
const STREAM = new Set(['gun', 'flak']);
/** 多出來的排開：往左右各差幾度；炸彈和深水炸彈是前後排，差幾公尺 @type {Record<string, number>} */
const FAN = { torpedo: 2, shell: 0.4, rocket: 0.6, missile: 3 }, STRING_M = 22;
const wide = (/** @type {number | undefined} */ deg, /** @type {number} */ k) => deg === undefined ? undefined : Math.min(180, deg * k);

/** 加強過的武器：裝填、初速、鎖定錐、同時導引幾枚。威力不在這裡乘，打到的時候乘，才不會乘兩次 @param {any} w @param {Cells} b */
export function boosted(w, b) {
  const o = { ...w }, shots = STREAM.has(w.class) ? 1 : b.salvo;
  if (w.speed !== undefined && QUICK.has(w.class)) o.speed = w.speed * b.shellSpeed;
  if (w.rpm) o.rpm = w.rpm * b.reload; if (w.reloadSec) o.reloadSec = w.reloadSec / b.reload;
  if (w.lock) { o.lock = { ...w.lock, coneDeg: wide(w.lock.coneDeg, b.aimAssist) }; if (w.lock.keepDeg !== undefined) o.lock.keepDeg = wide(w.lock.keepDeg, b.aimAssist); }
  if (w.guidance?.channels) o.guidance = { ...w.guidance, channels: Math.round(w.guidance.channels * shots) };
  return o;
}
/** 打到的那一下。半徑大一倍，炸藥是八倍，畫面和彈坑才對得上 @param {any} d 傷害事件，直接改 @param {Cells} b */
export function harder(d, b) { d.power *= b.damage; d.holeM2 *= b.damage; if (d.penMm !== null) d.penMm *= b.damage; d.radiusM *= b.blast; d.chargeKg *= b.blast ** 3; }
/** 按一次射幾枚 @param {string} cls @param {number} n 本來幾枚 @param {Cells} b */
export const shotsOf = (cls, n, b) => STREAM.has(cls) ? n : Math.max(n, Math.round(n * b.salvo));
/** 同一枚多出來的那幾枚排開：第 `k` 枚、一共 `n` 枚，正中間對著本來瞄的地方 @param {any} s 彈，直接改 @param {number} k @param {number} n */
export function spread(s, k, n) {
  const m = k - (n - 1) / 2; if (!m) return;
  const [x, , z] = s.vel, h = Math.hypot(x, z);
  if (FAN[s.cls]) { const a = m * FAN[s.cls] * Math.PI / 180, c = Math.cos(a), e = Math.sin(a); s.vel[0] = x * c - z * e; s.vel[2] = x * e + z * c; } else if (h > 1e-6) { s.pos[0] += x / h * m * STRING_M; s.pos[2] += z / h * m * STRING_M; }
}
/**
 * 整張表：給玩家那一架用的武器、兵器、`tables`。沒有加強就是 null @param {any} boost 武器代號 → 六格 @param {any} tables
 * @returns {{ of: (weapon: string) => Cells | null, weapon: (weapon: string) => any, unit: (sp: any) => any, tables: any } | null}
 */
export function booster(boost, tables) {
  if (!boost) return null; const arms = { ...tables.weapons }; let most = 1;
  for (const [id, b] of Object.entries(boost)) if (arms[id]) { arms[id] = boosted(arms[id], b); if (!STREAM.has(arms[id].class)) most = Math.max(most, b.salvo); }
  return { of: id => boost[id] ?? null, weapon: id => boost[id] ? arms[id] : null, unit: sp => sp.guideChannels ? { ...sp, guideChannels: Math.round(sp.guideChannels * most) } : sp, tables: { ...tables, weapons: arms } };
}
