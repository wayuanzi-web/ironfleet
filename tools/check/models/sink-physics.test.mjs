// 沉沒物理改了、沉沒資料沒改：每一艘船都用合併前的物理和現在的物理各跑一次。看結果，不看字
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { physicsHash, RUNNER } from '../../models/lib/sinkcheck.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { ROOT, Sand, sand } from './helper.mjs';
const S = 'units/fake-ship-a/sink.src.json'; const M = 'models/sea/fake-ship-a/meta.json'; const REF = '_fake.fake-ship-a'; const base = 'work'; const PHYS = 'engine/ship/flood/phys.js';
// 假物理：秒數＝反注水上限＋plus
const fake = (s, plus = 0, more = '') => { const f = path.join(s.dir, RUNNER); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `${more}export const run = (q) => { const v = q.sink.counterFloodMaxM3 + ${plus}; return { class: 'x', sec: v, tuned: !!q.data, ways: [{ way: 'left', class: 'x', sec: v }] }; };\nexport const waysOf = () => ['left'];\n`); };
// 換一支物理要換一個資料夾：同一個檔 Node 只讀一次
const twin = (s, t) => { const dir = `${s.dir}-${twin.n = (twin.n || 0) + 1}`; fs.cpSync(s.dir, dir, { recursive: true }); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return new Sand(dir); };
const cli = (s, ...ids) => execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', ...ids, '--root', s.dir, '--base', base], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const row = (r) => r.rows.find((x) => x.ref === REF); const signed = (r) => r.rows.map((x) => x.code).filter(Boolean).map((c) => `主控看過：${c}`).join('\n'); const reg = (s) => readJson(s.at(M)).sinkCheck; const says = (r) => r.warn.filter((w) => /fake-ship-a 的沉沒驗收/.test(w)).join('\n');
// 起點：物理已經在主線上
const start = async (t, put = fake) => { const s = await sand(t); put(s); s.commit('有沉沒物理'); return s.branch('next'); };

