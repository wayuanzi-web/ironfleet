// 空殼：沒有遊戲、沒有網頁，只拿座位檔與版面檔。每個座位在每種版面、每組鍵、左右對調，用手指座標真的按一遍
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS, bindsAt, place, solve, spotAt } from '../../engine/padkit/layout.js';
import { binds, choose, expandSeat, keysFor, splitRef } from '../../engine/padkit/seat.js';
import { loadPad } from './load.mjs';

const pad = loadPad();
const seats = Object.keys(pad.seats).map((n) => [n, expandSeat(pad.seats, n)]);
const act = new Map(pad.actions.map((a) => [a.id, a]));
const PHONE = { w: 826, h: 378, l: 47, r: 0, b: 21 };

// 手指點在每個位置正中間 → 找到位置 → 換成格子 → 換成動作。記下來的樣子和輸入紀錄一樣：只有動作和選到的東西
function pressAll(spec, layout, { phase, flip, screen = PHONE }) {
  const placed = place(layout, screen, { mover: spec.mover, flip });
  const got = bindsAt(layout, spec, { phase });
  const log = [];
  for (const g of got) {
    if (g.how === 'release') continue; // 放開搖桿就會做，不記成一個動作
    const b = placed[g.spot];
    if (b) assert.equal(spotAt(placed, b.x + b.w / 2, b.y + b.h / 2), g.spot, `${spec.seat}/${spec.preset}：點 ${g.spot} 的正中間點到別的`);
    for (const k of binds(g.bind)) {
      const { id, param } = splitRef(k.do);
      log.push({ step: 0, kind: 'action', a: id, ...(param !== undefined && { v: param }) });
    }
  }
  return log;
}
const ids = (log) => [...new Set(log.map((e) => e.a))].sort();

test('每個座位（含步兵與固定砲）× 版面 × 鍵組 × 17 種畫面 × 左右對調：每顆鍵都點得到，而且是清單上的動作', () => {
  let n = 0;
  for (const [name, s] of seats) for (const id of s.layouts) for (const phase of ['main', ...Object.keys(s.phases)]) for (const screen of SCREENS) for (const flip of [false, true]) {
    const log = pressAll(s, pad.layouts[id], { phase, flip, screen });
    for (const e of log) assert.ok(act.has(e.a), `${name}：${e.a}`);
    for (const c of ['W1', 'W5', 'W8', 'V2']) if (keysFor(s, phase)[c]) for (const k of binds(keysFor(s, phase)[c])) assert.ok(log.some((e) => e.a === splitRef(k.do).id), `${name} ${id}：按不到 ${c}`);
    n += log.length;
  }
  assert.ok(n > 10000);
});

test('紀錄只有動作：換版面、左右對調，按得到的動作一樣，紀錄裡沒有座標', () => {
  for (const [name, s] of seats) for (const phase of ['main', ...Object.keys(s.phases)]) {
    const all = s.layouts.flatMap((id) => [false, true].map((flip) => [id, pressAll(s, pad.layouts[id], { phase, flip })]));
    const want = ids(all.find(([id]) => id === 'unified')[1]);
    for (const [id, log] of all) {
      const noKey = id === 'classic' ? pad.layouts.classic.instead.filter((x) => x.how === 'release').flatMap((x) => (s.keys[x.cell] ? binds(s.keys[x.cell]).map((k) => splitRef(k.do).id) : [])) : [];
      assert.deepEqual(ids(log), want.filter((a) => !noKey.includes(a)), `${name} ${id} ${phase}`);
      for (const e of log) assert.deepEqual(Object.keys(e).filter((k) => !['step', 'kind', 'a', 'v'].includes(k)), []);
    }
  }
});

test('左右對調：每個位置剛好是鏡射，安全區照手機實際的左右', () => {
  for (const lay of Object.values(pad.layouts)) for (const mover of ['stick', 'helm', 'helm2']) {
    const a = place(lay, { w: 844, h: 390, l: 47, r: 0, b: 21 }, { mover });
    const b = place(lay, { w: 844, h: 390, l: 0, r: 47, b: 21 }, { mover, flip: true });
    for (const n in a) assert.ok(Math.abs(a[n].x + a[n].w + b[n].x - 844) < 1e-6 && a[n].y === b[n].y, `${lay.id} ${n}`);
  }
});

