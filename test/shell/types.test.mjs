// 用嚴格模式查一次型別，和公開的接口對得起來。只看外殼自己的檔
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
test('外殼：整個資料夾通過嚴格型別檢查', () => {
  const files = ['index', 'flow', 'guard', 'looks', 'cues', 'result', 'run', 'stage', 'assist', 'stars', 'app', 'front/index', 'front/pick', 'front/style'].map((f) => `engine/shell/${f}.js`);
  const r = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--lib', 'es2023,dom,dom.iterable', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', '--skipLibCheck', ...files], { cwd: root, encoding: 'utf8' });
  assert.deepEqual(r.stdout.split('\n').filter((l) => l.startsWith('engine/shell/')), []);
});
