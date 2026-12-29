'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { check, one, refs } = require('./fx.check.js');
const VOCAB = require('./vocab.json');
const ROOT = path.join(__dirname, '../../..'), IDS = new Set(VOCAB.ids), good = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/common/fx/blast.he/fx.json'), 'utf8'));

test('repo 裡的效果檔全部過，登記 95 個', () => { assert.deepEqual(check(ROOT).bad, []); assert.equal(VOCAB.ids.length, 95); assert.equal(IDS.size, 95); });
test('一格寫錯就說得出是哪一格', () => {
  const cases = [
    [(s) => { s.id = 'blast.x'; }, /id 是/], [(s) => { s.family = 'fire'; }, /family/], [(s) => { s.reads = ['medium']; }, /chargeKg/], [(s) => { s.sound = 'bang'; }, /聲音 bang/], [(s) => { s.drive.by = 'kg'; }, /大小來源/],
    [(s) => { s.drive.def = 0; }, /drive\.def/], [(s) => { delete s.drive; }, /沒有 drive/], [(s) => { s.then = ['smoke.none']; }, /smoke\.none 不存在/], [(s) => { s.then = ['blast.he']; }, /接著演自己/], [(s) => { s.looks.water.when.medium = ['sea']; }, /介質 sea/],
    [(s) => { s.looks.hard.when.mat = ['iron']; }, /材質 iron/], [(s) => { s.looks.water.parts = []; }, /looks\.water 沒有零件/], [(s) => { s.parts[0].p = 'boom'; }, /零件 boom/], [(s) => { delete s.looks.water.when; }, /沒有 when/], [(s) => { s.moved = { 'blast.old': 'blast.gone' }; }, /blast\.gone/],
  ];
  assert.deepEqual(one('blast.he', good(), IDS), []); for (const [spoil, want] of cases) { const s = good(); spoil(s); const bad = one('blast.he', s, IDS); assert.equal(bad.length, 1, String(want)); assert.match(bad[0], want); }
});
test('少一個檔、多一個沒登記的、預設表指錯，都會紅', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-')), to = path.join(tmp, 'packs/common/fx'); fs.cpSync(path.join(ROOT, 'packs/common/fx'), to, { recursive: true });
  try {
    fs.rmSync(path.join(to, 'glow.star'), { recursive: true }); fs.cpSync(path.join(to, 'glow.far'), path.join(to, 'glow.new'), { recursive: true }); const d = path.join(to, 'defaults.json'); fs.writeFileSync(d, fs.readFileSync(d, 'utf8').replaceAll('"blast.rocket"', '"blast.gone"'));
    const { bad } = check(tmp); for (const want of [/glow\.star 沒有檔/, /glow\.new 沒有登記/, /不存在的 blast\.gone/]) assert.ok(bad.some((b) => want.test(b)), String(want));
  } finally { fs.rmSync(tmp, { recursive: true }); }
});
test('預設表的編號找得齊；還沒有效果檔的 repo 不會紅', () => { const got = []; refs({ a: [{ id: 'blast.he' }], b: 'fire.ship', note: '說明 fire.ship' }, (x) => got.push(x)); assert.deepEqual(got, ['blast.he', 'fire.ship']); assert.deepEqual(check(os.tmpdir()), { bad: [], notes: [] }); });