test('物理的雜湊：驗收檔引用到的每一支都算，沒引用到的不算；換行符號不同不算改', async (t) => {
  const s = await start(t, (x) => fs.cpSync(path.join(ROOT, 'engine/ship'), path.join(x.dir, 'engine/ship'), { recursive: true })); const h = () => physicsHash(s.dir); const a = h(); assert.match(a, /^[0-9a-f]{16}$/); assert.equal(a, physicsHash(ROOT)); const f = path.join(s.dir, PHYS); const was = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, was.replace(/\n/g, '\r\n')); assert.equal(h(), a); fs.writeFileSync(f, `${was}// x\n`); assert.notEqual(h(), a); fs.writeFileSync(f, was); fs.writeFileSync(path.join(s.dir, 'engine/ship/flood/other.js'), 'export const x = 1;\n'); assert.equal(h(), a); fs.rmSync(path.join(s.dir, RUNNER)); assert.equal(h(), null);
});
test('物理只改註解：每一艘都重跑、結果相同，不用登記也不用簽；以前登記過的照樣算數，再跑一次 sinkcheck 只換雜湊', async (t) => {
  const s = await start(t); fake(s, 0, '// 只多一句註解\n'); let r = await s.check({ base }); assert.deepEqual(r.bad, []); assert.match(says(r), /重跑 9 格，沉法和改前相同.*沉沒物理這一筆改過，改前用合併前的物理/); assert.equal(row(r).kind === 'contract', false); assert.match(cli(s), /結果和改前不同 0 格/); assert.equal(reg(s).physics, physicsHash(s.dir)); assert.deepEqual((await s.check({ base })).bad, []);
  const b = await start(t); b.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); await b.write(); cli(b, REF); const first = reg(b); assert.deepEqual((await b.check({ base, body: signed(await b.check({ base })) })).bad, []); b.commit('登記過'); b.branch('after'); const c = twin(b, t); fake(c, 0, '// 註解\n'); r = await c.check({ base: 'next' }); assert.deepEqual(r.bad, []); assert.match(says(r), /登記的是別版物理跑的，結果相同，不擋/);
  execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', '--root', c.dir, '--base', 'next'], { stdio: 'pipe' }); assert.notEqual(reg(c).physics, first.physics); assert.equal(reg(c).physics, physicsHash(c.dir)); assert.ok(reg(c).runs.every((x) => x.same)); const d = await c.check({ base: 'next' }); assert.deepEqual(d.bad, []); assert.doesNotMatch(says(d), /別版物理/); assert.notEqual(row(d).kind, 'contract');
});
test('物理改了、結果有變：資料沒動也擋；跑 sinkcheck 登記、主控簽了含結果的代碼才放行；只簽名不夠', async (t) => {
  const s = await start(t); fake(s, 50); const r = await s.check({ base }); assert.match(row(r).items.join('\n'), /沉沒驗收（.*）和改前不同：left：x 200 秒 → x 250 秒/); assert.match(r.bad.join(), /沉沒物理改了，結果和改前或登記時不同，還沒有登記/); assert.match(r.bad.join(), /跑 npm run models -- sinkcheck fake-ship-a/); assert.match((await s.check({ base, body: signed(r) })).bad.join(), /還沒有登記/);
  assert.match(cli(s), /沉沒物理改過.*\n(.*\n)*.*fake-ship-a：重跑 9 格，結果和改前不同 9 格/); const n = await s.check({ base }); assert.equal(row(n).code, row(r).code); assert.match(n.bad.join(), /主控看過比對結果/); assert.deepEqual((await s.check({ base, body: signed(n) })).bad, []); s.edit(M, (m) => { m.sinkCheck.runs[0].after.sec = 200; }); assert.match((await s.check({ base, body: signed(n) })).bad.join(), /登記的沉沒驗收和重跑的不同/);
});
test('秒數只差一點（15 秒內、沉法相同）：不用簽。沒登記過的只說有幾格不同；登記過的要重新登記，不留給下一筆去擋', async (t) => {
  const s = await start(t); fake(s, 5); const r = await s.check({ base }); assert.deepEqual(r.bad, []); assert.match(says(r), /重跑 9 格，沉法和改前相同.*；差一點、不用簽：left 200 → 205 秒（.* 等 9 格/);
  const b = await start(t); b.edit(S, (p) => { p.counterFloodMaxM3 = 195; }); await b.write(); cli(b, REF); b.commit('登記過'); b.branch('after'); const c = twin(b, t); fake(c, 5); const n = await c.check({ base: 'next' }); assert.match(n.bad.join(), /登記的是別版沉沒物理跑的/); assert.match(n.bad.join(), /sinkcheck fake-ship-a/); assert.equal(row(n).code ?? null, null);
  execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', '--root', c.dir, '--base', 'next'], { stdio: 'pipe' }); assert.deepEqual((await c.check({ base: 'next' })).bad, []); c.commit('重新登記'); c.branch('unrelated'); assert.deepEqual((await c.check({ base: 'after' })).bad, []);
});
test('資料和物理同一筆一起改：改前用合併前的物理，差別不會抵掉', async (t) => {
  const s = await start(t); fake(s, 100); s.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); await s.write(); cli(s, REF); assert.deepEqual([...new Set(reg(s).runs.map((x) => `${x.before.sec} → ${x.after.sec}`))], ['200 → 200']);
  const b = await start(t); fake(b, 50); b.edit(S, (p) => { p.counterFloodMaxM3 = 210; }); await b.write(); cli(b); assert.deepEqual(reg(b).runs[0].changed, ['left：x 200 秒 → x 260 秒']); const r = await b.check({ base }); assert.deepEqual((await b.check({ base, body: signed(r) })).bad, []);
});
test('漏跑也補得回來：登記的是別版物理跑的、結果已經不同，下一筆模型的合併請求會擋', async (t) => {
  const s = await start(t); s.edit(S, (p) => { p.counterFloodMaxM3 = 100; }); await s.write(); cli(s, REF); const c = twin(s, t); fake(c, 50); c.commit('物理改了、沒有重跑就進了主線'); c.branch('later'); const r = await c.check({ base: 'next' }); assert.match(r.bad.join(), /登記的是別版沉沒物理跑的，登記的沉沒驗收和重跑的不同/); assert.match(r.bad.join(), /sinkcheck fake-ship-a/);
});
test('15 秒和登記時的那一份比，不是和上一筆比：每一筆各慢 7 秒，加起來超過 15 秒的那一筆就要主控看過；看過的那一份變成新的起點', async (t) => {
  let s = await start(t); s.edit(S, (p) => { p.counterFloodMaxM3 = 195; }); await s.write(); cli(s, REF); assert.equal(reg(s).runs[0].signed.sec, 200); s.commit('登記過');
  const step = async (sec, name) => { const from = name; s.branch(from); s = twin(s, t); fake(s, sec); execFileSync(process.execPath, [path.join(ROOT, 'tools/models/lib/cli.mjs'), 'sinkcheck', '--root', s.dir, '--base', from], { stdio: 'pipe' }); return (body = '') => s.check({ base: from, body }); };
  let go = await step(7, 'one'); let r = await go(); assert.deepEqual(r.bad, []); assert.match(says(r), /差一點、不用簽：left 200 → 202 秒/); assert.equal(reg(s).runs[0].signed.sec, 200); s.commit('一');
  go = await step(14, 'two'); r = await go(); assert.deepEqual(r.bad, []); assert.match(says(r), /left 200 → 209 秒/); s.commit('二');
  go = await step(21, 'three'); r = await go(); assert.match(row(r).items.join('\n'), /和登記時不同：left：x 200 秒 → x 216 秒/); assert.doesNotMatch(row(r).items.join('\n'), /和改前不同/); assert.match(r.bad.join(), /主控看過比對結果/); assert.deepEqual((await go(signed(r))).bad, []); assert.equal(reg(s).runs[0].signed.sec, 216); s.edit(M, (m) => { m.sinkCheck.runs[0].signed.ways[0].sec = 200; }); assert.match((await go(signed(r))).bad.join(), /登記的沉沒驗收和重跑的不同/);
  s.edit(M, (m) => { m.sinkCheck.runs[0].signed.ways[0].sec = 216; }); s.commit('三'); go = await step(28, 'four'); r = await go(); assert.deepEqual(r.bad, []); assert.match(says(r), /left 216 → 223 秒/);
});
test('每一艘船都要登記：新船沒登記就擋，登記了就過；repo 裡的每一艘都登記過、都有起點', async (t) => {
  const s = await start(t); fs.cpSync(s.at('models/sea/fake-ship-a'), s.at('models/sea/fake-new'), { recursive: true }); fs.cpSync(s.at('units/fake-ship-a'), s.at('units/fake-new'), { recursive: true }); for (const f of ['models/sea/fake-new/spec.json', 'units/fake-new/unit.json']) if (fs.existsSync(s.at(f))) s.edit(f, (p) => JSON.parse(JSON.stringify(p).replaceAll('fake-ship-a', 'fake-new'))); fs.rmSync(s.at('models/sea/fake-new/meta.json'), { force: true });
  await s.write(); const r = await s.check({ base }); assert.match(r.bad.join('\n'), /fake-new：這艘船還沒有登記沉沒驗收/); assert.doesNotMatch(r.bad.join('\n'), /fake-ship-a：這艘船/); cli(s, '_fake.fake-new'); assert.deepEqual((await s.check({ base })).bad.filter((x) => /沉沒驗收/.test(x)), []);
  const R = new Repo(ROOT); for (const e of R.models.values()) if (R.unitsOf(e).some((u) => fs.existsSync(path.join(u.dir, 'sink.json')))) { const c = R.json(e, 'meta.json').sinkCheck; assert.ok(c, `${e.ref} 沒有登記沉沒驗收：跑 npm run models -- sinkcheck ${e.id}`); assert.ok(c.runs.every((x) => x.signed), e.ref); }
});
