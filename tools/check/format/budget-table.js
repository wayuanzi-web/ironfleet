// 每一段同時最多幾個單位、用到的模型加起來多少：只給人看，不擋。單位照戰役檔算，模型照登記檔 meta.json 的數字。
// 用法：node tools/check/format/budget-table.js [戰役檔 …]　不寫檔名＝全部；加 --write 寫進 docs/reviews/budget.md
'use strict';
const fs = require('fs');
const path = require('path');
const { json, walk } = require('../lib.js');
const { open, checkOne, kindOf } = require('./pack.js');
const { total } = require('../budget.js');
const { expand, pickOf } = require('../../../engine/schema/index.js');
const OUT = 'docs/reviews/budget.md';
const MB = 1024 * 1024;
const NAME = { ship: '船', air: '機', vehicle: '車', fixed: '點', squad: '隊' };
const ARMS = { historic: '史實', breakthrough: '穿越' };

/** 這一段用到哪些兵器、各最多幾個同場：展開以後數分隊，加上玩家與會變多的那幾群 */
function unitsOf(file, row) {
  const S = expand(file, pickOf(row.chain, row.arms, row.rampage)).file.segments.find((x) => x.id === row.segment);
  const n = new Map();
  const add = (u, k) => { if (u) n.set(u, (n.get(u) ?? 0) + k); };
  for (const g of S.groups) add(g.unit, Math.max(g.count ?? 1, row.waves.find((w) => w.id === g.id)?.liveMax ?? 0));
  for (const r of file.chains.find((c) => c.id === row.chain).steps.find((s) => s.seg === row.segment)?.roles ?? []) add(file.arms[row.arms]?.units?.[r], 1);
  return n;
}
function modelOf(w, root, metas, id) {
  const [p, name] = id.replace(/@.*/, '').split('.');
  const unit = w.read(`packs/${p}/units/${name}/unit.json`);
  const f = unit?.model && metas.find((m) => m.endsWith(`/${unit.model}/meta.json`));
  return f ? json(root, f) : null;
}
/** 一列一種寫法；兩種兵器、2 與 3 倍數字都一樣的併成一列 */
function rows(root, files) {
  const w = open(root);
  const metas = walk(root, 'packs').filter((f) => /^packs\/[^/]+\/models\/.+\/meta\.json$/.test(f));
  // 鎖住的場不進這張表：表會放進公開的 repo
  const list = files?.length ? files : w.campaigns.filter((f) => !f.startsWith('packs/_fake/') && w.read(f)?.tier !== 'locked');
  const out = [];
  for (const f of list) {
    const r = checkOne(w, f);
    if (r.report.count('bad')) { out.push({ file: f, broken: r.report.count('bad') }); continue; }
    const by = new Map();
    for (const s of r.slots) {
      const units = unitsOf(r.file, s);
      const missing = [];
      const items = [...units].flatMap(([id, times]) => {
        const m = modelOf(w, root, metas, id);
        if (!m) { missing.push(id); return []; }
        return [{ name: id, times, tris: m.tris?.LOD0, draws: m.draws?.LOD0, texture: (m.textures?.halfMB ?? 0) * MB, geometry: 0, bytes: (m.bytes?.far ?? 0) + (m.bytes?.texHalf ?? 0) }];
      });
      const t = total(items);
      const S = r.file.segments.find((x) => x.id === s.segment);
      const over = [...s.over.map((k) => `${NAME[k]} ${s.live[k]}＞${s.slots[k]}`), ...t.notes.map((x) => x.replace('預算（只列出）：', ''))];
      const why = (S.budget ?? []).map((b) => b.why).join('；');
      const cells = [Object.keys(NAME).map((k) => s.live[k]).join('／'), items.length ? Math.round(t.total.tris).toLocaleString('en') : '—', items.length ? t.total.draws : '—', items.length ? `${Math.round(t.total.textureMB)} MB` : '—', items.length ? `${t.total.firstMB.toFixed(1)} MB` : '—', over.join('；') || '—', over.length ? why || '沒寫' : why || '—', missing.length ? `${missing.length} 種` : '—'];
      const key = JSON.stringify([s.segment, cells]);
      if (!by.has(key)) by.set(key, { file: f, seg: s.segment, arms: new Set(), x: new Set(), cells });
      by.get(key).arms.add(ARMS[s.arms]);
      by.get(key).x.add(s.rampage ? `${s.rampage} 倍` : '關');
    }
    out.push(...by.values());
  }
  return out;
}
function table(root, files) {
  const l = rows(root, files);
  const head = ['# 每一段的名額與模型用量', '', '自動產生，不要手改：`node tools/check/format/budget-table.js --write`。只列出，不擋。', '',
    '單位數是同時在場最多幾個；三角形、繪製是全部都用最細那一層、全部都在畫面上，所以是上限。場景、效果還沒算進去。', ''];
  if (!l.length) return [...head, '還沒有戰役檔。', ''].join('\n');
  const body = l.map((r) => (r.broken ? `| ${kindOf(r.file).name} | 有 ${r.broken} 個錯，先跑 \`npm run check:content\` |||||||||| ` : `| ${kindOf(r.file).name}／\`${r.seg}\` | ${[...r.arms].join('、')} | ${[...r.x].join('、')} | ${r.cells.join(' | ')} |`));
  return [...head, '| 戰役／段 | 兵器 | 無雙 | 船／機／車／點／隊 | 三角形 | 繪製 | 貼圖 | 開打前 | 超過什麼 | 理由 | 還沒有模型 |', '|---|---|---|---|---|---|---|---|---|---|---|', ...body, ''].join('\n');
}
/** 過期了只提醒：模型的登記檔由別條線改，不可以讓他們變紅 */
function check(root) {
  const f = path.join(root, OUT);
  const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  const has = open(root).campaigns.some((x) => !x.startsWith('packs/_fake/') && open(root).read(x)?.tier !== 'locked');
  return { bad: [], notes: (has || old) && old !== table(root) ? [`${OUT} 過期了：node tools/check/format/budget-table.js --write`] : [] };
}
module.exports = { table, rows, check };
if (require.main === module) {
  const args = process.argv.slice(2);
  const t = table(process.cwd(), args.filter((a) => !a.startsWith('--')));
  if (args.includes('--write')) { fs.writeFileSync(path.join(process.cwd(), OUT), t); console.log(`寫好了：${OUT}`); } else console.log(t);
}
