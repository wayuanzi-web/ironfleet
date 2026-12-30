// 沉沒資料：sink.src.json（人填：分艙、重量、彈藥庫、開口、時鐘）＋模型的船形 → sink.json。升級外觀不影響它（只量骨架節點）。
import { extra, find, nodes, triangles, bbox, roots } from './doc.mjs';
import { deckLine, deckMap, sections, stationsAt } from './section.mjs';
import { validate } from './format.mjs';
import { cm, r } from './util.mjs';
import { bodyTris, movedFrom } from './wear.mjs';
// 船形只看骨架節點，細節零件長在別的節點上，所以 4 級升 5 級量出來一字不差
const SKIN = ['hull']; const TOP = ['hull', 'deck', 'super', 'elev']; const LIFT = /^elev\d+$/; // elev＝升降機：從飛行甲板切出來的，照停在 0 的位置算，甲板高度圖才不會破洞
export function skin(doc, names, flags = {}) {
  const L0 = roots(doc).find((n) => n.getName() === 'LOD0'); const out = []; const use = flags.noHull ? [L0] : names.map((n) => find(doc, n)).filter(Boolean); const lifts = !flags.noHull && names.includes('elev') ? [...nodes(doc, [L0])].filter((x) => LIFT.test(x.name)).map((x) => x.node) : []; if (!flags.noHull && !find(doc, 'hull')) throw new Error('船沒有獨立的 hull 節點；切不開就在 spec.json 的 flags 寫 noHull');
  for (const n of [...use, ...lifts]) { const t = flags.noHull ? bodyTris(n) : triangles(n, { deep: lifts.includes(n) }); for (let i = 0; i < t.length; i++) out.push(t[i]); } if (!flags.noHull) for (const n of names) for (const t of movedFrom(doc, n)) for (let i = 0; i < t.length; i++) out.push(t[i]); return out; // 會掉的零件算回原來的節點；沒有獨立船殼的本來就整艘一起量，只扣掉細節零件
}
// 甲板線與船身最高點：有獨立船殼的照船殼量，沒有的照原檔的甲板表
export const lineOf = (doc, flags = {}, ref = '這艘') => (flags.noHull ? deckLine(extra(roots(doc).find((n) => n.getName() === 'LOD0'), 'layout'), ref) : null);
export const topOf = (box, line) => (line ? Math.max(...Array.from({ length: 49 }, (_, i) => line(box.lo[2] + (box.size[2] * i) / 48))) : box.hi[1]);
export const MAGAZINE = { direct: true, igniteBy: ['bomb', 'missile', 'shell-ap'], directHits: 3, fuseSec: 40, fire: true, burnSec: 100, capsize: false, tiltDeg: 120 };
export const LIMITS = { floodFrac: 0.22, capsizeDeg: 35, holdSec: 3 }; // 「沉沒中」的判定：進水超過排水量幾成、橫傾幾度、連續幾秒（推估，1-7a 重跑後定）
export function makeSink(doc, src, { ref, flags, hash } = {}) {
  const bad = validate('sinkSrc', src, `${ref} sink.src.json`); if (bad.length) throw new Error(bad.join('\n'));
  const tris = skin(doc, SKIN, flags); const box = bbox(tris); const [z0, z1] = [cm(box.lo[2]), cm(box.hi[2])]; const L = z1 - z0; const eps = 0.02 * L;
  for (const c of src.compartments) if (c.z0 < z0 - eps || c.z1 > z1 + eps) throw new Error(`${ref} 的艙 ${c.id}（${c.z0}～${c.z1}）超出船身 ${z0}～${z1}`);
  for (const c of src.cuts) if (c <= z0 || c >= z1) throw new Error(`${ref} 的切面 ${c} 不在船身裡`); if (src.cuts.length < 3) throw new Error(`${ref} 可切斷的位置至少 3 個`);
  const line = src.sections ? null : lineOf(doc, flags, ref); const levels = src.levels || autoLevels(box.lo[1], topOf(box, line), src.sections); const must = [...src.cuts, ...src.compartments.flatMap((c) => [c.z0, c.z1])]; let stations = src.sections;
  if (!stations) stations = sections(tris, src.sectionsAt || stationsAt(z0, z1, must), levels, line).map((s) => ({ ...s, flat: 0, n: 2 }));
  const wide = Math.max(...stations.map((s) => s.wl)); const draft = src.draftM ?? cm(-Math.min(...stations.map((s) => s.keelY))); const byId = new Map(src.compartments.map((c) => [c.id, c]));
  const vol = (c) => c.volM3 ?? cm(boxVolume(stations, levels, c));
  const compartments = src.compartments.map((c) => { const v = vol(c); return { id: c.id, name: c.name ?? c.id, z0: c.z0, z1: c.z1, side: c.side, y0: c.y0, y1: c.y1, volM3: v, perm: c.perm, xM: c.xM ?? (c.side === 'C' ? 0 : (c.side === 'S' ? 1 : -1) * cm(wide * 0.5)), capT: c.capT ?? r(v * c.perm * 1.025, 1), to: [...c.to] }; });
  for (const m of src.magazines) if (!byId.has(m.id)) throw new Error(`${ref} 的彈藥庫 ${m.id} 要和一個艙同名`); for (const k of Object.keys(src.openings)) if (k !== '*' && !byId.has(k)) throw new Error(`${ref} 的開口寫了沒有的艙 ${k}`);
  for (const t of src.turrets || []) if (t.node && !find(doc, t.node)) throw new Error(`${ref} 的砲塔 ${t.node} 不在模型裡`);
  return { id: ref, schema: 1, from: { kind: src.kind || 'own', hash }, generated: '自動產生，不要手改；來源是 sink.src.json 與模型', estimated: src.estimated, lengthM: cm(L), z0, z1, beamWlM: cm(2 * wide), draftM: draft, massT: src.massT, gmM: src.gmM, rollSec: src.rollSec,
    levels, stations: stations.map((s) => ({ z: s.z, deck: s.deck, wl: s.wl, deckY: s.deckY, keelY: s.keelY, flat: s.flat ?? 0, n: s.n ?? 2, ...(s.half && { half: s.half }) })), compartments, cuts: src.cuts, segments: src.segments || autoSegments(z0, z1, src.cuts), weights: src.weights, spotWeights: src.spotWeights || [],
    turrets: (src.turrets || []).map((t) => { const n = t.node && find(doc, t.node); const at = t.at || n.getWorldTranslation().map(cm); return { id: t.id || t.node, at, tons: t.tons, r: t.r }; }), magazines: src.magazines.map((m) => ({ turret: null, kind: 'shell', ...m })), tanks: src.tanks || [], openings: src.openings,
    floodT: src.floodT ?? Math.round(src.massT * LIMITS.floodFrac), capsizeDeg: src.capsizeDeg ?? LIMITS.capsizeDeg, holdSec: src.holdSec ?? LIMITS.holdSec, clockScale: src.clockScale, counterFloodMaxM3: src.counterFloodMaxM3, innerBreach: src.innerBreach, burnPumpSec: src.burnPumpSec ?? 0, magazine: { ...MAGAZINE, ...src.magazine }, classify: src.classify || {}, physics: src.physics || {}, knobs: src.knobs || {}, cases: src.cases || {},
    deckMap: deckMap(skin(doc, TOP, flags), src.deckCellM || deckCell(L)) };
}
const deckCell = (L) => [0.5, 1, 1.5, 2, 3].find((c) => L / c <= 130) || 3;
// 水線上大約每 1 公尺一格（最多 10 格）：太疏的話，乾舷低的船少算浮力。自己填站位的（given）物理用不到這幾格，照舊
const autoLevels = (k, d, given) => { const n = Math.min(10, Math.max(3, Math.ceil(d))); const up = given ? [d * 0.35, d * 0.7, d] : Array.from({ length: n }, (_, i) => (d * (i + 1)) / n); return [k, k * 0.85, k * 0.6, k * 0.35, k * 0.15, 0, ...up].map(cm).filter((v, i, a) => i === 0 || v > a[i - 1]); };
const autoSegments = (z0, z1, cuts) => { const e = [z0, ...cuts, z1]; return e.slice(1).map((z, i) => ({ id: String.fromCharCode(65 + i), z0: e[i], z1: z })); };
// 艙的容積：站位半寬在前後、上下積分。左右艙各算一半
function boxVolume(st, levels, c) {
  const width = (z, y) => { const i = Math.max(1, st.findIndex((s) => s.z >= z)); const a = st[i - 1]; const b = st[i]; const t = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z || 1))); const at = (s) => { if (!s.half || y > s.deckY || y < s.keelY) return 0; let j = levels.findIndex((l) => l >= y); if (j < 0) return s.half.at(-1); if (j === 0) return s.half[0]; const u = (y - levels[j - 1]) / (levels[j] - levels[j - 1]); return s.half[j - 1] + (s.half[j] - s.half[j - 1]) * u; }; return at(a) + (at(b) - at(a)) * t; };
  const N = 12; let v = 0; const dz = (c.z1 - c.z0) / N; const dy = (c.y1 - c.y0) / N; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) v += width(c.z0 + (i + 0.5) * dz, c.y0 + (j + 0.5) * dy); return v * dz * dy * (c.side === 'C' ? 2 : 1);
}
// 落點表：每一格要在水密艙中央，離最近的隔壁夠遠；沒寫的船取那一段最大的艙的中央
export function aimCells(src, sink, ref) {
  const wet = sink.compartments.filter((c) => c.y0 < 0); const walls = [...new Set(wet.flatMap((c) => [c.z0, c.z1]))]; const bad = []; const L = sink.lengthM; const part = { bow: (z) => z < -0.2 * L, mid: (z) => Math.abs(z) <= 0.2 * L, stern: (z) => z > 0.2 * L };
  const cells = src.aimCells || Object.fromEntries(Object.entries(part).map(([k, f]) => { const c = wet.filter((x) => f((x.z0 + x.z1) / 2)).sort((a, b) => b.volM3 - a.volM3 || a.z0 - b.z0)[0]; if (!c) throw new Error(`${ref} 的 ${k} 沒有水線下的艙，aimCells 要自己填`); return [k, [cm((c.z0 + c.z1) / 2)]]; }));
  let spread = src.aimScatterM ?? 6; const all = Object.entries(cells).flatMap(([k, l]) => l.map((z) => [k, z])); const short = Math.min(...all.map(([, z]) => Math.min(...wet.filter((c) => c.z0 <= z && c.z1 >= z).map((c) => c.z1 - c.z0)))); if (!src.aimCells && src.aimScatterM === undefined && short < 16) spread = cm(Math.min(6, short / 4));
  for (const [k, z] of all) { const inside = wet.filter((c) => c.z0 < z && c.z1 > z); if (!inside.length) { bad.push(`${ref} 的落點 ${k} ${z} 不在任何水密艙裡`); continue; } const d = Math.min(...walls.map((w) => Math.abs(w - z))); const len = Math.min(...inside.map((c) => c.z1 - c.z0)); if (d < 8 && !(len < 16 && spread <= len / 4 + 1e-9 && d > spread)) bad.push(`${ref} 的落點 ${k} ${z} 離隔壁只有 ${r(d, 1)} 公尺（要 8 公尺；艙不到 16 公尺長的小船，把 aimScatterM 縮到艙長的四分之一）`); }
  return { cells, spread, bad };
}
// ---------- 和經典版沉沒物理的艦型檔互轉：證明格式沒有漏欄位，1-7 搬物理時也用得到 ----------
const SIDE = { '-1': 'P', 0: 'C', 1: 'S' }; const BACK = { P: -1, C: 0, S: 1 }; const parse = (v) => (typeof v === 'string' && /^[[{]/.test(v) ? JSON.parse(v) : v);
const PHYS = ['id', 'zhit', 'tp0', 'snap', 'small', 'wv', 'sr', 'hinge', 'cfp', 'upl', 'sinkY', 'bombY', 'vent', 'bridge', 'funnel', 'nsub', 'grid', 'kseg'];
export function fromClassic(D0, more = {}) {
  const D = Object.fromEntries(Object.entries(D0).map(([k, v]) => [k, parse(v)])); const known = new Set([...PHYS, 'mass', 'gm', 'half', 'roll', 'lv', 'st', 'zn', 'cuts', 'segs', 'tur', 'mags', 'wt', 'bb', 'open', 'knob', 'cases']); const left = Object.keys(D).filter((k) => !known.has(k)); if (left.length) throw new Error(`經典版艦型檔有不認得的欄位：${left}`);
  return { schema: 1, kind: 'own', estimated: ['compartments', 'weights'], massT: D.mass, gmM: D.gm, rollSec: D.roll, ...(D.lv && { levels: D.lv }), sections: D.st.map((s) => ({ z: s[0], deck: s[1], wl: s[2], deckY: s[3], keelY: s[4], flat: s[5], n: s[6], ...(D.lv && { half: s.slice(7) }) })),
    compartments: D.zn.map((q) => ({ id: q[0], z0: q[1], z1: q[2], side: SIDE[q[3]], y0: q[4], y1: q[5], volM3: q[6], perm: q[7], xM: q[8], capT: q[9], to: q[10].split(' ').filter(Boolean) })), cuts: D.cuts, segments: D.segs.map(([id, z0, z1]) => ({ id, z0, z1 })), turrets: D.tur.map((t) => ({ id: t[0], at: [t[1], t[2], t[3]], tons: t[4], r: t[5] })),
    weights: D.wt.map(([z0, z1, tons]) => ({ z0, z1, tons })), spotWeights: D.bb.map(([z, tons]) => ({ z, tons })), magazines: D.mags.map((m) => ({ id: m[0], z0: m[1], z1: m[2], turret: m[3] || null, tons: m[4], ...(m[5] && { kind: m[5] }) })), openings: D.open || {}, physics: Object.fromEntries(PHYS.filter((k) => D[k] !== undefined).map((k) => [k, D[k]])), knobs: D.knob || {}, cases: D.cases || {}, ...more };
}
export function toClassic(s) {
  const st = s.stations || s.sections; return { ...s.physics, mass: s.massT, gm: s.gmM, half: st.at(-1).z, roll: s.rollSec, ...(s.levels && { lv: s.levels }), st: st.map((q) => [q.z, q.deck, q.wl, q.deckY, q.keelY, q.flat, q.n, ...(q.half || [])]), zn: s.compartments.map((c) => [c.id, c.z0, c.z1, BACK[c.side], c.y0, c.y1, c.volM3, c.perm, c.xM, c.capT, c.to.join(' ')]), cuts: s.cuts, segs: s.segments.map((q) => [q.id, q.z0, q.z1]),
    tur: s.turrets.map((t) => [t.id, ...t.at, t.tons, t.r]), mags: s.magazines.map((m) => [m.id, m.z0, m.z1, m.turret || '', m.tons, ...(m.kind && m.kind !== 'shell' ? [m.kind] : [])]), wt: s.weights.map((w) => [w.z0, w.z1, w.tons]), bb: (s.spotWeights || []).map((w) => [w.z, w.tons]), open: s.openings, knob: s.knobs, cases: s.cases };
}
