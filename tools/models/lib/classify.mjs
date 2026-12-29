// 模型變更分三種：外觀、小改、約定。比接點、模擬資料兩樣（畫面由截圖比），取最重的一種。人不能自己說是哪一種。
import { canon, r, sha } from './util.mjs';
export const KIND = ['look', 'minor', 'contract']; export const NAME = { look: '外觀變更', minor: '小改變更', contract: '約定變更' };
export const tolerance = (lenM) => Math.min(0.1, 0.01 * (lenM || 10)); // 10 公分，或那個零件長度的 1%，取小的
export const turnTol = (lenM) => tolerance(lenM) / ((lenM || 10) / 2); // 朝向（弧度）：轉過去之後，零件的一端移動不超過容許值
const turn = (a, b) => { const d = Math.abs((a || 0) - (b || 0)) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); }; const deg = (v) => r((v * 180) / Math.PI, 1);
const eq = (a, b) => canon(a) === canon(b); const isNum = (v) => typeof v === 'number';
const gap = (a, b) => (a === undefined || b === undefined || a === null || b === null ? (a ?? null) === (b ?? null) ? 0 : Infinity : isNum(a) && isNum(b) ? Math.abs(a - b) : Array.isArray(a) && Array.isArray(b) && a.length === b.length ? Math.max(0, ...a.map((x, i) => gap(x, b[i]))) : eq(a, b) ? 0 : Infinity);
const bareId = (v) => String(v).split('.').at(-1); // 換了包、代號相同的零件不算換
const show = (v) => { const s = JSON.stringify(v) ?? '沒有'; return s.length > 90 ? `${s.slice(0, 87)}…` : s; };
export function classify(before, after, { renames = {} } = {}) {
  const items = []; const add = (kind, what, text, more = {}) => items.push({ kind, what, text, ...more }); const len = (id) => after.meta?.joints?.[id]?.lenM ?? before.meta?.joints?.[id]?.lenM;
  // 一組東西：geo＝位置與大小（有容許值），其餘欄位一改就是約定
  const group = (label, A = {}, B = {}, geo, lenOf, face = null, soft = []) => { // face＝朝向那一格，另有容許值；soft＝只調演出的格子，改了算小改
    for (const id of Object.keys(A)) { if (id in B) continue; const to = renames[id] || renames[id.replace(/^mount:/, '')]; add('contract', label, to ? `${label} ${id} 改名成 ${to}` : `${label} ${id} 不見了`, { gone: id, ...(to && { to }) }); }
    for (const id of Object.keys(B)) if (!(id in A)) add('minor', label, `${label} 多了 ${id}`);
    for (const id of Object.keys(A)) { if (!(id in B)) continue; const a = A[id]; const b = B[id]; if (eq(a, b)) continue; const t = tolerance(lenOf(id, a)); let d = 0; for (const k of geo) d = Math.max(d, gap(a[k], b[k])); const rest = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !geo.includes(k) && k !== 'lenM' && k !== face && !(k === 'part' ? bareId(a[k]) === bareId(b[k]) : eq(a[k], b[k])));
      for (const k of rest) add(soft.includes(k) ? 'minor' : 'contract', label, `${label} ${id} 的 ${k} 從 ${show(a[k])} 變成 ${show(b[k])}`, { changed: id }); if (d > 0) add(d > t + 1e-9 ? 'contract' : 'minor', label, `${label} ${id} 位置或大小差 ${d === Infinity ? '太多' : `${r(d, 2)} 公尺`}（容許 ${r(t, 3)}）`, { changed: id, moved: d });
      const w = face ? turn(a[face], b[face]) : 0; const wt = turnTol(lenOf(id, a)); if (w > 1e-6) add(w > wt + 1e-9 ? 'contract' : 'minor', label, `${label} ${id} 的朝向差 ${deg(w)} 度（容許 ${deg(wt)} 度）`, { changed: id }); }
  };
  const by = (l, k) => Object.fromEntries((l || []).map((x) => [x[k], x])); const [ma, mb] = [before.meta, after.meta]; const [ha, hb] = [before.hull, after.hull]; const [sa, sb] = [before.sink, after.sink]; const L = Math.max(...Object.values(mb?.size || ma?.size || { x: 10 }));
  if (ma && mb) {
    group('接點', ma.joints, mb.joints, ['at', 'size'], (id, a) => a.lenM); for (const m of ma.materials) if (!mb.materials.includes(m)) add('contract', '材質', `材質名稱 ${m} 不見了`); for (const m of mb.materials) if (!ma.materials.includes(m)) add('minor', '材質', `多了材質 ${m}`);
    const d = gap(Object.values(ma.size), Object.values(mb.size)); if (d) add(d > tolerance(L) + 1e-9 ? 'contract' : 'minor', '尺寸', `整體尺寸差 ${r(d, 2)} 公尺`); if (ma.uv1 !== mb.uv1) add(d > tolerance(L) + 1e-9 ? 'contract' : 'minor', 'UV1', '整艘貼圖的座標變了，塗裝要重看'); if (ma.groundY !== mb.groundY) add('contract', '原點', `停在地面的高度 ${ma.groundY} → ${mb.groundY}`);
  }
  const [ra, rb] = [ma?.rig, mb?.rig]; if (ra && !rb) add('contract', '骨架', '骨架與動作不見了'); if (ra && rb) for (const [k, label] of [['bones', '骨'], ['parts', '部位'], ['clips', '動作']]) group(label, ra[k], rb[k], ['at'], () => 1);
  if (ha && !hb) add('contract', '分區', 'hull.json 不見了'); if (ha && hb) {
    group('分區', by(ha.zones, 'zone'), by(hb.zones, 'zone'), ['at', 'size', 'to', 'r', 'z0', 'z1', 'y0', 'y1'], (id) => len(`zone_${id}`)); group('砲座', by(ha.mounts, 'id'), by(hb.mounts, 'id'), ['at', 'muzzles'], (id) => len(id) ?? len(`mount:${id}`), 'yaw');
    for (const [k, label, p] of [['joints', '可動零件', ''], ['muzzles', '砲口', 'muzzle_'], ['stations', '掛點', 'station_'], ['points', '起火冒煙點', ''], ['eyes', '座位眼睛', 'eye_'], ['marks', '標誌', 'mark_'], ['kits', '套件', 'kit_'], ['cuts', '切面', '']]) group(label, ha[k], hb[k], k === 'cuts' ? [] : k === 'joints' ? ['at'] : ['at', 'size', 'sizeM'], (id) => len(p + id), k === 'joints' ? 'base' : null); group('倒塌分塊', ha.chunks, hb.chunks, ['lo', 'hi', 'pivot'], (id, a) => Math.max(...a.hi.map((x, i) => x - a.lo[i])));
    group('破口', ha.breaches, hb.breaches, ['at', 'size', 'dir'], () => 10, null, ['look', 'when', 'deepM', 'drop']); group('會掉的零件', ha.drops, hb.drops, ['at', 'lo', 'hi', 'pivot'], (id, a) => Math.max(...a.hi.map((x, i) => x - a.lo[i])), null, ['when', 'kg', 'floats', 'fall']);
    if (!eq(ha.look, hb.look)) add('minor', '材質微調', `look 從 ${show(ha.look)} 變成 ${show(hb.look)}`);
    for (const k of ['aimCells', 'aimScatterM']) if (!eq(ha[k], hb[k])) add('contract', '落點表', `${k} 從 ${show(ha[k])} 變成 ${show(hb[k])}`, { sink: true }); const f = Object.fromEntries(Object.keys(ha.layout || {}).map((k) => [k, { v: ha.layout[k] }])); group('甲板配置', f, Object.fromEntries(Object.keys(hb.layout || {}).map((k) => [k, { v: hb.layout[k] }])), ['v'], () => L);
    const d = gap(ha.outline?.rows, hb.outline?.rows); if (d) add(d > tolerance(L) + 1e-9 ? 'contract' : 'minor', '外形', `船形剖面差 ${d === Infinity ? '太多' : `${r(d, 2)} 公尺`}`);
  }
  if (sa && !sb) add('contract', '沉沒資料', 'sink.json 不見了', { sink: true }); if (sa && sb) {
    const PROFILE = ['stations', 'levels', 'lengthM', 'beamWlM', 'draftM', 'z0', 'z1', 'deckMap']; const same = (x) => x && { ...x, y: undefined };
    // 沉沒情境（試沉用的劇本）：只有新增算小改。舊的改了、少了、不是一格一格寫的，照舊是約定
    const plain = (x) => x && typeof x === 'object' && !Array.isArray(x); const listed = plain(sa.cases ?? {}) && plain(sb.cases); if (listed && !eq(sa.cases, sb.cases)) { const [ca, cb] = [sa.cases ?? {}, sb.cases]; const mark = (x) => sha(canon(x), 6);
      for (const id of Object.keys(ca)) { if (!Object.hasOwn(cb, id)) add('contract', '沉沒情境', `沉沒情境 ${id} 不見了`, { sink: true }); else if (!eq(ca[id], cb[id])) add('contract', '沉沒情境', `沉沒情境 ${id} 改了（${mark(ca[id])} → ${mark(cb[id])}）`, { sink: true }); }
      for (const id of Object.keys(cb)) if (!Object.hasOwn(ca, id)) add('minor', '沉沒情境', `沉沒情境多了 ${id}`); }
    for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) { if (PROFILE.includes(k) || ['generated', 'compartments', 'from', 'id'].includes(k) || (k === 'cases' && listed) || k === 'turrets' || eq(sa[k], sb[k])) continue; add('contract', '沉沒資料', `${k} 從 ${show(sa[k])} 變成 ${show(sb[k])}`, { sink: true }); }
    if (sa.from?.kind !== sb.from?.kind) add('contract', '沉沒資料', `分艙從 ${show(sa.from?.kind)} 變成 ${show(sb.from?.kind)}`, { sink: true }); // from.hash 只記來源，內容有沒有變看上面
    const derived = ['volM3', 'capT', 'xM']; const A = by(sa.compartments, 'id'); const B = by(sb.compartments, 'id'); const drop = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => !derived.includes(k)));
    for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) { if (!A[id] || !B[id] || !eq(drop(A[id]), drop(B[id]))) add('contract', '進水區', `進水區 ${id} 變了：${show(A[id])} → ${show(B[id])}`, { sink: true }); else if (!eq(A[id], B[id])) { const big = derived.some((k) => Math.abs((A[id][k] || 0) - (B[id][k] || 0)) > (k === 'xM' ? tolerance(L) : 0.01 * Math.abs(A[id][k] || 0) + 0.1)); add(big ? 'contract' : 'minor', '進水區', `進水區 ${id} 的容積 ${A[id].volM3} → ${B[id].volM3}`, { sink: big }); } }
    const t = gap(sa.turrets.map((x) => x.at), sb.turrets.map((x) => x.at)); if (!eq(sa.turrets, sb.turrets)) add(t > tolerance(L) || !eq(sa.turrets.map((x) => [x.id, x.tons, x.r]), sb.turrets.map((x) => [x.id, x.tons, x.r])) ? 'contract' : 'minor', '沉沒資料', '砲塔的位置或重量變了', { sink: t > tolerance(L) });
    let d = 0; for (const k of ['stations', 'levels']) if (!eq(sa[k], sb[k])) d = Math.max(d, k === 'stations' && sa.stations.length === sb.stations.length ? Math.max(...sa.stations.map((s, i) => Math.max(...Object.keys({ ...s, ...sb.stations[i] }).map((q) => gap(s[q], sb.stations[i][q]))))) : gap(sa[k], sb[k])); for (const k of ['lengthM', 'beamWlM', 'draftM', 'z0', 'z1']) d = Math.max(d, gap(sa[k], sb[k]));
    if (d) add(d > tolerance(L) + 1e-9 ? 'contract' : 'minor', '剖面', `沉沒用的剖面差 ${d === Infinity ? '太多' : `${r(d, 2)} 公尺`}（容許 ${r(tolerance(L), 3)}）`, { sink: d > tolerance(L) + 1e-9 });
    if (!eq(sa.deckMap, sb.deckMap)) { const g = eq(same(sa.deckMap), same(sb.deckMap)) ? gap(sa.deckMap.y, sb.deckMap.y) : Infinity; add(g > tolerance(L) + 1e-9 ? 'contract' : 'minor', '甲板高度圖', '甲板高度圖變了'); }
  }
  const kind = KIND[Math.max(0, ...items.map((i) => KIND.indexOf(i.kind)))]; const hard = items.filter((i) => i.kind === 'contract'); return { kind, items, sink: hard.some((i) => i.sink), code: codeOf(items) };
}
// 這次約定變更的代碼：主控簽收時要寫，改動再變代碼就跟著變
export const codeOf = (items) => { const hard = items.filter((i) => i.kind === 'contract'); return hard.length ? `C-${sha(canon(hard.map((i) => i.text).sort()), 8)}` : null; };
// 還有哪些資料寫著已經不見的名字。全名（fire_bow、T1）在哪一格都算；短名（bow、mid）只看會放那一種名字的格子，
// 因為「打船身」的部位也叫 mid，不能當成分區 mid
const CELLS = { 分區: ['zone', 'zones', 'part', 'parts', 'chain', 'parent', 'set'], 砲口: ['muzzle', 'muzzles'], 掛點: ['station', 'stations'], 座位眼睛: ['eye', 'eyes'], 標誌: ['mark', 'marks'], 套件: ['kit', 'kits'] };
const PREFIX = { zone: '分區', muzzle: '砲口', station: '掛點', eye: '座位眼睛', mark: '標誌', kit: '套件' }; const AIM = ['bow', 'mid', 'stern'];
export function dangling(repo, e, items) { // maybe＝看不出是分區還是部位，只提醒
  const names = new Map(); for (const i of items) if (i.gone) { const m = i.gone.match(/^(zone|muzzle|station|eye|mark|kit)_(.+)$/); const label = m ? PREFIX[m[1]] : CELLS[i.what] ? i.what : null; const old = m ? m[2] : i.gone.replace(/^mount:/, ''); const have = names.get(`${label}|${old}`); names.set(`${label}|${old}`, { old, to: i.to ? (m ? i.to.replace(/^[a-z]+_/, '') : i.to) : have?.to, full: m ? i.gone : label ? have?.full ?? null : old, cells: label && CELLS[label] }); }
  const out = []; const units = repo.unitsOf(e); const files = [...units.map((u) => [`unit:${u.ref}`, u.unit]), ...repo.campaigns.filter((c) => units.some((u) => repo.affected(`unit:${u.ref}`).includes(`campaign:${c.ref}`))).map((c) => [`campaign:${c.ref}`, c.data])];
  for (const [who, data] of files) for (const { old, to, full, cells } of names.values()) { const at = find(data, (s, path) => (s === full ? 'yes' : cells && s === old ? inCell(path, cells, s) : null)); for (const k of ['yes', 'maybe']) { const l = at.filter((x) => x.hit === k); if (l.length) out.push({ who, old, to, at: l.slice(0, 5).map((x) => x.at), ...(k === 'maybe' && { maybe: true }) }); } } return out;
}
const inCell = (path, cells, s) => { const own = path.filter((k) => !/^\d+$/.test(k)).slice(-2); if (!own.some((k) => cells.includes(k))) return null; return AIM.includes(s) && ['part', 'parts'].includes(own.at(-1)) ? 'maybe' : 'yes'; };
export function find(v, test, path = []) { const one = (s, p) => { const hit = test(s, path); return hit ? [{ at: `.${p.join('.')}`, hit }] : []; }; if (typeof v === 'string') return one(v, path); if (!v || typeof v !== 'object') return []; return Object.entries(v).flatMap(([k, x]) => [...(Array.isArray(v) ? [] : one(k, [...path, k])), ...find(x, test, [...path, k])]); }
