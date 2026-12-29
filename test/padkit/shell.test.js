// 空殼：沒有遊戲、沒有網頁，只拿座位檔與版面檔。每個座位在每種版面、每組鍵、左右對調，用手指座標真的按一遍
import test from 'node:test';
import assert from 'node:assert/strict';
import { HUD, SCREENS, bindsAt, place, solve, spotAt } from '../../engine/padkit/layout.js';
import { binds, choose, expandSeat, keysFor, press, splitRef } from '../../engine/padkit/seat.js';
import { keyText } from '../../engine/padkit/text.js';
import { loadPad } from './load.mjs';

const pad = loadPad();
const seats = Object.keys(pad.seats).map((n) => [n, expandSeat(pad.seats, n)]);
const act = new Map(pad.actions.map((a) => [a.id, a]));
const PHONE = { w: 826, h: 378, l: 47, r: 0, b: 21 };

// 模擬會交出來的 keys：照 KeyState 的說明填，每一種寫法一筆。step 換一個數，選到的那一種跟著換
const LABELS = pad.labels.filter((l) => l.at && !['unlock', 'wide'].includes(l.at));
function fakeKeys(spec, phase, step = 0) {
  const keys = {};
  for (const [c, bind] of Object.entries(keysFor(spec, phase))) for (const k of binds(bind)) {
    const { id, param } = splitRef(k.do);
    const a = act.get(id);
    const s = (keys[k.do] ??= { why: '' });
    if (param === undefined && a.values) Object.assign(s, { pick: a.values[step % a.values.length], next: a.values[(step + 1) % a.values.length] });
    if (a.text === 'at') { const all = LABELS.filter((l) => l.act === id && l.cells.includes(c.replace(/\.\d$/, ''))); s.at = all[step % all.length].at; }
  }
  return keys;
}
// 每一種「哪些輪得到、哪個開著」：讓一格裡的每個選項都有機會被送出
function* moods(bind, keys) {
  const list = binds(bind).map((k) => k.do);
  for (let first = 0; first < list.length; first++) yield { ...keys, ...Object.fromEntries(list.map((r, i) => [r, { ...keys[r], ...('cycle' in Object(bind) ? { on: (i + 1) % list.length === first } : { why: i < first ? 'none' : '' }) }])) };
}
// 手指點在每個位置正中間 → 找到位置 → 換成格子 → press()。記下來的樣子和輸入紀錄一樣：只有動作和選到的東西
function pressAll(spec, layout, { phase, flip, screen = PHONE, step = 0 }) {
  const placed = place(layout, screen, { mover: spec.mover, flip });
  const keys = fakeKeys(spec, phase, step);
  const log = [];
  for (const g of bindsAt(layout, spec, { phase })) {
    if (g.how === 'release') continue; // 放開搖桿就會做，不記成一個動作
    const b = placed[g.spot];
    if (b) assert.equal(spotAt(placed, b.x + b.w / 2, b.y + b.h / 2), g.spot, `${spec.seat}/${spec.preset}：點 ${g.spot} 的正中間點到別的`);
    for (const mood of moods(g.bind, keys)) {
      const go = press(g.bind, mood);
      assert.ok(go, `${spec.seat}/${spec.preset}：${g.spot} 按了沒反應`);
      const { values } = act.get(go.a);
      if (values) assert.ok(values.includes(go.v), `${spec.seat}/${spec.preset}：${g.spot} 送出 ${go.a}，值是 ${go.v}，不在表上`);
      log.push({ step: 0, kind: 'action', a: go.a, ...(go.v !== undefined && { v: go.v }) });
    }
  }
  return log;
}
const uniq = (log) => [...new Set(log.map((e) => JSON.stringify([e.a, e.v])))].sort();

