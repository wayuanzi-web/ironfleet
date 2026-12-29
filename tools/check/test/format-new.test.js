// 產生器：做出來的檔直接過草稿檢查；不蓋掉已經有的。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { open, checkOne } = require('../format/pack.js');
const { json, walk } = require('../lib.js');
const battle = require('../../new-battle.js');
const unit = require('../../new-unit.js');
const mode = require('../../new-mode.js');
const words = require('../../new-text.js');
const { write } = require('../../new-lib.js');
const pub = require('../public.js');
const ROOT = path.join(__dirname, '../../..');
const fake = (f) => json(ROOT, `packs/_fake/${f}.json`);
const wrong = (files) => { const w = open(ROOT, { over: files }); return Object.keys(files).flatMap((f) => checkOne(w, f)?.report.list.filter((x) => x.level === 'bad').map((x) => `${f} ${x.path} ${x.say}`) ?? []); };
/** 只有假內容包與共用包的暫存資料夾 */
const tree = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-'));
  for (const f of walk(ROOT, 'packs').filter((x) => /^packs\/(_fake|common\/(rules|lang))\/.*\.json$/.test(x))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)); }
  try { return run(dir); } finally { fs.rmSync(dir, { recursive: true }); }
};

const WHO = { strike: ['big-iron', 'dart', 'old-swan', 'dash'], air: ['fat-goose', 'needle', 'needle', 'dash'], sub: ['peace-boat', 'dart', 'fish', 'fish'], gunnery: ['second-iron', 'dart', 'dart', 'dart'], landing: ['stump', 'stump', 'five-hats', 'five-hats'], bombing: ['stump', 'stump', 'fat-goose', 'dash'], armor: ['crab', 'crab', 'crab', 'crab'] };
const args = (play, more) => {
  const [target, guards, historic, breakthrough] = WHO[play].map((x) => `_fake.${x}`);
  return { pack: '_fake', id: 'made-1944', scene: '9甲', date: '1944-01-02', play, main: target, guards, historic, breakthrough, terrain: battle.PLAYS[play].land ? 'dot' : undefined, terrainKm: battle.PLAYS[play].land ? 12 : undefined, anchors: fake('terrain/dot/anchors'), classOf: (u) => fake(`units/${u.split('.')[1]}/unit`).class, ...more };
};
test('新戰役：七種玩法、有史實與假想的，骨架都沒有會擋的', () => {
  assert.deepEqual(Object.keys(battle.PLAYS).sort(), Object.keys(WHO).sort());
  for (const play of Object.keys(WHO)) for (const more of [{}, { historic: undefined }]) assert.deepEqual(wrong(battle.make(args(play, more))), [], play);
});
test('新戰役：少寫的說清楚；鎖住的場自己標 locked', () => {
  assert.throws(() => battle.make(args('strike', { breakthrough: '' })), /每一場都有穿越/);
  assert.throws(() => battle.make(args('landing', { terrain: '' })), /要有場景/);
  assert.throws(() => battle.make(args('strike', { scene: 'one' })), /場次編號/);
  assert.equal(Object.values(battle.make(args('strike', { locked: true })))[0].tier, 'locked');
});
test('新兵器、新武器：每一種都過，沒查證的全部列出來', () => {
  for (const kind of unit.KINDS) {
    const files = unit.make({ pack: '_fake', id: 'made', kind });
    assert.deepEqual(wrong(files), [], kind);
    const [j] = Object.values(files);
    assert.deepEqual(j.sources, []);
    if (j.move) assert.ok(j.assumed.includes('move'));
  }
  assert.throws(() => unit.make({ pack: '_fake', id: 'made', kind: 'tank', like: fake('units/dart/unit') }), /不同類/);
  assert.equal(Object.values(unit.make({ pack: '_fake', id: 'made', kind: 'destroyer', like: fake('units/dart/unit') }))[0].tons, 2200);
});
test('新玩法：格式過、接口過、測試寫好；七種以外的不收', () => {
  const files = mode.make({ id: 'strike', seats: ['air'], needs: ['sea'], conditions: ['sink', 'hit'] });
  assert.deepEqual(wrong({ 'packs/_fake/modes/strike/mode.json': files['modes/strike/mode.json'] }), []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mode-'));
  try {
    for (const f of ['engine/public.d.ts', 'engine/CONTRACT.md']) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)); }
    write(dir, files);
    assert.deepEqual(pub.check(dir, []).bad, []);
  } finally { fs.rmSync(dir, { recursive: true }); }
  assert.throws(() => mode.make({ id: 'duel', seats: ['air'], conditions: ['hit'] }), /沒有 duel/);
});
test('補語言檔：缺的先放待填，完整檢查還是擋；開另一種語言，帶入都對得上', () => tree((dir) => {
  const f = 'packs/_fake/campaigns/small-island.json';
  const lang = 'packs/_fake/lang/zh-TW/small-island.json';
  const old = json(dir, lang);
  const { 'island.scale.none': _, 'small-island.star.breakthrough.2': __, ...less } = old;
  fs.writeFileSync(path.join(dir, lang), JSON.stringify(less));
  const r = words.fill(dir, f);
  assert.deepEqual([r.file, r.added.sort()], [lang, ['island.scale.none', 'small-island.star.breakthrough.2']]);
  assert.equal(words.fill(dir, f).added.length, 0);
  assert.ok(checkOne(open(dir), f).report.list.some((x) => x.level === 'full' && /待填/.test(x.say)));
  const en = words.translate(dir, 'packs/_fake/lang/zh-TW/mixed-sea.json', 'en');
  assert.deepEqual(checkOne(open(dir), en.file).report.list.filter((x) => x.level === 'bad'), []);
}));
test('新戰役：不准連殺的場次自己關掉；純海面空襲半徑 40 公里，有場景的不變', () => {
  const of = (play, more) => Object.values(battle.make(args(play, more)))[0];
  assert.equal(of('strike', { scene: '11乙' }).rampage.combo, false);
  assert.equal(of('strike').rampage.combo, undefined);
  assert.equal(of('strike').segments[0].world.radiusKm, 40);
  assert.equal(of('air').segments[0].world.radiusKm, 25);
});
test('骨架與假內容包坐的座位，座位檔都在', () => {
  const lost = (r) => r.report.list.filter((x) => /還沒有這個座位檔/.test(x.say)).map((x) => `${x.path} ${x.say}`);
  for (const play of Object.keys(WHO)) { const files = battle.make(args(play)); const f = Object.keys(files)[0]; assert.deepEqual(lost(checkOne(open(ROOT, { over: files }), f)), [], play); }
  const w = open(ROOT);
  for (const f of w.files.filter((x) => /^packs\/_fake\/(campaigns|units)\//.test(x) && /(unit|campaigns\/[^/]+)\.json$/.test(x))) assert.deepEqual(lost(checkOne(w, f)), [], f);
});
