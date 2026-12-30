// 模型檢查工具：看出貨的成品（壓縮以後那一份），不看來源。每一項回傳 { check, node, m 多少公尺, n 幾個, text }。
// 會擋的寫進 bad，只列出的寫進 list。做模型的人在模型資料夾的 checks.json 寫理由，那一項就放行，但不能比寫的更糟。
import fs from 'node:fs';
import path from 'node:path';
import { bbox, nodes, roots, triangles } from '../doc.mjs';
import { check as shape } from '../format.mjs';
import { read, stats } from '../process.mjs';
import { joints } from '../meta.mjs';
import { joined } from '../segment.mjs';
import { mountsOf } from '../mounts.mjs';
import { kindOf } from '../names.mjs';
import { meshHash } from '../rules.mjs';
import { isClassic } from '../source.mjs';
import { canon, r, readJson, sha, walk } from '../util.mjs';
import { describe, flatten, graph, islands, moves, pick, spun, sweep } from './scene.mjs';
import { contourGap, Mask, measure, overlap } from './outline.mjs';
import { Tree } from './touch.mjs';
import * as L from './levels.mjs';
const HERE = new URL('.', import.meta.url).pathname; export const inspectHash = () => sha(walk(HERE).map((f) => fs.readFileSync(f, 'utf8')).join('\n'), 12);
export const NAMES = { joints: '接點', float: '懸空', pieces: '斷開後懸空', left: '沒有跟著動', drops: '零件掉了以後懸空', points: '起火冒煙點', loose: '轉到底會脫開', clash: '轉的時候穿過別的東西', far: '遠距層', shards: '遠距層碎塊', outline: '線圖疊合', data: '照目標等級的資料', of: '遠距層的零件', blur: '轉盤', crowd: '大量擺放', guns: '共用的砲', spec: '規格', close: '近景每一段' };
const at = (a) => a.map((x) => r(x, 1)).join('、'); const len = (x) => (x >= 1 ? `${r(x, 1)} 公尺` : `${Math.round(x * 100)} 公分`);
// 容許的縫：近的只列出，遠的擋。船大，看的距離也遠
export const GAP = (cls) => (L.SHIPS.includes(cls) ? { near: 0.05, bad: 0.1 } : { near: 0.02, bad: 0.05 });
const ALLOW = { check: `!${Object.keys(NAMES).filter((k) => k !== 'of').join('|')}`, node: 'str', max: 'nn', count: 'int', why: '!text', fix: 'str' };
const F = { schema: '!int', class: Object.keys(L.CLASSES).join('|'), allow: [ALLOW], na: { '*': 'text' }, loose: 'text' };
const OUT = { schema: '!int', view: '!side|side', src: { must: { title: '!text', url: '!text', license: '!text' } }, open: 'nn', cell: 'pos', shape: ['arr'], marks: [{ id: '!text', end: 'bow|stern', top: 'n2', edge: 'fore|aft', y: 'any', z: 'n2', want: '!num', why: 'str' }] };
const glob = (g, s) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(s);

