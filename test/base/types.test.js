// 不碰畫面函式庫的那幾支，用嚴格模式查一次型別，和公開的接口對得起來。
const { test } = require('node:test'), assert = require('node:assert'), { spawnSync } = require('node:child_process'), { join } = require('node:path');
const root = join(__dirname, '../..');
test('底座與存檔：純邏輯的檔通過嚴格型別檢查', () => {
  const files = ['engine/save/index.js', 'engine/base/ledger.js', 'engine/base/load/fetch.js', 'engine/base/load/scope.js', 'engine/base/load/plan.js', 'engine/base/sound/mix.js', 'engine/base/sound/synth.js', 'engine/base/life/guard.js', 'engine/base/offline/worker.js', 'engine/base/offline/page.js', 'engine/base/draw/pick.js'];
  const r = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--lib', 'es2023,dom,dom.iterable', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', '--skipLibCheck', ...files], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});
