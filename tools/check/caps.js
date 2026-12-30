// 引擎能力（docs/caps.json）：用了還沒做的就擋。看兩個地方：
// 1. 合併請求內文「引擎能力：用到 CAP-…」；2. 資料檔填了「只留欄位」的格子、而且不是預設值。
// 戰役還在設計（沒有任何兵器是 trial、done，tier 也不是 public）時只列出，等同 --draft。
'use strict';
const { walk, json, event } = require('./lib.js');
const { campaigns } = require('./locked.js');
const load = (root) => json(root, 'docs/caps.json').caps;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function table(caps) {
  const bad = [];
  for (const [id, c] of Object.entries(caps)) {
    if (!/^CAP-\d\d$/.test(id) || !c.name || !c.by) bad.push(`引擎能力：caps.json 的 ${id} 缺名稱或哪一件完成`);
    if (!['必做', '留欄位', '之後'].includes(c.when)) bad.push(`引擎能力：${id} 的 when 寫錯`);
    if (!['todo', 'part', 'done'].includes(c.state)) bad.push(`引擎能力：${id} 的 state 要是 todo、part、done`);
    if (c.when === '留欄位' && !c.fields?.length) bad.push(`引擎能力：${id} 沒寫是哪幾個欄位`);
  }
  return bad;
}
// 一份資料用到哪些能力：回傳 [[能力, 欄位], …]
function used(data, kind, caps) {
  const hit = new Map();
  const rules = Object.entries(caps).flatMap(([id, c]) => (c.fields || []).filter(([k]) => k === kind).map(([, key, off]) => [id, key.split('.'), off]));
  const on = (v, off) => {
    if (typeof off === 'string' && off.startsWith('=')) return v === off.slice(1);
    if (off === '>1') return Array.isArray(v) && v.length > 1;
    return !(v === null || v === undefined || same(v, off) || (Array.isArray(v) && !v.length));
  };
  const go = (v, trail) => {
    if (Array.isArray(v)) { for (const x of v) go(x, trail); return; }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      const t = [...trail, k];
      for (const [id, key, off] of rules) if (key.every((p, i) => t[t.length - key.length + i] === p) && on(x, off)) hit.set(`${id} ${key.join('.')}`, [id, key.join('.')]);
      go(x, t);
    }
  };
  go(data, []);
  return [...hit.values()];
}
const ready = (c, field) => c.state === 'done' || (c.state === 'part' && (c.ready || []).includes(field));
const KINDS = [['campaign', /^packs\/[^/]+\/campaigns\/[^/]+\.json$/], ['unit', /^packs\/[^/]+\/units\/[^/]+\/(?:unit|weapon)\.json$/], ['hull', /^packs\/[^/]+\/units\/[^/]+\/hull\.json$/], ['terrain', /^packs\/[^/]+\/terrain\/[^/]+\/\w+\.json$/], ['seat', /^seats\/(?:.+\/)?(?!package\.json$)[^/]+\.json$/]];

function checkFiles(root, caps = load(root)) {
  const bad = table(caps);
  const notes = [];
  const firm = new Set(campaigns(root).filter(({ data }) => data.tier === 'public' || Object.values(data.status || {}).some((s) => Object.values(s).some((x) => x === 'trial' || x === 'done'))).map((c) => c.file));
  for (const f of [...walk(root, 'packs'), ...walk(root, 'seats')]) {
    const kind = KINDS.find(([, re]) => re.test(f))?.[0];
    if (!kind || f.startsWith('packs/_fake/')) continue;
    for (const [id, field] of used(json(root, f), kind, caps)) {
      if (ready(caps[id], field)) continue;
      const say = `引擎能力：${f} 用了 ${field}，這個能力還沒做（${id} ${caps[id].name}，由 ${caps[id].by} 完成）`;
      (firm.has(f) ? bad : notes).push(say);
    }
  }
  return { bad, notes };
}
// 內文那一行只看「用到」後面、「做完／新增」前面
function checkBody(body, caps) {
  const bad = [];
  const notes = [];
  const row = String(body || '').replace(/<!--[^]*?-->/g, '').split('\n').map((s) => s.replace(/^[\s>*•-]+|\*+/g, '')).find((s) => s.startsWith('引擎能力：')) || '';
  const use = /用到(.*?)(?:做完|完成了|新增|$)/.exec(row)?.[1] || '';
  for (const id of new Set(use.match(/CAP-\d+/g) || [])) {
    const c = caps[id];
    if (!c) bad.push(`引擎能力：內文寫的 ${id} 不在 caps.json`);
    else if (c.state === 'todo') bad.push(`引擎能力：內文說用到 ${id}（${c.name}），caps.json 寫還沒做，先開 ${c.by} 做完它`);
    else if (c.state === 'part') notes.push(`引擎能力：${id} 只做了一部分（${c.first || c.by}），確認用到的在裡面`);
  }
  return { bad, notes };
}
function check(root, ev = event()) {
  const caps = load(root);
  const b = ev?.pull_request ? checkBody(ev.pull_request.body, caps) : { bad: [], notes: [] };
  return { bad: [...table(caps), ...b.bad], notes: b.notes };
}
module.exports = { check, checkFiles, checkBody, used, table, ready };
