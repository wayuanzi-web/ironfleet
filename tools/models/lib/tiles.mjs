// 共用材質的平鋪貼圖：配方（packs/common/materials/*.json）→ 高度、顏色、粗糙度 → 顏色圖、法線圖、質感圖。四邊接得起來。
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 - 58); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t); const mod = (a, n) => ((a % n) + n) % n;
const value = (u, v, cu, cv, s) => { const x = u * cu; const y = v * cv; const i = Math.floor(x); const j = Math.floor(y); const fx = smooth(x - i); const fy = smooth(y - j); const g = (a, b) => hash(mod(a, cu), mod(b, cv), s); return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
const fbm = (u, v, l) => { let a = 0; let w = 0.5; let t = 0; let cu = l.cells[0]; let cv = l.cells[1]; for (let o = 0; o < (l.octaves || 4); o++) { a += w * value(u, v, cu, cv, (l.seed || 1) + o * 17); t += w; w *= 0.5; cu *= 2; cv *= 2; } return a / t; };
const line = (d, w) => { const t = Math.max(0, 1 - d / w); return t * t * (3 - 2 * t); };
// 每一種做法回傳 -1–1 或 0–1 的值；height／color／rough 三格是它對高度、明暗、粗糙度各影響多少
const DO = {
  noise: (u, v, l) => fbm(u, v, l) * 2 - 1,
  grit: (u, v, l) => (value(u, v, l.cells[0], l.cells[1], l.seed || 3) > (l.over ?? 0.6) ? value(u, v, l.cells[0] * 2, l.cells[1] * 2, 9) : 0),
  seams: (u, v, l) => { const [nx, ny] = l.grid; const row = Math.floor(v * ny); const x = u * nx + (row % 2) * 0.5; const dx = Math.abs(x - Math.round(x)) / nx; const y = v * ny; const dy = Math.abs(y - Math.round(y)) / ny; return -Math.max(line(dx, l.width), line(dy, l.width)); },
  planks: (u, v, l) => { const [nx, ny] = l.grid; const row = mod(Math.floor(v * ny), ny); const x = u * nx + hash(row, 1, 5); const y = v * ny; const dy = Math.abs(y - Math.round(y)) / ny; const dx = Math.abs(x - Math.round(x)) / nx; return -Math.max(line(dy, l.width), line(dx, l.width)) + (l.vary || 0) * (hash(row, mod(Math.floor(x), nx), 7) - 0.5); },
  strips: (u, v, l) => { const x = u * l.grid[0]; return line(Math.abs(x - Math.round(x)) / l.grid[0], l.width); }, // 橫條：垂直於 U（船身方向）的壓條
  dots: (u, v, l) => { const [nx, ny] = l.grid; const y = v * ny; const row = Math.round(y); const x = u * nx + (l.stagger ? mod(row, 2) * 0.5 : 0); const d = Math.hypot((x - Math.round(x)) / nx, (y - row) / ny); return line(d, l.width); },
  weave: (u, v, l) => { const [nx, ny] = l.grid; const a = Math.sin(u * nx * Math.PI) ** 2; const b = Math.sin(v * ny * Math.PI) ** 2; return (Math.floor(u * nx) + Math.floor(v * ny)) % 2 ? a - 0.5 : b - 0.5; },
  cracks: (u, v, l) => { const [nx, ny] = l.cells; let a = 9; let b = 9; const x = u * nx; const y = v * ny; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = Math.floor(x) + i; const q = Math.floor(y) + j; const d = Math.hypot(p + hash(mod(p, nx), mod(q, ny), 21) - x, q + hash(mod(p, nx), mod(q, ny), 22) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return -line(b - a, l.width); },
  blades: (u, v, l) => { const w = fbm(u, v, { cells: [6, 6], octaves: 2, seed: 4 }); return value(mod(u + w * 0.12, 1), v, l.cells[0], l.cells[1], l.seed || 8) * 2 - 1; },
};
export function tile(m, px = m.px) {
  const H = new Float32Array(px * px); const C = new Float32Array(px * px); const R = new Float32Array(px * px);
  for (const l of m.layers) for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const f = DO[l.do]((x + 0.5) / px, (y + 0.5) / px, l); const i = y * px + x; H[i] += f * (l.height || 0); C[i] += f * (l.color || 0); R[i] += f * (l.rough || 0); }
  const b = (v) => Math.max(0, Math.min(255, Math.round(v * 255))); const col = Buffer.alloc(px * px * 3); const nrm = Buffer.alloc(px * px * 3); const orm = Buffer.alloc(px * px * 3); const k = (m.normalScale ?? 1) * (px / 512);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = y * px + x; const at = (a, c) => H[mod(c, px) * px + mod(a, px)]; const nx = (at(x - 1, y) - at(x + 1, y)) * k; const ny = (at(x, y - 1) - at(x, y + 1)) * k; const l = Math.sqrt(nx * nx + ny * ny + 1);
    const cav = Math.max(0, Math.min(1, 1 + Math.min(0, H[i]) * 0.5)); // 溝裡暗一點
    m.color.forEach((c, j) => { col[i * 3 + j] = b(c * (1 + C[i])); }); nrm.set([b(nx / l / 2 + 0.5), b(-ny / l / 2 + 0.5), b(1 / l / 2 + 0.5)], i * 3);
    const [lo, hi] = m.rough; orm.set([b(cav), b(Math.max(lo, Math.min(hi, (lo + hi) / 2 + R[i]))), b(m.metal)], i * 3);
  }
  return { col, nrm, orm, px };
}
