// 沉沒驗收的把關：動到沉沒資料時，用引擎的沉沒物理新舊各打一輪。登記的結果要重跑得出來；和改前不同的寫進代碼，主控連結果一起簽。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Repo } from '../../models/lib/repo.mjs';
import { changes, runner, sinkRuns, stale, summary, RUNNER } from '../../models/lib/sinkcheck.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { ROOT, Sand, sand } from './helper.mjs';
const A = 'models/sea/fake-ship-a/params.json'; const S = 'units/fake-ship-a/sink.src.json'; const M = 'models/sea/fake-ship-a/meta.json'; const REF = '_fake.fake-ship-a';
const engine = (s) => fs.cpSync(path.join(ROOT, 'engine/ship'), path.join(s.dir, 'engine/ship'), { recursive: true });
const fake = (s, body, ways = ['left']) => { const f = path.join(s.dir, RUNNER); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `export const run = (q) => { ${body} };\nexport const waysOf = () => ${JSON.stringify(ways)};\n`); };
const cli = (s) => execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', 'main'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const cut = (s, v) => { s.edit(A, (p) => { p.cuts[0] += v; }); s.edit(S, (p) => { p.cuts[0] += v; }); };
const signed = (r) => r.rows.map((x) => x.code).filter(Boolean).map((c) => `主控看過：${c}`).join('\n'); const row = (r) => r.rows.find((x) => x.ref === REF); const noShips = (s) => { for (const f of fs.readdirSync(s.at('campaigns'))) fs.rmSync(s.at(`campaigns/${f}`)); };

