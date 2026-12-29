// 抬頭顯示的純計算：標記誰先畫、字不疊；紅弧合併與上限；提示誰蓋誰；零件的參數；圈與大圖讓開按鍵
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hits, LIMITS, makeMarks } from '../../engine/padkit/marks.js';
import { bearing, dangers, NOW_SEC } from '../../engine/padkit/danger.js';
import { makeHints } from '../../engine/padkit/hints.js';
import { checkWidget, WIDGETS } from '../../engine/padkit/widgets.js';
import { rimOf } from '../../engine/padkit/draw/overlay.js';
import { bigMap } from '../../engine/padkit/draw/gauges.js';
import { expandSeat } from '../../engine/padkit/seat.js';
import { bindsAt, place, SCREENS } from '../../engine/padkit/layout.js';
import { pad } from './rig.mjs';

const W = 844, H = 390, AIM = { x: W / 2 - 60, y: H / 2 - 40, w: 120, h: 80 };
/** 世界座標直接當螢幕座標用：x→橫、z→直、y→距離 */
const foe = (id, x, z, o = {}) => ({ id, unit: id, level: 'confirmed', pos: [x, o.far ?? 1000, z], vel: [0, 0, 0], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1, ...(o.eta !== undefined && { threat: { target: 1, etaSec: o.eta } }) });
const pickOf = (m, contacts, o = {}) => m.pick({ contacts, own: [0, 0, 0], target: null, mains: [], isAlly: (c) => c.id >= 900, bearing: () => 0, project: (p) => (p[0] < 0 ? null : [p[0], p[2]]), screen: { w: W, h: H }, aim: AIM, avoid: [], t: 0, label: (c) => [`N${c.id}`, '1'], size: () => ({ w: 60, h: 28 }), ...o });
const crowd = (n) => [...Array(n)].map((_, i) => foe(i + 1, 30 + ((i * 97) % 780), 20 + ((i * 53) % 340), { eta: i % 4 ? undefined : 20 - i * 0.3, far: 900 + i * 40 }));

