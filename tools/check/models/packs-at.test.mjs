// 合併前的內容包：兩個程式同時攤同一份，誰都讀得到完整的；攤過的直接用；攤到一半壞掉的重攤
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { git, ROOT, sand } from './helper.mjs';
import { packsAt } from '../../models/lib/history.mjs';
const count = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith('.json')).length;
test('四個程式同時攤，每一個都讀到整份，不留暫存資料夾', async (t) => {
  const s = await sand(t); const at = git(s.dir, 'rev-parse', 'HEAD'); const want = count(path.join(s.dir, 'packs')); const dir = path.join(s.out, 'before', at); assert.ok(want > 5);
  const code = `import fs from 'node:fs'; import { packsAt } from ${JSON.stringify(path.join(ROOT, 'tools/models/lib/history.mjs'))}; const seen = new Set(); for (let i = 0; i < 20; i++) { const d = packsAt(process.argv[1], process.argv[2], process.argv[3]); seen.add(fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith('.json')).length); } console.log([...seen].join());`;
  const got = await Promise.all([1, 2, 3, 4].map(() => promisify(execFile)(process.execPath, ['--input-type=module', '-e', code, s.dir, at, dir]))); assert.deepEqual(got.map((g) => g.stdout.trim()), Array(4).fill(String(want))); assert.deepEqual(fs.readdirSync(path.dirname(dir)), [at]);
  const f = path.join(dir, fs.readdirSync(dir, { recursive: true }).find((x) => x.endsWith('spec.json'))); const time = fs.statSync(f).mtimeMs; packsAt(s.dir, at, dir); assert.equal(fs.statSync(f).mtimeMs, time, '攤過的不重攤'); fs.rmSync(path.join(dir, '.done')); fs.rmSync(f); packsAt(s.dir, at, dir); assert.equal(count(dir), want, '沒攤完的重攤');
});
