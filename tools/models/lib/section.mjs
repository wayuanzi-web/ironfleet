// 量船形：在指定的前後位置切一刀，量每個高度的半寬；量甲板高度圖。只吃三角形，不管模型從哪裡來。
import { cm, r } from './util.mjs';
// 一刀切下去的線段 [x1,y1,x2,y2]…。剛好切在頂點上時往艦舯方向挪一根頭髮，兩端才切得到東西
export function slice(tris, z0) {
  const z = z0; const out = [];
  for (let i = 0; i < tris.length; i += 9) {
    const Z = [tris[i + 2], tris[i + 5], tris[i + 8]]; if (Math.min(...Z) > z || Math.max(...Z) < z) continue; const p = [];
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; const da = Z[a] - z; const db = Z[b] - z; if ((da < 0) === (db < 0)) continue; const t = da / (da - db); p.push(tris[i + a * 3] + (tris[i + b * 3] - tris[i + a * 3]) * t, tris[i + a * 3 + 1] + (tris[i + b * 3 + 1] - tris[i + a * 3 + 1]) * t); }
    if (p.length === 4) out.push(...p);
  }
  return out;
}
export function halfAt(seg, y) { let m = 0; for (let i = 0; i < seg.length; i += 4) { const [x1, y1, x2, y2] = [seg[i], seg[i + 1], seg[i + 2], seg[i + 3]]; if (Math.min(y1, y2) > y || Math.max(y1, y2) < y) continue; const x = Math.abs(y2 - y1) < 1e-9 ? Math.max(Math.abs(x1), Math.abs(x2)) : Math.abs(x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)); if (x > m) m = x; } return m; }
// 船殼沒有獨立一片的船（noHull）：煙囪、桅杆、天線都和船身連在一起，量「最高的東西」會量到天線。改用原檔自帶的甲板表（附加資料 layout.deck，每筆 [前後位置, 甲板高, …]）
export function deckLine(layout, ref) {
  const t = layout?.deck; if (!Array.isArray(t) || t.length < 2 || t.some((q, i) => !Array.isArray(q) || !Number.isFinite(q[0]) || !Number.isFinite(q[1]) || (i && q[0] <= t[i - 1][0]))) throw new Error(`${ref}的船殼沒有獨立一片，原檔也沒有可用的甲板表，量不出甲板高。在 patch.json 用 extras 對 LOD0 補 layout：{"deck": [[前後位置, 甲板高], …]}，由艦首往艦尾，至少兩筆`);
  return (z) => { let i = 1; while (i < t.length - 1 && t[i][0] < z) i++; const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); };
}
// 甲板半寬：甲板表和舷緣差幾公分，所以往下多找一點；剛好在艏樓的落差上時再往下找
function edgeAt(s, top) { const near = Math.max(...[0.03, 0.1, 0.2, 0.3].map((d) => halfAt(s, top - d))); if (near) return near; for (let d = 0.4; d < 3; d += 0.1) { const w = halfAt(s, top - d); if (w) return w; } return 0; }
// 線段只留 top 以下的部分
function below(s, top) { const out = []; for (let i = 0; i < s.length; i += 4) { let [x1, y1, x2, y2] = s.slice(i, i + 4); if (y1 > top && y2 > top) continue; if (y1 > top) { x1 = x2 + ((x1 - x2) * (top - y2)) / (y1 - y2); y1 = top; } else if (y2 > top) { x2 = x1 + ((x2 - x1) * (top - y1)) / (y2 - y1); y2 = top; } out.push(x1, y1, x2, y2); } return out; }
// 每一站：甲板高、龍骨、甲板半寬、水線半寬、各高度半寬（取到公分）
export function sections(tris, zs, levels, line = null) {
  let lo = Infinity; let hi = -Infinity; for (let i = 2; i < tris.length; i += 3) { if (tris[i] < lo) lo = tris[i]; if (tris[i] > hi) hi = tris[i]; }
  return zs.map((z) => { const all = slice(tris, Math.min(hi - 0.02, Math.max(lo + 0.02, z)) + 1e-4); const s = line ? below(all, line(z)) : all; if (!s.length) throw new Error(`在 ${z} 公尺切不到船殼`); let top = -Infinity; let bot = Infinity; for (let i = 1; i < s.length; i += 2) { if (s[i] > top) top = s[i]; if (s[i] < bot) bot = s[i]; } if (line) top = line(z);
    const deck = cm(line ? edgeAt(s, top) : halfAt(s, top - 0.03)); // 比這一站的甲板高的格子填甲板的寬度：填 0 的話，物理在甲板下面那一段會一路縮到 0，少算浮力
    return { z: cm(z), deckY: cm(top), keelY: cm(bot), deck, wl: bot < 0 ? cm(halfAt(s, 0)) : 0, half: levels.map((y) => (y > top ? deck : y < bot ? 0 : cm(halfAt(s, y)))) }; });
}
export const stationsAt = (z0, z1, must = [], n = 24) => { const all = [...must]; for (let i = 0; i <= n; i++) all.push(z0 + ((z1 - z0) * i) / n); const s = all.map((z) => cm(Math.min(z1, Math.max(z0, z)))).sort((a, b) => a - b); const keep = new Set(must.map(cm)); const out = []; for (const z of s) { const p = out.at(-1); if (p === undefined || z - p > (z1 - z0) / n / 3 || (keep.has(z) && z !== p && !(keep.has(p) && z - p < 0.01))) { if (p !== undefined && z - p < 0.01) continue; if (p !== undefined && keep.has(z) && !keep.has(p) && out.length > 1 && z - p < (z1 - z0) / n / 3) out.pop(); out.push(z); } } return out; };
// 甲板高度圖：每一格最高的一面在哪裡（0.1 公尺）；沒有東西的格子是 null
export function deckMap(tris, cell) {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < tris.length; i += 3) { x0 = Math.min(x0, tris[i]); x1 = Math.max(x1, tris[i]); z0 = Math.min(z0, tris[i + 2]); z1 = Math.max(z1, tris[i + 2]); }
  const W = Math.ceil(Math.max(-x0, x1) / cell - 1e-6); const nx = 2 * W; const Z0 = Math.floor(z0 / cell + 1e-6); const nz = Math.ceil(z1 / cell - 1e-6) - Z0; const y = new Array(nx * nz).fill(null);
  for (let i = 0; i < tris.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.slice(i, i + 9); const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue;
    const at = (v, o) => v / cell - o - 0.5; for (let k = Math.max(0, Math.ceil(at(Math.min(az, bz, cz), Z0))); k <= Math.min(nz - 1, Math.floor(at(Math.max(az, bz, cz), Z0))); k++) for (let j = Math.max(0, Math.ceil(at(Math.min(ax, bx, cx), -W))); j <= Math.min(nx - 1, Math.floor(at(Math.max(ax, bx, cx), -W))); j++) {
      const X = (j - W + 0.5) * cell; const Z = (k + Z0 + 0.5) * cell; const u = ((bz - cz) * (X - cx) + (cx - bx) * (Z - cz)) / det; const v = ((cz - az) * (X - cx) + (ax - cx) * (Z - cz)) / det; if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue; const h = u * ay + v * by + (1 - u - v) * cy; const q = k * nx + j; if (y[q] === null || h > y[q]) y[q] = h; }
  }
  return { cellM: cell, x0: r(-W * cell, 2), z0: r(Z0 * cell, 2), nx, nz, y: Array.from({ length: nz }, (_, k) => y.slice(k * nx, k * nx + nx).map((v) => (v === null ? null : r(v, 1)))) };
}
