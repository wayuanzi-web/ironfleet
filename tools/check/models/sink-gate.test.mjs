// 沉沒驗收的把關：動到沉沒資料時，用引擎的沉沒物理新舊各打一輪。登記的結果要重跑得出來；和改前不同的寫進代碼，主控連結果一起簽。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Repo } from '../../models/lib/repo.mjs';
import { runner, sinkRuns, stale, RUNNER } from '../../models/lib/sinkcheck.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { ROOT, sand } from './helper.mjs';
const A = 'models/sea/fake-ship-a/params.json'; const S = 'units/fake-ship-a/sink.src.json'; const M = 'models/sea/fake-ship-a/meta.json'; const REF = '_fake.fake-ship-a';
const engine = (s) => fs.cpSync(path.join(ROOT, 'engine/ship'), path.join(s.dir, 'engine/ship'), { recursive: true });
const fake = (s, body) => { const f = path.join(s.dir, RUNNER); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `export const run = (q) => { ${body} };\n`); };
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
