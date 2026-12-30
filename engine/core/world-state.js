// 會變的世界（`WorldState`）：彈坑、火、油、殘骸、遮蔽區、建物三態。純資料，照抄進存檔與結果；世界接口拿「不變的地形＋這一份」回答查詢。
/** @typedef {import('../public.d.ts').WorldState} WorldState */
/** 核心手上的那一份：比公開的多一格版本號 @typedef {{ props: any[], marks: any[], fires: any[], slicks: any[], wrecks: any[], areas: any[], grids: any, networks: any, rev: number, next: number }} Live */

/** 從前一段帶來的接著用；沒有就是空的。帶來的殘骸把 `unit` 清掉：編號每一段從 1 重編，留著會被認成這一段的另一艘 @param {any} from @returns {Live} */
export function openWorld(from) {
  const f = structuredClone(from ?? {}), l = (/** @type {any} */ x) => Array.isArray(x) ? x : [];
  const w = { props: l(f.props), marks: l(f.marks), fires: l(f.fires), slicks: l(f.slicks), wrecks: l(f.wrecks), areas: l(f.areas), grids: f.grids ?? {}, networks: f.networks ?? {}, rev: 1, next: 1 };
  for (const x of w.wrecks) x.unit = null;
  for (const k of /** @type {const} */ (['marks', 'fires', 'slicks', 'wrecks'])) for (const x of w[k]) w.next = Math.max(w.next, (x.id ?? 0) + 1);
  return w;
}
/** 交出去的那一份，之後不會變 @param {Live} w @returns {WorldState} */
export function closeWorld(w) { const { rev: _r, next: _n, ...rest } = w; return structuredClone(rest); }

/**
 * 加一筆。滿了先蓋掉最舊的；彈坑先蓋最小、離玩家最遠的（分數＝半徑 ÷ 距離）
 * @param {Live} w @param {'marks' | 'fires' | 'slicks' | 'wrecks'} kind @param {any} item @param {number} max @param {ArrayLike<number> | null} [player]
 */
export function add(w, kind, item, max, player = null) {
  const list = w[kind];
  while (list.length >= max) {
    let i = 0;
    if (kind === 'marks' && player) { let worst = Infinity; list.forEach((m, k) => { const s = m.radiusM / (1 + Math.hypot(m.at[0] - player[0], m.at[2] - player[2])); if (s < worst) { worst = s; i = k; } }); }
    list.splice(i, 1);
  }
  const x = { id: w.next++, ...item }; list.push(x); w.rev++;
  return x.id;
}
/** 遮蔽區：同名的換掉 @param {Live} w @param {any} a @param {number} step @param {number} max */
export function setArea(w, a, step, max) {
  dropArea(w, a.id); while (w.areas.length >= max) w.areas.shift();
  w.areas.push({ topM: 1000, drift: [0, 0], blocks: ['eye', 'lock'], ...a, at: [...a.at], until: a.lifeSec == null ? null : step + Math.round(a.lifeSec * 60) }); w.rev++;
}
/** @param {Live} w @param {string} id */
export function dropArea(w, id) { const i = w.areas.findIndex(a => a.id === id); if (i >= 0) { w.areas.splice(i, 1); w.rev++; } return i >= 0; }
/** 遮蔽區漂移；火、油、區到時間就熄。`drift` 收到的已經是引擎的軸向［東, 南］公尺／秒（檔案寫的［東, 北］由 `engine/schema/` 組開場時換過），所以照加，不換正負號 @param {Live} w @param {number} step @param {number} steps 這次跨幾步 */
export function drift(w, step, steps) {
  const sec = steps / 60;
  for (const a of w.areas) { a.at[0] += a.drift[0] * sec; a.at[2] += a.drift[1] * sec; }
  for (const k of /** @type {const} */ (['areas', 'fires', 'slicks'])) for (let i = w[k].length - 1; i >= 0; i--) if (w[k][i].until != null && w[k][i].until <= step) { w[k].splice(i, 1); w.rev++; }
}
/** 建物的三態 @param {Live} w @param {number} id @param {{ state: string, hp: number }} s */
export function setProp(w, id, s) { const p = w.props.find(x => x.id === id); if (p) Object.assign(p, s); else w.props.push({ id, ...s }); w.rev++; }
