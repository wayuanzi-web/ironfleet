import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSave } from '../../engine/save/index.js';
import { memoryVault } from '../../engine/save/db.js';
import { makeTwice, open, seal } from '../../engine/save/twice.js';
import { DEFAULTS, lift } from '../../engine/save/settings.js';
import { crc } from '../../engine/save/text.js';
const shelf = () => { const m = new Map(); return { m, full: false, getItem: k => m.get(k) ?? null, setItem(k, v) { if (this.full) throw Error('quota'); m.set(k, String(v)); }, removeItem: k => m.delete(k) }; };
const rec = (o = {}) => ({ key: 'a|x', arms: 'historic', rampage: 0, stars: 1, score: 10, ammo: null, assists: [], challenges: [], fictional: false, engine: '1', at: '2000-01-01', ...o });
const state = (o = {}) => ({ engine: 'e1', schema: 1, content: 'c1', step: 5, setup: { seg: 's' }, bytes: new Uint8Array(5000).map((_, i) => i % 7), ...o });
const rig = (o = {}) => { const s = o.shelf || shelf(), v = o.vault || memoryVault(), fails = []; return { s, v, fails, st: openSave({ preview: false, engine: 'e1', schema: 1, content: () => 'c1', shelf: s, vault: v, onFail: w => fails.push(w), ...o }) }; };

