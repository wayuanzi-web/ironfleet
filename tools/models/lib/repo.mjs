// 找出有哪些模型、零件、材質、兵器、戰役；代號怎麼轉；誰用到誰（引用索引）。
import fs from 'node:fs';
import path from 'node:path';
import { ID } from './format.mjs';
import { RECIPE_LIBS } from './recipe.mjs';
import { readJson, sha, walk } from './util.mjs';
const dirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);

export class Repo {
  constructor(root) {
    this.root = path.resolve(root); this.models = new Map(); this.parts = new Map(); this.materials = new Map(); this.units = new Map(); this.campaigns = []; this.moved = {}; this.refsOnly = []; this.palettes = []; this.problems = []; this.fake = new Set();
    const P = (...a) => path.join(this.root, 'packs', ...a);
    for (const pack of dirs(P())) {
      const about = readJson(P(pack, 'pack.json'), {}); Object.assign(this.moved, about.moved || {}); if (pack.startsWith('_') && about.fake === true) this.fake.add(pack); // 測試用的假包：兩個條件都要，真的包寫了也不算
      for (const kind of dirs(P(pack, 'models')).filter((k) => k !== 'scene')) for (const id of dirs(P(pack, 'models', kind))) {
        const dir = P(pack, 'models', kind, id); const spec = readJson(path.join(dir, 'spec.json'), null); const e = { ref: `${pack}.${id}`, pack, id, kind, dir, spec };
        if (!ID.test(id)) this.problems.push(`${pack}/${kind}/${id}：資料夾名稱不是小寫代號`);
        if (!spec) { this.refsOnly.push(e); continue; } if (spec.id !== id) this.problems.push(`${e.ref}：spec.json 的 id 是 ${spec.id}，和資料夾不同`);
        const map = kind === 'parts' ? this.parts : this.models; if (map.has(e.ref)) this.problems.push(`${e.ref} 有兩份`); map.set(e.ref, e);
      }
      for (const f of walk(P(pack, 'materials')).filter((x) => x.endsWith('.json'))) { const m = readJson(f); this.materials.set(m.id, { ...m, file: f, pack }); }
      for (const id of dirs(P(pack, 'units'))) this.units.set(`${pack}.${id}`, { ref: `${pack}.${id}`, pack, id, dir: P(pack, 'units', id), unit: readJson(P(pack, 'units', id, 'unit.json'), null) });
      const pal = P(pack, 'liveries', 'palette.json'); if (fs.existsSync(pal)) this.palettes.push({ pack, file: pal, data: readJson(pal) });
      for (const f of walk(P(pack, 'campaigns')).filter((x) => x.endsWith('.json'))) { const c = readJson(f); this.campaigns.push({ ref: `${pack}.${c.id || path.basename(f, '.json')}`, pack, file: f, data: c, locked: c.tier === 'locked' }); }
    }
  }
  // 代號 → 完整代號。沒寫包名時先找自己的包，再找共用包
  full(id, pack, map) {
    let ref = id.includes('.') ? id : null; for (const p of [pack, 'common']) if (!ref && map.has(`${p}.${id}`)) ref = `${p}.${id}`; ref ||= `${pack}.${id}`;
    for (let i = 0; i < 5 && this.moved[ref] && !map.has(ref); i++) ref = this.moved[ref]; return ref;
  }
  model(id, pack) { const e = this.models.get(this.full(id, pack, this.models)); if (!e) throw new Error(`沒有這個模型：${id}`); return e; }
  part(id, pack) { const e = this.parts.get(this.full(id, pack, this.parts)); if (!e) throw new Error(`沒有這個零件：${id}`); return e; }
  material(id) { const m = this.materials.get(id); if (!m) throw new Error(`沒有這個共用材質：${id}`); return m; }
  paint(id, pack) { const l = this.palettes.slice().sort((a, b) => (b.pack === pack) - (a.pack === pack)); for (const p of l) { const x = p.data.paints.find((y) => y.id === id); if (x) return x; } throw new Error(`漆色表沒有 ${id}（liveries/palette.json）`); }
  unitsOf(e) { return [...this.units.values()].filter((u) => (u.unit?.model ? this.full(u.unit.model, u.pack, this.models) === e.ref : !u.unit && u.pack === e.pack && u.id === e.id)); }
  json(e, name, dflt = null) { return readJson(path.join(e.dir, name), dflt); }

