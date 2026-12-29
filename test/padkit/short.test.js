// 很矮的手機（瀏覽器的列還在）：正前方的紅弧不壓到羅盤帶；三個預設值照手冊
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rimOf } from '../../engine/padkit/draw/overlay.js';
import { bindsAt, place, SCREENS } from '../../engine/padkit/layout.js';
import { expandSeat } from '../../engine/padkit/seat.js';
import { DEFAULTS } from '../../engine/save/settings.js';
import { pad } from './rig.mjs';
test('342 高到平板：紅弧連箭頭都在羅盤帶下面，也不縮進準星裡', () => {
  let n = 0;
  for (const name of Object.keys(pad.seats).filter((s) => !s.startsWith('_'))) { const spec = expandSeat(pad.seats, name); for (const id of spec.layouts) for (const s of [...SCREENS, { w: 750, h: 342, l: 0, r: 0, b: 0 }, { w: 750, h: 342, l: 47, r: 47, b: 21 }]) for (const flip of [false, true]) {
    const boxes = place(pad.layouts[id], s, { mover: spec.mover, flip }), b = boxes.TAPE; if (!b || b.y > s.h / 2) continue;
    const all = [...new Set([...bindsAt(pad.layouts[id], spec, { phase: 'main', view: spec.views[0].id }).map((x) => x.spot), 'BAR', 'HINT', 'TAPE'])].map((k) => boxes[k]).filter(Boolean), { up } = rimOf(s.w, s.h, all);
    // 箭頭在圈外 14%，自己再高 9
    assert.ok(s.h / 2 - up * 1.143 - 9 >= b.y + b.h - 1.5, `${name} ${id} ${s.w}×${s.h}：弧頂 ${s.h / 2 - up * 1.143 - 9}，羅盤帶底 ${b.y + b.h}`); assert.ok(up >= 20); n++;
  } }
  assert.ok(n > 50);
});
test('全新的手機照手冊：搖桿固定、字體標準、重要聲音的文字提示開', () => { assert.equal(DEFAULTS.control.stickAt, 'fixed'); assert.equal(DEFAULTS.view.font, 's'); assert.equal(DEFAULTS.access.soundText, true); });