test('真的沉沒物理：沒跑就擋；跑了、結果和改前一樣，主控簽了就放行；登記的數字改過會被抓到', async (t) => {
  const s = await sand(t); engine(s); cut(s, 0.5); await s.write(); let r = await s.check({ body: 'x' }); assert.match(r.bad.join(), /跑 npm run models -- sinkcheck fake-ship-a/); r = await s.check({ body: signed(r) }); assert.match(r.bad.join(), /沒有沉沒驗收的結果/); // 只簽名不夠
  assert.match(cli(s), /重跑 \d+ 格，結果和改前不同 0 格/); const c = readJson(s.at(M)).sinkCheck; assert.ok(c.runs.length >= 9 && c.runs.every((x) => x.same && x.before.class && x.after.sec >= 0 && x.after.tuned === true && !x.after.ways)); r = await s.check(); assert.match(r.bad.join(), /主控看過比對結果/); r = await s.check({ body: signed(r) }); assert.deepEqual(r.bad, []); assert.match(r.warn.join('\n'), /fake-ship-a 的沉沒驗收重跑 \d+ 格，沉法和改前相同/);
  for (const [say, fn] of [['秒數', (x) => { x.after.sec += 5; }], ['沉法', (x) => { x.before.class = 'afloat'; }], ['一樣不一樣', (x) => { x.same = false; }], ['有沒有用戰役檔', (x) => { x.after.tuned = false; }]]) { s.edit(M, (m) => { m.sinkCheck = structuredClone(c); fn(m.sinkCheck.runs[0]); }); assert.match((await s.check({ body: signed(r) })).bad.join(), /登記的沉沒驗收和重跑的不同/, say); }
});
test('結果和改前不同：每一種打法寫出來，代碼跟著變，只簽改動、沒看到結果的不算', async (t) => {
  const s = await sand(t); engine(s); s.edit(S, (p) => { p.weights[0].tons *= 2; }); await s.write(); const before = await s.check(); assert.match(cli(s), /和改前不同 [1-9]\d* 格\n.*沉沒驗收（.*）和改前不同：/); const r = await s.check({ body: signed(before) });
  assert.notEqual(row(r).code, row(before).code); assert.match(row(r).items.join('\n'), /沉沒驗收（.*）和改前不同：.*秒 → .*秒/); assert.match(r.bad.join(), new RegExp(`主控看過：${row(r).code}`)); assert.deepEqual((await s.check({ body: signed(r) })).bad, []);
});
test('給主控看的字也要是真的：改登記裡的字、多登記一場不存在的戰役、同一格登記兩次，都擋；列出來的是重跑的那一份', async (t) => {
  const s = await sand(t); engine(s); s.edit(S, (p) => { p.weights[0].tons *= 2; }); await s.write(); cli(s); const good = await s.check(); const body = signed(good); assert.deepEqual((await s.check({ body })).bad, []); const c = readJson(s.at(M)).sinkCheck; const real = row(good).items.filter((x) => /^沉沒驗收/.test(x)); assert.ok(real.length);
  for (const [say, fn, re = /登記的沉沒驗收和重跑的不同/] of [['字', (x) => { for (const q of x.runs) if (q.changed) q.changed = q.changed.map((v) => v.replace(/→ .*/, '→ afloat 419.9 秒')); }], ['不存在的戰役', (x) => { x.runs.push({ ...x.runs[0], campaign: 'nowhere' }); }, /nowhere.*沒有這一格/], ['登記兩次', (x) => { x.runs.push(structuredClone(x.runs[0])); }], ['多一格欄位', (x) => { x.runs[0].note = '沒事'; }], ['差一點點', (x) => { x.runs[0].after.sec += 0.1; }]]) {
    s.edit(M, (m) => { m.sinkCheck = structuredClone(c); fn(m.sinkCheck); }); const r = await s.check(); assert.deepEqual(row(r).items.filter((x) => /^沉沒驗收/.test(x)), real, `${say}：列出來的要是重跑的`); assert.equal(row(r).code, row(good).code); assert.match((await s.check({ body })).bad.join(), re, say);
  }
});
test('改前用合併前的戰役檔：沉沒檔和那一場的 sinkTuning 同一筆一起改，差別還是看得到', async (t) => {
  const s = await sand(t); fake(s, `const v = q.data?.sinkTuning?.[q.arms]?.a?.counterFloodMaxM3 ?? q.sink.counterFloodMaxM3; return { class: 'x', sec: v, tuned: !!q.data, ways: [{ way: 'left', class: 'x', sec: v }] };`); const was = s.repo(); s.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); const tune = { sinkTuning: Object.fromEntries(['historic', 'breakthrough'].map((k) => [k, { a: { counterFloodMaxM3: 100 } }])) };
  for (const f of fs.readdirSync(s.at('campaigns'))) s.edit(`campaigns/${f}`, (c) => ({ ...c, ...tune })); await s.write(); assert.match(cli(s), /結果和改前不同 9 格/); const c = readJson(s.at(M)).sinkCheck; assert.ok(was.campaigns.every((x) => !x.data.sinkTuning)); assert.deepEqual([...new Set(c.runs.map((x) => `${x.before.sec} → ${x.after.sec}`))], ['200 → 100']);
  const r = await s.check(); assert.match(row(r).items[0], /和改前不同：left：x 200 秒 → x 100 秒/); assert.deepEqual((await s.check({ body: signed(r) })).bad, []);
});
test('沉沒物理被拿掉、壞掉：擋下，不寫「重跑過」', async (t) => {
  const s = await sand(t); engine(s); s.commit('有沉沒物理'); s.branch('next'); const base = 'work'; cut(s, 0.5); await s.write(); execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', base], { stdio: 'ignore' }); const body = signed(await s.check({ base })); assert.deepEqual((await s.check({ base, body })).bad, []);
  fs.rmSync(path.join(s.dir, RUNNER)); const r = await s.check({ base, body }); assert.match(r.bad.join(), /合併前有沉沒物理.*現在不見了/); assert.doesNotMatch(r.warn.join(), /沉沒驗收重跑/);
  const b = await sand(t); fs.mkdirSync(path.dirname(path.join(b.dir, RUNNER)), { recursive: true }); fs.writeFileSync(path.join(b.dir, RUNNER), 'export const go = 1;\n'); await assert.rejects(runner(b.repo()), /沒有交出 run/);
});
test('一種打法一種打法比：一種快 20 秒、一種慢 20 秒，加起來一樣也算不同；那一場的戰役檔有交進去', async (t) => {
  const s = await sand(t); fake(s, `if (!q.data || q.data.id !== q.campaign) throw Error('沒有戰役檔'); const d = q.sink.cuts[0] > -22.4 ? 20 : 0; return { class: 'x/y', sec: 200, tuned: true, ways: [{ way: 'left', class: 'x', sec: 100 + d }, { way: 'right', class: 'y', sec: 100 - d }] };`); cut(s, 0.5); await s.write(); cli(s);
  const c = readJson(s.at(M)).sinkCheck; assert.deepEqual(c.runs[0].changed, ['left：x 100 秒 → x 120 秒', 'right：y 100 秒 → y 80 秒']); assert.ok(c.runs.every((x) => !x.same)); const r = await s.check(); assert.match(row(r).items.join(), /和改前不同：left/);
});
test('還沒有戰役用到的船：用沉沒檔自己的數字跑一格，不會因為沒有場次就放行', async (t) => {
  const s = await sand(t); noShips(s); s.commit('還沒有戰役'); s.branch('main2'); engine(s); cut(s, 0.5); await s.write(); s.edit(M, (m) => { m.sinkCheck = null; }); const base = 'work'; let r = await s.check({ base }); r = await s.check({ base, body: signed(r) }); assert.match(r.bad.join(), /沒有沉沒驗收的結果/);
  const R = s.repo(); const e = R.models.get(REF); execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', base], { stdio: 'ignore' }); const c = readJson(s.at(M)).sinkCheck; assert.deepEqual(c.runs.map((x) => [x.campaign, x.arms, x.rampage, x.after.tuned]), [['—', '—', 0, false]]); assert.deepEqual((await s.check({ base, body: signed(r) })).bad, []);
  s.edit(M, (m) => { m.sinkCheck.runs = []; }); assert.match((await s.check({ base, body: signed(r) })).bad.join(), /沉沒驗收少了 1 格/); assert.equal(stale(R, e, { sinkCheck: { ...c, runs: [] } }, [], { must: true }).bad.length, 0); // 沒有沉沒資料的不查
});
test('repo 裡的五艘船都跑得完：沒改就和自己一樣', async () => {
  const R = new Repo(ROOT); const run = await runner(R); const ships = [...R.models.values()].map((e) => [e, R.unitsOf(e).flatMap((u) => { const [hull, sink] = ['hull', 'sink'].map((k) => readJson(path.join(u.dir, `${k}.json`), null)); return sink ? [{ ref: u.ref, hull, sink }] : []; })]).filter(([, l]) => l.length); assert.ok(ships.length >= 5);
  for (const [e, l] of ships) { const c = await sinkRuns(R, e, l, l, run); assert.ok(c.runs.length >= 1 && c.runs.every((x) => x.same && !x.changed), e.ref); }
});
// ---------- 物理沒有算出東西 ----------
// 換一支物理要換一個資料夾：同一個檔 Node 只讀一次，原地改寫讀到的還是舊的
const twin = (s, t) => { const dir = `${s.dir}-${twin.n = (twin.n || 0) + 1}`; fs.cpSync(s.dir, dir, { recursive: true }); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return new Sand(dir); };
test('沉沒物理回來的不是結果：空的、沒有沉法、秒數不是數字、打法清單是空的，登記不了也放行不了，不會說和改前相同', async (t) => {
  const s = await sand(t); engine(s); cut(s, 0.5); await s.write(); cli(s); const body = signed(await s.check()); assert.deepEqual((await s.check({ body })).bad, []); const good = "{ class: 'x', sec: 5, ways: [{ way: 'left', class: 'x', sec: 5 }] }"; const R = s.repo(); const e = R.models.get(REF); const x = { hull: {}, sink: {} };
  for (const [say, back] of [['undefined', 'undefined'], ['null', 'null'], ['空物件', '{}'], ['空的打法清單', "{ class: '', sec: 0, ways: [] }"], ['空清單、其他像樣', "{ class: 'x', sec: 5, ways: [] }"], ['NaN', "{ class: 'x', sec: NaN }"], ['沒有時間', "{ class: 'x' }"], ['沒有沉法', '{ sec: 5 }'], ['時間是字', "{ class: 'x', sec: '5' }"], ['有一種打法是 NaN', "{ class: 'x', sec: 5, ways: [{ way: 'left', class: 'x', sec: 5 }, { way: 'right', class: 'x', sec: NaN }] }"], ['有一種打法沒有沉法', "{ class: 'x', sec: 5, ways: [{ way: 'left', sec: 5 }] }"]]) {
    const run = new Function(`return ${back}`); await assert.rejects(sinkRuns(R, e, x, x, run), /沒有算出結果/, say); assert.ok((await sinkRuns(R, e, x, x, new Function(`return ${good}`))).runs.every((q) => q.same));
  }
  for (const back of ['undefined', "{ class: 'x', sec: 5, ways: [] }", "{ class: 'x', sec: NaN }"]) { const b = twin(s, t); fake(b, `return ${back};`); const r = await b.check({ body }); assert.match(r.bad.join(), /沉沒驗收跑不完：.*沒有算出結果/, back); assert.doesNotMatch(r.warn.join(), /沉沒驗收重跑/); assert.throws(() => cli(b), /沒有算出結果/); }
});
test('少了打法也擋：兩邊都少同一種，不會當成相同；只有改前壞也擋；物理沒有交出「該有哪幾種」就不能用', async (t) => {
  const s = await sand(t); engine(s); cut(s, 0.5); await s.write(); cli(s); const body = signed(await s.check()); assert.deepEqual((await s.check({ body })).bad, []);
  const via = (code) => { const b = twin(s, t); const f = path.join(b.dir, RUNNER); fs.renameSync(f, path.join(path.dirname(f), 'whole.mjs')); fs.writeFileSync(f, `import { run as whole, waysOf as all } from './whole.mjs';\n${code}\n`); return b; }; const less = (test) => `export const waysOf = all; export const run = (q) => { const x = whole(q); return { ...x, ways: x.ways.filter((w, i) => ${test}) }; };`;
  for (const [say, test, re] of [['六面都打', "w.way !== 'even'", /少了打法 even/], ['只留第一種', 'i === 0', /少了打法 left、right、bow、stern、even/], ['彈藥庫', "!w.way.startsWith('bombs')", /少了打法 bombs-/]]) { const b = via(less(test)); const r = await b.check({ body }); assert.match(r.bad.join(), re, say); assert.doesNotMatch(r.warn.join(), /沉沒驗收重跑/); assert.throws(() => cli(b), re, say); }
  assert.match((await via('export const run = whole;').check({ body })).bad.join(), /沒有交出 waysOf/); const R = s.repo(); const e = R.models.get(REF); const good = { class: 'x', sec: 5, ways: [{ way: 'left', class: 'x', sec: 5 }] }; await assert.rejects(sinkRuns(R, e, { hull: {}, sink: { old: 1 } }, { hull: {}, sink: {} }, (q) => (q.sink.old ? { ...good, ways: [] } : good)), /改前沒有算出結果/);
});
test('真的物理：每一艘船都有六種魚雷打法，加上每一座彈藥庫；那一場有兩組參數就各打一輪', async () => {
  const R = new Repo(ROOT); const run = await runner(R); const SIX = ['two', 'left', 'right', 'bow', 'stern', 'even']; let n = 0; for (const u of R.units.values()) { const sink = readJson(path.join(u.dir, 'sink.json'), null); if (!sink) continue; n++; const q = { sink, arms: '—', rampage: 0 }; const want = [...SIX, ...sink.magazines.map((m) => `bombs-${m.id}`)]; assert.deepEqual(run.waysOf(q), want, u.ref); assert.deepEqual(run(q).ways.map((w) => w.way), want, u.ref); } assert.ok(n >= 10);
  const sink = readJson(path.join(R.units.get('pacific.yamato-1945').dir, 'sink.json')); const data = { segments: [{ spawns: [{ id: 'a', unit: 'yamato-1945' }, { id: 'b', unit: 'yamato-1945' }] }], sinkTuning: { historic: { b: { counterFloodMaxM3: 2000 } } } }; const q = { sink, arms: 'historic', rampage: 0, data }; assert.equal(run.waysOf(q).length, 2 * (6 + sink.magazines.length)); assert.deepEqual(run(q).ways.map((w) => w.way), run.waysOf(q));
});
test('只有一艘船壞掉也擋：別艘照跑，壞的那艘不放行', async (t) => {
  const s = await sand(t); engine(s); cut(s, 0.5); await s.write(); cli(s); const body = signed(await s.check()); assert.deepEqual((await s.check({ body })).bad, []); const b = twin(s, t); const f = path.join(b.dir, RUNNER); fs.renameSync(f, path.join(path.dirname(f), 'whole.mjs')); fs.writeFileSync(f, "import { run as whole } from './whole.mjs';\nexport { waysOf } from './whole.mjs';\nexport const run = (q) => (q.sink.id.endsWith('fake-ship-a') ? { ...whole(q), ways: [] } : whole(q));\n");
  const r = await b.check({ body }); assert.match(r.bad.join(), /fake-ship-a：?.*沉沒驗收跑不完：.*打法清單是空的/s); const run = await runner(b.repo()); const own = (id) => { const sink = readJson(s.at(`units/${id}/sink.json`)); return run({ sink, arms: '—', rampage: 0 }); }; assert.equal(own('fake-ship-a').ways.length, 0); const other = s.repo().models.values().map((e) => e.id).filter((id) => id !== 'fake-ship-a' && fs.existsSync(s.at(`units/${id}/sink.json`))).toArray(); assert.ok(other.length); for (const id of other) assert.ok(own(id).ways.length > 5, id);
});
// ---------- 改前從哪裡來：README 那張表一列一條。「同代號」是上面「改前用合併前的戰役檔」那一條 ----------
const TUNED = "const v = q.data?.sinkTuning?.[q.arms]?.a?.counterFloodMaxM3 ?? q.sink.counterFloodMaxM3; return { class: 'x', sec: v, tuned: !!q.data, ways: [{ way: 'left', class: 'x', sec: v }] };"; const tune = (v) => ({ sinkTuning: Object.fromEntries(['historic', 'breakthrough'].map((k) => [k, { a: { counterFloodMaxM3: v } }])) });
const from = (s) => { const c = readJson(s.at(M)).sinkCheck; return [...new Set(c.runs.map((x) => `${x.before?.sec ?? '沒有'} → ${x.after.sec}`))]; };
test('改前從哪裡來・改代號：同一筆把沉沒檔、那一場的參數、那一場的代號一起改，差別還是看得到；原來那一場調過參數的，連不見的那一場和它的舊結果一起簽（真的大和、真的物理）', async () => {
  const R = new Repo(ROOT); const e = R.models.get('pacific.yamato-1945'); const dir = R.unitsOf(e)[0].dir; const [hull, sink] = ['hull', 'sink'].map((k) => readJson(path.join(dir, `${k}.json`))); const run = await runner(R); const less = { ...sink, counterFloodMaxM3: 2000 }; const was = (list) => Object.assign(new Repo(ROOT), { campaigns: list }); assert.equal(sink.counterFloodMaxM3, 2500);
  const battle = (id, v) => ({ ref: `pacific.${id}`, pack: 'pacific', data: { id, chains: [{ id: 'a', scene: '1甲', arms: ['historic'] }], rampage: { choices: [2] }, segments: [{ id: 's', spawns: [{ id: 'main', unit: 'yamato-1945' }] }], ...(v && { sinkTuning: { historic: { main: { counterFloodMaxM3: v } } } }) } });
  const go = async (old) => { R.campaigns = [battle('new-name', 2000)]; return sinkRuns(R, e, { hull, sink }, { hull, sink: less }, run, was(old)); }; const same = await go([battle('new-name', 0)]); const c = await go([battle('old-name', 0)]);
  assert.equal(c.runs.length, 2); for (const x of c.runs) { assert.ok(!x.same && x.changed.some((l) => /^left：capsize-port [\d.]+ 秒 → capsize-port [\d.]+ 秒$/.test(l)), JSON.stringify(x)); assert.equal(x.before.tuned, false); assert.equal(x.after.tuned, true); } assert.deepEqual(c.runs.map((x) => x.changed), same.runs.map((x) => x.changed)); assert.match(summary(c), /^沉沒驗收重跑 2 格，2 格和改前不同；有 2 格合併前沒有這一場，改前用沉沒檔自己的數字；有 2 格合併前有、現在不見了$/); assert.equal(same.gone, undefined);
  // 第 3 輪審核的試法：差別只在原來那一場調過的參數裡，沉沒檔自己的數字幾乎沒動
  const near = { ...sink, counterFloodMaxM3: 2490 }; const move = async (v, id = 'new-name') => { R.campaigns = [battle(id, 0)]; return sinkRuns(R, e, { hull, sink }, { hull, sink: near }, run, was([battle('old-name', v)])); };
  const [stay, hid, none] = [await move(2000, 'old-name'), await move(2000), await move(0)]; assert.ok(stay.runs.every((x) => x.changed) && !stay.gone); for (const q of [hid, none]) { assert.ok(q.runs.every((x) => !x.same && !x.changed && x.first)); assert.equal(q.gone.length, 2); assert.doesNotMatch(summary(q), /相同/); }
  const left = (l) => l.match(/left：capsize-port ([\d.]+) 秒/)[1]; const [now, then] = changes(hid); assert.match(now, /合併前沒有這一場.*現在是 /); assert.match(then, /old-name.*合併前有、現在不見了；合併前是 /); assert.ok(left(now) - left(then) > 15, `${left(then)} → ${left(now)}`); assert.notDeepEqual(changes(hid), changes(none)); assert.ok(Math.abs(left(changes(none)[1]) - left(now)) < 15);
});
test('改前從哪裡來・搬到別的包：代號相同、原來那一份不在了，就用合併前那一份；原來那一份還在的是另一場，不算', async (t) => {
  const s = await sand(t); fake(s, TUNED); const file = fs.readdirSync(s.at('campaigns'))[0]; s.edit(`campaigns/${file}`, (c) => ({ ...c, ...tune(50) })); s.commit('那一場調過'); s.branch('move'); const was = s.repo(); const here = was.campaigns.find((c) => c.data.sinkTuning); const e = was.models.get(REF);
  const go = async (stay) => { const R = s.repo(); const own = R.campaigns.find((c) => c.ref === here.ref); const { sinkTuning, ...data } = own.data; const moved = { ...own, ref: `other.${data.id}`, pack: 'other', data }; const real = R.affected.bind(R); R.affected = (w) => [...real(w), `campaign:${moved.ref}`]; R.campaigns = [...R.campaigns.filter((c) => stay || c !== own), moved]; const u = R.unitsOf(e)[0]; const ship = { ref: u.ref, hull: readJson(path.join(u.dir, 'hull.json')), sink: readJson(path.join(u.dir, 'sink.json')) }; return sinkRuns(R, e, ship, ship, await runner(R), was); };
  const own = (c) => c.runs.filter((x) => x.campaign === here.data.id); const c = await go(false); assert.ok(own(c).length && own(c).every((x) => x.before.sec === 50 && x.after.sec === 200 && x.changed && !x.first)); assert.equal(c.gone, undefined);
  const both = own(await go(true)); assert.equal(both.filter((x) => x.first).length, both.length / 2); assert.ok(both.filter((x) => x.first).every((x) => x.before.sec === 200));
});
test('改前從哪裡來・第一場：以前沒有戰役，這一筆才加，改前用沉沒檔自己的數字，要連差別一起簽；沒有差別的也講清楚改前是什麼', async (t) => {
  const s = await sand(t); fake(s, TUNED); const keep = fs.readdirSync(s.at('campaigns')).map((f) => [f, readJson(s.at(`campaigns/${f}`))]); noShips(s); s.commit('還沒有戰役'); s.branch('first'); const base = 'work'; const go = () => execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', base], { encoding: 'utf8' });
  const put = (v) => { for (const [f, c] of keep) fs.writeFileSync(s.at(`campaigns/${f}`), JSON.stringify({ ...c, ...tune(v) })); }; fs.mkdirSync(s.at('campaigns'), { recursive: true }); put(100); s.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); await s.write(); assert.match(go(), /結果和改前不同 9 格；有 9 格合併前沒有這一場/); assert.deepEqual(from(s), ['200 → 100']); let r = await s.check({ base }); assert.match(row(r).items.join(), /和改前不同：left：x 200 秒 → x 100 秒/); assert.deepEqual((await s.check({ base, body: signed(r) })).bad, []);
  put(195); await s.write(); go(); r = await s.check({ base }); r = await s.check({ base, body: signed(r) }); assert.deepEqual(r.bad, []); assert.match(r.warn.join('\n'), /重跑 9 格；有 9 格合併前沒有這一場，改前用沉沒檔自己的數字/); assert.doesNotMatch(r.warn.filter((x) => /fake-ship-a 的沉沒驗收/.test(x)).join(), /相同/); assert.match(row(r).items.join('\n'), /沉沒驗收（.*）合併前沒有這一場，改前用沉沒檔自己的數字；現在是 left：x 195 秒/);
});
test('改前從哪裡來・新船：合併前沒有它的沉沒資料，寫「沒有改前可比」，不寫相同', async (t) => {
  const s = await sand(t); fake(s, TUNED); const hold = fs.mkdtempSync(path.join(s.dir, 'hold-')); for (const d of ['models/sea/fake-ship-a', 'units/fake-ship-a']) { fs.cpSync(s.at(d), path.join(hold, d), { recursive: true }); fs.rmSync(s.at(d), { recursive: true }); } const kept = path.join(path.dirname(s.dir), path.basename(hold)); fs.renameSync(hold, kept); t.after(() => fs.rmSync(kept, { recursive: true, force: true })); s.commit('還沒有這艘船'); s.branch('new-ship'); fs.cpSync(kept, s.at('.'), { recursive: true });
  const say = execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', 'work'], { encoding: 'utf8' }); assert.match(say, /9 格沒有改前可比/); assert.doesNotMatch(say, /相同/); assert.deepEqual(from(s), ['沒有 → 200']); assert.ok(readJson(s.at(M)).sinkCheck.runs.every((x) => x.before === null && x.same === false));
  const r = await s.check({ base: 'work' }); const w = r.warn.filter((x) => /fake-ship-a 的沉沒驗收/.test(x)).join(); assert.match(w, /重跑 9 格；有 9 格沒有改前可比/); assert.doesNotMatch(w, /相同/); assert.deepEqual(r.bad.filter((x) => /沉沒/.test(x)), []);
});
test('改前從哪裡來・讀不到：合併前的戰役檔或沉沒檔壞掉、找不到合併前的版本，都停下來，不當成沒有', async (t) => {
  for (const f of ['campaigns/fake-one.json', 'units/fake-ship-a/sink.json']) { const s = await sand(t); fake(s, TUNED); const good = fs.readFileSync(s.at(f)); fs.writeFileSync(s.at(f), '{ 壞掉'); s.commit('壞的'); s.branch('next'); fs.writeFileSync(s.at(f), good); s.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); await s.write(); const at = { base: 'work' }; await assert.rejects(s.check(at), /不是正確的 JSON/, f); assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', 'work'], { stdio: 'pipe' }), /不是正確的 JSON/, f); }
  const s = await sand(t); fake(s, TUNED); await assert.rejects(s.check({ base: 'nowhere' })); assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', REF, '--root', s.dir, '--base', 'nowhere'], { stdio: 'pipe' }));
});
