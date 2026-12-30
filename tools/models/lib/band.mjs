// 船底漆與水線帶：params.json 的 dims.bottom。照高度把船殼切開上色，不另外多一種材質——三種顏色會併成同一片的一張小色票（mesh.mjs 的 swatch），畫的次數不變。
// 湯多兩格：paint＝每個三角形是第幾色（0＝原來的底色），tints＝[null, { id, srgb }, …]
const EPS = 1e-4; const HULL = new Set(['hull', 'paint']);
// 一片三角形照水平面切開。交點一律從同一頭算起，左右兩片才會得到同一個點，船殼不會裂開
function split(p, ys) {
  let from = p;
  for (const y of ys) {
    const out = []; const mid = (a, b) => { const [u, v] = a[1] < b[1] ? [a, b] : [b, a]; const t = (y - u[1]) / (v[1] - u[1]); return [u[0] + (v[0] - u[0]) * t, y, u[2] + (v[2] - u[2]) * t]; };
    for (let i = 0; i < from.length; i += 9) {
      const V = [0, 3, 6].map((k) => [from[i + k], from[i + k + 1], from[i + k + 2]]); const side = V.map((v) => (Math.abs(v[1] - y) < EPS ? 0 : Math.sign(v[1] - y))); if (!side.includes(1) || !side.includes(-1)) { for (let k = 0; k < 9; k++) out.push(from[i + k]); continue; }
      for (const s of [1, -1]) { const ring = []; for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; if (side[k] !== -s) ring.push(V[k]); if (side[k] * side[n] < 0) ring.push(mid(V[k], V[n])); } for (let k = 2; k < ring.length; k++) out.push(...ring[0], ...ring[k - 1], ...ring[k]); }
    }
    from = out;
  }
  return from;
}
// bottom＝{ color, to, line: { color, to } }；color(代號)＝漆色表的 sRGB。dy＝這份湯的原點有多高（舵是照自己的轉軸畫的）
export function bandsOf(bottom, color) {
  if (!bottom) return null; const to = bottom.to ?? 0; const line = bottom.line; if (line && line.to <= to) throw new Error(`dims.bottom 的水線帶要在船底漆上面：line.to（${line.to}）要大於 to（${to}）`);
  return { ys: [to, ...(line ? [line.to] : [])], tints: [null, ...[bottom, line].filter(Boolean).map((x) => ({ id: x.color, srgb: color(x.color) }))] };
}
export function band(soups, B, dy = 0) {
  if (!B) return soups; const ys = B.ys.map((y) => y - dy); const top = ys.at(-1); const out = []; let hull = soups.find((s) => s.kind === 'hull');
  const slot = (y) => { const i = ys.findIndex((q) => y < q); return i < 0 ? 0 : i + 1; };
  for (const s of soups) {
    let low = Infinity; if (HULL.has(s.kind)) for (let i = 1; i < s.p.length; i += 3) if (s.p[i] < low) low = s.p[i]; if (low > top - EPS) { out.push(s); continue; }
    const p = split(s.p, ys); const paint = []; for (let i = 0; i < p.length; i += 9) paint.push(slot((p[i + 1] + p[i + 4] + p[i + 7]) / 3));
    if (s.kind === 'hull') { Object.assign(s, { p, paint, tints: B.tints }); out.push(s); continue; }
    // 水面下的舵、支架用船殼那一種材質，才不會多一種
    const keep = []; const wet = []; const no = []; paint.forEach((c, t) => { const l = c ? wet : keep; for (let k = 0; k < 9; k++) l.push(p[t * 9 + k]); if (c) no.push(c); }); if (keep.length) out.push({ ...s, p: keep });
    if (!hull || !hull.paint) { if (hull) hull.paint = new Array(hull.p.length / 9).fill(0); else out.push(hull = { kind: 'hull', lib: 'steel-hull', p: [], paint: [] }); hull.tints = B.tints; } for (const v of wet) hull.p.push(v); hull.paint.push(...no);
  }
  return out;
}
