// 內容檢查：npm run check:content（check 流程的前置工作 content 會跑）。
// 外掛點：把檔案取名 *.check.js 放進下面幾個資料夾，匯出 check(root) → { bad, notes }，這裡會自動跑，不用改這個檔。
//   tools/check/format/　戰役、兵器、語言檔的格式（08，1-2 接上）　tools/check/scene/　場景（26）　tools/check/fx/　效果（27）
//   模型的檢查另有前置工作 models，指令是 check:models（25，1-4 接上）
'use strict';
const fs = require('fs');
const path = require('path');
const { walk, json } = require('./lib.js');
const HOOKS = { format: '戰役、兵器、語言檔的格式', scene: '場景', fx: '效果' };

function plugins(dir, name) {
  const d = path.join(dir, name);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.check.js')).sort().map((f) => path.join(d, f)) : [];
}
function scenes(root) {
  const { sceneJoints } = require('./joints.js');
  const bad = [];
  for (const f of walk(root, 'packs').filter((x) => /^packs\/[^/]+\/terrain\/[^/]+\/anchors\.json$/.test(x))) {
    const { anchors } = json(root, f);
    if (!anchors || typeof anchors !== 'object' || Array.isArray(anchors)) bad.push(`接點命名：${f} 的 anchors 要是「接點名稱: 位置」的對照`);
    else bad.push(...sceneJoints(Object.keys(anchors)).map((s) => `${s}（${f}）`));
  }
  return { bad, notes: [] };
}
function memory(root) {
  const { items, total } = require('./budget.js');
  const files = walk(root, 'packs').filter((f) => f.endsWith('.glb')).map((f) => path.join(root, f));
  const bad = files.flatMap((f) => total(items([f])).bad.map((s) => `${s}（單獨一個 ${path.relative(root, f)}）`));
  return { bad, notes: [] };
}
function check(root, dir = __dirname) {
  const bad = [];
  const notes = [];
  const add = (r) => { bad.push(...r.bad); notes.push(...(r.notes || [])); };
  add(require('./locked.js').check(root));
  add(require('./caps.js').checkFiles(root));
  add(scenes(root));
  add(memory(root));
  for (const [name, what] of Object.entries(HOOKS)) {
    const found = plugins(dir, name);
    if (!found.length) notes.push(`還沒有這項檢查：${what}`);
    for (const f of found) add(require(f).check(root));
  }
  return { bad, notes };
}
module.exports = { check };
if (require.main === module) require('./run.js').finish('內容檢查', check(process.cwd()));