  // 一個模型自己直接用到什麼
  uses(e) {
    const parts = new Set(); const models = new Set(); const mats = new Set(e.spec.materials || []); const addP = (id) => parts.add(this.full(id, e.pack, this.parts)); (e.spec.parts || []).forEach(addP);
    const params = this.json(e, 'params.json'); for (const k of ['turrets', 'mounts']) for (const m of params?.[k] || []) if (m.part) addP(m.part);
    const libs = (list) => (list || []).forEach((s) => s.lib && mats.add(s.lib)); if (params) { if (params.dims?.deckLib) mats.add(params.dims.deckLib); libs(params.blocks); libs(params.shapes); (params.guns || []).forEach((g) => libs(g.shapes)); (params.joints || []).forEach((g) => libs(g.shapes)); if (params.recipe) [...RECIPE_LIBS, ...Object.values(params.recipe.look || {})].forEach((m) => mats.add(m)); }
    for (const l of [3, 4, 5]) for (const d of this.json(e, `detail/${l}.json`, [])) addP(d.part);
    const v = this.json(e, 'variant.json'); if (v) { for (const a of v.add || []) if (a.part) addP(a.part); for (const x of Object.values(v.replace || {})) addP(x.replace(/^part:/, '')); }
    for (const s of [this.json(e, 'patch.json')?.steps, v?.steps, v?.closeSteps].flatMap((l) => l || [])) { if (s.do === 'part') addP(s.part); if (s.do === 'include') models.add(this.full(s.model, e.pack, this.models)); }
    for (const k of ['extends', 'hullFrom']) if (e.spec[k]) models.add(this.full(e.spec[k], e.pack, this.models));
    return { parts: [...parts].sort(), models: [...models].sort(), materials: [...mats].sort() };
  }
  // 引用索引：每一個東西 → 直接用到它的
  index() {
    const users = new Map(); const add = (what, who) => (users.get(what) || users.set(what, new Set()).get(what)).add(who);
    for (const [kind, map] of [['part', this.parts], ['model', this.models]]) for (const e of map.values()) { const u = this.uses(e); u.parts.forEach((p) => add(`part:${p}`, `${kind}:${e.ref}`)); u.models.forEach((m) => add(`model:${m}`, `${kind}:${e.ref}`)); u.materials.forEach((m) => add(`material:${m}`, `${kind}:${e.ref}`)); }
    for (const e of this.models.values()) for (const u of this.unitsOf(e)) add(`model:${e.ref}`, `unit:${u.ref}`);
    for (const c of this.campaigns) for (const s of strings(c.data)) { const ref = this.full(s, c.pack, this.units); if (this.units.has(ref)) add(`unit:${ref}`, `campaign:${c.ref}`); }
    return users;
  }
  affected(what, users = this.index()) { const seen = new Set(); const q = [what]; while (q.length) for (const u of users.get(q.pop()) || []) if (!seen.has(u)) { seen.add(u); q.push(u); } return [...seen].sort(); }
  // 公開的地方（合併請求、紀錄）不寫鎖住場次的名字
  label(who) { const c = who.startsWith('campaign:') && this.campaigns.find((x) => `campaign:${x.ref}` === who); if (c?.locked) return `鎖住的場 ${sha(c.ref, 8)}`; const [k, ref] = [who.slice(0, who.indexOf(':')), who.slice(who.indexOf(':') + 1)]; return `${{ campaign: '戰役', unit: '兵器', model: '模型', part: '零件' }[k] || ''} ${ref}`.trim(); }
}
function* strings(v) { if (typeof v === 'string') { if (/^([a-z0-9_]+\.)?[a-z0-9-]+$/.test(v)) yield v; } else if (v && typeof v === 'object') for (const x of Object.values(v)) yield* strings(x); }
