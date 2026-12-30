import test from 'node:test';
import assert from 'node:assert/strict';
import { upgrade } from '../../migrate.js';

const chapters = [{ id: 'one', text: 'pack.chapter.one', scenes: ['a-1/1甲'] }];
test('時間線第 1 版升第 2 版：兵器的意思不變，每一格有卡，最後有終戰卡；原來那份不動', () => {
  const old = { schema: 1, chapters, mainline: [{ scene: 'a-1/1甲', role: 'pilot', arms: 'breakthrough' }, { scene: 'a-1/1乙' }] };
  const same = structuredClone(old);
  assert.deepEqual(upgrade('timeline', old, { versions: { timeline: 2 } }).file, { schema: 2, chapters, mainline: [
    { scene: 'a-1/1甲', role: 'pilot', arms: 'breakthrough', card: 'line.card.s1' },
    { scene: 'a-1/1乙', arms: 'historic', card: 'line.card.s2' },
    { card: 'line.card.end', end: true },
  ] });
  assert.deepEqual(old, same);
});
test('沒有主線的只換版號', () => {
  assert.deepEqual(upgrade('timeline', { schema: 1, chapters }, { versions: { timeline: 2 } }).file, { schema: 2, chapters });
  assert.deepEqual(upgrade('timeline', { schema: 1, chapters, mainline: [] }, { versions: { timeline: 2 } }).file, { schema: 2, chapters, mainline: [] });
});
test('寫壞的一格不當掉，原樣留給檢查說', () => {
  assert.deepEqual(upgrade('timeline', { schema: 1, chapters, mainline: ['a-1/1甲', null] }, { versions: { timeline: 2 } }).file.mainline, ['a-1/1甲', null, { card: 'line.card.end', end: true }]);
});
