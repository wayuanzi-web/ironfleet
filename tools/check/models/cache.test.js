// 快取鑰匙：修補程式引用的另一支程式改了，鑰匙也要變。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { keys } from '../../models/lib/key.mjs';

test('修補程式借用的程式改了，快取就失效', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'key-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const patches = path.join(root, 'tools/models/patches'); const dir = path.join(root, 'model'); fs.mkdirSync(patches, { recursive: true }); fs.mkdirSync(dir);
  const put = (n, s) => fs.writeFileSync(path.join(patches, n), s);
  put('a.mjs', "import { cut } from './b.mjs';\nexport default cut;\n"); put('b.mjs', "export { cut } from './c.mjs';\n"); put('c.mjs', 'export const cut = () => 1;\n'); put('other.mjs', 'export const n = 1;\n');
  const repo = { root, json: () => null, models: new Map([['x.a', { id: 'a', dir, spec: {} }]]), uses: () => ({ parts: [], models: [], materials: [] }) };
  const key = () => keys(repo)('model', 'x.a');
  const before = key();
  put('other.mjs', 'export const n = 2;\n'); assert.equal(key(), before, '沒引用的程式不算');
  put('c.mjs', 'export const cut = () => 2;\n'); assert.notEqual(key(), before);
});
