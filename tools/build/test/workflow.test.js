'use strict';
// 合併前檢查的流程檔有沒有把分好的每一份都接上。分法本身在 parts.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { plan } = require('../parts.js');
const ROOT = path.resolve(__dirname, '../../..');
const Y = fs.readFileSync(path.join(ROOT, '.github/workflows/check.yml'), 'utf8');
const jobs = Object.fromEntries([...Y.slice(Y.indexOf('\njobs:\n')).matchAll(/\n {2}(\w+):\n([^]*?)(?=\n {2}\w+:\n|$)/g)].map((m) => [m[1], m[2]]));

test('流程檔：parts.js 分出來的每一份都有一台在跑，不多不少', () => {
  const on = (n) => /\n {8}part: \[(.+)\]\n/.exec(jobs[n])[1].split(', ');
  const all = Object.keys(plan(ROOT));
  assert.deepStrictEqual(on('tests').sort(), ['static', ...all.filter((p) => !p.startsWith('models-'))].sort());
  assert.deepStrictEqual(on('models_tests').sort(), all.filter((p) => p.startsWith('models-')).sort());
  for (const n of ['tests', 'models_tests']) assert.match(jobs[n], /run: node tools\/build\/parts\.js run \$\{\{ matrix\.part \}\}\n/);
  assert.match(jobs.tests, /if: matrix\.part == 'static'\n {8}run: node tools\/build\/parts\.js steps check\n/);
  assert.match(jobs.models, /run: node tools\/build\/parts\.js steps check:models\n/);
});
test('流程檔：check 等每一個前置工作，而且最後一定把關、一定對帳', () => {
  const needs = /\n? {4}needs: \[(.+)\]\n/.exec(jobs.check)[1].split(', ');
  assert.deepStrictEqual(needs.sort(), Object.keys(jobs).filter((n) => !['check', 'record', 'models_publish'].includes(n)).sort());
  assert.match(jobs.check, /run: node tools\/build\/gate\.js tests\n/);
  assert.match(jobs.check, /run: node tools\/build\/parts\.js ran out\/ran-all "\$MODELS"\n {8}env:\n {10}MODELS: \$\{\{ needs\.changes\.outputs\.models \}\}\n/);
  // 公開要等模型測試也過；沒推成不算失敗的只有公開那一步
  assert.match(jobs.models_publish, /needs: \[changes, models, models_tests\]\n[^]*gate\.js models models_tests\n[^]*npm run models -- publish\n/);
  assert.strictEqual(Y.match(/continue-on-error/g).length, 1);
});
test('流程檔：每一台併的都是 changes 認定的那一筆主線', () => {
  assert.match(jobs.changes, /main: \$\{\{ steps\.main\.outputs\.sha \}\}/);
  for (const n of ['tests', 'models_tests', 'models', 'content', 'check']) assert.match(jobs[n], /\n {6}MAIN_SHA: \$\{\{ needs\.changes\.outputs\.main \}\}\n/, n);
});
test('流程檔：故意弄壞的樣本平常一個都不會動到', () => {
  assert.match(Y, /default: none/);
  const used = [...new Set([...Y.matchAll(/inputs\.sample (?:==|!=) '(\w+)'/g)].map((m) => m[1]))].sort();
  assert.deepStrictEqual(used, /options: \[none, (.+)\]/.exec(Y)[1].split(', ').sort());
});
