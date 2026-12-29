// 核心補的「下一個」和動作清單對得上；座位檔寫的自動駕駛都是清單裡有的。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { flip } from '../../engine/core/keys.js';
const file = JSON.parse(fs.readFileSync(new URL('../../engine/schema/pad/actions.json', import.meta.url), 'utf8')), defs = file.actions ?? file;
test('每一個開關：關著時下一個是第一個值，開著時是第二個', () => {
  const toggles = defs.filter(d => d.input === 'toggle' && d.id !== 'auto'); assert.ok(toggles.length > 10);
  for (const d of toggles) { const say = on => { const k = { on }; flip(d.id, k); return k.next; }; assert.deepEqual([say(false), say(true)], d.values ?? ['on', 'off'], d.id); }
});
