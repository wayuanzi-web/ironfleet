// 收零件：哪些屬於固定的機身（再分成五塊或七塊）、哪些屬於會動的關節，最後一次寫進模型。
import { mesh, mirror, Part, split } from './kit.mjs';

const TWIN = { fusR: 'fusL', wingUR: 'wingUL', wingLR: 'wingLL', stabUR: 'stabUL', stabLR: 'stabLL', finR: 'finL' };
const inside = (r, x, y, pad = 0.02) => x >= r.at[0] - pad && x <= r.at[0] + r.size[0] + pad && y >= r.at[1] - pad && y <= r.at[1] + r.size[1] + pad;
const side = (p, s) => (/^(wing|wingo)$/.test(p) ? `wing${s}${p === 'wingo' ? 'o' : ''}` : p);

export class Air {
  constructor(P) {
    this.P = P; this.frame = []; this.caps = []; this.joints = new Map(); this.nodes = new Map(); const { cells, px, scale } = P.atlas; const [kx, ky] = [px[0] / scale, px[1] / scale];
    const jump = Object.fromEntries(Object.entries(TWIN).flatMap(([a, b]) => [[a, P.other(a, b)], [b, P.other(b, a)]])); const all = Object.values(cells);
    const cell = (t) => { const x = ((t[0][3] + t[1][3] + t[2][3]) / 3) * kx; const y = ((t[0][4] + t[1][4] + t[2][4]) / 3) * ky; for (const n of Object.keys(jump)) if (inside(cells[n], x, y, 0)) return n; return null; };
    // 舵面前緣、端面會接到上下兩面：三個角落在不同格的，整片用第一個角的顏色，不然會拉出一條橫跨整張貼圖的花紋
    this.solo = (tris) => tris.map((t) => { const q = t.map((p) => [(p[3] * px[0]) / scale, (p[4] * px[1]) / scale]); return !(t[0][3] || t[0][4]) || all.some((r) => q.every(([x, y]) => inside(r, x, y))) ? t : t.map((p) => [...p.slice(0, 3), t[0][3], t[0][4], ...p.slice(5)]); });
    // 鏡射到左邊；塗裝貼圖換到左邊那一格
    this.across = (tris) => tris.flatMap((t) => { const n = cell(t); return mirror([t], n ? jump[n] : undefined); });
  }
  air(mat, tris, piece = null) { if (tris.length) this.frame.push({ mat, tris: this.solo(tris), piece }); return this; }
  pair(mat, tris, piece = null) { this.air(mat, tris, side(piece, 'R')); return this.air(mat, this.across(this.solo(tris)), side(piece, 'L')); }
  cap(mat, tris, piece) { this.caps.push({ mat, tris: this.solo(tris), piece }); return this; } // 只有斷開以後才看得到的
  caps2(mat, tris, piece) { this.cap(mat, tris, side(piece, 'R')); return this.cap(mat, this.across(this.solo(tris)), side(piece, 'L')); }
  // right：右邊那一個，左邊自動鏡射；mid：只有一個。parts 是 Map(材質 → 三角形)，寫在放下（值為 0）的位置
  joint(name, { right, mid, parts: raw, name: call = (s) => `${name}${s}` }) {
    const parts = new Map([...raw].map(([m, t]) => [m, this.solo(t)]));
    const put = (n, j, map) => { let q = this.joints.get(n); if (!q) this.joints.set(n, q = { ...j, part: new Part() }); for (const [m, t] of map) q.part.put(m, t); }; if (mid) { put(name, mid, parts); return this; }
    const a = right.axis; const cross = Math.abs(a[0]) > 0.7; const left = { ...right, at: [-right.at[0], right.at[1], right.at[2]], ...(cross ? { axis: [a[0], -a[1], -a[2]] } : { axis: [-a[0], a[1], a[2]], min: -right.max || 0, max: -right.min || 0 }) };
    put(call('R'), right, parts); put(call('L'), left, new Map([...parts].map(([m, t]) => [m, this.across(t)]))); return this;
  }
  // up＝掛在哪個關節底下，跟著它動
  node(name, extras, up = null) { let n = this.nodes.get(name); if (!n) this.nodes.set(name, n = { extras, up, part: new Part() }); return n.part; }
  // 切塊：五塊；參數寫了 cuts.outer（外翼從哪裡斷）就是七塊
  pieces() {
    const c = this.P.cuts; const X = [['tail', (p) => p[2] - c.tail], ...(c.outer ? [['wingRo', (p) => p[0] - c.outer], ['wingLo', (p) => -c.outer - p[0]]] : []), ['wingR', (p) => p[0] - c.wing], ['wingL', (p) => -c.wing - p[0]], ['nose', (p) => c.nose - p[2]]];
    const out = Object.fromEntries(['nose', 'tail', 'wingL', 'wingR', ...(c.outer ? ['wingLo', 'wingRo'] : []), 'body'].map((k) => [k, new Part()])); const add = (k, mat, tris) => out[k].put(mat, tris);
    for (const { mat, tris, piece } of this.frame) { if (piece && !(c.outer && /^wing[LR]$/.test(piece))) { add(piece, mat, tris); continue; } let rest = tris; for (const [k, f] of X) { const [a, o] = split(rest, f); add(k, mat, a); rest = o; } add('body', mat, rest); }
    for (const { mat, tris, piece } of this.caps) add(piece, mat, tris); return out;
  }
  // 折翼：折線以外的翼面搬進 fold，整個在外面的副翼、襟翼也掛到它底下。回傳每一塊遠距層要補回去的部分
  hinge() {
    const f = this.P.wing.fold; const back = {}; if (!f) return back; const keep = [];
    for (const q of this.frame) { if (q.piece && !/^wing/.test(q.piece)) { keep.push(q); continue; } let rest = q.tris; for (const [s, k] of [['R', 1], ['L', -1]]) { const [out, o] = split(rest, (p) => k * p[0] - f.x); rest = o; if (out.length) this.joints.get(`fold${s}`).part.put(q.mat, out); } if (rest.length) keep.push({ ...q, tris: rest }); } this.frame = keep;
    for (const [n, j] of this.joints) if (!n.startsWith('fold') && j.part.tris.every((t) => t.every((p) => Math.abs(p[0]) > f.x - 1e-6)) && /^(ail|flap|brake)/.test(n)) j.parent = `fold${n.at(-1)}`;
    for (const s of ['L', 'R']) back[`wing${s}`] = this.joints.get(`fold${s}`).part; return back;
  }
  write(doc, root) {
    const back = this.hinge(); const whole = new Part(); for (const { mat, tris } of this.frame) whole.put(mat, tris); const made = new Map(); const put = (name, part, extras = {}, at = [0, 0, 0], up = null) => { const o = up ? this.joints.get(up).at : [0, 0, 0]; const n = doc.createNode(name).setMesh(mesh(doc, name, part, at)).setTranslation(at.map((x, i) => x - o[i])).setExtras(extras); made.set(name, n); (up ? made.get(up) : root).addChild(n); };
    put('intact', whole); for (const [k, p] of Object.entries(this.pieces())) put(k, p, { piece: true });
    for (const [k, { part, at, axis, min, max, rate, slide, parent }] of [...this.joints].sort(([, a], [, b]) => Boolean(a.parent) - Boolean(b.parent))) put(k, part, { pivot: parent ? at.map((x, i) => x - this.joints.get(parent).at[i]) : at, axis, min, max, rate, ...(slide && { slide: true }) }, at, parent);
    for (const [k, { part, extras, up }] of this.nodes) put(k, part, extras, up ? this.joints.get(up).at : [0, 0, 0], up); return back;
  }
}
