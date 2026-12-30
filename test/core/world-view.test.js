// `Snapshot.world` 的型別是唯讀的：畫面寫它，型別檢查就會紅（要先跑過 npm ci --ignore-scripts）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
/** 每一行都該被擋 */
const WRITES = ['s.world = s.world', 's.world.marks = []', 's.world.marks.push(s.world.marks[0])', 's.world.marks[0].radiusM = 1', 's.world.marks[0].at[1] = 1', 's.world.props[0].state = "ok"', 's.world.fires.length = 0', 's.world.fires[0].until = 1', 's.world.slicks[0].burning = false', 's.world.wrecks[0].rot[0] = 1', 's.world.wrecks[0].box.lo[0] = 1', 's.world.wrecks.splice(0, 1)'];
const READS = 'export const n: number = s.world.marks[0].depthM + s.world.wrecks[0].box.hi[1] + s.world.props[0].hp; export const f: boolean = s.world.slicks[0].burning;';
test('畫面讀得到 world，寫不了', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'world-view-')), file = path.join(dir, 'use.ts'); let said = '';
  fs.writeFileSync(file, `import type { Snapshot } from ${JSON.stringify(ROOT + 'engine/public.d.ts')};\ndeclare const s: Snapshot;\n${READS}\n${WRITES.map(w => `// @ts-expect-error 唯讀\n${w};`).join('\n')}\n`);
  try { execFileSync(process.execPath, [ROOT + 'node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--target', 'es2023', '--module', 'esnext', '--moduleResolution', 'bundler', '--allowImportingTsExtensions', file], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { said = String(e.stdout || e.message); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.equal(said, '');
});