test('全新的手機：自動、畫質優先、經典版面', () => { const { st } = rig(); const v = st.settings(); assert.deepEqual(v, DEFAULTS); assert.equal(v.view.quality, 'auto'); assert.equal(v.view.prefer, 'quality'); assert.equal(v.control.airLayout, 'classic'); });
test('設定：改了立刻生效、重開還在、不認得的欄位留著、壞掉的那一格用預設', () => {
  const { s, st } = rig(); st.setSettings({ view: { quality: 'low' }, volume: { sfx: 1 } }); let v = rig({ shelf: s }).st.settings(); assert.equal(v.view.quality, 'low'); assert.equal(v.view.font, DEFAULTS.view.font); assert.equal(v.volume.sfx, 1);
  const raw = JSON.parse(s.m.get('ironfleet_set_main')); raw.view.fromFuture = 7; raw.volume = 'x'; raw.access.lessFlash = true; s.m.set('ironfleet_set_main', JSON.stringify(raw)); v = rig({ shelf: s }).st.setSettings({ hints: 'full' });
  assert.equal(v.view.fromFuture, 7); assert.deepEqual(v.volume, DEFAULTS.volume); assert.equal(v.access.lessFlash, true); s.m.set('ironfleet_set_main', '{壞'); assert.deepEqual(rig({ shelf: s }).st.settings(), DEFAULTS);
});
test('版本升級：一版一版升；比這一版新的、缺一步的不硬讀', () => {
  const up = { 1: o => ({ ...o, b: o.a * 2 }), 2: o => ({ ...o, c: 1 }) }; assert.deepEqual(lift({ v: 1, a: 2 }, 3, up), { v: 3, a: 2, b: 4, c: 1 }); assert.equal(lift({ v: 4 }, 3, up), null); assert.equal(lift({ v: 1 }, 3, { 2: up[2] }), null); assert.equal(lift(null, 1, {}), null);
});
test('戰績：同一個鍵只留最好的，次數照算', () => {
  const { s, st } = rig(); st.addRecord(rec({ stars: 2, score: 5 })); st.addRecord(rec({ stars: 1, score: 99 })); st.addRecord(rec({ stars: 2, score: 8 })); st.addRecord(rec({ key: 'b' }));
  const t = rig({ shelf: s }).st; assert.equal(t.records().length, 2); assert.equal(t.records().find(r => r.key === 'a|x').score, 8); assert.equal(t.times('a|x'), 3); assert.equal(t.times('constructor'), 0);
});
test('兩格輪流寫：寫到一半切斷，還原上一份', () => {
  const s = shelf(); for (let cut = 0; cut < 18; cut++) { const w = makeTwice(s, 'z'); w.put({ k: 1 }); w.put({ k: 2 }); const last = seal(+open([...s.m.values()].sort((a, b) => open(b).n - open(a).n)[0]).n + 1, { k: 3 }); assert.ok(cut < last.length); const older = ['z.a', 'z.b'].sort((a, b) => open(s.m.get(a)).n - open(s.m.get(b)).n)[0]; s.m.set(older, last.slice(0, cut)); assert.deepEqual(makeTwice(s, 'z').first, { k: 2 }); s.m.clear(); }
  assert.equal(open(seal(3, { a: 1 }).replace('"a":1', '"a":2')), null); assert.equal(makeTwice(null, 'z').put(1), false);
});
test('存不進去：這次照樣有效，不丟例外，說一聲', async () => {
  const s = shelf(), dead = { getAll: async () => { throw Error(); }, write: async () => { throw Error(); } }, { st, fails } = rig({ shelf: s, vault: dead }); s.full = true;
  assert.equal(st.setSettings({ hints: 'full' }).hints, 'full'); st.addRecord(rec()); st.setProgress({ a: 1 }); assert.equal(st.records().length, 1); assert.equal(await st.putBattle('auto-a', state()), false); assert.equal(await st.putRun({ path: [] }), false); assert.equal((await st.getBattle('auto-a')).save, null); assert.equal((await st.getRun()).run, null); await st.clearBattle();
  assert.deepEqual([...new Set(fails)].sort(), ['battle', 'progress', 'records', 'run', 'settings']);
});
test('交戰存檔：原樣拿回來；引擎、格式、內容任一不同、過了七天、壞掉，各說各的原因', async () => {
  let t = 1e12; const r = rig({ now: () => t }), a = state(); assert.equal((await r.st.getBattle('auto-a')).why, 'none'); assert.ok(await r.st.putBattle('auto-a', a)); const got = await r.st.getBattle('auto-a'); assert.equal(got.why, ''); assert.deepEqual(got.save, a);
  const as = o => rig({ vault: r.v, now: () => t, ...o }).st.getBattle('auto-a').then(x => (assert.equal(x.save, null), x.why)); assert.equal(await as({ engine: 'e2' }), 'engine'); assert.equal(await as({ schema: 2 }), 'schema'); assert.equal(await as({ content: () => 'c2' }), 'content');
  t += 8 * 864e5; assert.equal((await r.st.getBattle('auto-a')).why, 'expired'); t -= 8 * 864e5; const [row] = await r.v.getAll(['auto-a']); row.zip = row.zip.slice(0, 20); await r.v.write({ 'auto-a': row }, []); assert.equal((await r.st.getBattle('auto-a')).why, 'broken');
});
test('接著打：比較新的 → 另一份 → 這一段的開頭 → 只剩整場紀錄；走一步就清掉三格', async () => {
  const { st, v } = rig(); assert.equal((await st.latest()).why, 'none'); await st.putRun({ path: [1] }); await st.putBattle('seg-start', state({ step: 0 })); await st.putBattle('auto-a', state({ step: 10 })); await st.putBattle('auto-b', state({ step: 20 }));
  const hurt = async k => { const [r] = await v.getAll([k]); r.sum = 'x'; await v.write({ [k]: r }, []); }; let l = await st.latest(); assert.equal(l.save.step, 20); assert.deepEqual(l.run, { path: [1] });
  await hurt('auto-b'); assert.equal((await st.latest()).save.step, 10); await hurt('auto-a'); assert.equal((await st.latest()).from, 'seg-start'); await hurt('seg-start'); l = await st.latest(); assert.equal(l.save, null); assert.equal(l.why, 'broken'); assert.deepEqual(l.run, { path: [1] });
  await st.putBattle('auto-a', state()); await st.putRun({ path: [1, 2] }); assert.equal((await st.getBattle('auto-a')).why, 'none'); await st.clearBattle(); assert.equal((await st.getRun()).run, null);
});
test('壓縮到一半，整場紀錄往前走了：舊的存檔不可以寫進去', async () => {
  const { st } = rig(), p = st.putBattle('auto-a', state()), q = st.putRun({ path: [2] }); assert.equal(await p, false); await q; assert.equal((await st.getBattle('auto-a')).why, 'none');
});
test('備份碼：匯出、清空、匯入以後逐字相同', async () => {
  const { st } = rig(); st.setSettings({ hints: 'full' }); st.addRecord(rec()); st.addRecord(rec({ key: '中文|鍵', stars: 3 })); st.setProgress({ learned: ['a'], n: 3 }); const code = await st.exportCode(); assert.match(code, /^IF1\.[\w-]+\.[0-9a-f]{8}$/);
  const b = rig().st; assert.equal(await b.importCode(` ${code.slice(0, 20)}\n${code.slice(20)} `), ''); assert.equal(await b.exportCode(), code); assert.deepEqual(b.records(), st.records());
});
test('備份碼：逐筆取好的，不整個蓋掉；壞的、比較新的、不是的，一格都不動', async () => {
  const a = rig().st; a.addRecord(rec({ stars: 3 })); a.addRecord(rec({ key: 'b', stars: 1 })); a.setProgress({ learned: ['x'], n: 1, ok: true }); const code = await a.exportCode();
  const r = rig(), b = r.st; b.addRecord(rec({ stars: 1 })); b.addRecord(rec({ key: 'b', stars: 2 })); b.addRecord(rec({ key: 'c' })); b.setProgress({ learned: ['y'], n: 5, ok: false }); const was = [...r.s.m];
  for (const [c, why] of [['', 'not-code'], ['hello', 'not-code'], ['IF2.abc.123', 'newer'], [code.slice(0, -1), 'broken'], [code.replace(/.(?=\.[0-9a-f]+$)/, c => (c === 'A' ? 'B' : 'A')), 'broken'], [`IF1.aGk.${crc('aGk')}`, 'broken']]) { assert.equal(await b.importCode(c), why, c); assert.deepEqual([...r.s.m], was); }
  assert.equal(await b.importCode(code), ''); assert.deepEqual(Object.fromEntries(b.records().map(x => [x.key, x.stars])), { 'a|x': 3, b: 2, c: 1 }); const p = b.progress(); assert.deepEqual(p.learned, ['y', 'x']); assert.equal(p.n, 5); assert.equal(p.ok, true);
});
test('試玩頁和正式版：同一個地方各存各的，名字都在自己的開頭底下', async () => {
  const s = shelf(), a = rig({ shelf: s }).st, b = rig({ shelf: s, preview: true }).st; a.setSettings({ hints: 'full' }); a.addRecord(rec()); b.setSettings({ hints: 'alert' }); b.setProgress({ z: 1 });
  assert.equal(rig({ shelf: s }).st.settings().hints, 'full'); assert.equal(rig({ shelf: s, preview: true }).st.settings().hints, 'alert'); assert.equal(rig({ shelf: s, preview: true }).st.records().length, 0); assert.ok([...s.m.keys()].every(k => /^ironfleet_(pv_)?(set|rec|prog)_main(\.[ab])?$/.test(k)), [...s.m.keys()].join());
});
