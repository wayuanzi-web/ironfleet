// 沉沒的演出整套用嚴格模式查一次型別。three 沒有附型別檔，那一條不算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './load.mjs';
test('engine/fx/sink 通過嚴格型別檢查', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--lib', 'es2023,dom,dom.iterable', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', '--skipLibCheck', 'engine/fx/sink/index.js', 'engine/fx/sink/worker.js'], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(r.error === undefined); assert.deepEqual(r.stdout.split('\n').filter(l => /error TS/.test(l) && !/TS7016.*module 'three/.test(l)), []);
});
