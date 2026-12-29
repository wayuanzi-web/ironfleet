// 欄位表自己：每一格寫錯都抓得到；和能力總表、條件表、單段規則說的是同一件事。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { json } = require('../lib.js');
const { open, kindOf } = require('../format/pack.js');
const X = require('../../../engine/schema/tables/index.js');
const { makeChecker } = require('../../../engine/schema/shape.js');
const { makeReport } = require('../../../engine/schema/report.js');
const ROOT = path.join(__dirname, '../../..');
const clone = (v) => JSON.parse(JSON.stringify(v));

/** 把假內容包走一遍，每一種物件收一份真的寫過的：物件名 → { 物件, 檔, 路徑 } */
function seen() {
  const out = new Map();
  const w = open(ROOT);
  const visit = (t, v, at) => {
    if (!t || v === null || v === undefined || typeof v !== 'object') return;
    if (t.k === 'o') { obj(t.n, v, at); return; }
    if (t.k === 'list' && Array.isArray(v)) v.forEach((x, i) => visit(t.t, x, `${at}.${x?.id ?? i}`));
    else if (t.k === 'map') for (const [k, x] of Object.entries(v)) visit(t.t, x, `${at}.${k}`);
    else if (t.k === 'arms2') { visit(t.t, v, at); for (const [k, x] of Object.entries(v)) visit(t.t, x, `${at}.${k}`); } else if (Array.isArray(t.t)) for (const y of t.t) visit(y, v, at);
  };
  const obj = (n, v, at) => {
    if (Array.isArray(v) || !X.OBJECTS[n]) return;
    if (!out.has(n)) out.set(n, []);
    out.get(n).push([v, at]);
    for (const [k, x] of Object.entries(v)) if (X.OBJECTS[n][k]) visit(X.OBJECTS[n][k][0], x, `${at}.${k}`);
  };
  for (const f of w.files) {
    const k = kindOf(f);
    if (!k || k.format === 'lang' || !/^packs\/(_fake|common)\//.test(f)) continue;
    obj(X.FORMATS[k.format], w.read(f), '');
  }
  return out;
}
const said = (n, v) => {
  const report = makeReport();
  makeChecker(report, {}).object(n, v, 'x');
  return report.list.filter((x) => x.level === 'bad');
};
const WRONG = [{ 奇怪: 1 }, [[{ 奇怪: 1 }]], -7.5, '不是代號 !']; // 至少有一個是那一格不收的

test('每一種物件：無條件必填的拿掉一格、任何一格寫錯型別、多寫一格，都抓得到，路徑就是那一格', () => {
  const have = seen();
  let cells = 0;
  for (const [n, o] of Object.entries(X.OBJECTS)) {
    const list = have.get(n) ?? [];
    const v = list[0]?.[0] ?? {};
    for (const [k, d] of Object.entries(o)) {
      cells++;
      if (d[1] === X.MUST) { const y = clone(v); delete y[k]; assert.ok(said(n, y).some((x) => x.path === `x.${k}` && /必填/.test(x.say)), `〔${n}〕拿掉 ${k} 沒抓到`); }
      if (d[0].k === 'any') continue;
      const own = list.find(([y]) => y[k] !== undefined)?.[0] ?? v;
      assert.ok(WRONG.some((bad) => [{ ...clone(own), [k]: bad }, { [k]: bad }].some((y) => said(n, y).some((x) => x.path.startsWith(`x.${k}`)))), `〔${n}〕${k} 寫錯型別沒抓到`);
    }
    if (o.id || Object.keys(o).length > 1) assert.ok(said(n, { ...clone(v), zzz: 1 }).some((x) => x.path === 'x.zzz'), `〔${n}〕多寫一格沒抓到`);
  }
  assert.ok(cells > 500, `只看了 ${cells} 格`);
});
// 這兩格的預設是「沒寫」的意思，自己寫就要寫完整：打完了換哪一種由玩家挑；沒有備用位置
const UNSAID = ['角色.onDry', '倍增.spots'];
test('有寫死預設的格子，預設自己合格', () => {
  const bad = [];
  for (const [n, o] of Object.entries(X.OBJECTS)) for (const [k, d] of Object.entries(o)) {
    if (UNSAID.includes(`${n}.${k}`)) continue;
    const x = X.defaultOf(d);
    if (x !== undefined && x !== null && said(n, { [k]: x }).some((y) => y.path.startsWith(`x.${k}`))) bad.push(`〔${n}〕${k} 的預設 ${JSON.stringify(x)}`);
  }
  assert.deepEqual(bad, []);
});
test('條件要不要守到收場，和設計書那一張表相同', () => {
  const want = json(ROOT, 'docs/plans/08-conditions.json');
  assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, X.CONDITIONS[k]?.hold])), want);
  assert.deepEqual(Object.keys(X.CONDITIONS).filter((k) => !(k in want)), []);
});
test('條件在等什麼，和「只有一段怎麼收」的規則相同', async () => {
  const { AFTER } = await import('../../../docs/plans/07-single/single.mjs');
  const mine = Object.fromEntries(Object.entries(X.CONDITIONS).filter(([, c]) => c.wait).map(([k, c]) => [k, c.wait]));
  assert.deepEqual(mine, { ...AFTER });
});
test('能力總表寫的欄位，欄位表裡都有', () => {
  const root = { campaign: ['戰役檔'], unit: ['兵器表', '武器'], hull: ['船體'], terrain: ['地形檔', '接點檔'] };
  const { caps } = json(ROOT, 'docs/caps.json');
  // 每一種檔走得到的格子：名稱 → 它上一層的名稱
  const reach = (names) => {
    const cells = new Map();
    const done = new Set();
    const put = (k, up) => { if (!cells.has(k)) cells.set(k, new Set()); cells.get(k).add(up); };
    const walk = (t, k) => {
      if (!t || typeof t !== 'object') return;
      if (t.k === 'o') { obj(t.n, k); return; }
      if (t.k === 'cond') for (const [n, c] of Object.entries(X.CONDITIONS)) { put(n, k); for (const a of Object.keys(c.args ?? {})) put(a, n); }
      if (t.k === 'order') for (const c of [X.COMMAND_ALL, ...Object.values(X.COMMANDS).map((y) => y.args)]) for (const a of Object.keys(c)) put(a, k);
      if (t.k === 'action') for (const [n, a] of Object.entries(X.ACTIONS)) { put(n, k); if (!done.has(`action ${n}`)) { done.add(`action ${n}`); walk(a.value, n); } }
      for (const y of [t.t].flat()) walk(y, k);
    };
    const obj = (n, up) => { if (done.has(`${n} ${up}`)) return; done.add(`${n} ${up}`); for (const [k, d] of Object.entries(X.OBJECTS[n])) { put(k, up); walk(d[0], k); } };
    names.forEach((n) => obj(n, ''));
    return cells;
  };
  const all = Object.fromEntries(Object.entries(root).map(([k, n]) => [k, reach(n)]));
  const miss = [];
  for (const [id, c] of Object.entries(caps)) for (const [kind, key] of c.fields ?? []) {
    if (kind === 'seat') continue;
    const [k, up] = key.split('.').reverse();
    if (k === 'do' && !up) continue; // 命令的名稱
    if (!all[kind].has(k) || (up && !all[kind].get(k).has(up))) miss.push(`${id} ${kind} ${key}`);
  }
  assert.deepEqual(miss, []);
});
test('設計書的九份試填：除了 0-5e 才定的「中間那段什麼時候結束」，沒有會擋的', () => {
  const { checkCampaign } = require('../../../engine/schema/campaign.js');
  const special = require('../format/settings.json');
  const files = require('../lib.js').walk(ROOT, 'docs/plans/08-samples').filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 9);
  for (const f of files) assert.deepEqual(checkCampaign(json(ROOT, f), { special }).report.list.filter((x) => x.level === 'bad' && !/\.endWhen$/.test(x.path)), [], f);
});
