// 把一個模型的來源攤平：母檔骨架 → 母檔細節層 → 差分的五個動作 → 差分自己的細節層。
import fs from 'node:fs';
import path from 'node:path';
import { validate } from './format.mjs';
const clone = (x) => (x === null || x === undefined ? x : structuredClone(x));
const LAYERS = [3, 4, 5]; const DEPTH = 2; // 差分最多疊兩層
export function details(repo, e) {
  const out = []; for (const l of LAYERS) { const list = repo.json(e, `detail/${l}.json`, []); const bad = validate('detail', list, `${e.ref} detail/${l}.json`); if (bad.length) throw new Error(bad.join('\n')); out.push(...list.map((d) => ({ ...d, level: l, pack: e.pack }))); } return out;
}
// 做到第幾級時畫哪些細節：同代號的，較高那一層的取代較低的，不會兩個疊在一起
export function pick(list, level) { const out = new Map(); for (const d of list) if (d.level <= level && !(out.get(d.id)?.level > d.level)) out.set(d.id, d); return [...out.values()]; }
// 只有較高的層可以換掉同代號的零件；同一層或較低的就是撞名
function addDetails(out, list, ref) { for (const d of list) { const had = out.details.filter((x) => x.id === d.id); if (had.some((x) => x.level >= d.level)) throw new Error(`${ref} detail/${d.level}.json 的 ${d.id} 和已經有的零件同代號。要換成更細的寫在更高的那一層；差分要換掉母檔的，用 variant.json 的 replace`); if (['mounts', 'turrets'].some((k) => (out.params[k] || []).some((m) => m.id === d.id))) throw new Error(`${ref} detail/${d.level}.json 的 ${d.id} 和砲座同代號`); out.details.push(d); } }
// 從經典版匯入的：自己有 patch.json，或它的母檔是
export function isClassic(repo, e, n = 0) { return Boolean(repo.json(e, 'patch.json')) || Boolean(e.spec.extends && n < DEPTH && isClassic(repo, repo.model(e.spec.extends, e.pack), n + 1)); }
// 做不到的組合停下來講原因，不可以默默做錯：自己有 patch.json 又寫 extends，差分會被忽略；借船形要站位，匯入的船沒有
export function noClassicBase(repo, e) {
  for (const k of ['extends', 'hullFrom']) {
    if (!e.spec[k]) continue; const m = repo.model(e.spec[k], e.pack);
    if (repo.json(e, 'patch.json')) throw new Error(`${e.ref} 有 patch.json（從經典版匯入），又在 spec.json 寫 ${k}：兩種不能一起用。要借別艘的節點，在 patch.json 用 include；要做母檔的年代版本，刪掉 patch.json 改寫 variant.json`);
    if (k === 'hullFrom' && isClassic(repo, m)) throw new Error(`${e.ref} 的借船形的對象 ${m.ref} 是從經典版匯入的，沒有站位可以借。同一副船身的年代版本用 extends；只要其中幾片，在 patch.json 用 include`);
  }
}
// 母檔是匯入的：由上往下排好 [{ e, patch }, { e, v, details }, …]，classic.mjs 照順序套
export function classicChain(repo, e, depth = 0) {
  noClassicBase(repo, e); const patch = repo.json(e, 'patch.json'); if (patch) return [{ e, patch }]; if (depth >= DEPTH) throw new Error(`${e.ref}：差分最多疊兩層`); const m = repo.model(e.spec.extends, e.pack);
  if (repo.json(m, 'patch.json') && !fs.existsSync(path.join(m.dir, 'source.glb'))) throw new Error(`${e.ref} 的母檔 ${m.ref} 是從經典版匯入的，還沒有 source.glb：先把它匯入好`); const up = classicChain(repo, m, depth + 1);
  const v = readVariant(repo, e); if (Object.keys(v.params || {}).length) throw new Error(`${e.ref} 的 variant.json 寫了 params：母檔 ${m.ref} 是匯入的，沒有骨架參數可以改。要改船身寫在 steps`);
  if (e.spec.origin !== 'classic') throw new Error(`${e.ref} 的母檔 ${m.ref} 是從經典版匯入的，spec.json 的 origin 也要寫 classic`); const lost = Object.keys(m.spec.flags || {}).filter((k) => !e.spec.flags?.[k]); if (lost.length) throw new Error(`${e.ref} 用同一個原檔，spec.json 的 flags 也要有母檔的 ${lost.join('、')}`);
  return [...up, { e, v, details: details(repo, e) }];
}
function readVariant(repo, e) {
  const v = repo.json(e, 'variant.json'); if (!v) throw new Error(`${e.ref} 有 extends，資料夾裡要有 variant.json`); if (repo.json(e, 'params.json')) throw new Error(`${e.ref} 是差分，不可以有 params.json`);
  const bad = validate('variant', v, `${e.ref} variant.json`); if (bad.length) throw new Error(bad.join('\n')); return v;
}
// 回傳的 details 是全部層，每一個帶 level；要畫哪幾個由 pick 挑
export function resolve(repo, e, { depth = 0 } = {}) {
  noClassicBase(repo, e);
  if (e.spec.extends) {
    if (depth >= DEPTH) throw new Error(`${e.ref}：差分最多疊兩層`);
    const base = resolve(repo, repo.model(e.spec.extends, e.pack), { depth: depth + 1 }); const v = readVariant(repo, e); for (const k of ['steps', 'closeSteps', 'wreckSteps']) if (v[k]) throw new Error(`${e.ref} 的 variant.json 寫了 ${k}：只有母檔是匯入的才用得到，自己做的改 params`);
    const out = variant(base, v, e.ref); const odd = validate('params', bare(out.params), `${e.ref} 套完差分之後的骨架`); if (odd.length) throw new Error(odd.join('\n')); addDetails(out, details(repo, e), e.ref); out.chain = [...base.chain, e.ref]; return out;
  }
  const params = clone(repo.json(e, 'params.json')); if (!params) throw new Error(`${e.ref} 沒有 params.json`); const bad = validate('params', params, `${e.ref} params.json`); if (bad.length) throw new Error(bad.join('\n'));
  if (e.spec.hullFrom) { const h = repo.json(repo.model(e.spec.hullFrom, e.pack), 'params.json'); if (!h?.stations) throw new Error(`${e.ref} 的 hullFrom 指到的模型沒有站位`); if (params.stations) throw new Error(`${e.ref} 有 hullFrom，不可以自己再寫站位`); params.stations = h.stations; }
  for (const k of ['turrets', 'mounts']) for (const m of params[k] || []) m.pack = e.pack;
  const out = { params, details: [], chain: [e.ref] }; addDetails(out, details(repo, e), e.ref); return out;
}
// 拿掉攤平時加上的包名，才能照格式再驗一次
const bare = (p) => ({ ...p, ...Object.fromEntries(['turrets', 'mounts'].filter((k) => p[k]).map((k) => [k, p[k].map(({ pack, ...m }) => m)])) });
const OWN = { point: 'points', breach: 'breaches', drop: 'drops' };
// 差分的五個動作。指名找不到就報錯，不會悄悄壞掉。同代號的細節零件每一層都一起動
export function variant(base, v, ref) {
  const out = clone(base); const p = out.params; const miss = (what, id) => { throw new Error(`${ref} 的差分對不上母檔：${what} ${id}`); };
  const place = (key) => { const id = key.replace(/^(mount|turret|part):/, ''); for (const list of [p.mounts, p.turrets, out.details]) { const hit = (list || []).filter((x) => x.id === id); if (hit.length) return { list, hit }; } return null; };
  for (const key of v.remove || []) { const [k, id] = key.includes(':') ? key.split(':') : ['part', key];
    if (k === 'zone') { const i = (p.zones || []).findIndex((z) => z.zone === id); if (i < 0) miss('拿掉', key); p.zones.splice(i, 1); } else if (OWN[k]) { if (!p[OWN[k]]?.[id]) miss('拿掉', key); delete p[OWN[k]][id]; } else { const at = place(key); if (!at) miss('拿掉', key); for (const x of at.hit) at.list.splice(at.list.indexOf(x), 1); } }
  for (const [a, b] of Object.entries(v.replace || {})) { const at = place(a); if (!at) miss('換掉', a); for (const x of at.hit) Object.assign(x, { part: b.replace(/^part:/, ''), pack: ref.split('.')[0] }); }
  for (const [id, d] of Object.entries(v.move || {})) { const at = place(id); if (!at) miss('移動', id); for (const o of at.hit) o.at = o.at.map((x, i) => (typeof x === 'number' ? x + d[i] : d[i] ? deckPlus(x, d[i]) : x)); }
  for (const [k, val] of Object.entries(v.params || {})) { const path = k.split('.'); let o = p; for (const s of path.slice(0, -1)) { if (o[s] === undefined) miss('參數', k); o = o[s]; } if (o[path.at(-1)] === undefined) miss('參數', k); o[path.at(-1)] = clone(val); }
  for (const a of v.add || []) { if (place(a.id)) miss('加上已經有的', a.id); const { to, ...item } = a; item.pack = ref.split('.')[0]; if (to === 'mounts' || to === 'turrets') (p[to] ||= []).push(item); else out.details.push({ ...item, level: 3 }); }
  return out;
}
const deckPlus = (y, d) => { const n = Number(y.slice(4) || 0) + d; return n === 0 ? 'deck' : `deck${n > 0 ? '+' : ''}${n}`; };
