// 按鍵格的樣子：不能用的原因帶著數字。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './lab.js';
import { SIT, parts } from './fakes.js';

test('太近、太遠帶著是幾公尺；行為模組自己填的優先；能用的時候沒有', () => {
  const how = { why: 'too-far', args: undefined }, P = { ...parts().behaviors, 'fixed-wing': { ...parts().behaviors['fixed-wing'], actions: ['fire.main'], keys(s, a, out) { out.why = how.why; out.store = 'gun'; if (how.args) out.args = how.args; } } }, b = open({}, { behaviors: P }), at = (why, args) => { how.why = why; how.args = args; b.step(6); const k = b.snapshot().player.keys['fire.main']; return [k.why, k.args]; }; b.sit({ ...SIT, unit: 2 }); b.step(1);
  assert.deepEqual([at('too-far'), at('too-close'), at('too-close', { min: 300 }), at('no-lock'), at('')], [['too-far', { max: 2500 }], ['too-close', undefined], ['too-close', { min: 300 }], ['no-lock', undefined], ['', undefined]]);
});
