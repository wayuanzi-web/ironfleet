// 引用索引：誰用到誰。不管格式，只看資料檔裡有沒有寫到別人的代號，所以格式改了也不用改這裡。
// 用法：node tools/check/refs.js <代號>　列出直接、間接用到它的東西　　node tools/check/refs.js --all　整份寫到 out/refs.json
'use strict';
const fs = require('fs');
const { walk, json } = require('./lib.js');

// 一個東西＝一個資料夾或一個檔。同一個代號可以同時是兵器、模型、戰役（yamato-1945），全部算進去，寧可多列
const PLACES = [
  ['戰役', /^packs\/([^/]+)\/campaigns\/([^/]+)\.json$/], ['規則', /^packs\/([^/]+)\/rules\/([^/]+)\.json$/],
  ['兵器', /^packs\/([^/]+)\/units\/([^/]+)\//], ['地形', /^packs\/([^/]+)\/terrain\/([^/]+)\//],
  ['零件', /^packs\/([^/]+)\/models\/parts\/([^/.]+)/], ['材質', /^packs\/([^/]+)\/materials\/([^/.]+)/], ['效果', /^packs\/([^/]+)\/fx\/([^/]+)\//],
  ['模型', /^packs\/([^/]+)\/models\/[^/]+\/([^/]+)\//], ['塗裝', /^packs\/([^/]+)\/liveries\/([^/.]+)/],
];
const place = (f) => { for (const [kind, re] of PLACES) { const m = re.exec(f); if (m) return { key: `${kind} ${m[1]}.${m[2]}`, zone: m[1], id: m[2], kind }; } return null; };
// refs.json 是出處、meta.json 是自動登記，都不算引用
const SKIP = /\/(refs|meta)\.json$/;

function index(root) {
  const nodes = new Map();
  for (const f of walk(root, 'packs')) {
    const p = place(f);
    if (!p) continue;
    if (!nodes.has(p.key)) nodes.set(p.key, { ...p, files: [], uses: new Set() });
    nodes.get(p.key).files.push(f);
  }
  const byId = new Map();
  for (const n of nodes.values()) for (const k of [n.id, `${n.zone}.${n.id}`]) byId.set(k, [...(byId.get(k) || []), n]);
  for (const n of nodes.values()) {
    const hit = (s, own) => { for (const t of byId.get(s) || []) if (t !== n && (own || s.includes('.') || t.zone === n.zone || t.zone === 'common')) n.uses.add(t.key); };
    // 兵器用同代號的模型，模型用同代號的塗裝，場景用同代號的地形
    if (n.kind === '兵器' || n.kind === '地形') for (const t of byId.get(`${n.zone}.${n.id}`)) if (t.kind === '模型') n.uses.add(t.key);
    const go = (v) => {
      if (typeof v === 'string') hit(v);
      else if (Array.isArray(v)) v.forEach(go);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { hit(k); go(x); }
    };
    for (const f of n.files) if (f.endsWith('.json') && !SKIP.test(f)) go(json(root, f));
  }
  return nodes;
}
// 用到這些東西的全部（含間接），附自己
function users(nodes, keys) {
  const out = new Set(keys);
  for (let grew = true; grew;) {
    grew = false;
    for (const n of nodes.values()) if (!out.has(n.key) && [...n.uses].some((u) => out.has(u))) { out.add(n.key); grew = true; }
  }
  return out;
}
const byFiles = (nodes, files) => users(nodes, files.map(place).filter(Boolean).map((p) => p.key));
module.exports = { index, users, byFiles, place };

if (require.main === module) {
  const want = process.argv[2];
  const nodes = index(process.cwd());
  if (want === '--all') {
    fs.mkdirSync('out', { recursive: true });
    fs.writeFileSync('out/refs.json', JSON.stringify(Object.fromEntries([...nodes.values()].map((n) => [n.key, [...n.uses].sort()])), null, 1));
    console.log(`寫到 out/refs.json，${nodes.size} 樣東西`);
  } else {
    const keys = [...nodes.values()].filter((n) => [n.id, `${n.zone}.${n.id}`].includes(want)).map((n) => n.key);
    if (!keys.length) { console.error(`找不到「${want || ''}」`); process.exit(1); }
    const out = [...users(nodes, keys)].filter((k) => !keys.includes(k)).sort();
    console.log(out.length ? out.join('\n') : '沒有東西用到它');
  }
}
