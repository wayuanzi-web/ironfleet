// 場景工具的指令。用法見 docs/howto/scenes/README.md
'use strict';
const fs = require('fs');
const path = require('path');
const B = require('./lib/build.js');
const { options, needId, main } = require('../../new-lib.js');

const all = (root, ids) => { const l = B.list(root); const r = ids.length ? l.filter((s) => ids.includes(s.id)) : l; for (const id of ids) if (!l.some((s) => s.id === id)) throw new Error(`沒有 ${id} 這個場景（要先有 params.json）`); return r; };
const COMMANDS = {
  // 抓高度檔：照 params.json 的 sources，存成 dem-<代號>.bin
  dem(root, o) {
    const dem = require('./lib/dem.js');
    for (const s of all(root, o._)) {
      const { src } = B.dirs(root, s.pack, s.id);
      const p = JSON.parse(fs.readFileSync(path.join(src, 'params.json'), 'utf8'));
      for (const d of p.sources || []) {
        const g = dem.fetch(p.origin, d);
        fs.writeFileSync(path.join(src, d.file), dem.pack(g));
        console.log(`${s.id}：${d.file}，${g.nx}×${g.ny} 格，一格 ${d.stepM} 公尺，最高 ${g.v.reduce((a, b) => Math.max(a, b), -Infinity).toFixed(1)}`);
      }
    }
  },
  build(root, o) {
    for (const s of all(root, o._)) {
      const { src, out } = B.dirs(root, s.pack, s.id);
      const from = B.load(root, s.pack, s.id);
      const b = B.build(from);
      fs.mkdirSync(out, { recursive: true });
      for (const [f, v] of Object.entries(b.files)) fs.writeFileSync(path.join(out, f), v);
      fs.writeFileSync(path.join(src, 'licenses.json'), `${JSON.stringify(B.rights(from, b.files), null, 1)}\n`);
      console.log(`${s.id}：寫好 ${Object.entries(b.files).map(([f, v]) => `${f} ${Math.round(v.length / 1024)} KB`).join('、')}；植被 ${b.plants.length} 件`);
    }
  },
  // 替身做得準不準：重抓最細的高度檔，和做好的地形逐點比（筆畫改過的地方不比，那是故意的）。要連網
  error(root, o) {
    const { measure } = require('./lib/error.js');
    for (const s of all(root, o._)) {
      const r = measure(B.load(root, s.pack, s.id));
      console.log(`${s.id}：${r.where}，每 ${r.stepM} 公尺一點，共 ${r.points} 點\n　陸上高度差 95% 在 ${r.land.p95} 內、最多 ${r.land.max}；水深差 95% 在 ${r.water.p95} 內、最多 ${r.water.max}；岸線移動 95% 在 ${r.shore.p95} 內、最多 ${r.shore.max}（公尺）`);
    }
  },
  // 交件前的全部檢查，和 npm run check:content 跑的是同一份
  check(root, o) {
    const { bad, notes } = require('./lib/audit.js').audit(root, { ids: all(root, o._).map((s) => s.id) });
    for (const n of notes) console.log(`・${n}`);
    if (bad.length) throw new Error(bad.map((x) => `✗ ${x}`).join('\n'));
    console.log('✓ 場景檢查全過');
  },
  // 展示頁放 out/26-scenes/；--shots 另外拍圖到 out/shots-scenes/；--measure 用瀏覽器量，和算的比
  async gallery(root, o) {
    const G = require('./lib/gallery.js');
    const dir = path.resolve(root, o.out || 'out/26-scenes');
    const builds = all(root, o._).map((s) => { const src = B.load(root, s.pack, s.id); return { ...B.build(src), info: G.infoOf(src) }; });
    const scenes = G.write(dir, builds);
    const { over } = require('./lib/budget.js');
    console.log([`展示頁：${path.relative(root, dir)}/`, ...scenes.flatMap((s) => over(s.id, s.budget).map((x) => `超過預算（只列出）　${x}`))].join('\n'));
    if (o.measure) {
      const { real, errors } = await G.measure(dir, scenes); const rows = G.compare(scenes, real);
      for (const r of rows) console.log(`${r.off > 0.1 ? '✗' : '✓'} ${r.what}：算 ${r.plan}，量 ${r.real}，差 ${(r.off * 100).toFixed(1)}%`);
      if (errors.length || rows.some((r) => r.off > 0.1)) throw new Error(`沒過：${errors.join('；') || '算的和量的差超過 10%'}`);
    }
    if (o.shots) await require('./lib/shots.js').shots(dir, scenes, path.resolve(root, 'out/shots-scenes'));
  },
};
module.exports = { COMMANDS, all };
if (require.main === module) {
  main((argv) => {
    const [cmd, ...rest] = argv;
    if (!COMMANDS[cmd]) throw new Error(`指令有 ${Object.keys(COMMANDS).join('、')}`);
    const o = options(rest, { shots: true, measure: true, out: '' });
    o._.forEach(needId);
    const r = COMMANDS[cmd](process.cwd(), o);
    if (r && r.catch) r.catch((e) => { console.error(e.message); process.exit(1); });
  });
}