test('同一個角色的鍵整場不移動：換鍵組，位置不變，搖桿、看、系統、保命的意思不變', () => {
  const keep = ['STICK', 'P1', 'P2', 'P3', 'W1', 'W8', 'V1', 'V2', 'V3', 'V5', 'S1', 'S2', 'S3'];
  for (const [name, s] of seats) for (const phase of Object.keys(s.phases)) for (const c of keep) assert.deepEqual(keysFor(s, phase)[c], s.keys[c], `${name} ${phase} ${c}`);
});

test('按下去送哪一個：由上往下第一個輪得到的、每按一下換下一個、先切過去', () => {
  const tank = { first: ['drop.tank', 'drop.main'] };
  assert.equal(choose(tank)?.do, 'drop.tank');
  assert.equal(choose(tank, (id) => (id === 'drop.tank' ? 'none' : ''))?.do, 'drop.main');
  assert.equal(choose(tank, (id) => (id === 'drop.tank' ? 'reloading' : ''))?.do, 'drop.tank', '不能用但還有，仍是它，鍵變暗');
  assert.equal(choose(tank, () => 'none'), null, '都沒有，那一格就空著');
  const three = { cycle: ['power.auto', 'power.strafe'] };
  assert.equal(choose(three)?.do, 'power.auto');
  assert.equal(choose(three, () => '', 'power.auto')?.do, 'power.strafe');
  assert.equal(choose(three, () => '', 'power.strafe')?.do, 'power.auto');
  assert.deepEqual(choose({ do: 'fire.second', goto: 'secondary' }), { do: 'fire.second', goto: 'secondary' });
});

test('座位檔的 extends：逐格蓋、清單整個換、null 拿掉、只留位置不跟著繼承', () => {
  const files = {
    'a/one': { schema: 1, seat: 'a', preset: 'one', reserve: true, stat: ['x'], keys: { W1: 'p', W2: 'q' }, phases: { deck: { W2: 'g', W4: 'h' } } },
    'a/two': { schema: 1, seat: 'a', preset: 'two', extends: 'one', stat: ['y'], keys: { W2: null, W3: 'r' }, phases: { deck: { W4: 'i' } } },
  };
  const s = expandSeat(files, 'a/two');
  assert.deepEqual(s.keys, { W1: 'p', W3: 'r' });
  assert.deepEqual(s.phases, { deck: { W2: 'g', W4: 'i' } });
  assert.deepEqual([s.stat, s.preset, s.reserve, 'extends' in s], [['y'], 'two', undefined, false]);
  assert.deepEqual(files['a/one'].keys, { W1: 'p', W2: 'q' }, '原來的檔不可以被改到');
});

test('現代機的護航：換目標先給正在打被保護者的，專用格是護航位置', () => {
  const s = expandSeat(pad.seats, 'air/escort-modern');
  assert.equal(s.targetOrder, 'attacking-escorted');
  assert.equal(choose(s.keys.S5, (id) => (id === 'special' ? '' : 'none'))?.do, 'special:deck');
  assert.equal(expandSeat(pad.seats, 'air/modern').targetOrder, undefined);
});

test('手指點到誰：鍵優先於搖桿，搖桿外圈也算，其他是空白處', () => {
  const p = place(pad.layouts.unified, { w: 826, h: 378, l: 0, r: 0, b: 0 }, { mover: 'stick' });
  const c = { x: p.STICK.x + 72, y: p.STICK.y + 72 };
  assert.deepEqual([c.x, 378 - c.y], [88, 84], '手冊：搖桿中心左 88 下 84');
  assert.equal(spotAt(p, c.x + 90, c.y), 'STICK', '離中心 90，在 100 以內');
  assert.equal(spotAt(p, c.x + 105, c.y - 60), 'FREE');
  assert.equal(spotAt(p, p.P2.x + 5, p.P2.y + 47), 'P2', '和搖桿外圈重疊的地方算鍵');
  assert.equal(spotAt(p, p.W1.x + 2, p.W1.y + 2), 'FREE', '圓鍵的角落不算');
  assert.equal(spotAt(p, p.MAP.x + 5, p.MAP.y + 5), 'MAP');
});

test('算式只認得加減乘除、括號、min、max 與名字', () => {
  const look = (n) => ({ aw: 100, 'K1.w': 7 })[n] ?? assert.fail(n);
  assert.equal(solve('2+3*(aw-90)/5', look), 8);
  assert.equal(solve('-min(4, K1.w)+max(1,2,3)', look), -1);
  for (const s of ['1+', 'min(1', '(1', '1 2', 'aw;1', '1/0', '']) assert.throws(() => solve(s, look), undefined, s);
});
