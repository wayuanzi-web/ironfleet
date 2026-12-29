// 說明頁第二段範例（放開、長按）也真的能用
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeInput } from '../../engine/padkit/input.js';
import { place } from '../../engine/padkit/layout.js';
import { expandSeat } from '../../engine/padkit/seat.js';
import { CONTROL, openKeys, pad } from './rig.mjs';
const code = [...fs.readFileSync(new URL('../../engine/padkit/README.md', import.meta.url), 'utf8').matchAll(/```js\n([^]*?)```/g)][1][1];
test('照範例按住 0.6 秒：按住類送按下與放開，有長按的只送長按', () => {
  const run = (cell) => {
    const spec = expandSeat(pad.seats, 'air/dive'), layout = pad.layouts.unified, screen = { w: 844, h: 390, l: 0, r: 0, b: 0 }, sent = [], keys = openKeys(spec);
    const b = place(layout, screen, { mover: spec.mover })[cell];
    const env = { makeInput, spec, layout, screen, actions: pad.actions, cells: pad.cells, settings: { control: CONTROL }, snap: { player: { keys } }, port: { why: () => '', act: (a, v, up) => { sent.push(a + (up ? '↑' : '')); return ''; } }, x: b.x + 20, y: b.y + 20 };
    new Function(...Object.keys(env), code)(...Object.values(env));
    return sent;
  };
  assert.deepEqual(run('W1'), ['fire.main', 'fire.main↑']);
  assert.deepEqual(run('S4'), ['target.main']);
});
