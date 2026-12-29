// 把一個模型的來源攤平：母檔骨架 → 母檔細節層 → 差分的五個動作 → 差分自己的細節層。
import { validate } from './format.mjs';
const clone = (x) => (x === null || x === undefined ? x : structuredClone(x));
const LAYERS = [3, 4, 5];
export function details(repo, e) {
  const out = []; for (const l of LAYERS) { const list = repo.json(e, `detail/${l}.json`, []); const bad = validate('detail', list, `${e.ref} detail/${l}.json`); if (bad.length) throw new Error(bad.join('\n')); out.push(...list.map((d) => ({ ...d, level: l, pack: e.pack }))); } return out;
}
// 做到第幾級時畫哪些細節：同代號的，較高那一層的取代較低的，不會兩個疊在一起
export function pick(list, level) { const out = new Map(); for (const d of list) if (d.level <= level && !(out.get(d.id)?.level > d.level)) out.set(d.id, d); return [...out.values()]; }
// 只有較高的層可以換掉同代號的零件；同一層或較低的就是撞名
function addDetails(out, list, ref) { for (const d of list) { const had = out.details.filter((x) => x.id === d.id); if (had.some((x) => x.level >= d.level)) throw new Error(`${ref} detail/${d.level}.json 的 ${d.id} 和已經有的零件同代號。要換成更細的寫在更高的那一層；差分要換掉母檔的，用 variant.json 的 replace`); if (['mounts', 'turrets'].some((k) => (out.params[k] || []).some((m) => m.id === d.id))) throw new Error(`${ref} detail/${d.level}.json 的 ${d.id} 和砲座同代號`); out.details.push(d); } }
// 差分與匯入：母檔是從經典版匯入的，差分現在做不到（1-4a 補）；自己有 patch.json 又寫 extends，差分會被忽略。兩種都停下來，不可以默默做錯
export function noClassicBase(repo, e) {
  for (const k of ['extends', 'hullFrom']) {
    if (!e.spec[k]) continue; const m = repo.model(e.spec[k], e.pack); const word = k === 'extends' ? '母檔' : '借船形的對象';
    if (repo.json(e, 'patch.json')) throw new Error(`${e.ref} 有 patch.json（從經典版匯入），又在 spec.json 寫 ${k}：兩種不能一起用。要借別艘的節點，在 patch.json 用 include`);
    if (repo.json(m, 'patch.json')) throw new Error(`${e.ref} 的${word} ${m.ref} 是從經典版匯入的，沒有骨架。用匯入的船當母檔做差分還沒做到，由 1-4a 補（2-m1 開工前要好）；在那之前先不要做這一艘，也不要複製一份來改`);
  }
}
// 回傳的 details 是全部層，每一個帶 level；要畫哪幾個由 pick 挑
export function resolve(repo, e, { depth = 0 } = {}) {
  noClassicBase(repo, e);
  if (e.spec.extends) {
    if (depth >= 2) throw new Error(`${e.ref}：差分最多疊兩層`);
    const base = resolve(repo, repo.model(e.spec.extends, e.pack), { depth: depth + 1 }); const v = repo.json(e, 'variant.json'); if (!v) throw new Error(`${e.ref} 有 extends，資料夾裡要有 variant.json`);
    if (repo.json(e, 'params.json')) throw new Error(`${e.ref} 是差分，不可以有 params.json`);
    const bad = validate('variant', v, `${e.ref} variant.json`); if (bad.length) throw new Error(bad.join('\n'));
    const out = variant(base, v, e.ref); const odd = validate('params', bare(out.params), `${e.ref} 套完差分之後的骨架`); if (odd.length) throw new Error(odd.join('\n')); addDetails(out, details(repo, e), e.ref); out.chain = [...base.chain, e.ref]; return out;
  }
  const params = clone(repo.json(e, 'params.json')); if (!params) throw new Error(`${e.ref} 沒有 params.json`); const bad = validate('params', params, `${e.ref} params.json`); if (bad.length) throw new Error(bad.join('\n'));
  if (e.spec.hullFrom) { const h = repo.json(repo.model(e.spec.hullFrom, e.pack), 'params.json'); if (!h?.stations) throw new Error(`${e.ref} 的 hullFrom 指到的模型沒有站位`); if (params.stations) throw new Error(`${e.ref} 有 hullFrom，不可以自己再寫站位`); params.stations = h.stations; }
  for (const k of ['turrets', 'mounts']) for (const m of params[k] || []) m.pack = e.pack;
  const out = { params, details: [], chain: [e.ref] }; addDetails(out, details(repo, e), e.ref); return out;
}
// 拿掉攤平時加上的包名，才能照格式再驗一次
const bare = (p) => ({ ...p, ...Object.fromEntries(['turrets', 'mounts'].filter((k) => p[k]).map((k) => [k, p[k].map(({ pack, ...m }) => m)])) });
// 差分的五個動作。指名找不到就報錯，不會悄悄壞掉。同代號的細節零件每一層都一起動
export function variant(base, v, ref) {
  const out = clone(base); const p = out.params; const miss = (what, id) => { throw new Error(`${ref} 的差分對不上母檔：${what} ${id}`); };
  const place = (key) => { const id = key.replace(/^(mount|turret|part):/, ''); for (const list of [p.mounts, p.turrets, out.details]) { const hit = (list || []).filter((x) => x.id === id); if (hit.length) return { list, hit }; } return null; };
  for (const key of v.remove || []) { const [k, id] = key.includes(':') ? key.split(':') : ['part', key];
    if (k === 'zone') { const i = (p.zones || []).findIndex((z) => z.zone === id); if (i < 0) miss('拿掉', key); p.zones.splice(i, 1); } else if (k === 'point') { if (!p.points?.[id]) miss('拿掉', key); delete p.points[id]; } else { const at = place(key); if (!at) miss('拿掉', key); for (const x of at.hit) at.list.splice(at.list.indexOf(x), 1); } }
  for (const [a, b] of Object.entries(v.replace || {})) { const at = place(a); if (!at) miss('換掉', a); for (const x of at.hit) Object.assign(x, { part: b.replace(/^part:/, ''), pack: ref.split('.')[0] }); }
  for (const [id, d] of Object.entries(v.move || {})) { const at = place(id); if (!at) miss('移動', id); for (const o of at.hit) o.at = o.at.map((x, i) => (typeof x === 'number' ? x + d[i] : d[i] ? deckPlus(x, d[i]) : x)); }
  for (const [k, val] of Object.entries(v.params || {})) { const path = k.split('.'); let o = p; for (const s of path.slice(0, -1)) { if (o[s] === undefined) miss('參數', k); o = o[s]; } if (o[path.at(-1)] === undefined) miss('參數', k); o[path.at(-1)] = clone(val); }
  for (const a of v.add || []) { if (place(a.id)) miss('加上已經有的', a.id); const { to, ...item } = a; item.pack = ref.split('.')[0]; if (to === 'mounts' || to === 'turrets') (p[to] ||= []).push(item); else out.details.push({ ...item, level: 3 }); }
  return out;
}
const deckPlus = (y, d) => { const n = Number(y.slice(4) || 0) + d; return n === 0 ? 'deck' : `deck${n > 0 ? '+' : ''}${n}`; };
