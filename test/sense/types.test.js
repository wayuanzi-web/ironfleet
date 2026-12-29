// 感測的實作和核心、公開宣告對得上：每一支都過嚴格的型別檢查（要先跑過 npm ci --ignore-scripts）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../..', import.meta.url)), SENSE = ROOT + 'engine/sense/';
test('每一支都通過嚴格的型別檢查：實作和公開宣告對得上', () => {
  const files = fs.readdirSync(SENSE).filter(f => f.endsWith('.js')).map(f => SENSE + f); let said = '';
  try { execFileSync(process.execPath, [ROOT + 'node_modules/typescript/bin/tsc', '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', ...files], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { said = String(e.stdout || e.message); } assert.equal(said, '');
});
