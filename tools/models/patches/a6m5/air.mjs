// 收零件：哪些屬於固定的機身（再分成五塊）、哪些屬於會動的關節，最後一次寫進模型。
import { mesh, mirror, Part, split } from './kit.mjs';
import { ATLAS, other, PX, SCALE } from './plan.mjs';

const TWIN = { fusR: 'fusL', wingUR: 'wingUL', wingLR: 'wingLL', stabUR: 'stabUL', stabLR: 'stabLL', finR: 'finL' };
const JUMP = Object.fromEntries(Object.entries(TWIN).flatMap(([a, b]) => [[a, other(a, b)], [b, other(b, a)]]));
const cell = (t) => { const x = ((t[0][3] + t[1][3] + t[2][3]) / 3) * (PX[0] / SCALE); const y = ((t[0][4] + t[1][4] + t[2][4]) / 3) * (PX[1] / SCALE); for (const n of Object.keys(JUMP)) { const r = ATLAS[n]; if (x >= r.at[0] && x <= r.at[0] + r.size[0] && y >= r.at[1] && y <= r.at[1] + r.size[1]) return n; } return null; };
// 舵面前緣、端面會接到上下兩面：三個角落在不同格的，整片用第一個角的顏色，不然會拉出一條橫跨整張貼圖的花紋
const inside = (r, x, y, pad = 0.02) => x >= r.at[0] - pad && x <= r.at[0] + r.size[0] + pad && y >= r.at[1] - pad && y <= r.at[1] + r.size[1] + pad;
const solo = (tris) => tris.map((t) => { const q = t.map((p) => [(p[3] * PX[0]) / SCALE, (p[4] * PX[1]) / SCALE]); return !(t[0][3] || t[0][4]) || Object.values(ATLAS).some((r) => q.every(([x, y]) => inside(r, x, y))) ? t : t.map((p) => [...p.slice(0, 3), t[0][3], t[0][4], ...p.slice(5)]); });
// 鏡射到左邊；塗裝貼圖換到左邊那一格
export const across = (tris) => tris.flatMap((t) => { const n = cell(t); return mirror([t], n ? JUMP[n] : undefined); });
const side = (p, s) => (p === 'wing' ? `wing${s}` : p);

export class Air {
  constructor(P) { this.P = P; this.frame = []; this.caps = []; this.joints = new Map(); this.nodes = new Map(); }
  air(mat, tris, piece = null) { if (tris.length) this.frame.push({ mat, tris: solo(tris), piece }); return this; }
  pair(mat, tris, piece = null) { this.air(mat, tris, side(piece, 'R')); return this.air(mat, across(solo(tris)), side(piece, 'L')); }
  cap(mat, tris, piece) { this.caps.push({ mat, tris: solo(tris), piece }); return this; } // 只有斷開以後才看得到的
  caps2(mat, tris, piece) { this.cap(mat, tris, side(piece, 'R')); return this.cap(mat, across(solo(tris)), side(piece, 'L')); }
  // right：右邊那一個，左邊自動鏡射；mid：只有一個。parts 是 Map(材質 → 三角形)，寫在放下（值為 0）的位置
  joint(name, { right, mid, parts: raw, name: call = (s) => `${name}${s}` }) {
    const parts = new Map([...raw].map(([m, t]) => [m, solo(t)]));
    const put = (n, j, map) => { let q = this.joints.get(n); if (!q) this.joints.set(n, q = { ...j, part: new Part() }); for (const [m, t] of map) q.part.put(m, t); }; if (mid) { put(name, mid, parts); return this; }
    const a = right.axis; const cross = Math.abs(a[0]) > 0.7; const left = { ...right, at: [-right.at[0], right.at[1], right.at[2]], ...(cross ? { axis: [a[0], -a[1], -a[2]] } : { axis: [-a[0], a[1], a[2]], min: -right.max || 0, max: -right.min || 0 }) };
    put(call('R'), right, parts); put(call('L'), left, new Map([...parts].map(([m, t]) => [m, across(t)]))); return this;
  }
  node(name, extras) { let n = this.nodes.get(name); if (!n) this.nodes.set(name, n = { extras, part: new Part() }); return n.part; }
  pieces() {
    const c = this.P.cuts; const out = Object.fromEntries(['nose', 'tail', 'wingL', 'wingR', 'body'].map((k) => [k, new Part()])); const add = (k, mat, tris) => out[k].put(mat, tris);
    for (const { mat, tris, piece } of [...this.frame, ...this.caps]) { if (piece) { add(piece, mat, tris); continue; } let rest = tris; for (const [k, f] of [['tail', (p) => p[2] - c.tail], ['wingR', (p) => p[0] - c.wing], ['wingL', (p) => -c.wing - p[0]], ['nose', (p) => c.nose - p[2]]]) { const [a, o] = split(rest, f); add(k, mat, a); rest = o; } add('body', mat, rest); } return out;
  }
  write(doc, root) {
    const whole = new Part(); for (const { mat, tris } of this.frame) whole.put(mat, tris); const put = (name, part, extras = {}, at = [0, 0, 0]) => root.addChild(doc.createNode(name).setMesh(mesh(doc, name, part, at)).setTranslation(at).setExtras(extras));
    put('intact', whole); for (const [k, p] of Object.entries(this.pieces())) put(k, p, { piece: true });
    for (const [k, { part, at, axis, min, max, rate, slide }] of this.joints) put(k, part, { pivot: at, axis, min, max, rate, ...(slide && { slide: true }) }, at);
    for (const [k, { part, extras }] of this.nodes) put(k, part, extras);
  }
}
