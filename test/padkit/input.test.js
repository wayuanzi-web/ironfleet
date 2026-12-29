// 收手指：三指、滑出、取消、長短按、鍵組保護、不能用的原因、三種版面同一份紀錄
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS } from '../../engine/padkit/layout.js';
import { binds, expandSeat, splitRef } from '../../engine/padkit/seat.js';
import { helmValue, makeTilt, stickValue, throttleAt, travelOf } from '../../engine/padkit/stick.js';
import { whyText } from '../../engine/padkit/text.js';
import { openKeys, pad, replay, rig } from './rig.mjs';

const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} 不在 ${b}±${d}`);

test('搖桿：死區、推到底、三種靈敏度都到得了滿、往上推是抬頭、反轉只換正負', () => {
  const v = (dx, dy, o) => stickValue(dx, dy, { kind: 'simple', push: 72, ...o });
  assert.deepEqual(v(7, 0), { x: 0, y: 0 });
  for (const sens of ['low', 'mid', 'high']) assert.deepEqual([v(72, 0, { sens }).x, v(500, 0, { sens }).x, v(0, -72, { sens }).y], [127, 127, 127]);
  assert.ok(v(36, 0, { sens: 'low' }).x < v(36, 0).x && v(36, 0).x < v(36, 0, { sens: 'high' }).x);
  assert.equal(v(0, -40, { invert: true }).y, -v(0, -40).y);
  assert.equal(stickValue(0, 60, { kind: 'direct', push: 95 }).y > 0, true, '直接搖桿往下拉是抬頭');
  assert.deepEqual([helmValue(5, 88), helmValue(88, 88), helmValue(-300, 88)], [0, 127, -127]);
});
test('油門桿：有後燃器的中間有一段平台；來回換算一致', () => {
  assert.deepEqual([throttleAt(0, 0.85), throttleAt(0.8, 0.85), throttleAt(0.87, 0.85), throttleAt(1, 0.85), throttleAt(0.4, null)], [0, 0.85, 0.85, 1, 0.4]);
  for (const t of [0, 0.3, 0.85, 0.9, 1]) near(throttleAt(travelOf(t, 0.85), 0.85), t, 1e-9);
});
test('體感：一開始的拿法就是水平；向右傾是右轉、往後倒是抬頭', () => {
  const tilt = makeTilt(), g = 9.81;
  const hold = (roll, lean) => { let v; for (let i = 0; i < 60; i++) v = tilt.read({ x: -g * Math.sin(roll) * Math.cos(lean), y: g * Math.cos(roll) * Math.cos(lean), z: g * Math.sin(lean) }, 0, 1 / 60); return v; };
  assert.deepEqual(hold(0, 0.7), { x: 0, y: 0 });
  assert.ok(hold(0.4, 0.7).x > 40);
  assert.ok(hold(0, 1).y < -30 && hold(0, 0.4).y > 30);
});

test('三指同時：移動、開火、看，互不影響，各自放開', () => {
  for (const [name, id] of [['air/dive', 'unified'], ['air/dive', 'classic'], ['tank/medium', 'unified']]) {
    const r = rig(name, id, { control: { gunRelease: 'off' } });
    const [dx, dy] = r.push(0.6, 0);
    r.down(1, 'STICK').move(1, 'STICK', dx, dy).run(0.1).down(2, 'W1').run(0.1);
    r.input.down(3, 440, 170, r.t); r.input.move(3, 480, 160, r.t); r.run(0.1);
    near(r.input.now.steer.x, 76, 1);
    assert.equal(r.input.now.fingers.length, 3);
    if (name.startsWith('air')) assert.equal(r.looks.length, 1); else assert.equal(r.only('look').length, 1, '視線型：拖畫面就是瞄，要進紀錄');
    r.up(3);
    assert.equal(r.only('fire.main').length, 1);
    r.up(2);
    assert.equal(r.only('fire.main')[1].up, true);
    assert.ok(r.input.now.steer, '放開開火，搖桿還在');
    r.up(1);
    assert.deepEqual(r.log.at(-1), { step: r.log.at(-1).step, a: 'steer', up: true });
  }
});
test('手指滑出鍵還算按著；系統取消、跳出暫停、切背景、換版面全部放開，而且不會多算一次', () => {
  const cases = { 滑出: (r) => r.input.move(1, 5, 5, r.t), 取消: (r) => r.input.cancel(1, r.t), 全部放開: (r) => r.input.releaseAll(), 換版面: (r) => r.input.refit({ layout: pad.layouts.unified }) };
  for (const [name, f] of Object.entries(cases)) {
    const r = rig('air/dive', 'classic').down(1, 'W1').run(0.1);
    f(r);
    assert.equal(r.only('fire.main').length, name === '滑出' ? 1 : 2, name);
    r.up(1);
    assert.equal(r.only('fire.main').length, 2, name);
  }
  const s = rig('air/fighter', 'unified').down(1, 'S4').run(0.1);
  s.input.releaseAll();
  assert.deepEqual(s.acts(), [], '還沒放開就被打斷：短按不送');
});
test('長按：短按不誤觸長按，長按放開不再多算一次短按', () => {
  const short = rig('air/modern', 'unified').down(1, 'S4').run(0.2);
  assert.deepEqual(short.acts(), []);
  assert.deepEqual(short.up(1).acts(), ['target.next']);
  assert.deepEqual(rig('air/modern', 'unified').down(1, 'S4').run(0.45).up(1).run(0.2).acts(), ['target.main']);
  assert.deepEqual(rig('air/modern', 'unified').down(1, 'W7').run(0.45).up(1).acts(), ['zone.side=port']);
  assert.deepEqual(rig('air/modern', 'unified').down(1, 'W7').run(0.1).up(1).acts(), ['zone.next=bow']);
  assert.deepEqual(rig('air/modern', 'classic').down(1, 'V1').run(0.6).up(1).acts(), ['view.aft', 'view.aft↑'], '經典版面沒有看後方的鍵：按住瞄準鏡那一顆');
  assert.deepEqual(rig('air/modern', 'classic').down(1, 'V1').run(0.1).up(1).acts(), ['view.sight']);
  assert.deepEqual(rig('air/modern', 'classic', { host: { watching: () => true } }).down(1, 'V1').run(0.1).up(1).acts(), ['view.home'], '看武器時那一顆是回本位');
});
test('換鍵組後 1 秒內，投彈鍵那兩格不收，而且說原因', () => {
  for (const id of ['classic', 'unified']) {
    const r = rig('air/dive', id).run(0.1);
    r.input.phase('deck', r.t);
    r.run(0.5).tap('W2').tap('W3');
    assert.deepEqual([r.acts(), r.hints], [[], ['gear:phase-guard', 'flap.set:phase-guard']]);
    r.run(0.5).tap('W2');
    assert.equal(r.log.length, 1);
    r.input.phase('main', r.t); r.tap('W2');
    assert.equal(r.log.length, 1, '換回來也一樣要等 1 秒，不會誤投');
  }
});
test('正按著的時候換鍵組：那顆鍵放開，不會變成按住別的動作', () => {
  const r = rig('air/dive', 'unified').down(1, 'P2').run(0.2);
  r.input.phase('deck', r.t);
  const n = r.log.length;
  r.run(0.3).up(1);
  assert.equal(r.log.length, n);
});
test('分開型：拖畫面 100 次，瞄準線與轉向都不動。視線型：定住以後拖畫面，砲不動', () => {
  const drag = (r) => { for (let i = 0; i < 100; i++) { r.input.down(9, 440, 150, r.t); r.input.move(9, 480, 180, r.t); r.run(0.02).input.up(9, r.t); } return r; };
  const air = drag(rig('air/dive', 'classic'));
  assert.deepEqual([air.log, air.looks.length], [[], 100]);
  const gun = rig('tank/medium', 'unified');
  drag(gun);
  assert.equal(gun.only('look').length, 100);
  gun.keys['aim.hold'] = { why: '', on: true, next: 'off' };
  drag(gun);
  assert.equal(gun.only('look').length, 100);
});
test('左半邊拖曳：動了才算搖桿，沒動就是點；F/A-18 的往下拉是抬頭', () => {
  const r = rig('air/modern', 'classic', { host: { pick: () => ({ unit: 5 }) } });
  r.input.down(1, 230, 190, r.t); r.run(0.05).up(1);
  assert.deepEqual(r.acts(), ['target.pick={"unit":5}']);
  r.input.down(1, 230, 190, r.t); r.input.move(1, 230, 250, r.t);
  assert.ok(r.input.now.steer.as === 'direct' && r.input.now.steer.y > 0);
  r.up(1);
  const prop = rig('air/dive', 'classic');
  prop.input.down(1, 230, 190, 0); prop.input.move(1, 230, 250, 0);
  assert.ok(prop.input.now.steer.as === 'stick' && prop.input.now.steer.y < 0);
  const m = rig('air/modern', 'classic', { control: { mirror: true } });
  m.input.down(1, m.input.now.boxes.STICK.x + 300, 190, 0); m.input.move(1, m.input.now.boxes.STICK.x + 360, 190, 0);
  assert.equal(m.input.now.steer.as, 'direct', '左右對調時，拖曳的那一半也換邊；往右拖還是右轉');
  assert.ok(m.input.now.steer.x > 0);
});
test('兩支搖桿先按的為準；機槍鍵拖著也能修正，搖桿一按就讓給搖桿', () => {
  const r = rig('air/dive', 'classic');
  r.down(1, 'STICK').move(1, 'STICK', 75, 0);
  r.input.down(2, 230, 150, 0); r.input.move(2, 130, 150, 0);
  assert.equal(r.input.now.steer.x, 127);
  r.up(1).up(2);
  r.down(3, 'W1').move(3, 'W1', 75, 0);
  near(r.input.now.steer.x, 66, 1);
  r.down(1, 'STICK').move(1, 'STICK', -75, 0);
  assert.equal(r.input.now.steer.x, -127);
  r.up(1);
  near(r.input.now.steer.x, 66, 1);
  r.up(3);
  assert.equal(r.input.now.steer, null);
  const jet = rig('air/modern', 'classic').down(3, 'W1').move(3, 'W1', 75, 0);
  assert.equal(jet.input.now.steer, null, 'F/A-18 預設不能拖');
});
test('油門：按住每秒加六成；直條拖到刻度放開會吸住，點一下刻度也行；不用滑到就直接點不會跳', () => {
  const k = rig('air/dive', 'unified').down(1, 'P2').run(0.5).up(1);
  near(k.power, 0.8, 0.03);
  const s = rig('air/modern', 'classic');
  s.power = 0.2;
  const b = s.input.now.boxes.SLIDER, y = (h) => b.y + b.h * (1 - h);
  s.input.down(1, b.x + 10, y(0.2), 0); s.input.move(1, b.x + 10, y(0.23) - 12, 0); s.input.move(1, b.x + 10, y(0.23) - 12 - b.h * 0.3, 0); s.up(1);
  assert.equal(s.acts().at(-1), 'power.auto=on');
  s.keys['power.auto'].on = true;
  s.input.down(1, b.x + 10, y(0.7), s.t); s.run(0.05).up(1);
  assert.equal(s.acts().at(-1), 'power.strafe=on');
  const n = s.log.length;
  s.input.down(1, b.x + 10, y(0.1), s.t); s.run(0.05).up(1);
  assert.equal(s.log.length, n);
});
test('按住改成開關：按一下開、再按一下關；沒有要連點的', () => {
  const r = rig('air/dive', 'unified', { control: { holdToToggle: true } });
  r.tap('W1').run(1);
  assert.deepEqual(r.acts(), ['fire.main']);
  assert.deepEqual(r.tap('W1').acts(), ['fire.main', 'fire.main↑']);
});
test('戰車主砲放開才射；其他座位按下就射。裝填中按著，裝好就開始', () => {
  const t = rig('tank/medium', 'unified').down(1, 'W1').run(0.4);
  assert.deepEqual(t.acts(), []);
  t.move(1, 'W1', 30, 0);
  assert.equal(t.only('look').length, 1, '按著拖＝慢慢瞄');
  assert.deepEqual(t.up(1).acts().slice(1), ['fire.main', 'fire.main↑']);
  const a = rig('air/dive', 'unified');
  a.keys['fire.main'].why = 'reloading';
  a.down(1, 'W1').run(0.3);
  assert.deepEqual([a.acts(), a.hints], [[], ['fire.main:reloading']]);
  a.keys['fire.main'].why = '';
  assert.deepEqual(a.run(0.1).up(1).acts(), ['fire.main', 'fire.main↑']);
});
test('暫停只叫外殼，不進紀錄；goto 第一下只切畫面', () => {
  const r = rig('ship/captain', 'unified').tap('S1');
  assert.deepEqual([r.paused, r.log.length], [1, 0]);
  r.tap('W2');
  assert.deepEqual([r.goto, r.log.length], [['secondary'], 0]);
  r.tap('W2');
  assert.equal(r.only('fire.second').length, 2);
});
test('鍵盤：同一格同一個動作；方向鍵有快慢，放開回正；按住不重複', () => {
  const r = rig('air/dive', 'classic');
  assert.ok(r.input.key('b', true, 0) && r.input.key('b', true, 0)); r.run(0.1);
  r.input.key('b', false, r.t);
  assert.deepEqual(r.acts(), ['drop.main']);
  r.input.key('s', true, r.t); r.run(0.1);
  assert.ok(r.input.now.steer.y > 0 && r.input.now.steer.y < 127);
  r.run(0.3);
  assert.equal(r.input.now.steer.y, 127);
  r.input.key('s', false, r.t); r.run(0.5);
  assert.equal(r.input.now.steer, null);
  assert.equal(rig('air/dive', 'classic').input.key('F5', true, 0), false, '不認得的鍵不攔');
  const ship = rig('ship/captain', 'unified');
  ship.input.key('d', true, 0); ship.run(0.4);
  assert.deepEqual(ship.input.now.steer, { as: 'helm', x: 127, y: 0 });
});
test('指向圈送世界方向；體感時搖桿那一塊只轉頭', () => {
  const c = rig('air/dive', 'unified', { control: { airInput: 'circle' }, host: { attitude: () => ({ yaw: 0, pitch: 0 }) } });
  c.down(1, 'STICK').move(1, 'STICK', 100, 0);
  const s = c.input.now.steer;
  assert.ok(s.as === 'circle' && s.dir[0] > 0.2 && s.dir[2] < 0);
  const t = rig('air/dive', 'unified', { control: { airInput: 'tilt' } });
  t.input.tick(0.1, { x: 40, y: 0 });
  assert.deepEqual(t.log[0].v, { as: 'tilt', x: 40, y: 0 });
  t.down(1, 'STICK').move(1, 'STICK', 50, 0);
  assert.equal(t.looks.length, 1);
  t.input.tick(0.2, null);
  assert.equal(t.input.now.steer, null, '感應器沒了就放開');
});

test('每個動作在每一種不能用的狀態按下去：不送、有非空的原因', () => {
  const codes = Object.keys(pad.lang).filter((k) => /^why\.[a-z-]+$/.test(k)).map((k) => k.slice(4));
  let n = 0;
  for (const name of Object.keys(pad.seats)) {
    const spec = expandSeat(pad.seats, name);
    for (const phase of ['main', ...Object.keys(spec.phases)]) for (const code of codes) {
      const r = rig(name, 'unified');
      for (const k of Object.keys(r.keys)) r.keys[k] = { ...r.keys[k], why: code };
      r.input.phase(phase, -9);
      for (const s of r.input.now.slots) {
        if (s.how !== 'press' || !r.input.now.boxes[s.spot] || binds(s.bind).some((b) => ['steer', 'sys.pause'].includes(b.do))) continue;
        const [had, sent] = [r.hints.length, r.log.length];
        r.down(1, s.spot).run(0.02).up(1);
        assert.equal(r.log.length, sent, `${name} ${s.cell}`);
        assert.equal(r.hints.length, had + 1, `${name} ${s.cell} 沒說原因`);
        const [a, c] = r.hints.at(-1).split(':');
        assert.ok(whyText(pad.lang, a, c)?.length > 3, `${a} ${c}`);
        n++;
      }
    }
  }
  assert.ok(n > 5000, String(n));
});

// 同一份腳本，寫的是「哪一格、推多少」，不是座標
function script(r) {
  const [a, b] = r.push(76 / 127, 0);
  r.run(0.2).down('s', 'STICK').move('s', 'STICK', a, b).run(0.5).down('g', r.where('W1')).run(1.2).up('g');
  const [c, d] = r.push(-38 / 127, 64 / 127);
  r.move('s', 'STICK', c, d).run(0.4).tap('W2').run(0.3).tap('W7', 'bow').up('s').run(0.3).tap('W6').tap('V1').tap('S5').run(0.5);
  return r.tap('S4').run(0.2);
}
test('同一段操作在經典、一致、左右對調做出來，是同一份動作紀錄；重播的雜湊相同', () => {
  for (const name of ['air/modern', 'air/dive', 'air/fighter', 'air/torpedo']) {
    const all = [['classic', false], ['unified', false], ['unified', true], ['classic', true]].map(([id, mirror]) => script(rig(name, id, { control: { mirror } })));
    // 只有看的動作准差幾步：F/A-18 的經典版面那顆鍵還兼「按住看後方」，短按要等放開才算。看不影響模擬
    const flat = (r) => r.log.map((e) => (e.a === 'view.sight' ? { ...e, step: 0 } : e));
    for (const r of all.slice(1)) assert.deepEqual(flat(r), flat(all[0]), name);
    const hashes = all.map((r) => replay(r.log, 300));
    assert.equal(new Set(hashes).size, 1, name);
    assert.ok(all[0].log.length > 8);
  }
});
test('紀錄裡沒有座標：每一筆只有動作、值、哪一步', () => {
  const r = script(rig('air/modern', 'classic'));
  for (const e of r.log) assert.deepEqual(Object.keys(e).filter((k) => !['step', 'a', 'v', 'up'].includes(k)), []);
});
test('17 種畫面、兩種版面、左右對調：每個座位每一格都按得到、送得出去', () => {
  for (const name of Object.keys(pad.seats)) for (const id of expandSeat(pad.seats, name).layouts) for (const mirror of [false, true]) for (const screen of SCREENS) {
    const r = rig(name, id, { screen, control: { mirror } });
    for (const s of r.input.now.slots) {
      if (s.how !== 'press' || !r.input.now.boxes[s.spot] || ['STICK', 'HELM'].includes(s.cell)) continue;
      const before = r.log.length + r.paused + r.goto.length;
      r.down(1, s.spot).run(0.02).up(1);
      assert.ok(r.log.length + r.paused + r.goto.length > before, `${name} ${id} ${mirror} ${screen.w} ${s.spot}`);
    }
  }
});
test('開關：送的是 values 裡的另一個，不一定叫 on、off；帶參數的開著時送 off', () => {
  // 照說明頁的表填快照：開著填另一個，自動改平沒開時不填
  const flip = (r, ref, cell, phase = 'main') => {
    const { id, param } = splitRef(ref), values = pad.actions.find((x) => x.id === id).values;
    if (phase !== 'main') r.input.phase(phase, -9);
    for (const on of [false, true]) { r.keys[ref] = { why: '', on, ...(param ? on && { next: 'off' } : { next: values[on ? 1 : 0] }) }; r.tap(cell); }
    return r.only(id).map((e) => e.v);
  };
  for (const id of ['unified', 'classic']) assert.deepEqual(flip(rig('air/dive', id), 'gear', 'W2', 'deck'), ['down', 'up']);
  assert.deepEqual(flip(rig('air/dive', 'unified'), 'hook', 'W4', 'deck'), ['down', 'up']);
  assert.deepEqual(flip(rig('bomber/high', 'unified'), 'bay', 'W3'), ['open', 'shut']);
  assert.deepEqual(flip(rig('air/dive', 'unified'), 'sys.map', 'S2'), ['open', 'shut']);
  assert.deepEqual(flip(rig('air/dive', 'unified'), 'auto:level', 'S3'), ['level', 'off']);
  for (const d of pad.actions) if (d.input === 'toggle') assert.ok(d.values?.length >= 2, `${d.id} 沒有寫開關的值`);
});
