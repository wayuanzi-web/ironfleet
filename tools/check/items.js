// 工作項的相依檢查（手冊2 第 9.1 節）。工作清單是 docs/plans/items.json，工作表 docs/plans/ITEMS.md 由它產生，不手改。
// 用法：node tools/check/items.js　　檢查（在 npm run check 裡）
// 　　　node tools/check/items.js --write　　重新產生工作表
// 　　　node tools/check/items.js --chain <工作代號>　　到那一件為止，工作階段最多的一條（可能值）
'use strict';
const fs = require('fs');
const path = require('path');
const { json } = require('./lib.js');
const DATA = 'docs/plans/items.json';
const TABLE = 'docs/plans/ITEMS.md';
const ID = /(?<![\w-])\d+-\w+|關口 \d+/g;
const COLS = [['編號', 'id'], ['做什麼', 'what'], ['線', 'line'], ['完成的能力／模型／場景', 'gives'], ['條件（先完成）', 'needs'], ['審', 'review'], ['用什麼模型', 'model'], ['驗收（自動）', 'accept'], ['工作階段（順利／可能／不順）', 'time'], ['停損', 'stop']];

function table(d) {
  const out = ['# 全部工作項', '', '這一份由 `docs/plans/items.json` 產生，不要手改：改那一份，再跑 `node tools/check/items.js --write`。每一欄的意思、簡稱與各階段的補充說明見手冊2 第 3、5 節。鎖住的場只寫編號。', ''];
  const row = (i) => `| ${COLS.map(([, k]) => i[k]).join(' | ')} |`;
  for (const s of [...new Set(d.items.map((i) => i.stage))]) {
    out.push(`## 階段 ${s}`, `| ${COLS.map(([h]) => h).join(' | ')} |`, `|${'---|'.repeat(COLS.length)}`);
    for (const i of d.items.filter((x) => x.stage === s)) {
      out.push(row(i));
      for (const g of d.gates.filter((x) => x.after === i.id)) out.push(`| — | ${g.what} |${' |'.repeat(COLS.length - 2)}`);
    }
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
}
// 「完成的能力／模型／場景」那一欄看得懂的東西
function gives(text) {
  const [full, part = ''] = text.split('先做一部分：');
  const kind = /（升級）/.test(text) ? 'up' : /替身/.test(text) ? 'proxy' : 'on';
  return {
    caps: full.match(/CAP-\d+/g) || [], part: part.match(/CAP-\d+/g) || [], kind,
    first: /到接點凍結/.test(text), detail: /細節層補到/.test(text),
    models: text.match(/[海空陸設武人]\d+/g) || [], scenes: text.match(/景\d{2}/g) || [], fx: /^特效|CAP-97/.test(text) && kind === 'on',
  };
}
function graph(d) {
  const nodes = new Map([...d.items.map((i) => [i.id, i.needs.match(ID) || []]), ...d.gates.map((g) => [g.id, g.needs])]);
  const done = new Map();
  const loops = [];
  const before = (id, trail = []) => {
    if (done.has(id)) return done.get(id);
    if (trail.includes(id)) { loops.push([...trail.slice(trail.indexOf(id)), id].join(' → ')); return new Set(); }
    const out = new Set();
    for (const n of nodes.get(id) || []) if (nodes.has(n)) { out.add(n); for (const x of before(n, [...trail, id])) out.add(x); }
    done.set(id, out);
    return out;
  };
  for (const id of nodes.keys()) before(id);
  return { nodes, before, loops };
}
function judge(d, caps) {
  const bad = [];
  const say = (ok, text) => { if (!ok) bad.push(`工作項：${text}`); };
  const by = new Map(d.items.map((i) => [i.id, i]));
  const got = new Map(d.items.map((i) => [i.id, gives(i.gives)]));
  const { nodes, before, loops } = graph(d);
  const has = (id, x) => before(id).has(x);

  // 每一列自己
  say(by.size === d.items.length, `編號重複：${d.items.map((i) => i.id).filter((x, k, a) => a.indexOf(x) !== k).join('、')}`);
  for (const i of d.items) {
    say(/^\d+-\w+$/.test(i.id) && Number.isInteger(i.stage), `${i.id} 的編號要是「階段-順序」`);
    say(COLS.every(([, k]) => typeof i[k] === 'string' && i[k].trim() && !/\n|(?<!\\)\|/.test(i[k])), `${i.id} 有欄位空白，或含換行、直線`);
    say(/^免審$|^要審（[1-4]）$/.test(i.review), `${i.id} 的「審」只能寫免審或要審（1–4）`);
    const t = i.time.split('／').map(Number);
    say(t.length === 3 && t.every((n) => n > 0) && t[0] <= t[1] && t[1] <= t[2] && Number(i.stop) >= 1, `${i.id} 的工作階段要是三個由小到大的數字，停損要是次數`);
    say(/^(使用者說.*)?$/.test(i.needs.replace(ID, '').replace(/（凍結）|[、\s]/g, '')) && i.needs.trim(), `${i.id} 的條件有看不懂的字`);
    for (const n of nodes.get(i.id)) say(nodes.has(n), `${i.id} 的條件 ${n} 不存在`);
    for (const [, n] of i.needs.matchAll(/(\d+-\w+)（凍結）/g)) say(/^2[1-5]$/.test(by.get(n)?.line), `${i.id} 等 ${n}（凍結），但它不是做模型的工作`);
  }
  for (const g of d.gates) for (const n of [g.after, ...g.needs]) say(nodes.has(n), `${g.id} 的 ${n} 不存在`);
  for (const l of new Set(loops)) bad.push(`工作項：條件繞回自己：${l}`);
  if (bad.length) return { bad, notes: [] }; // 底不對，後面的算不準

  // 能力：和 docs/caps.json 一致，必做的在鎖住之前，留欄位的格子與驗收在鎖住之前
  const makes = (kind) => (x) => d.items.filter((i) => got.get(i.id)[kind].includes(x)).map((i) => i.id);
  const [full, part] = [makes('caps'), makes('part')];
  for (const [c, v] of Object.entries(caps)) {
    const l = full(c);
    say(l.length === 1 && l[0] === v.by, `${c} 由 ${l.join('、') || '沒有人'} 完成，docs/caps.json 寫 ${v.by}`);
    if (v.when === '必做') say(has(d.lock, v.by), `${c} 是必做，${v.by} 沒有排在鎖住地基（${d.lock}）之前`);
  }
  for (const i of d.items) for (const c of [...got.get(i.id).caps, ...got.get(i.id).part]) say(caps[c], `${i.id} 寫的 ${c} 不在 docs/caps.json`);
  const slots = d.items.filter((i) => i.gives.includes('「留欄位」')).map((i) => i.id);
  say(slots.length === 2 && slots.every((x) => has(d.lock, x)), '「留欄位」的格子與格式驗收要各有一件，都排在鎖住地基之前');

  // 模型與場景：每一列剛好有人做、該升級的有升級件、兩個總驗收以前做完
  const work = (kind, x, k) => d.items.filter((i) => got.get(i.id)[kind].includes(x) && got.get(i.id).kind === k).map((i) => i.id);
  for (const [kind, all, word] of [['models', d.models, '模型'], ['scenes', d.scenes, '場景']]) {
    for (const [x, [, level]] of Object.entries(all)) {
      const on = work(kind, x, 'on');
      const steps = on.filter((i) => got.get(i).first).length;
      say(on.length === 1 || (on.length === 2 && steps === 1 && on.some((i) => got.get(i).detail)), `${word} ${x} 要剛好一件工作上線，現在是 ${on.join('、') || '沒有'}`);
      say(work(kind, x, 'up').length === (level.includes('→') ? 1 : 0), `${word} ${x} 等級 ${level}，升級件是 ${work(kind, x, 'up').join('、') || '沒有'}`);
      if (kind === 'scenes') say(work(kind, x, 'proxy').length === 1, `場景 ${x} 要剛好一件替身，現在是 ${work(kind, x, 'proxy').join('、') || '沒有'}`);
    }
  }
  for (const i of d.items) for (const x of [...got.get(i.id).models, ...got.get(i.id).scenes]) say(d.models[x] || d.scenes[x], `${i.id} 寫的 ${x} 不在總表`);

  // 每一場：兩道門、場景、模型、能力
  const group = { 灰模: new Set(), 完成: new Set(), 模型上線: new Set(), 模型升級: new Set(), 場景替身: new Set(), 場景上線: new Set(), 場景升級: new Set(), 特效: new Set() };
  const put = (k, id) => (group[k] ||= new Set()).add(id);
  for (const [id, g] of got) {
    if (g.models.length) put(g.kind === 'up' ? '模型升級' : '模型上線', id);
    if (g.scenes.length) put({ up: '場景升級', proxy: '場景替身', on: '場景上線' }[g.kind], id);
    if (g.fx) put('特效', id);
  }
  for (const [b, v] of Object.entries(d.battles)) {
    const end = d.finals[b.startsWith('歐') ? '歐洲' : '太平洋'];
    for (const x of [...v.models, ...v.scenes, ...v.caps]) say(d.models[x] || d.scenes[x] || caps[x], `${b} 要用的 ${x} 不在總表`);
    for (const x of [...v.models, ...v.scenes]) {
      const kind = d.scenes[x] ? 'scenes' : 'models';
      const later = (d.models[x] || d.scenes[x] || ['', ''])[1].includes('＊'); // 開放座位才升的
      for (const w of [...work(kind, x, 'on'), ...(later ? [] : work(kind, x, 'up'))]) say(end === w || has(end, w), `${b} 用的 ${x}，${w} 沒有排在 ${end} 之前`);
    }
    for (const { grey, done, later = {}, arms, scenes = v.scenes } of v.gates) {
      const name = `${b}（${arms}）`;
      if (!by.has(grey) || !by.has(done)) { bad.push(`工作項：${name} 的灰模 ${grey} 或完成版 ${done} 不存在`); continue; }
      for (const [k, id] of [['灰模', grey], ['完成', done]]) { put(k, id); put(`${k}:${v.type}`, id); put(`${k}:${b.startsWith('歐') ? '歐洲' : '太平洋'}`, id); }
      say(grey === done || has(done, grey), `${name} 的灰模 ${grey} 沒有排在完成版 ${done} 之前`);
      say(done === end || has(end, done), `${name} 的完成版 ${done} 沒有排在 ${end} 之前`);
      if (grey !== done) put('只做灰模', grey);
      for (const s of scenes) {
        say(v.scenes.includes(s), `${name} 的場景 ${s} 不在這一場的清單`);
        for (const w of work('scenes', s, 'proxy')) say(has(grey, w), `${name} 的灰模 ${grey} 等不到 ${s} 的替身 ${w}`);
        for (const w of work('scenes', s, 'on')) say(has(done, w), `${name} 的完成版 ${done} 等不到 ${s} 上線 ${w}`);
      }
      const at = (id, x) => id === x || has(id, x);
      const ready = (id, c) => at(id, caps[c]?.by) || part(c).some((x) => at(id, x));
      for (const c of v.caps) {
        if (!ready(grey, c)) say(later[c], `${name} 的灰模 ${grey} 用到 ${c}（${caps[c]?.name}），條件裡沒有 ${caps[c]?.by}。補條件，或在 later 寫哪一件補上`);
      }
      for (const [c, x] of Object.entries(later)) {
        say(v.caps.includes(c) && !ready(grey, c), `${name} 的 later 寫了 ${c}，現在用不到，拿掉`);
        say(x === '不補' || (by.has(x) && ready(x, c)), `${name} 的 ${c} 說由 ${x} 補上，但 ${x} 等不到 ${caps[c]?.by}`);
      }
    }
  }
  // 審：每一類的第一場要審、有一次扮演審核；其他場免審；鎖住地基是唯一的第 2 種
  const firsts = new Set(Object.values(d.types));
  for (const [t, id] of Object.entries(d.types)) say(group[`灰模:${t}`]?.has(id), `${t}類的第一場 ${id} 不是那一類的灰模`);
  for (const id of new Set([...group.灰模, ...group.完成])) {
    say(by.get(id).review === (firsts.has(id) ? '要審（3）' : '免審'), `${id} ${firsts.has(id) ? '是那一類的第一場，要審（3）' : '不是第一場，要免審'}`);
    say(/扮演審核一次/.test(by.get(id).accept) === firsts.has(id), `${id} 的扮演審核：只有每一類的第一場做一次`);
  }
  const third = [...new Set([...firsts, ...Object.values(d.firsts)])].sort().join('、');
  const now = d.items.filter((i) => i.review === '要審（3）').map((i) => i.id).sort().join('、');
  say(third === now, `要審（3）要剛好是 types 與 firsts 列的那幾件。清單：${third}；現在：${now}`);
  say(d.items.filter((i) => i.review === '要審（2）').map((i) => i.id).join() === d.lock, `要審（2）只有鎖住地基 ${d.lock} 一件`);
  // 清單裡自己寫的先後規則
  const pick = (r, names) => names.flatMap((n) => { if (nodes.has(n)) return [n]; if (group[n]?.size) return [...group[n]]; bad.push(`工作項：規則「${r.why}」的 ${n} 不是工作，也不是一類`); return []; });
  for (const r of d.rules) {
    const [all, after, never, direct] = ['all', 'after', 'never', 'direct'].map((k) => pick(r, r[k] || []));
    say(r.why && all.length && after.length + never.length + direct.length, `有一條規則沒寫完整：${r.why}`);
    for (const x of all) {
      for (const y of after) say(x === y || has(x, y), `${r.why}：${x} 等不到 ${y}`);
      for (const y of never) say(!has(x, y), `${r.why}：${x} 不可以等 ${y}`);
      for (const y of direct) say(!nodes.get(x).includes(y), `${r.why}：${x} 不可以直接等 ${y}`);
    }
  }
  return { bad, notes: [] };
}
function chain(d, id) {
  const { nodes } = graph(d);
  const cost = new Map(d.items.map((i) => [i.id, Number(i.time.split('／')[1])]));
  const memo = new Map();
  const far = (x) => {
    if (!memo.has(x)) { const p = nodes.get(x).map(far).sort((a, b) => b.sum - a.sum)[0] || { sum: 0, path: [] }; memo.set(x, { sum: p.sum + (cost.get(x) || 0), path: [...p.path, x] }); }
    return memo.get(x);
  };
  return far(id);
}
function check(root) {
  const d = json(root, DATA);
  const r = judge(d, json(root, 'docs/caps.json').caps);
  const f = path.join(root, TABLE);
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== table(d)) r.bad.push(`工作項：${TABLE} 和 items.json 對不起來，跑 node tools/check/items.js --write`);
  return r;
}
module.exports = { check, judge, table, chain };

if (require.main === module) {
  const [cmd, id] = process.argv.slice(2);
  const root = process.cwd();
  const d = json(root, DATA);
  if (cmd === '--write') { fs.writeFileSync(path.join(root, TABLE), table(d)); console.log(`寫好了：${TABLE}`); }
  else if (cmd === '--chain') { const c = chain(d, id); console.log(`${c.sum} 個工作階段：${c.path.join(' → ')}`); }
  else {
    console.log(`工作項：${d.items.length} 件，要審 ${d.items.filter((i) => i.review !== '免審').length} 件，${Object.keys(d.battles).length} 場，模型 ${Object.keys(d.models).length} 列，場景 ${Object.keys(d.scenes).length} 個`);
    require('./run.js').finish('工作項的相依檢查', check(root));
  }
}
