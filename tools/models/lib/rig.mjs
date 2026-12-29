// 人形的骨架與動作 clips.json：檢查它和網格對得上，算出骨矩陣。展示頁在瀏覽器也用這一份，所以不引用別的檔。
// 網格的頂點屬性：_BONE 兩根骨的編號、_WEIGHT 第二根的比重（0–1）、_PART 部位編號。編號就是 clips.json 裡的順序，所以順序不能改。
const deg = Math.PI / 180;
// 父骨的矩陣 × 平移（自己的靜止位置 − 父骨的；根骨加上骨盆位移 o）× 歐拉角 YZX（度）。矩陣是直行優先的 16 個數
function local(t, [x, y, z]) {
  const [a, b, c, d, e, f] = [Math.cos(x * deg), Math.sin(x * deg), Math.cos(y * deg), Math.sin(y * deg), Math.cos(z * deg), Math.sin(z * deg)];
  return [c * e, f, -d * e, 0, b * d - a * c * f, a * e, b * c + a * d * f, 0, a * d + b * c * f, -b * e, a * c - b * d * f, 0, ...t, 1];
}
const mul = (p, q) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = p[i] * q[j * 4] + p[4 + i] * q[j * 4 + 1] + p[8 + i] * q[j * 4 + 2] + p[12 + i] * q[j * 4 + 3]; return o; };
// 某一格的蒙皮矩陣（每根骨一個）：把靜止姿勢的頂點搬到那一格的位置。t 是 0–1，頭尾相接，兩格之間照比例
export function pose(rig, clip, t) {
  const c = rig.clips.find((x) => x.id === clip); if (!c) throw new Error(`沒有動作 ${clip}；有：${rig.clips.map((x) => x.id).join('、')}`);
  const n = c.frames.length; const s = (((t % 1) + 1) % 1) * n; const [A, B] = [c.frames[Math.floor(s) % n], c.frames[(Math.floor(s) + 1) % n]]; const k = s - Math.floor(s); const mix = (a = [0, 0, 0], b = [0, 0, 0]) => a.map((x, i) => x + (b[i] - x) * k);
  const world = []; rig.bones.forEach((b, i) => { const up = b.parent < 0 ? null : rig.bones[b.parent]; const o = mix(A.o, B.o); const m = local(b.rest.map((x, j) => (up ? x - up.rest[j] : x + o[j])), mix(A.b[b.id] ?? A.b[i], B.b[b.id] ?? B.b[i])); world.push(up ? mul(world[b.parent], m) : m); });
  return world.map((m, i) => mul(m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...rig.bones[i].rest.map((x) => -x), 1]));
}
// 和網格對不對得上。mesh＝{ bones: 用到的最大骨編號, parts: 最大部位編號, weight: [最小, 最大] }，網格沒有骨架是 null
export function rigErrors(rig, mesh, ref) {
  const bad = []; if (!rig) return mesh ? [`${ref} 的網格有骨架（_BONE），資料夾裡要有 clips.json`] : []; if (!mesh) return [`${ref} 有 clips.json，網格卻沒有 _BONE、_WEIGHT、_PART`];
  const twice = (l) => l.filter((x, i) => l.indexOf(x) !== i); for (const [k, w] of [['bones', '骨'], ['parts', '部位'], ['clips', '動作']]) for (const x of new Set(twice(rig[k].map((q) => q.id)))) bad.push(`${ref} clips.json 的${w} ${x} 重複`);
  rig.bones.forEach((b, i) => { if (b.parent >= i || b.parent < -1 || (b.parent === -1) !== (i === 0)) bad.push(`${ref} clips.json 的骨 ${b.id}：第一根是根骨（parent −1），其餘的父骨要排在它前面`); });
  if (mesh.bones >= rig.bones.length) bad.push(`${ref} 的網格用到第 ${mesh.bones} 根骨，clips.json 只有 ${rig.bones.length} 根（從 0 起）`); if (mesh.parts >= rig.parts.length) bad.push(`${ref} 的網格用到第 ${mesh.parts} 個部位，clips.json 只有 ${rig.parts.length} 個（從 0 起）`); if (mesh.weight[0] < -1e-3 || mesh.weight[1] > 1.001) bad.push(`${ref} 的 _WEIGHT 要在 0 到 1`);
  const names = new Set(rig.parts.map((p) => p.id)); for (const o of rig.optional || []) if (!names.has(o)) bad.push(`${ref} clips.json 的 optional 寫了 ${o}，沒有這個部位`); const bones = new Set(rig.bones.flatMap((b, i) => [b.id, String(i)]));
  for (const c of rig.clips) { if (!c.frames.length) bad.push(`${ref} 的動作 ${c.id} 一格都沒有`); const odd = [...new Set(c.frames.flatMap((f) => Object.keys(f.b)))].filter((b) => !bones.has(b)); if (odd.length) bad.push(`${ref} 的動作 ${c.id} 轉了沒有的骨 ${odd.join('、')}`); }
  return bad;
}
// 登記檔記這三樣：引擎與戰役照代號用，網格照編號用，兩個都不能悄悄變
export const rigMeta = (rig) => ({ bones: Object.fromEntries(rig.bones.map((b, i) => [b.id, { i, parent: b.parent, at: b.rest }])), parts: Object.fromEntries(rig.parts.map((p, i) => [p.id, { i, optional: Boolean(rig.optional?.includes(p.id)) }])), clips: Object.fromEntries(rig.clips.map((c) => [c.id, { frames: c.frames.length }])) });
