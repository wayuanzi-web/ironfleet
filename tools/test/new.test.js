'use strict';
// 產生器：交辦單對出的做法簿條號、方塊替身
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { tree } = require('../check/test/_tree.js');
const { task, practices, match } = require('../new-task.js');
const { write, needId } = require('../new-lib.js');
const { glb } = require('../check/budget.js');
const { modelJoints } = require('../check/joints.js');
const TOOLS = path.join(__dirname, '..');

const bp = (id, 適用, 狀態, 必照, body = '內容') => ({ [`docs/practices/${id}.md`]: `---\nid: ${id}\n一句話: ${id} 的重點\n適用: ${適用}\n狀態: ${狀態}\n必照: ${必照}\n---\n${body}\n` });
const BOOK = {
  'docs/practices/VERSION': '7\n',
  ...bp('BP-SEA-001', 'models/sea/**', '生效', '是', '船的作法全文'), ...bp('BP-SEA-002', 'engine/ship/**', '生效', '否'),
  ...bp('BP-AIR-001', 'models/air/**', '生效', '是'), ...bp('BP-SEA-003', 'models/sea/**', '停用', '是'),
  ...bp('BP-GEN-001', 'packs/**、modes/**', '生效', '否'), ...bp('BP-FX-001', 'engine/fx/**', '試行', '是'),
};
// 人工對照：先看適用與狀態，自己寫下每一組該照哪幾條
const BY_HAND = [
  [['packs/pacific/models/sea/a-1944/'], ['BP-GEN-001', 'BP-SEA-001']],
  [['engine/ship/'], ['BP-SEA-002']],
  [['engine/'], ['BP-SEA-002']],
  [['packs/pacific/models/'], ['BP-AIR-001', 'BP-GEN-001', 'BP-SEA-001']],
  [['modes/raid/', 'engine/ship/sink.js'], ['BP-GEN-001', 'BP-SEA-002']],
  [['docs/history/'], []],
];
test('交辦單：對出的條號和人工對照相同', () => tree(BOOK, (d) => {
  const { no, list } = practices(d);
  assert.strictEqual(no, 7);
  for (const [only, want] of BY_HAND) assert.deepStrictEqual(match(list, only).map((p) => p.id), want, only.join());
}));
test('交辦單：必照與建議分開、附全文、別人的資料夾會提醒、從工作項抄', () => tree({ ...BOOK, 'm.md': '| 9-9 | **做船**。細節 | 22 | 模型 | 1-1 | 要審 3 | Opus 高 | 要會沉 | 中 | 5 |\n' }, (d) => {
  const t = task({ root: d, id: '9-9', lane: '22', title: '船', only: ['packs/pacific/models/sea/a/', 'engine/ship/'], manual: path.join(d, 'm.md') });
  for (const w of ['第 7 號', '必照：BP-SEA-001；', '建議：BP-GEN-001、BP-SEA-002', '船的作法全文', 'engine/ship/（', '驗收：要會沉', '停損：5', '請審：#編號，9-9']) assert.ok(t.includes(w), `少了「${w}」：\n${t}`);
}));
test('交辦單：做法簿還沒建立時寫第 0 號', () => tree({}, (d) => assert.match(task({ root: d, id: '1', lane: '08', title: 'x', only: ['tools/'] }), /第 0 號/)));

const make = (cwd, ...a) => spawnSync(process.execPath, [path.join(TOOLS, 'new-model.js'), ...a], { cwd, encoding: 'utf8' });
const ARGS = ['--proxy', '--pack', 'zone', '--target', '5'];
for (const [kind, size] of [['sea', [100, 12, 20]], ['air', [18, 13, 5]], ['land', [6, 3, 2.5]]]) {
  test(`方塊替身：${kind} 的接點命名過檢查，外框就是給的尺寸`, () => tree({}, (d) => {
    const r = make(d, ...ARGS, '--kind', kind, '--id', 'a-1944', '--size', size.join(','));
    assert.strictEqual(r.status, 0, r.stderr);
    const { json } = glb(fs.readFileSync(path.join(d, 'out/proxy/a-1944.glb')));
    const names = json.nodes.slice(1).map((n) => n.name);
    assert.deepStrictEqual(modelJoints(names, { proxy: true }), []);
    const box = [0, 1, 2].map((k) => {
      const e = json.nodes.filter((n) => n.mesh !== undefined).map((n) => { const a = json.accessors[json.meshes[n.mesh].primitives[0].attributes.POSITION]; return [n.translation[k] + a.min[k], n.translation[k] + a.max[k]]; });
      return Math.max(...e.map((x) => x[1])) - Math.min(...e.map((x) => x[0]));
    });
    [size[1], size[2], size[0]].forEach((want, k) => assert.ok(Math.abs(box[k] - want) < 0.01, `第 ${k} 軸 ${box[k]}，應該是 ${want}`));
    const spec = JSON.parse(fs.readFileSync(path.join(d, `packs/zone/models/${kind}/a-1944/spec.json`), 'utf8'));
    assert.deepStrictEqual([spec.level, spec.targetLevel, spec.flags.proxy], [1, 5, true]);
  }));
}
test('方塊替身：已經有的不蓋掉，寫錯的參數會說', () => tree({ 'packs/zone/models/sea/a/spec.json': '原本的' }, (d) => {
  const r = make(d, ...ARGS, '--kind', 'sea', '--id', 'a', '--size', '9,9,9');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /已經有了/);
  assert.strictEqual(fs.readFileSync(path.join(d, 'packs/zone/models/sea/a/spec.json'), 'utf8'), '原本的');
  assert.ok(!fs.existsSync(path.join(d, 'out')));
  for (const bad of [['--kind', 'boat', '--id', 'b', '--size', '9,9,9'], ['--kind', 'sea', '--id', 'B', '--size', '9,9,9'], ['--kind', 'sea', '--id', 'b', '--size', '9,9'], ['--kind', 'sea', '--id', 'b', '--size', '9,9,9', '--zones', '9'], ['--what', 'x']]) assert.strictEqual(make(d, ...ARGS, ...bad).status, 1, bad.join(' '));
}));
test('產生器的底：不寫到 repo 外面、代號格式', () => tree({}, (d) => {
  assert.throws(() => write(d, { '../x.json': {} }), /不在 repo/);
  assert.throws(() => needId('../a'), /代號/);
}));
test('交辦單沒給手冊檔就從工作清單抄；清單沒有的留空格', () => {
  const root = path.join(__dirname, '../..');
  const text = task({ root, id: '1-10', lane: '01', title: '試', only: ['modes/strike/'] });
  assert.match(text, /審核：要審（3）/);
  assert.match(text, /條件：.*1-7b/);
  assert.match(task({ root, id: '99-1', lane: '01', title: '試', only: ['modes/strike/'] }), /做什麼：（照工作項那一列/);
});