test('每個座位（含步兵與固定砲）× 版面 × 鍵組 × 17 種畫面 × 左右對調：每顆鍵都點得到，一格裡的每個選項都真的送得出去', () => {
  let n = 0;
  for (const [name, s] of seats) for (const id of s.layouts) for (const phase of ['main', ...Object.keys(s.phases)]) for (const screen of SCREENS) for (const flip of [false, true]) {
    const log = pressAll(s, pad.layouts[id], { phase, flip, screen });
    const noKey = (pad.layouts[id].instead || []).filter((x) => x.how === 'release').map((x) => x.cell);
    for (const [c, bind] of Object.entries(keysFor(s, phase))) if (!noKey.includes(c)) for (const k of binds(bind)) {
      const { id: a, param } = splitRef(k.do);
      assert.ok(log.some((e) => e.a === a && (param === undefined || e.v === param)), `${name} ${id}：${c} 的 ${k.do} 送不出去`);
    }
    n += log.length;
  }
  assert.ok(n > 10000);
});

test('紀錄只有動作與選到哪一個：換版面、左右對調，記下來的一樣，沒有座標', () => {
  for (const [name, s] of seats) for (const phase of ['main', ...Object.keys(s.phases)]) {
    // 連按切換的，一致版面一次只換一格、經典拆成三顆，所以每一種狀態都走一遍再比
    const all = s.layouts.flatMap((id) => [false, true].map((flip) => [id, Array.from({ length: 12 }, (_, step) => pressAll(s, pad.layouts[id], { phase, flip, step })).flat()]));
    const want = uniq(all.find(([id]) => id === 'unified')[1]);
    for (const [id, log] of all) {
      const noKey = id === 'classic' ? pad.layouts.classic.instead.filter((x) => x.how === 'release').flatMap((x) => (s.keys[x.cell] ? binds(s.keys[x.cell]).map((k) => splitRef(k.do).id) : [])) : [];
      assert.deepEqual(uniq(log), want.filter((e) => !noKey.includes(JSON.parse(e)[0])), `${name} ${id} ${phase}`);
      for (const e of log) assert.deepEqual(Object.keys(e).filter((k) => !['step', 'kind', 'a', 'v'].includes(k)), []);
    }
  }
});

test('換打哪裡：一致版面按 W7 換到船頭，和經典版面直接按船頭，記的是同一筆', () => {
  const s = expandSeat(pad.seats, 'air/modern');
  const keys = { 'zone.next': { why: '', pick: 'stern', next: 'bow' } };
  const at = (id, spot) => { const { ref, state, goto, ...log } = press(bindsAt(pad.layouts[id], s).find((g) => g.spot === spot).bind, keys); return log; };
  assert.deepEqual(at('unified', 'W7'), { a: 'zone.next', v: 'bow' });
  assert.deepEqual(at('classic', 'K1'), { a: 'zone.next', v: 'bow' });
  assert.deepEqual(at('classic', 'K2'), { a: 'zone.next', v: 'mid' });
});

test('每個座位的每顆鍵，照接口填 KeyState 就印得出字，而且是登記過的', () => {
  const words = new Set(Object.entries(pad.lang).filter(([k]) => k.startsWith('key.')).map(([, t]) => t));
  for (const [name, s] of seats) for (const id of s.layouts) for (const phase of ['main', ...Object.keys(s.phases)]) for (let step = 0; step < 12; step++) {
    const keys = fakeKeys(s, phase, step);
    for (const g of bindsAt(pad.layouts[id], s, { phase })) for (const mood of moods(g.bind, keys)) {
      const go = press(g.bind, mood);
      if (go.a !== 'steer') assert.ok(words.has(keyText(pad.lang, go.ref, go.state, pad.layouts[id].spots[g.spot]?.label)), `${name} ${id}：${g.spot} 的 ${go.ref} 印不出字`);
    }
  }
});

