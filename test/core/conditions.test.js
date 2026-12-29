// 核心會判的條件，和條件表是同一份：不是有做，就是寫明還沒做、等哪一件；沒有多出來的。
import test from 'node:test';
import assert from 'node:assert/strict';
import table from '../../docs/plans/08-conditions.json' with { type: 'json' };
import { READY, NOT_YET } from '../../engine/core/conditions.js';
test('條件表的每一種都有著落', () => { assert.deepEqual([...READY, ...Object.keys(NOT_YET)].sort(), Object.keys(table).sort()); });
