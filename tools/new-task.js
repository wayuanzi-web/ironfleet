// 交辦單產生器（手冊1 第 3.4 節的格式）：用「只能改」的資料夾對出做法簿要照哪幾條，主控只補重點。印在畫面上，不寫檔。
// 用法：node tools/new-task.js --id 1-7 --lane 03 --title "空襲規則：船" --only "engine/ship/,packs/pacific/units/example-1944/" [--manual <手冊2 的檔案>]
// 「做什麼、條件、審、模型、驗收、停損」從 docs/plans/items.json 抄；給了 --manual 就改抄手冊2 那一列。清單裡沒有的留空格。
'use strict';
const fs = require('fs');
const path = require('path');
const { options, main } = require('./new-lib.js');
const { overlap } = require('./check/lib.js');
const { owner } = require('./check/upgrade-level.js');

function practices(root) {
  const dir = path.join(root, 'docs/practices');
  if (!fs.existsSync(path.join(dir, 'VERSION'))) return { no: 0, list: [] };
  const list = fs.readdirSync(dir).filter((f) => /^BP-[A-Z]+-\d{3}\.md$/.test(f)).sort().map((f) => {
    const all = fs.readFileSync(path.join(dir, f), 'utf8');
    const head = /^---\n([^]*?)\n---\n?/.exec(all);
    if (!head) throw new Error(`docs/practices/${f} 沒有開頭那一段（---）`);
    const get = (k) => new RegExp(`^${k}[:：]\\s*(.*)$`, 'm').exec(head[1])?.[1].replace(/\s*（[^）]*）\s*$/, '').trim() || '';
    return { id: get('id') || f.replace('.md', ''), say: get('一句話'), state: get('狀態'), must: get('必照') === '是', globs: get('適用').split(/[,，、\s]+/).filter(Boolean), body: all.slice(head[0].length).trim() };
  });
  return { no: Number(fs.readFileSync(path.join(dir, 'VERSION'), 'utf8')), list };
}
// 適用的資料夾和「只能改」有重疊、而且還生效的
const match = (list, only) => list.filter((p) => p.state === '生效' && p.globs.some((g) => only.some((d) => overlap(g, d))));
function row(file, id) {
  const l = fs.readFileSync(file, 'utf8').split('\n').find((s) => s.startsWith(`| ${id} | **`));
  if (!l) throw new Error(`工作項裡找不到 ${id}`);
  const c = l.split(/(?<!\\)\|/).slice(1, -1).map((s) => s.trim());
  return { what: c[1], after: c[4], review: c[5], model: c[6], done: c[7], stop: c[9] };
}
function listed(root, id) {
  const f = path.join(root, 'docs/plans/items.json');
  const i = fs.existsSync(f) && JSON.parse(fs.readFileSync(f, 'utf8')).items.find((x) => x.id === id);
  return i && { what: i.what, after: i.needs, review: i.review, model: i.model, done: i.accept, stop: i.stop };
}
function task({ root, id, lane, title, only, manual }) {
  const { no, list } = practices(root);
  const hit = match(list, only);
  const w = manual ? row(manual, id) : listed(root, id) || { what: '（照工作項那一列，加上這次的重點）', review: '（免審，或要審第幾種與理由）', model: '（Opus／Sonnet，思考高／中）', done: '（逐條）', stop: '（幾次）', after: '' };
  const others = [...new Set(only.map((d) => [d, owner(d)]).filter(([, o]) => o && o !== lane).map(([d, o]) => `${d}（${o}）`))];
  const must = hit.filter((p) => p.must);
  return [
    `標題：${lane}｜${title}`, `工作：${id}　模型與思考：${w.model}`,
    no ? `做法簿：第 ${no} 號。必照：${must.map((p) => p.id).join('、') || '無'}；建議：${hit.filter((p) => !p.must).map((p) => p.id).join('、') || '無'}（全文在最下面）` : '做法簿：第 0 號（還沒建立），不適用',
    `先讀：這張交辦單、docs/cards/${lane}.md、docs/AMENDMENTS.md、docs/HANDOFF-${lane}.md。用到的條文直接抄在下面，檔案寫到行號：`, '　（主控補）',
    `做什麼：${w.what}`, ...(w.after ? [`條件：${w.after}`] : []), '不做什麼：（主控補）',
    `只能改：${only.join('、')}、test/ 自己的部分、docs/HANDOFF-${lane}.md`,
    ...(others.length ? [`　注意：這幾個不是 ${lane} 的資料夾，要寫明是固定的例外並知會主人：${others.join('、')}`] : []),
    `驗收：${w.done}`, `停損：${w.stop}`, `審核：${w.review}`,
    '疊在：沒有', '不可以做：自己開審核者；在同一筆合併裡改鬆測試的預期值、容許值、基準圖、門檻、通關率範圍',
    '開工第一則訊息要寫：①主線是不是綠的 ②做法簿第幾號、要照哪幾條、各用一句話講怎麼套用 ③缺什麼',
    `做完：程式、測試、說明頁、交接檔一起推 → 開合併請求、等檢查變綠 → 最後一則寫「${/^要審/.test(w.review) ? `請審：#編號，${id}，第 1 輪` : `交件：#編號，${id}，免審`}」，然後停`,
    ...hit.map((p) => `\n【${p.id}｜${p.must ? '必照' : '建議'}】${p.say}\n${p.body}`),
  ].join('\n');
}
module.exports = { task, practices, match };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { id: '', lane: '', title: '', only: '', manual: '' });
    for (const k of ['id', 'lane', 'title', 'only']) if (!o[k]) throw new Error(`少了 --${k}`);
    console.log(task({ root: process.cwd(), ...o, only: o.only.split(',').map((s) => s.trim()).filter(Boolean) }));
  });
}
