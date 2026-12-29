// 船的通用樣板（1–3 級）：沿站位放樣出封閉的船殼、甲板另一片、上層構造照方塊清單。
// 斷面公式和經典版沉沒物理同一套：水線以下超橢圓、水線以上往外飄。
import { shapes, soup, loft, quad } from '../geom.mjs';
export function half(s, y) {
  if (y > s.deckY + 1e-9) return 0; const F = s.flat ?? 0; const n = s.n ?? 2;
  if (s.keelY >= 0) return y < s.keelY ? 0 : s.deck * ((y - s.keelY) / Math.max(0.1, s.deckY - s.keelY)) ** 1.9;
  if (y >= 0) { const t = Math.min(1, y / Math.max(s.deckY, 0.1)); return s.wl + (s.deck - s.wl) * t ** (1 + 0.9 * Math.max(0, (s.deck - s.wl) / Math.max(s.deck, 0.5) - 0.06)); }
  if (y < s.keelY) return 0; const t = Math.min(1, -y / -s.keelY); return F + (s.wl - F) * Math.max(0, 1 - t ** n) ** (1 / n);
}
const BELOW = [1, 0.985, 0.94, 0.85, 0.68, 0.45, 0.2]; const ABOVE = [0, 0.35, 0.7, 1];
export const levels = (s) => (s.keelY < 0 ? [...BELOW.map((t) => t * s.keelY), ...ABOVE.map((t) => t * s.deckY)] : [...BELOW, ...ABOVE].map((_, i, a) => s.keelY + ((s.deckY - s.keelY) * i) / (a.length - 1)));
export function body(P) {
  if (!P.stations || P.stations.length < 3) throw new Error('船至少要 3 個站位'); const hull = soup('hull', 'steel-hull'); const deck = soup('deck', P.dims.deckLib || 'wood-deck');
  const rings = P.stations.map((s) => { const ys = levels(s); const R = ys.map((y) => [half(s, y), y, s.z]); return [...R, ...R.slice().reverse().map(([x, y, z]) => [-x, y, z])]; });
  loft(hull, rings);
  for (let i = 0; i + 1 < P.stations.length; i++) { const a = P.stations[i]; const b = P.stations[i + 1]; const k = 0.985; const h = 0.06; quad(deck, [-a.deck * k, a.deckY + h, a.z], [-b.deck * k, b.deckY + h, b.z], [b.deck * k, b.deckY + h, b.z], [a.deck * k, a.deckY + h, a.z]); }
  return { hull: [hull], deck: [deck], super: [...shapes(P.blocks || []).values()] };
}