// 成品裡那一層讀回來
const open = (out, l) => read(fs.readFileSync(path.join(out, 'assets', l.file)));
export async function inspect(repo, e, res, { out }) {
  const cfg = repo.json(e, 'checks.json', null); const line = repo.json(e, 'outline.json', null); const id = sha(canon([res.stamp, res.index, inspectHash(), cfg, line, e.spec]), 20); const file = path.join(out, 'models/inspect', `${e.ref}.json`); const had = readJson(file, null); if (had?.id === id) return had;
  const X = await run(repo, e, res, { out, cfg: cfg || {}, line }); const got = { id, ref: e.ref, ...X }; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(got)); return got;
}
async function run(repo, e, res, { out, cfg, line }) {
  const bad = [...(repo.json(e, 'checks.json') ? shape(cfg, F, `${e.ref} checks.json`) : []), ...(line ? shape(line, OUT, `${e.ref} outline.json`) : [])]; if (bad.length) return { bad, list: [], needs: [], reached: null };
  const { meta, index } = res; const cls = cfg.class || L.guess(res.type, meta, res.units[0]?.hull); const target = meta.targetLevel; const level = meta.level; const near = await open(out, index.layers.near); const far = index.layers.far ? await open(out, index.layers.far) : null; const close = await Promise.all(index.layers.close.map((l) => open(out, l))); const whole = close.length ? [joined(close)] : []; const G = { ...GAP(cls), loose: Boolean(cfg.loose) }; const hits = []; const hit = (o) => hits.push(o);
  if (level >= 3 && cls !== 'ordnance' && !cfg.loose) for (const [doc, root, name] of [[near, 'LOD0', ''], ...whole.map((d) => [d, 'CLOSE', '近景的 '])]) floating(doc, root, name, G, hit, level);
  const pieces = level >= 3 ? broken(near, G, hit) : []; if (level >= 4) moving(near, G, cls, hit); if (res.units[0]?.hull?.drops) dropping(near, res.units[0].hull.drops, G, hit); if (L.SHIPS.includes(cls)) burning(near, res.units[0]?.hull?.points, hit, true); if (far) faraway(near, far, cls, level, G, hit); for (const c of whole) sameJoints(near, c, meta.flags, hit); if (level >= 3) await twoLevels(repo, e, near, meta.flags, hit); const outline = line ? drawing(near, line, cls, level, hit) : 'none'; if (far) linked(near, far, cls, hit); spinning(near, far, cls, hit); if (far) crowd(far, cls, hit); guns(repo, e, near, hit); sizes(meta, index, cls, level, close, hit);
  const names = new Set([...nodes(near)].map((n) => n.name)); const unit = repo.unitsOf(e)[0]; const sinkSrc = unit && (await import('../build.mjs')).sinkSrc(repo, unit, e); const list = L.needs({ cls, spec: e.spec, meta, hull: res.units[0]?.hull, sink: res.units[0]?.sink, sinkSrc, layers: index.layers, pieces, outline, names, refs: repo.json(e, 'refs.json', {}), details: [3, 4, 5].flatMap((l) => repo.json(e, `detail/${l}.json`, [])), na: cfg.na });
  for (const k of Object.keys(cfg.na || {})) if (!list.some((n) => n.need === k)) bad.push(`${e.ref} checks.json 的 na 寫了「${k}」，清單上沒有這一項`); if (target > level) for (const n of list.filter((q) => q.data && !q.ok && q.level <= target)) hit({ check: 'data', node: n.need, bad: true, text: `目標 ${target} 級，上線前就要有：${n.need}${n.have ? `（現在 ${n.have}）` : ''}` });
  const { stop, said, spare } = judge(hits, cfg.allow || []); const R = L.reached(list); return { cls, guessed: !cfg.class, bad: [...bad, ...stop.map((h) => `${NAMES[h.check]}：${h.text}`)], list: [...said, ...(cfg.loose ? [`整份不查懸空與遠距層碎塊：${cfg.loose}`] : []), ...spare], needs: list, reached: R, level, target, hits: hits.map(({ check, node, m, n, bad: b }) => ({ check, node, m, n, bad: Boolean(b) })) };
}
// 理由對得上、又沒有比寫的更糟，才放行
export function judge(hits, allow) {
  const stop = []; const said = []; const used = new Map(); for (const h of hits) { const a = h.bad && allow.find((q) => q.check === h.check && glob(q.node || '*', h.node || '')); if (!a) { if (h.bad) stop.push(h); else said.push(`${NAMES[h.check]}：${h.text}`); continue; } const over = (a.max !== undefined && h.m > a.max + 1e-6) || (a.count !== undefined && (h.n || 1) > a.count); used.set(a, (used.get(a) || 0) + 1); if (over) stop.push({ ...h, text: `${h.text}。比 checks.json 寫的更糟（最多 ${[a.max !== undefined && len(a.max), a.count !== undefined && `${a.count} 個`].filter(Boolean).join('、')}）` }); }
  for (const [a, n] of used) said.push(`${NAMES[a.check]}：${a.node || '全部'} ${n} 項放行，理由：${a.why}${a.fix ? `（${a.fix} 處理）` : ''}`); const spare = allow.filter((a) => !used.has(a)).map((a) => `checks.json 的「${NAMES[a.check]} ${a.node || ''}」已經用不到，可以拿掉`); return { stop, said, spare };
}
// 同一種零件的好幾座（aa1、aa2…）併成一行 aa*
const fam = (names) => [...new Set(names.map((n) => n.replace(/\d+/g, '*')))].sort().join('、');
const group = (list) => { const by = new Map(); for (const x of list) { const k = fam(x.names); (by.get(k) || by.set(k, []).get(k)).push(x); } return [...by].map(([k, l]) => [k, l.sort((a, b) => b.gap - a.gap)]); };
function isles(S, G, only = null) { const g = graph(S, G.near); const I = islands(g); return I.list.map((l) => describe(g, l, I.onMain, 20)).filter((x) => !only || only(x)); }
function floating(doc, root, name, G, hit) { const S = flatten(doc, root); if (!S) return; for (const [k, l] of group(isles(pick(S, (g) => !g.piece), G))) for (const [list, bad] of [[l.filter((x) => x.gap > G.bad), true], [l.filter((x) => x.gap <= G.bad), false]]) if (list.length) hit({ check: 'float', node: k, m: list[0].gap, n: list.length, bad, text: `${name}${k} 有 ${list.length} 塊沒有接到東西，最遠差 ${len(list[0].gap)}（在 ${at(list[0].at)}，大小 ${list[0].size.map((x) => r(x, 2)).join('×')}）` }); }
// 飛機斷開以後：每一塊自己要連在一起；會動的零件要碰得到其中一塊，不然斷開就懸在半空
function broken(doc, G, hit) {
  const S = flatten(doc); const P = S.groups.filter((g) => g.piece); if (!P.length) return []; for (const g of P) for (const [k, l] of group(isles(pick(S, (x) => x === g), G))) { const big = l.filter((x) => x.gap > G.bad); if (big.length) hit({ check: 'pieces', node: k, m: big[0].gap, n: big.length, bad: true, text: `${k} 斷開以後有 ${big.length} 塊懸在半空，最遠差 ${len(big[0].gap)}（在 ${at(big[0].at)}）` }); }
  const whole = S.groups.filter((g) => !g.piece && (g.chain.length || !['intact', 'airframe'].includes(g.name))); const list = isles(pick(S, (g) => g.piece || whole.includes(g)), G, (x) => x.names.some((n) => whole.some((g) => g.name === n)) && x.gap > G.bad); for (const x of list) hit({ check: 'pieces', node: x.names.join('、'), m: x.gap, n: 1, bad: true, text: `${x.names.join('、')} 和斷開的每一塊都沒接到，差 ${len(x.gap)}` }); return P.map((g) => g.name);
}
// 起火、冒煙、漏油漏汽的點要貼著船，不然火燒在半空、煙從空氣裡冒出來。爆點（blast_）在彈藥庫裡面，不算。交件時會擋；`bad` 不寫就只列出
export const FIRE_GAP = 1.5; const AFAR = 50;
export function burning(doc, points, hit, bad = false) {
  const list = Object.entries(points || {}).filter(([n]) => /^(fire|smoke|leak)_/.test(n)); if (!list.length) return; const S = pick(flatten(doc), (g) => !g.piece); const tree = new Tree(S.p);
  for (const [name, { at: q }] of list) { const m = [FIRE_GAP * 2, AFAR].reduce((x, far, i) => (i && x < FIRE_GAP * 2 ? x : tree.gap([...q, ...q, ...q], 0, far)), 0); if (m > FIRE_GAP) hit({ check: 'points', node: name, m, n: 1, bad, text: `${name} 離最近的面 ${m >= AFAR ? `超過 ${AFAR} 公尺` : m < FIRE_GAP + 0.05 ? `${m.toFixed(2)} 公尺` : len(m)}（在 ${at(q)}），最多 ${len(FIRE_GAP)}` }); }
}
// 每個轉軸從最小轉到最大。留在原地、脫開的擋；穿過去的只列出（砲管本來就會壓到甲板、起落架本來就收進機翼），看圖決定
function moving(doc, G, cls, hit) {
  const S = pick(flatten(doc), (g) => !g.piece); const g = graph(S, G.near, { quick: false }); const base = islands(g); const big = L.SHIPS.includes(cls) ? 0.5 : 0.3; const sides = [];
  for (const { node, name } of nodes(doc, [S.root])) { if (!moves(node)) continue; const w = sweep(g, node, base); if (!w) { hit({ check: 'left', node: name, n: 1, bad: false, text: `${name} 底下沒有網格，轉了看不到` }); continue; }
    for (const x of w.left) hit({ check: 'left', node: x.names.join('、'), m: Math.max(...x.size), n: 1, bad: true, text: `${name} 轉的時候，${x.names.join('、')} 有一塊只接在它上面，卻留在原地（在 ${at(x.at)}，大小 ${x.size.map((v) => r(v, 2)).join('×')}）` });
    if (w.loose.length) { const x = w.loose[0]; hit({ check: 'loose', node: name, n: new Set(w.loose.map((q) => q.names.join())).size, bad: true, text: `${name} 轉到 ${r(x.v, 2)} 時，${x.names.join('、')} 和其他地方脫開` }); } for (const c of w.clash.filter((q) => q.m >= big)) sides.push({ name, ...c }); }
  const by = new Map(); for (const c of sides.sort((a, b) => b.m - a.m)) (by.get(fam([c.name])) || by.set(fam([c.name]), []).get(fam([c.name]))).push(c); for (const [n, l] of by) hit({ check: 'clash', node: n, m: l[0].m, n: l.length, bad: false, text: `${l[0].name}${new Set(l.map((c) => c.name)).size === 1 ? '' : ` 等 ${new Set(l.map((c) => c.name)).size} 個 ${n}`} 會穿過 ${[...new Set(l.map((c) => c.to))].slice(0, 4).join('、')}，最長 ${len(l[0].m)}（轉到 ${r(l[0].v, 2)}）` });
}
// 每一件單獨拿掉，剩下的要還接得住。跟著它一起掉的（同一區、不比它晚）不算
export function dropping(doc, drops, G, hit) {
  const S = pick(flatten(doc), (g) => !g.piece); const g = graph(S, G.near, { quick: false }); const base = islands(g); const all = Object.entries(drops).map(([id, x]) => { const mine = new Set([...(x.nodes || []), ...(x.mounts || [])]); return { id, x, has: (l) => { const q = S.groups[g.of[l]]; return mine.has(q.name) || q.chain.some((c) => mine.has(c)); } }; });
  for (const d of all) { const I = islands(g, g.links, (l) => !d.has(l)); const left = I.list.map((l) => l.filter((q) => base.onMain(q) && !all.some((o) => o !== d && o.x.zone === d.x.zone && o.x.when <= d.x.when && o.has(q)))).filter((l) => l.length).map((l) => describe(g, l, I.onMain, 20)).filter((x) => x.gap > G.bad).sort((a, b) => b.gap - a.gap); if (left.length) hit({ check: 'drops', node: d.id, m: left[0].gap, n: left.length, bad: true, text: `${d.id} 掉了以後，${fam(left.flatMap((x) => x.names))} 有 ${left.length} 塊沒有東西接著，最遠差 ${len(left[0].gap)}（在 ${at(left[0].at)}）：一起圈進 ${d.id}，或寫成同一區、不比它晚掉的另一件` }); }
}
const side = (S) => { const b = bbox(S.p); return [[b.lo[2], b.lo[1]], [b.hi[2], b.hi[1]]]; }; const FAR = { LOD1: 0.97, LOD2: 0.92, LOD3: 0.92 };
function faraway(near, far, cls, level, G, hit) {
  const A = pick(flatten(near), (g) => !g.piece); const [lo, hi] = side(A); const L0 = hi[0] - lo[0]; const cell = Math.max(L0, hi[1] - lo[1]) / 1400; const pad = 20 * cell; const box = [[lo[0] - pad, lo[1] - pad], [hi[0] + pad, hi[1] + pad]]; const a = new Mask(...box, cell).soup(A.p); if (level < 3) return; const thin = Math.max(1, Math.round((L0 * 0.0015) / cell)); const top = a.open(thin);
  for (const n of roots(far).map((x) => x.getName()).filter((x) => FAR[x])) { const B = flatten(far, n); const b = new Mask(...box, cell).soup(B.p); const s = overlap(top, b.open(thin)); hit({ check: 'far', node: n, m: 1 - s, n: 1, bad: s < FAR[n], text: `${n} 的側影和 LOD0 重疊 ${r(s * 100, 1)}%${s < FAR[n] ? `，要 ${FAR[n] * 100}%` : ''}` });
    if (G.loose) continue; // 一整盤分開的東西（checks.json 寫了 loose）：每一件本來就飄著，側影照查，碎塊不查
    const loose = isles(B, { near: Math.max(G.bad, L0 * 0.002) }).filter((x) => x.gap > Math.max(G.bad, L0 * 0.004)); if (loose.length) { loose.sort((p, q) => q.gap - p.gap); hit({ check: 'shards', node: n, m: loose[0].gap, n: loose.length, bad: true, text: `${n} 有 ${loose.length} 塊飄在空中，最遠 ${len(loose[0].gap)}（在 ${at(loose[0].at)}）` }); } }
}
const core = (j) => Object.fromEntries(Object.entries(j).map(([n, x]) => [n, canon([x.kind, x.at, x.parent, x.axis, x.min, x.max, x.slide])]));
export function jointDiff(a, b) { const [x, y] = [core(a), core(b)]; const out = []; for (const n of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[n] !== y[n]) out.push([n, !y[n] ? '少了' : !x[n] ? '多了' : '不同']); return out; }
const told = (hit, what, d) => { if (d.length) hit({ check: 'joints', node: what, n: d.length, bad: true, text: `${what} 和平常版有 ${d.length} 個接點對不上：${d.slice(0, 6).map(([n, w]) => `${n} ${w}`).join('、')}` }); };
function sameJoints(near, close, flags, hit) { if (roots(close).some((n) => n.getName() === 'CLOSE')) told(hit, '近景', jointDiff(joints(near, 'LOD0', flags), joints(close, 'CLOSE', flags))); }
// 自己做的（匯入的與它的差分不算）：用 2 級再做一次，接點要一模一樣，戰役才能先用低等級的
async function twoLevels(repo, e, near, flags, hit) { if (isClassic(repo, e) || e.spec.level <= 2) return; const { buildOwn } = await import('../build-own.mjs'); const b = await buildOwn(repo, e, { level: 2 }); told(hit, '2 級', jointDiff(joints(near, 'LOD0', flags), joints(b.doc, 'LOD0', flags))); }
function drawing(near, line, cls, level, hit) {
  const S = pick(flatten(near), (g) => !g.piece); const all = (line.shape || []).flat(); const [lo, hi] = side(S); const L0 = hi[0] - lo[0]; for (const [z, y] of all) { lo[0] = Math.min(lo[0], z); lo[1] = Math.min(lo[1], y); hi[0] = Math.max(hi[0], z); hi[1] = Math.max(hi[1], y); } const cell = line.cell || L0 / 2000; const pad = 20 * cell; const box = [[lo[0] - pad, lo[1] - pad], [hi[0] + pad, hi[1] + pad]]; const n = Math.round((line.open ?? L0 * 0.0015) / cell); const m = new Mask(...box, cell).soup(S.p).open(n); let ok = true; const must = level >= 4;
  if (line.marks?.length) { const d = line.marks.map((k) => { const v = measure(m, k); return { id: k.id, v, d: v === null ? L0 : Math.abs(v - k.want) }; }); const mean = d.reduce((t, x) => t + x.d, 0) / d.length; const max = L0 * 0.002; const worst = [...d].sort((a, b) => b.d - a.d)[0]; if (mean > max) ok = false; hit({ check: 'outline', node: 'marks', m: mean, n: d.length, bad: must && mean > max, text: `${d.length} 個地標平均差 ${len(mean)}${mean > max ? `，最多 ${len(max)}` : ''}；差最多的是 ${worst.id}（${worst.v === null ? '量不到' : len(worst.d)}）` }); }
  if (all.length) { const w = new Mask(...box, cell); for (const ring of line.shape) w.fill(ring); const q = w.open(n); if (L.SHIPS.includes(cls)) { const v = overlap(m, q, { above: 0 }); if (v < 0.85) ok = false; hit({ check: 'outline', node: 'shape', m: 1 - v, n: 1, bad: must && v < 0.85, text: `水線以上的側影重疊 ${r(v * 100, 1)}%${v < 0.85 ? '，要 85%' : ''}` }); } else { const v = contourGap(m, q); const max = L0 * 0.003; if (v > max) ok = false; hit({ check: 'outline', node: 'shape', m: v, n: 1, bad: must && v > max, text: `側影輪廓平均差 ${len(v)}${v > max ? `，最多 ${len(max)}` : ''}` }); } } return ok && all.length ? 'ok' : ok ? 'part' : 'bad';
}
// 遠距層裡能單獨動、單獨拿掉的零件：附加資料寫 of，指到平常版（LOD0）的同一件。引擎照那個名字轉它、收掉它，所以要真的有那一件、一層只有一份、轉軸一樣
// 切好的塊（piece）也可以寫 of，指的是平常版的那一塊，不是零件
const ofOf = (n) => { for (let q = n; q && typeof q.getExtras === 'function'; q = q.getParentNode()) if (q.getExtras().of !== undefined && !q.getExtras().piece) return q; return null; };
const AXIS = ['axis', 'min', 'max', 'base', 'slide'];
// 一件自己的三角形（全機座標），不含掛在它底下的別件，也不含轉盤
const own = (top, other) => { const out = []; const go = (n) => { if (spun(n)) return; for (const v of triangles(n, { deep: false })) out.push(v); for (const k of n.listChildren()) if (!other(k)) go(k); }; go(top); return out; };
// 會掉的零件自己分成幾塊的（drop_x 底下的 drop_x_a、drop_x_m），是同一件
const inner = (id, n) => n.getName().startsWith(`${id}_`);
// 零件外面只能是那一層，或別的零件。中間夾著塊、機身或別的節點，引擎不會走進去找，回傳那個節點的名字
const holder = (n, root) => { for (let q = n.getParentNode(); q && q !== root; q = q.getParentNode()) { const x = q.getExtras(); if (x.of !== undefined && !x.piece) return null; return q.getName(); } return null; };
// 三個軸各轉到哪、放大幾倍（減掉位置）
const aim = (n) => n.getWorldMatrix().filter((_, i) => i < 11 && i % 4 < 3);
// 這一件離機身 20 公分以外的面（取中心點，最多抽 400 個）；整件都貼著機身就是空的。twice＝在別的網格裡同一個地方也有面，就是又畫了一份
const apart = (T, body) => { const all = T.length / 9; const step = Math.max(1, Math.floor(all / 400)); const out = []; for (let i = 0; i < all; i += step) { const c = [0, 1, 2].map((k) => (T[i * 9 + k] + T[i * 9 + 3 + k] + T[i * 9 + 6 + k]) / 3); if (body.gap([...c, ...c, ...c], 0, 0.2) >= 0.2) out.push([...c, ...c, ...c]); } return out.length < 8 ? [] : out; };
const twice = (dots, tree) => dots.length > 0 && dots.filter((c) => tree.gap(c, 0, 0.1) < 0.1).length > dots.length * 0.3;
function linked(near, far, cls, hit) {
  const L0 = roots(near).find((n) => n.getName() === 'LOD0'); const mine = new Map([...nodes(near, [L0])].map((x) => [x.name, x.node])); const up = (n, name) => { for (let q = n.getParentNode(); q; q = q.getParentNode()) { const x = name(q); if (x) return x; } return null; };
  const alone = (n) => moves(n) || kindOf(n.getName()) === 'drop' || Boolean(n.getExtras().piece); const once = new Map(); const keep = (id, make) => once.get(id) || once.set(id, make()).get(id); const tree = (list) => new Tree(Float64Array.from(list)); const has = new Map();
  for (const root of roots(far).filter((n) => /^LOD\d$/.test(n.getName()))) {
    const seen = new Set(); const bad = (id, why) => hit({ check: 'of', node: id, n: 1, bad: true, text: `${root.getName()} 的零件 ${id}：${why}` });
    const list = [...nodes(far, [root])].map((x) => x.node); const part = (n) => n.getExtras().of !== undefined || Boolean(n.getExtras().piece); let solid = null; const solids = () => (solid ||= [['機身', own(root, part)], ...list.filter((n) => n.getExtras().piece).map((n) => [`切好的塊 ${n.getExtras().of ?? n.getName()}`, own(n, part)])].filter((x) => x[1].length).map(([a, l]) => [a, tree(l)]));
    for (const node of list) {
      const x = node.getExtras(); const id = x.of ?? (x.piece ? node.getName().replace(/_m$/, '') : undefined); if (id === undefined) { if (moves(node)) bad(node.getName(), '會動，但沒有寫 of，引擎不知道它是哪一件'); continue; }
      const to = mine.get(id); if (x.piece && x.of === undefined) { if (seen.has(id)) bad(id, '同一層有兩份指到它（沒寫 of 的塊看節點名字）'); seen.add(id); continue; } if (x.piece) { if (!to?.getExtras().piece) bad(id, '切好的塊寫 of，要指到平常版切好的塊'); else if (seen.has(id)) bad(id, '同一層有兩份指到它'); seen.add(id); continue; }
      if (!L.PLANES.includes(cls)) bad(id, '只有飛機的遠距層可以寫 of'); if (seen.has(id)) bad(id, '同一層有兩份指到它'); seen.add(id);
      if (!to) { bad(id, 'of 指到的零件，平常版沒有'); continue; } if (!moves(to) && kindOf(id) !== 'drop') { bad(id, 'of 只能指到有轉軸的零件或 drop_ 開頭的零件'); continue; }
      if (moves(to) || moves(node)) {
        const y = to.getExtras(); const off = Math.hypot(...node.getWorldTranslation().map((v, k) => v - to.getWorldTranslation()[k])); const same = canon(AXIS.map((k) => x[k] ?? null)) === canon(AXIS.map((k) => y[k] ?? null)); if (!same || off > 0.01) bad(id, `轉軸和平常版不同${off > 0.01 ? `，位置差 ${len(off)}` : ''}`);
        const w = aim(to); if (aim(node).some((v, k) => Math.abs(v - w[k]) > 0.01)) bad(id, '節點的方向或大小和平常版不同，會轉歪');
      }
      const [a, b] = [up(node, (q) => (q.getExtras().piece ? null : q.getExtras().of)), up(to, (q) => (moves(q) ? q.getName() : null))]; if ((a || null) !== b) bad(id, `上一層要跟著 ${b || '機身'}，現在是 ${a || '機身'}`);
      const box = holder(node, root); if (box) bad(id, `掛在 ${box} 底下，引擎不會畫：要直接掛在那一層，或掛在它跟著的那一件底下`);
      for (const { node: k, name } of nodes(near, [to])) if (k !== to && !k.getExtras().piece && !spun(k) && (moves(k) || (kindOf(name) === 'drop' && !inner(id, k))) && !list.some((n) => n.getExtras().of === name && !n.getExtras().piece)) bad(id, `平常版底下還掛著 ${name}，這一層沒有寫：${id} 一動，${name} 會留在原地`);
      const T = keep(id, () => own(to, (k) => alone(k) && (moves(k) || !inner(id, k)))); const F = own(node, part); if (!F.length) { bad(id, '底下沒有網格，遠看會整件不見'); continue; } if (!T.length) continue;
      const [p, q] = [bbox(T), bbox(F)]; const gap = Math.max(...p.lo.map((v, k) => Math.max(Math.abs(v - q.lo[k]), Math.abs(p.hi[k] - q.hi[k])))); const most = Math.max(0.05, Math.min(0.25, Math.max(...p.size) * 0.1)); if (gap > most) bad(id, `網格和平常版的外框差 ${len(gap)}，最多 ${len(most)}：要照放下、還沒掉的樣子畫在原位`);
      const dots = keep(`${id} 外面`, () => apart(T, keep('機身', () => tree(own(L0, alone))))); for (const [what, S] of solids()) if (twice(dots, S)) bad(id, `${what} 裡又畫了一份：收起來、掉了以後那一份還在`);
    }
    has.set(root.getName(), new Set(list.filter((n) => !n.getExtras().piece).map((n) => n.getExtras().of).filter((id) => id !== undefined)));
  }
  for (const id of new Set([...has.values()].flatMap((x) => [...x]))) { const no = [...has].filter(([, x]) => !x.has(id)).map(([k]) => k); if (no.length) hit({ check: 'of', node: id, n: no.length, bad: false, text: `零件 ${id}：${no.join('、')} 沒有寫 of，換到那一層會突然冒出來或不見` }); }
}
// 轉快了換成轉盤的（附加資料 blur）：每一層各自查，近層有的遠層也要有。規則在 docs/howto/models/format.md「轉快了換成轉盤」
function spinning(near, far, cls, hit) {
  const read = (doc, root) => {
    const bad = (id, why) => hit({ check: 'blur', node: id, n: 1, bad: true, text: `${root.getName()} 的轉盤 ${id}：${why}` }); const all = [...nodes(doc, [root])]; const called = (n) => n.getExtras().of ?? n.getName(); const inside = (n, top) => { for (let q = n; q; q = q.getParentNode()) if (q === top) return true; return false; }; const got = new Map();
    const over = (n, is) => { const o = []; for (let q = n.getParentNode(); q; q = q.getParentNode()) if (is(q)) o.push(q); return o; };
    // 同一個檔裡同名的節點會被載入器改名，引擎就認不出來
    const twice = (name) => [...nodes(doc)].filter((x) => x.name === name).length > 1;
    for (const { node, name } of all) {
      if (!spun(node)) continue; const b = node.getExtras().blur; const id = b?.of; if (typeof id !== 'string') { bad(name, '沒有寫 of，不知道要看哪一根軸'); continue; } if (got.has(id)) bad(id, '同一層有兩片指到它'); got.set(id, b);
      if (!L.PLANES.includes(cls)) bad(id, '船和車的遠距層、沉沒版還不會跳過轉盤，先只有飛機可以寫'); if (![b.from, b.full].every(Number.isFinite) || b.from < 0 || b.from >= b.full) bad(id, `from 要小於 full，而且不能是負的，現在是 ${b.from} 和 ${b.full}`);
      const to = all.find((x) => x.node !== node && moves(x.node) && called(x.node) === id)?.node; if (!to) { bad(id, 'of 指不到會動的零件'); continue; } if (to.getExtras().slide) bad(id, 'of 指到的零件是滑動的，不會轉'); if (inside(node, to)) bad(id, '掛在會轉的軸底下，會跟著轉；要掛在外面');
      else if (over(node, moves).length !== over(to, moves).length || over(node, moves).some((q, i) => q !== over(to, moves)[i])) bad(id, '和它看的那根軸，不是掛在同一個會動的零件底下，會各走各的');
      const { min, max, slide } = to.getExtras(); if (!slide && max - min < 4 * Math.PI) bad(id, `of 指到的零件只能來回擺（${min} 到 ${max}），不會一直轉`);
      if (node.getExtras().piece || over(node, (q) => q.getExtras().piece).length) bad(id, '在切好的塊裡，平常不會畫'); if (over(node, spun).length) bad(id, '掛在另一片轉盤底下');
      if (twice(name)) bad(id, `這個檔裡不只一個節點叫 ${name}，載入時會被改名；每一層取不同的名字`);
      const gone = b.hide === undefined ? null : all.find((x) => x.node !== to && called(x.node) === b.hide && inside(x.node, to))?.node; if (gone && !gone.getExtras().of && twice(gone.getName())) bad(id, `hide 指到的 ${b.hide}，這個檔裡不只一個，載入時會被改名，槳葉就讓不開；每一層取不同的名字`);
      if (b.hide !== undefined && !all.some((x) => x.node !== to && called(x.node) === b.hide && inside(x.node, to))) bad(id, `hide 指到的 ${b.hide}，不在這根軸底下`); if (!triangles(node).length) bad(id, '裡面沒有東西可以畫');
    } return got;
  };
  const L0 = roots(near).find((n) => n.getName() === 'LOD0'); const mine = L0 ? read(near, L0) : new Map(); if (!far) return;
  for (const root of roots(far).filter((n) => /^LOD\d$/.test(n.getName()))) { const got = read(far, root); for (const id of new Set([...mine.keys(), ...got.keys()])) { const [a, b] = [mine.get(id), got.get(id)]; const why = !b ? '平常版有、這一層沒有，換層時會突然變回槳葉' : !a ? '這一層有、平常版沒有' : a.from !== b.from || a.full !== b.full ? '開始換的轉速和平常版不同' : null; if (why) hit({ check: 'blur', node: id, n: 1, bad: true, text: `${root.getName()} 的轉盤 ${id}：${why}` }); } }
}
// 24 份一起擺：最遠一層只有一種材質、一片網格，引擎才能一次畫完。飛機寫了 of 的零件要能單獨動，另外算：每件 1 次、同一種材質、最多 10 件
export const MOST = 10;
export function crowdDraws(far) { const last = roots(far).filter((x) => /^LOD\d$/.test(x.getName())).at(-1); const used = new Set(mountsOf(last.getExtras()).map((m) => m.part)); let one = 0; const mats = new Set(); const parts = new Map(); const discs = new Set([...nodes(far, [last])].filter(({ node }) => spun(node)).flatMap(({ node }) => [...nodes(far, [node])].map((x) => x.node))); for (const { node } of nodes(far, [last, ...roots(far).filter((n) => n.getName().startsWith('part_') && used.has(n.getExtras().part || n.getName().slice(5)))])) { if (discs.has(node)) continue; const o = ofOf(node); if (o && !parts.has(o)) parts.set(o, 0); for (const p of node.getMesh()?.listPrimitives() || []) { if (o) parts.set(o, parts.get(o) + 1); else one++; mats.add(p.getMaterial()); } } return { name: last.getName(), one, mats: mats.size, parts: [...parts].map(([n, k]) => [n.getExtras().of, k]) }; }
function crowd(far, cls, hit) {
  const c = crowdDraws(far); const mass = L.MASS.includes(cls); const n = c.parts.length; const all = c.one + c.parts.reduce((t, [, k]) => t + k, 0); if (all <= 1 && c.mats <= 1) return;
  if (!n || !L.PLANES.includes(cls)) { hit({ check: 'crowd', node: c.name, n: all, bad: mass, text: `最遠一層 ${c.name} 有 ${c.mats} 種材質、要畫 ${all} 次${mass ? '，會大量擺放的只准 1 種、1 次' : ''}` }); return; }
  const why = [c.mats > 1 && `有 ${c.mats} 種材質，只准 1 種`, c.one > 1 && `機身要畫 ${c.one} 次，只准 1 次`, ...c.parts.filter(([, k]) => k > 1).map(([id, k]) => `${id} 要畫 ${k} 次，每件只准 1 次`), n > MOST && `能單獨動的零件 ${n} 件，最多 ${MOST} 件`].filter(Boolean);
  hit({ check: 'crowd', node: c.name, n: all, bad: mass && why.length > 0, text: `最遠一層 ${c.name}：機身 ${c.one} 次，加上能單獨動的零件 ${n} 件，一共畫 ${all} 次${why.length ? `；${why.join('；')}` : ''}` });
}
// 換機砲只換一處：小砲與細節零件都要引用零件庫那一份，不可以自己帶一份
function guns(repo, e, near, hit) {
  const mine = new Map(roots(near).filter((n) => n.getName().startsWith('part_')).map((n) => [n.getExtras().part || n.getName().slice(5), n])); const L0 = roots(near).find((n) => n.getName() === 'LOD0'); const used = new Set(mountsOf(L0.getExtras()).map((m) => m.part)); const own = []; for (const id of mine.keys()) { const has = [...repo.parts.values()].some((p) => p.id === id); if (!has) own.push(id); } if (own.length) hit({ check: 'guns', node: own.sort().join('、'), n: own.length, bad: e.spec.origin !== 'classic', text: `${own.map((id) => `${id}${used.has(id) ? '（砲座在用）' : ''}`).join('、')} 不在零件庫，是這個模型自己帶的：換砲時改零件庫換不到它` });
}
// 兩個模型的同一種零件要是同一個形狀；形狀一樣卻用兩個名字也不行
export async function sharedGuns(repo, list, { out }) {
  const by = new Map(); const shapes = new Map(); const bad = []; const say = []; for (const { e, res } of list) { const d = await open(out, res.index.layers.near); for (const n of roots(d)) if (n.getName().startsWith('part_')) { const id = n.getExtras().part || n.getName().slice(5); const t = triangles(n); if (!t.length) continue; const b = bbox(t); const q = { ref: e.ref, own: e.spec.origin !== 'classic', tris: t.length / 9, size: b.size.map((x) => r(x, 1)), id }; const k = `${q.tris}|${q.size.join()}`; for (const o of by.get(id) || []) if (`${o.tris}|${o.size.join()}` !== k) (q.own && o.own ? bad : say).push(`共用的砲：${id} 在 ${o.ref}（${o.tris} 面）和 ${q.ref}（${q.tris} 面）不是同一份`); (by.get(id) || by.set(id, []).get(id)).push(q); const o = shapes.get(k); if (o && o.id !== id && meshHash(o.t)?.hash === meshHash(t)?.hash) (q.own && o.own ? bad : say).push(`共用的砲：${o.ref} 的 ${o.id} 和 ${q.ref} 的 ${id} 形狀一模一樣，名字不同：只留一份`); else if (!o) shapes.set(k, { ...q, t }); } } return { bad: [...new Set(bad)], list: [...new Set(say)] };
}
// 規格只列出，不擋。超過一成、不到六成都列
function sizes(meta, index, cls, level, close, hit) {
  const s = L.spec(cls, level); const say = (node, v, want, show = (x) => String(Math.round(x))) => { if (!want || !v) return; const k = v / want; if (k > 1.1 || k < 0.6) hit({ check: 'spec', node, m: k, n: 1, bad: false, text: `${node} ${show(v)}，${level} 級${L.CLASSES[cls]}的參考值 ${show(want)}（${k > 1 ? '超過' : '偏少'}，${Math.round(k * 100)}%）` }); }; const kb = (x) => `${Math.round(x / 1024)} KB`; const t = meta.tris; const last = Object.keys(t).filter((k) => /^LOD\d$/.test(k)).sort().at(-1);
  say('LOD0 三角形', t.LOD0, s.tris); say('LOD0 繪製次數', meta.draws.LOD0, s.draws); say('平常版檔案', (meta.bytes.near || 0) + (meta.bytes.far || 0), s.bytes, kb); if (t.LOD1 && last !== 'LOD0') { const k = t.LOD1 / t.LOD0; if (k < 0.08 || k > 0.25) hit({ check: 'spec', node: 'LOD1', m: k, n: 1, bad: false, text: `LOD1 是 LOD0 的 ${r(k * 100, 1)}%，參考 8–25%` }); } const max = L.LAST(cls); if (max && last !== 'LOD0' && t[last] > max) hit({ check: 'spec', node: last, m: t[last] / max, n: 1, bad: false, text: `最遠一層 ${t[last]} 個三角形，參考最多 ${max}` });
  const want = L.SEGMENTS(cls); index.layers.close.forEach((c, i) => { const own = Object.entries(stats(close[i]).tris).filter(([k]) => k.endsWith('-own')).reduce((x, [, v]) => x + v, 0) || c.tris; const over = own > L.SEGMENT.tris * 1.1 || c.bytes > L.SEGMENT.bytes * 1.1; hit({ check: 'close', node: `第 ${i + 1} 段`, m: c.bytes / L.SEGMENT.bytes, n: 1, bad: false, text: `近景第 ${i + 1} 段 ${own} 個三角形、${kb(c.bytes)}${over ? `，參考每段最多 ${L.SEGMENT.tris}、${kb(L.SEGMENT.bytes)}` : ''}` }); }); if (index.layers.close.length && index.layers.close.length < want) hit({ check: 'close', node: '段數', n: index.layers.close.length, bad: false, text: `近景 ${index.layers.close.length} 段，${L.CLASSES[cls]}要 ${want} 段：寫 closeCuts` });
}
// 檢查表裡的那一段：每個模型一塊，收起來
export function look(rows) {
  const out = []; const got = rows.filter((w) => w.look); if (!got.length) return ''; out.push('', '### 外形與資料的檢查', '', '| 模型 | 類別 | 擋下 | 列出 | 登記 | 照清單做到 |', '|---|---|---|---|---|---|'); for (const { ref, look: x } of got) out.push(`| ${ref} | ${L.CLASSES[x.cls] || '—'}${x.guessed ? '（工具猜的）' : ''} | ${x.bad.length} | ${x.list.length} | ${x.level} 級${x.target > x.level ? `，目標 ${x.target}` : ''} | ${x.reached ?? '—'} 級 |`);
  for (const { ref, look: x } of got) { const miss = missing(x); out.push('', `<details><summary>${ref}：列出 ${x.list.length} 項${miss.length ? `，等級還缺 ${miss.length} 項` : ''}</summary>`, '', ...x.bad.map((b) => `- 擋：${b}`), ...x.list.map((b) => `- ${b}`), ...miss.map((m) => `- ${m}`), '', '</details>'); } return out.join('\n');
}
// 到目標等級為止還缺什麼。登記的等級裡少的要先補，或照「少一項記低一級」改登記
export const missing = (x) => (x.needs || []).filter((n) => !n.ok && n.level <= x.target).sort((a, b) => a.level - b.level).map((n) => `${n.level} 級缺：${n.need}${n.have ? `（現在 ${n.have}）` : ''}${n.level <= x.level ? '。現在登記的等級就要有' : ''}`);
// 測試用：一項一項單獨跑
export const each = { floating, broken, moving, faraway, sameJoints, drawing, linked, spinning, crowd, guns, sizes };