test('手指按得到的寬高：用 spotAt 掃出來，每顆鍵（含油門直條）都不小於 44', () => {
  for (const lay of Object.values(pad.layouts)) for (const mover of ['stick', 'helm', 'helm2']) for (const screen of SCREENS) for (const flip of [false, true]) {
    const placed = place(lay, screen, { mover, flip });
    for (const [n, b] of Object.entries(placed)) {
      if (HUD.includes(n) || n === 'STICK') continue;
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
      const scan = (dx, dy) => { let k = 0; while (spotAt(placed, cx + dx * k, cy + dy * k) === n) k += 0.25; return k; };
      for (const [w, what] of [[scan(1, 0) + scan(-1, 0), '寬'], [scan(0, 1) + scan(0, -1), '高']]) assert.ok(w >= 44, `${lay.id} ${screen.w} ${n} 只有 ${w} ${what}`);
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
  const ok = { why: '' };
  const none = { why: 'none' };
  const tank = { first: ['drop.tank', 'drop.main'] };
  assert.equal(choose(tank, { 'drop.tank': ok, 'drop.main': ok })?.do, 'drop.tank');
  assert.equal(choose(tank, { 'drop.tank': none, 'drop.main': ok })?.do, 'drop.main');
  assert.equal(choose(tank, { 'drop.main': ok })?.do, 'drop.main', '快照裡沒有的，當成沒有');
  assert.equal(choose(tank, { 'drop.tank': { why: 'reloading' }, 'drop.main': ok })?.do, 'drop.tank', '不能用但還有，仍是它，鍵變暗');
  assert.equal(choose(tank, {}), null, '都沒有，那一格就空著');
  assert.equal(press(tank, {}), null);
  const two = { first: ['special:deck', 'special:stunt'] };
  assert.equal(choose(two, { 'special:deck': none, 'special:stunt': ok })?.do, 'special:stunt', '同一個動作的兩個參數各問各的');
  const { state, ...go } = press({ do: 'fire.second', goto: 'secondary' }, { 'fire.second': { why: 'reloading', at: 'gun' } });
  assert.deepEqual(go, { ref: 'fire.second', a: 'fire.second', goto: 'secondary' });
  assert.equal(state.why, 'reloading', '不能用也照樣回傳，好說原因');
});
test('按下去帶什麼值：自己那一筆的 next → 寫法裡的參數 → 動作的 next → pick', () => {
  const v = (bind, keys) => press(bind, keys).v;
  assert.equal(v('auto:level', { 'auto:level': { why: '', on: true, next: 'off' } }), 'off');
  assert.equal(v('special:skip', { 'special:skip': { why: '' } }), 'skip');
  assert.equal(v('aim.hold', { 'aim.hold': { why: '', on: false, next: 'on' } }), 'on');
  assert.equal(v('save', { save: { why: '', pick: 'flare' } }), 'flare');
  assert.equal(v('fire.main', { 'fire.main': { why: '', at: 'gun' } }), undefined);
});
test('連按會輪流的鍵：俯衝與拉起、自動與掃射速度、探頭與關窗，連按四下真的在換', () => {
  for (const [name, cell, want] of [['air/dive', 'W6', ['in', 'out', 'in', 'out']], ['tank/medium', 'S5', ['hatch-open', 'hatch-close', 'hatch-open', 'hatch-close']], ['air/modern', 'P3', ['power.auto', 'power.strafe', 'power.auto', 'power.strafe']]]) {
    const bind = expandSeat(pad.seats, name).keys[cell];
    const keys = Object.fromEntries(binds(bind).map((k) => [k.do, { why: '', on: false }]));
    const got = want.map(() => {
      const go = press(bind, keys);
      for (const r in keys) keys[r] = { why: '', on: r === go.ref }; // 模擬做完以後，現在開著的是它
      return go.v ?? go.a;
    });
    assert.deepEqual(got, want, name);
  }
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
  const say = (deck, post) => press(s.keys.S5, { 'special:deck': { why: deck }, 'special:escort-post': { why: post } });
  assert.equal(say('none', '').v, 'escort-post', '不在甲板附近，專用格就是護航位置');
  assert.equal(say('', '').v, 'deck');
  assert.equal(keyText(pad.lang, say('none', '').ref), '護航位置');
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