test('敵人很多：完整標記預設 3 個、小三角 8 個、自己人 4 個；少的時候放寬', () => {
  const list = pickOf(makeMarks(), [...crowd(40), ...[...Array(9)].map((_, i) => foe(900 + i, 100 + i * 60, 60))]);
  const n = (tier) => list.filter((m) => m.tier === tier).length;
  assert.equal(n('full'), LIMITS.full); assert.equal(n('full'), 3); assert.equal(n('simple'), 8); assert.equal(n('ally'), 4);
  assert.ok(pickOf(makeMarks(), crowd(9)).filter((m) => m.tier === 'full').length > 3);
});
test('完整標記給先打到你的，不是最近的；目前目標一定有；主要目標不占名額', () => {
  const list = [foe(1, 100, 60, { far: 200 }), foe(2, 300, 60, { eta: 9 }), foe(3, 700, 60, { eta: 4 }), ...crowd(30).map((c) => ({ ...c, id: c.id + 50, unit: c.unit + 50, threat: undefined }))];
  const out = pickOf(makeMarks(), list, { target: 70, mains: [71] });
  assert.deepEqual(out.filter((m) => m.tier === 'full' && !m.main).map((m) => m.c.id).sort((a, b) => a - b), [2, 3, 70]);
  assert.ok(out.some((m) => m.main && m.tier === 'full'));
});
test('標記的字不疊在一起、不進準星區、不蓋到按鍵；避不開的退成小三角', () => {
  const avoid = [{ x: 600, y: 200, w: 240, h: 180 }, { x: 0, y: 200, w: 220, h: 180 }], m = makeMarks();
  for (let t = 0; t < 30; t++) {
    const texts = pickOf(m, crowd(24).map((c) => ({ ...c, pos: [c.pos[0] + t * 3, c.pos[1], c.pos[2]] })), { avoid, t: t / 5, limits: { ...LIMITS, full: 8 } }).map((x) => x.text).filter(Boolean);
    assert.ok(texts.length > 1);
    texts.forEach((a, i) => { for (const b of [AIM, ...avoid, ...texts.slice(0, i)]) assert.ok(!hits(a, b)); assert.ok(a.x >= 0 && a.x + a.w <= W && a.y >= 0 && a.y + a.h <= H); });
  }
  const jam = pickOf(makeMarks(), [1, 2, 3].map((i) => foe(i, 400 + i, 100, { eta: i })), { avoid: [{ x: 0, y: 0, w: W, h: H }] });
  assert.ok(jam.every((x) => x.tier === 'simple' && !x.text));
});
test('名次至少留 1 秒，不會一閃一閃', () => {
  const m = makeMarks(), base = crowd(20).map((c) => ({ ...c, threat: undefined })), ids = (t, etas) => pickOf(m, base.map((c) => (etas[c.id] ? { ...c, threat: { target: 1, etaSec: etas[c.id] } } : c)), { t }).filter((x) => x.tier === 'full').map((x) => x.c.id).sort((a, b) => a - b);
  assert.deepEqual(ids(0, { 1: 5, 2: 6, 3: 7 }), [1, 2, 3]);
  assert.deepEqual(ids(0.5, { 4: 2, 5: 3, 6: 4 }), [1, 2, 3]);
  assert.deepEqual(ids(1.2, { 4: 2, 5: 3, 6: 4 }), [4, 5, 6]);
});
test('畫面外只有目前目標、主要目標畫邊緣箭頭；點擊選最急的，點不到自己人', () => {
  const m = makeMarks(), out = pickOf(m, [foe(1, -5, 10), foe(2, -5, 10), foe(3, 300, 100, { eta: 8 }), foe(4, 310, 100, { eta: 3 }), foe(901, 600, 100)], { target: 1 });
  assert.deepEqual(out.filter((x) => x.tier === 'edge').map((x) => x.c.id), [1]);
  assert.equal(m.at(302, 100)?.c.id, 4); assert.equal(m.at(600, 100), null); assert.equal(m.at(20, 380), null);
});
test('紅弧：30 度內合併、預設 3 條最急的，再不處理就會中的照樣多畫', () => {
  const far = [0, 60, 120, 180, 240].map((deg, i) => ({ deg, sec: 6 + i, count: 1 }));
  assert.deepEqual(dangers(far).map((d) => d.sec), [6, 7, 8]);
  assert.equal(dangers(far.map((d, i) => ({ ...d, sec: 1 + i * 0.5 }))).length, 5);
  assert.deepEqual(dangers([{ deg: 350, sec: 9, count: 2 }, { deg: 10, sec: 5, count: 1 }]), [{ deg: 10, sec: 5, count: 3, now: false }]);
  assert.ok(dangers([{ deg: 0, sec: NOW_SEC, count: 1 }])[0].now);
  assert.equal(Math.round(bearing([0, 0, 0], [100, 0, 0], 0)), 90); assert.equal(Math.round(bearing([0, 0, 0], [0, 0, 100], Math.PI / 2)), 90);
});
test('提示：急的蓋掉不急的，不急的不插隊也不補播；同一句只換數字', () => {
  const h = makeHints(() => 'full'), p = (text, priority, o) => ({ text, priority, ...o });
  assert.ok(h.push(p('a', 4), 0)); assert.ok(h.push(p('b', 2), 0.1)); assert.equal(h.at(0.2).p.text, 'b');
  assert.equal(h.push(p('c', 3), 0.3), false); assert.ok(h.push(p('d', 1), 0.4)); assert.equal(h.at(0.4).p.text, 'd');
  h.push(p('d', 1, { args: { t: 2 } }), 1); assert.equal(h.at(1).p.args.t, 2); assert.equal(h.at(1).from, 0.4);
  assert.equal(h.at(9).p, null);
  h.push(p('x', 3), 10); h.push(p('y', 3), 10.2); assert.equal(h.at(10.3).p.text, 'x'); assert.equal(h.at(11.1).p.text, 'y');
});
test('提示多寡：只留警告時不說戰況；普通時同一句 60 秒一次；臨時鍵不受影響', () => {
  const quiet = makeHints(() => 'alert'), brief = makeHints(() => 'brief'), p = { text: 'a', priority: 4 };
  assert.equal(quiet.push(p, 0), false); assert.ok(quiet.push({ text: 'w', priority: 1 }, 0));
  assert.ok(brief.push(p, 0)); assert.equal(brief.push(p, 30), false); assert.ok(brief.push(p, 61));
  quiet.push({ text: 'r', priority: 4, tmp: 'tmp.return' }, 5);
  assert.deepEqual([quiet.at(5.2).tmp, quiet.at(5.2).ready, quiet.at(5.6).ready, quiet.at(300).p.text], ['tmp.return', false, true, 'r']);
  quiet.push({ text: 'w', priority: 1 }, 300); assert.equal(quiet.at(300.5).p.text, 'w'); assert.equal(quiet.at(300.5).tmp, 'tmp.return'); assert.equal(quiet.at(303).p.text, 'r');
  quiet.drop('tmp.retry'); assert.ok(quiet.at(304).tmp); quiet.drop(); assert.equal(quiet.at(304).tmp, null);
});
test('零件參數寫錯當場說，不會畫一半', () => {
  assert.throws(() => checkWidget('stick', {}), /座位檔/); assert.throws(() => checkWidget('combo', {}), /還沒做/); assert.throws(() => checkWidget('nope', {}), /沒有 nope/);
  assert.throws(() => checkWidget('lead', {}), /少了 at/); assert.throws(() => checkWidget('bar', { text: 'a' }), /have、need/); assert.throws(() => checkWidget('tag', null), /物件/);
  for (const k of Object.keys(WIDGETS)) assert.ok(checkWidget(k, Object.fromEntries(WIDGETS[k].map((x) => [x, 1]))));
});
test('每個座位、每種版面、每種畫面：大地圖不蓋到按鍵，至少有小圖的一倍半；紅弧那一圈不蓋到任務條與按鍵', () => {
  let n = 0;
  for (const name of Object.keys(pad.seats).filter((s) => !s.startsWith('_'))) {
    const spec = expandSeat(pad.seats, name);
    for (const id of spec.layouts) for (const screen of SCREENS) for (const flip of [false, true]) {
      const layout = pad.layouts[id], boxes = place(layout, screen, { mover: spec.mover, flip }), slots = bindsAt(layout, spec, { phase: 'main', view: spec.views[0].id });
      const keys = [...new Set(slots.filter((s) => s.spot !== 'STICK').map((s) => s.spot))].map((k) => boxes[k]).filter(Boolean), big = bigMap(screen.w, screen.h, keys), at = `${name} ${id} ${screen.w}×${screen.h} ${flip}`;
      for (const k of keys) assert.ok(!hits(big, k), `${at}：大圖蓋到鍵`);
      if (boxes.MAP) assert.ok(Math.min(big.w, big.h) >= boxes.MAP.w * 1.5, `${at}：大圖只有 ${Math.round(big.w)}×${Math.round(big.h)}`);
      const rim = rimOf(screen.w, screen.h, [...keys, boxes.BAR, boxes.HINT].filter(Boolean));
      if (boxes.BAR) assert.ok(boxes.BAR.x + boxes.BAR.w < screen.w / 2 - 60 || boxes.BAR.x > screen.w / 2 + 60 || screen.h / 2 - rim.up >= boxes.BAR.y + boxes.BAR.h, `${at}：紅弧蓋到任務條`);
      n++;
    }
  }
  assert.ok(n > 100);
});
