// 鎖住以後：改名、刪除、改預設、收窄都要擋；加選填的、放寬的要過。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { accepts, check, compare, snapshot, hash } = require('../format/lock.js');

const base = snapshot();
/** 把現在的格式改一下，當成鎖住以後有人動了欄位表 */
const after = (edit) => { const now = structuredClone(base); edit(now); return compare(base, now); };
const unit = (now) => now.objects.兵器表;

test('什麼都沒改：不擋', () => assert.deepEqual(compare(base, snapshot()), { bad: [], notes: [] }));
test('改名一格、刪一格、改預設、改必填、改版號：各自擋下，說出是哪一格', () => {
  const bad = (edit, re) => { const r = after(edit).bad; assert.equal(r.length, 1, r.join('\n')); assert.match(r[0], re); };
  bad((x) => { delete unit(x).draft; unit(x).draftM = [{ k: 'num' }, '選', '—']; }, /〔兵器表〕draft 不見了（改名也算）/);
  bad((x) => { delete x.objects.戰役檔.scaleNote; }, /〔戰役檔〕scaleNote 不見了/);
  bad((x) => { x.objects.包.needs[2] = '`[]`'; }, /〔包〕needs 預設從/);
  bad((x) => { x.objects.包.needs[1] = '必'; }, /必填從「選」改成「必」/);
  bad((x) => { x.versions.unit = 0; }, /退回/);
  bad((x) => { delete x.conditions.sink.group; }, /條件 sink\.group/);
  bad((x) => { delete x.commands.attack.releaseM; }, /命令 attack\.releaseM/);
  bad((x) => { delete x.anchors.gun_; }, /接點 gun_/);
});
test('型別：收窄、換單位擋；放寬過', () => {
  const type = (old, now) => accepts(now, old);
  assert.equal(type({ k: 'num', a: '0', b: 'Infinity' }, { k: 'num', a: '-Infinity', b: 'Infinity' }), true);
  assert.equal(type({ k: 'num', a: 0, b: 10 }, { k: 'num', a: 0, b: 5 }), false);
  assert.equal(type({ k: 'num', a: 0, b: 360, u: 'deg' }, { k: 'num', a: 0, b: 360, u: 'rad' }), false);
  assert.equal(type({ k: 'en', v: ['a', 'b'] }, { k: 'en', v: ['c', 'b', 'a'] }), true);
  assert.equal(type({ k: 'en', v: ['a', 'b'] }, { k: 'en', v: ['a'] }), false);
  assert.equal(type({ k: 'str' }, { k: 'or', t: [{ k: 'str' }, { k: 'nul' }] }), true);
  assert.equal(type({ k: 'or', t: [{ k: 'str' }, { k: 'nul' }] }, { k: 'str' }), false);
  assert.equal(type({ k: 'list', t: { k: 'str' }, min: 1, max: 'Infinity' }, { k: 'list', t: { k: 'str' }, min: 0, max: 'Infinity' }), true);
});
test('加選填格、加一種物件、加條件：過，新格只列出；加必填格：擋', () => {
  const r = after((x) => { unit(x).paint = [{ k: 'str' }, '選', '—']; x.objects.新的 = {}; x.conditions.brandnew = {}; });
  assert.deepEqual(r.bad, []);
  assert.deepEqual(r.notes, ['格式多了〔兵器表〕paint']);
  assert.match(after((x) => { unit(x).paint = [{ k: 'str' }, '必', '—']; }).bad[0], /新的必填格/);
});
test('清單被手改過看得出來', () => {
  const hand = structuredClone(base);
  delete hand.objects.包.needs;
  assert.match(compare(hand, base).bad[0], /手改過/);
  assert.equal(hash(base), base.hash);
});
test('現在的格式和 engine/LOCKED.json 合得起來（還沒鎖就沒有東西比）', () => assert.deepEqual(check(path.join(__dirname, '../../..')).bad, []));
test('條件、命令、接點的規則與預設也鎖：共用參數、打中的篩選、要守、必填、射界、高度、貼水、外圈', () => {
  const bad = (edit, re) => { const r = after(edit).bad; assert.equal(r.length, 1, r.join('\n') || String(re)); assert.match(r[0], re); };
  bad((x) => { delete x.common.within; }, /共用的參數 within 不見了/);
  bad((x) => { delete x.hits.withinM; }, /打中的篩選 withinM 不見了/);
  bad((x) => { for (const t of x.hits.angleDeg.t) t.u = 'rad'; }, /angleDeg 型別或單位改了/);
  bad((x) => { x.conditionRules.sink.hits = false; }, /條件 sink 不再收打中的篩選/);
  bad((x) => { x.conditionRules.protect.hold = 'no'; }, /條件 protect 「要守」/);
  bad((x) => { x.conditionRules.sink.wait = null; }, /條件 sink 「在等什麼」/);
  bad((x) => { x.conditionRules.t.bare = false; }, /條件 t 不再收直接寫秒數/);
  bad((x) => { x.commandMust.attack.push('weapon'); }, /命令 attack\.weapon 變成必填/);
  bad((x) => { x.anchors.gun_.more.arcDeg = 60; }, /接點 gun_\.arcDeg 預設從 120 改成 60/);
  bad((x) => { x.anchors.obs_.up = 20; }, /接點 obs_ 預設高度從 2 改成 20/);
  bad((x) => { x.anchors.moor_.snap = 'ground'; }, /接點 moor_ 預設從貼 water 改成貼 ground/);
  bad((x) => { x.outer = x.outer.filter((k) => k !== 'spawn_'); }, /外圈 spawn_ 不再准放/);
  bad((x) => { x.reserved.push('boss'); }, /保留的名字 boss/);
  assert.deepEqual(after((x) => { x.common.fresh = { k: 'bool' }; x.hits.fresh = { k: 'bool' }; x.outer.push('gun_'); x.anchors.pad_.more.fresh = 1; x.conditionRules.cleared.hits = true; x.commandMust.attack = []; }).bad, []);
});
