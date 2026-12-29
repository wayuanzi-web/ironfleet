// 寫對的檔都過、寫錯的樣本都抓得到，而且說得出是哪一格。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { load, run, pad } = require('../format/samples.js');
const { checkPad } = require('../../../engine/padkit/check.js');
const { open, checkOne, kindOf } = require('../format/pack.js');
const { draft } = require('../draft.js');
const { json } = require('../lib.js');
const locked = require('../locked.js');
const ROOT = path.join(__dirname, '../../..');
const all = load(ROOT);

test('假內容包與共用包：每一個檔都沒有會擋的', () => {
  const w = open(ROOT);
  const files = w.files.filter((f) => kindOf(f) && /^packs\/(_fake|common)\//.test(f));
  assert.ok(files.length > 60, `只看了 ${files.length} 個檔`);
  for (const f of files) assert.deepEqual(checkOne(w, f).report.list.filter((x) => x.level === 'bad'), [], f);
});
for (const file of new Set(all.map((s) => s.file))) test(`壞樣本 ${file}：每一筆都抓得到，訊息指到那一格`, () => {
  for (const s of all.filter((x) => x.file === file)) {
    assert.ok(s.say, `${s.name} 沒寫訊息裡要有哪幾個字`);
    const r = run(ROOT, s);
    assert.ok(r.ok, `${s.name}：要在 ${s.path} 說「${s.say}」，得到 ${JSON.stringify(r.list.slice(0, 5))}`);
  }
});
test('規定 31 的每一列都至少有一筆壞樣本', () => {
  const rows = ['有哪些兵器', '都能開無雙', '無雙只有一份', '史實無雙的敵軍不減', '無雙加成', '名額', '主要目標與運算時間', '三顆星', '不點名武器', '掛載與彈藥', '任務物件', '挑戰卡', '連殺', '只在穿越的東西', '製作中', '狀態與發佈', '有限的武器', '戰績'];
  const have = new Set(all.map((s) => s.row).filter(Boolean));
  assert.deepEqual(rows.filter((r) => !have.has(r)), []);
  assert.deepEqual([...have].filter((r) => !rows.includes(r)), []);
});
test('鎖住的場改成公開，過不了', () => {
  const fs = require('fs');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fmt-'));
  fs.mkdirSync(path.join(dir, 'packs/zone/campaigns'), { recursive: true });
  const put = (tier) => fs.writeFileSync(path.join(dir, 'packs/zone/campaigns/one.json'), JSON.stringify({ ...json(ROOT, 'packs/_fake/campaigns/small-island.json'), id: 'zone.one', tier }));
  const list = { campaigns: { 'zone.one': { titles: [] } } };
  const said = () => locked.check(dir, { list, open: [] }).bad.join('\n');
  put('locked');
  assert.doesNotMatch(said(), /tier/);
  put('public');
  assert.match(said(), /one\.json 在鎖住名單上，tier 不是 locked/);
  fs.rmSync(dir, { recursive: true });
});
test('填滿 31 項的樣本：草稿過、一項一行列出來；完整檢查擋下，寫出每個編號', () => {
  const { caps } = json(ROOT, 'docs/caps.json');
  const later = Object.entries(caps).filter(([, c]) => c.when === '留欄位');
  assert.equal(later.length, 31);
  // 座位的兩項在座位檔裡，樣本在 bad/seats.json，最後一條測試核對
  const want = later.filter(([, c]) => c.state !== 'done' && !c.fields.every(([k]) => k === 'seat')).map(([id]) => id).sort();
  const f = 'packs/_fake/campaigns/full-fields.json';
  const loose = draft(ROOT, f);
  assert.ok(loose.ok, loose.text);
  assert.deepEqual(want.filter((id) => !loose.todo.includes(id)), []);
  const strict = draft(ROOT, f, { full: true });
  assert.ok(!strict.ok);
  // 戰役檔自己填的擋；兵器、船體、場景裡的只列出，和 check:content 同一套規則
  const own = Object.keys(caps).filter((id) => require('../caps.js').used(json(ROOT, f), 'campaign', caps).some(([x, field]) => x === id && !require('../caps.js').ready(caps[id], field)));
  assert.ok(own.length > 5 && own.some((id) => want.includes(id)));
  for (const id of new Set([...want, ...own])) assert.match(strict.text, new RegExp(`${own.includes(id) ? '✗' : '△'} ${id} `));
});
test('草稿檢查：位置不對、讀不懂都說得清楚', () => {
  assert.throws(() => draft(ROOT, 'docs/caps.json'), /不認得這個位置/);
  assert.match(draft(ROOT, 'packs/_fake/campaigns/none.json').text, /讀不懂/);
});
test('鎖住的場：標題放在別的語言檔也抓得到', () => {
  const f = 'packs/_fake/campaigns/small-island.json';
  const over = { [f]: { ...json(ROOT, f), tier: 'locked' }, 'packs/_fake/lang/zh-TW/other.json': { 'small-island.title': '一個字' } };
  const said = (o) => checkOne(open(ROOT, { over: o }), f).report.list.filter((x) => x.level === 'bad').map((x) => x.say).join('\n');
  assert.match(said(over), /標題只准放在 small-island\.json/);
  assert.equal(said({ [f]: over[f] }), '');
});
test('完整檢查和 check:content 同一套：兵器、船體、場景裡還沒做的能力只列出，不擋戰役', () => {
  const f = 'packs/_fake/campaigns/full-fields.json';
  const r = draft(ROOT, f, { full: true });
  assert.ok(r.todo.some((id) => !r.own.includes(id)));
  // 會擋的那幾項，就是 check:content 對這一份檔說「還沒做」的那幾項
  const { used, ready } = require('../caps.js');
  const { caps } = json(ROOT, 'docs/caps.json');
  assert.deepEqual(r.own, [...new Set(used(json(ROOT, f), 'campaign', caps).filter(([id, field]) => !ready(caps[id], field)).map(([id]) => id))].sort());
  assert.deepEqual(draft(ROOT, 'packs/_fake/units/odd-iron/unit.json', { full: true }).own, []);
});
test('假場景的高度檔與地面圖，就是產生程式做出來的那一份', () => {
  const fs = require('fs');
  for (const [f, b] of require('../format/fake-terrain.js').files(ROOT)) assert.ok(fs.readFileSync(path.join(ROOT, f)).equals(b), `${f}：跑 node tools/check/format/fake-terrain.js`);
});
test('原因的共用句可以分在共用包的好幾個檔；少一句還是擋', () => {
  const file = 'packs/common/lang/zh-TW/seats.json';
  const cut = json(ROOT, file);
  delete cut['why.masked'];
  const miss = (w) => checkOne(w, 'packs/common/lang/zh-TW/ui.json').report.list.filter((x) => x.path.startsWith('why.')).map((x) => x.path);
  assert.deepEqual([miss(open(ROOT)), miss(open(ROOT, { over: { [file]: cut } }))], [[], ['why.masked']]);
});
test('座位檔的兩項（自動分工、第二個畫面）：有對的樣本，每一項也都有寫錯的', () => {
  const { caps } = json(ROOT, 'docs/caps.json');
  const seat = Object.entries(caps).filter(([, c]) => c.when === '留欄位' && c.fields.every(([k]) => k === 'seat')).map(([id]) => id);
  assert.deepEqual(seat, ['CAP-75', 'CAP-76']);
  const mine = all.filter((s) => s.file === 'seats.json');
  assert.deepEqual([...new Set(mine.map((s) => s.cap))].sort(), seat);
  const now = pad(ROOT);
  assert.deepEqual(checkPad(now).bad, []);
  const { auto, views } = now.seats['ship/captain'];
  assert.ok(auto.length && views.length > 1, '對的樣本要兩項都有用到');
});
