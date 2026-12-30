// 亂數功勞測試的短版：每次檢查都跑。長的在每日全套：`node engine/core/test/chaos.mjs`。
import test from 'node:test';
import assert from 'node:assert/strict';
import { chaos } from './chaos.mjs';

test('把撞擊、爆炸、擦撞、沒有人打的傷害混在一起：不丟例外，換編號順序功勞與輸贏都一樣', () => {
  const { bad, same, dead } = chaos(0, 80); assert.deepEqual(bad, []); assert.ok(same > 60 && dead > 60, `擠在同一步 ${same}、有誰沒了 ${dead}`);
});
