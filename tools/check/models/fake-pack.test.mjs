// 測試用的假包（packs/_ 開頭，而且 pack.json 寫 "fake": true）只有資料沒有模型，不擋；少一個條件就照樣擋。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Repo } from '../../models/lib/repo.mjs';
import { repoRules } from '../../models/lib/rules.mjs';
import { writeJson } from '../../models/lib/util.mjs';
// 一個包、一種兵器，有 hull.json，沒有模型
function rules(t, pack, about) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fakepack-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const at = (f) => path.join(dir, 'packs', pack, f); fs.mkdirSync(at('units/boat'), { recursive: true }); writeJson(at('pack.json'), { id: pack, schema: 1, ...about }); writeJson(at('units/boat/unit.json'), { id: 'boat', model: 'boat' }); writeJson(at('units/boat/hull.json'), { id: `${pack}.boat` }); return repoRules(new Repo(dir)); }
const STOP = /沒有這個模型，它的 hull\.json 沒有東西可以量/;
test('正常的包：有 hull.json 沒有模型，照樣擋', (t) => { assert.match(rules(t, 'pacific', {}).bad.join(), STOP); });
test('正常名稱的包寫了 fake: true，照樣擋', (t) => { assert.match(rules(t, 'pacific', { fake: true }).bad.join(), STOP); });
test('_ 開頭但沒寫 fake，或寫的不是 true，照樣擋', (t) => { assert.match(rules(t, '_fake', {}).bad.join(), STOP); assert.match(rules(t, '_fake', { fake: 'yes' }).bad.join(), STOP); });
test('兩個條件都符合：不擋也不提醒', (t) => { const r = rules(t, '_fake', { fake: true }); assert.deepEqual([r.bad, r.warn], [[], []]); });
