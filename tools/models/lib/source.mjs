// 把一個模型的來源攤平：母檔骨架 → 母檔細節層 → 差分的五個動作 → 差分自己的細節層。
import { validate } from './format.mjs';
const clone = (x) => (x === null || x === undefined ? x : structuredClone(x));
export function details(repo, e, upTo) {
  const out = []; for (const l of [3, 4, 5]) { if (l > upTo) break; const list = repo.json(e, `detail/${l}.json`, []); const bad = validate('detail', list, `${e.ref} detail/${l}.json`); if (bad.length) throw new Error(bad.join('\n')); out.push(...list.map((d) => ({ ...d, level: l }))); } return out;
}
export function resolve(repo, e, { level = e.spec.level, depth = 0 } = {}) {
  if (e.spec.extends) {
    if (depth >= 2) throw new Error(`${e.ref}：差分最多疊兩層`);
    const base = resolve(repo, repo.model(e.spec.extends, e.pack), { level, depth: depth + 1 }); const v = repo.json(e, 'variant.json'); if (!v) throw new Error(`${e.ref} 有 extends，資料夾裡要有 variant.json`);
    if (repo.json(e, 'params.json')) throw new Error(`${e.ref} 是差分，不可以有 params.json`);
    const bad = validate('variant', v, `${e.ref} variant.json`); if (bad.length) throw new Error(bad.join('\n'));
    const out = variant(base, v, e.ref); out.details.push(...details(repo, e, level).map((d) => ({ ...d, pack: e.pack }))); out.chain = [...base.chain, e.ref]; return out;
  }
  const params = clone(repo.json(e, 'params.json')); if (!params) throw new Error(`${e.ref} 沒有 params.json`); const bad = validate('params', params, `${e.ref} params.json`); if (bad.length) throw new Error(bad.join('\n'));
  if (e.spec.hullFrom) { const h = repo.json(repo.model(e.spec.hullFrom, e.pack), 'params.json'); if (!h?.stations) throw new Error(`${e.ref} 的 hullFrom 指到的模型沒有站位`); if (params.stations) throw new Error(`${e.ref} 有 hullFrom，不可以自己再寫站位`); params.stations = h.stations; }
  for (const k of ['turrets', 'mounts']) for (const m of params[k] || []) m.pack = e.pack;
  return { params, details: details(repo, e, level).map((d) => ({ ...d, pack: e.pack })), chain: [e.ref] };
}
// 差分的五個動作。指名找不到就報錯，不會悄悄壞掉
export function variant(base, v, ref) {
  const out = clone(base); const p = out.params; const miss = (what, id) => { throw new Error(`${ref} 的差分對不上母檔：${what} ${id}`); };
  const place = (key) => { const id = key.replace(/^(mount|turret|part):/, ''); for (const list of [p.mounts, p.turrets, out.details]) { const i = (list || []).findIndex((x) => x.id === id); if (i >= 0) return [list, i]; } return null; };
  for (const key of v.remove || []) { const [k, id] = key.includes(':') ? key.split(':') : ['part', key];
    if (k === 'zone') { const i = (p.zones || []).findIndex((z) => z.zone === id); if (i < 0) miss('拿掉', key); p.zones.splice(i, 1); } else if (k === 'point') { if (!p.points?.[id]) miss('拿掉', key); delete p.points[id]; } else { const at = place(key); if (!at) miss('拿掉', key); at[0].splice(at[1], 1); } }
  for (const [a, b] of Object.entries(v.replace || {})) { const at = place(a); if (!at) miss('換掉', a); at[0][at[1]].part = b.replace(/^part:/, ''); at[0][at[1]].pack = ref.split('.')[0]; }
  for (const [id, d] of Object.entries(v.move || {})) { const at = place(id); if (!at) miss('移動', id); const o = at[0][at[1]]; o.at = o.at.map((x, i) => (typeof x === 'number' ? x + d[i] : d[i] ? deckPlus(x, d[i]) : x)); }
  for (const [k, val] of Object.entries(v.params || {})) { const path = k.split('.'); let o = p; for (const s of path.slice(0, -1)) { if (o[s] === undefined) miss('參數', k); o = o[s]; } if (o[path.at(-1)] === undefined) miss('參數', k); o[path.at(-1)] = clone(val); }
  for (const a of v.add || []) { if (place(a.id)) miss('加上已經有的', a.id); const { to, ...item } = a; item.pack = ref.split('.')[0]; if (to === 'mounts' || to === 'turrets') (p[to] ||= []).push(item); else out.details.push({ ...item, level: 3 }); }
  return out;
}
const deckPlus = (y, d) => { const n = Number(y.slice(4) || 0) + d; return n === 0 ? 'deck' : `deck${n > 0 ? '+' : ''}${n}`; };
