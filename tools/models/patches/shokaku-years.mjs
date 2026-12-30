// 翔鶴型的年代版本（差分）共用：母檔是 1944 年的裝備，這裡照擺放表剩下的砲座把多的砲台、雷達、甲板上的字換掉。
// 要拿掉哪幾座砲寫在各自的 variant.json；船身、升降機、桅、破口、近景細節都是母檔的。依據寫在各自的 refs.json。
import { find } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { pixels, webpRaw } from '../lib/textures.mjs';
import { bridge, fitOf, Kit, lumps, meshFrom, sides, solid } from './shokaku-class.mjs';
import { swap } from './shokaku-close.mjs';
import { flags } from './shokaku-moving.mjs';

// 要拿掉的雷達：一塊的外框整個在盒子裡才算。[右, 上, 往艦尾] 的範圍，公尺
const GONE = {
  ladder: { box: [[12.2, 12.99], [27.85, 31.2], [-22.95, -22.6]], keep: [12.5, 12.7] }, // 主桅上的 13 號：梯子與七片振子；keep 裡的是桅頂的旗桿
  port: { box: [[-16.8, -13.95], [14.4, 18.2], [20, 24]] }, // 左舷 21 號：天線、底座、欄杆、平台
  pads: { all: [[[-1.4, 1.4], [11.7, 12.2], [-119.5, -116.5]], [[-1.4, 1.4], [6.5, 7], [119.5, 122.5]], [[11.2, 14], [15.1, 15.6], [-41.1, -38.2]], [[11.2, 14], [15.1, 15.6], [-21.9, -19]], [[9.55, 11.55], [14, 15.3], [-109.1, -106.9]], [[-11.55, -9.55], [14, 15.3], [-109.1, -106.9]], [[9.2, 11.3], [12.8, 14.3], [-108.2, -107.8]], [[-11.3, -9.2], [12.8, 14.3], [-108.2, -107.8]]] }, // 三聯裝的圓座四塊、飛行甲板前端兩側給單裝站的小平台與斜撐
  antenna: { box: [[10.9, 14.3], [24.1, 27.9], [-30.78, -30.33]] }, // 方位盤前的 21 號天線；方位盤與測距儀留著
};
const inside = ({ box, all = [box], keep }) => (l) => all.some((q) => q.every(([a, b], k) => l.lo[k] >= a && l.hi[k] <= b)) && !(keep && l.lo[0] > keep[0] && l.hi[0] < keep[1]);
const least = { ladder: 14, port: 60, pads: 20, antenna: 60 }; // 至少要認出幾塊；少了代表母檔改過，位置要重新量

// 方位盤那一片的座標從轉軸算起
function strip(d, name, what, at = [0, 0, 0]) {
  const n = find(d, name); const hit = inside(GONE[what]); let cut = 0;
  for (const p of n.getMesh().listPrimitives()) { const all = lumps(flatten(p, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...at, 1])); const keep = all.filter((l) => !hit(l)); if (keep.length === all.length) continue; cut += all.length - keep.length; const tris = keep.flatMap((l) => l.list); for (const t of tris) for (const v of t) v.POSITION = v.POSITION.map((x, k) => x - at[k]); meshFrom(d, p, tris); }
  return cut;
}
const must = (what, n) => { if (n < least[what]) throw new Error(`${what} 只認出 ${n} 塊，少於 ${least[what]}：母檔可能改過`); };
// 13 號雷達：1944 年夏天以後才有的那一具
export function noLadder(d) { must('ladder', strip(d, 'super', 'ladder') + strip(d, 'fine', 'ladder')); }
// 1942 年 5 月：艦首尾與艦島前後的機砲圍、單裝砲台、給單裝站的小平台、三具雷達都還沒有
export function early(d) {
  const fit = fitOf(d); swap(d, bridge(sides(d)).tris()); const mine = lumps(bridge(sides(d, new Kit(), fit), fit).tris());
  for (const name of ['super', 'fine']) { const n = find(d, name); const [p] = n.getMesh().listPrimitives(); meshFrom(d, p, [...flatten(p, n.getMatrix()), ...mine.filter((l) => (solid(l) && l.mid[2] > -108) === (name === 'super')).flatMap((l) => l.list)]); }
  for (const k of ['port', 'pads']) must(k, strip(d, 'super', k) + strip(d, 'fine', k)); noLadder(d); must('antenna', strip(d, 'radar1', 'antenna', find(d, 'radar1').getTranslation()));
}
// 掛的旗換一組：母檔那一片拿掉，照名單重畫
export async function hoist(d, names) {
  const n = find(d, 'flags'); const mats = n.getMesh().listPrimitives().map((p) => p.getMaterial()); n.getMesh().dispose(); n.dispose(); for (const m of mats) { m.getBaseColorTexture().dispose(); m.dispose(); } await flags(d, names);
}
// 飛行甲板左後方的識別字。甲板貼圖：橫的一點是 264/4096 公尺（從 z −131 起），直的一點是 1/32 公尺（中線在 512，往下是左舷）
export const LETTER = { px: [3676, 3805], py: [600, 842], at: [-6.4, 110.3], from: 155 }; // from：蓋掉字的木板從艦尾方向 155 點（10 公尺，剛好兩格鋼縫）外抄過來
const SU = [[[288, 807], [288, 660]], [[289, 659], [312, 680], [337, 712], [356, 756], [373, 827]], [[338, 706], [372, 618]]].map((l) => l.map(([x, y]) => [x + 3413, y])); // 「ス」：筆畫的位置照瑞鶴 1944-10 那一份的甲板
const near = (x, y, l) => { let best = Infinity; for (let i = 0; i + 1 < l.length; i++) { const [[ax, ay], [bx, by]] = [l[i], l[i + 1]]; const [dx, dy] = [bx - ax, by - ay]; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return best; };
export async function letter(d, su = false) {
  const t = find(d, 'deck').getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture(); const { data, w, h } = await pixels(t.getImage()); if (w !== 4096 || h !== 1024) throw new Error(`甲板貼圖是 ${w}×${h}，識別字的位置要重新量`);
  const { px: [x0, x1], py: [y0, y1], from } = LETTER; const white = (x, y) => { const o = (y * w + x) * 4; return Math.min(data[o], data[o + 1], data[o + 2]) > 175; }; const hit = []; let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { let on = false; for (let a = -4; a <= 4 && !on; a++) for (let b = -4; b <= 4 && !on; b++) on = white(x + a, y + b); if (on) hit.push([x, y]); if (white(x, y)) n++; }
  if (n < 2000) throw new Error(`甲板上的識別字只認出 ${n} 點，貼圖可能改過`); const src = Uint8Array.from(data); for (const [x, y] of hit) for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = src[(y * w + x + from) * 4 + k];
  if (su) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = Math.min(1, Math.max(0, 6 - Math.min(...SU.map((l) => near(x, y, l))))) * 0.94; if (c) [233, 226, 212].forEach((v, k) => { const o = (y * w + x) * 4 + k; data[o] = Math.round(data[o] * (1 - c) + v * c); }); }
  t.setImage(await webpRaw(data, w, h, 4, 88)).setMimeType('image/webp');
}
