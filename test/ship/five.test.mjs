// 船的五個問題：聽命令、自己會打、玩家和電腦接得上、各種武器打到都走同一個接口、存下再還原一樣。真的三艘船。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, armed, drones, ARMED } from './aa.mjs';
import { ship, boat, blow } from './sink.mjs';
import { units, wrap, RAD } from './sea.mjs';
import { SIT, setup } from '../../engine/core/test/fakes.js';
import { lacks } from '../../engine/core/keys.js';
import { ACTIONS } from '../../engine/ship/wheel.js';
import fs from 'node:fs';

const head = u => Math.atan2(u.vel[0], -u.vel[2]), Y = 'pacific.yamato-1945', H = 'pacific.yahagi-1945', K = 'pacific.kagero-1945', DEFS = JSON.parse(fs.readFileSync(new URL('../../engine/schema/pad/actions.json', import.meta.url), 'utf8')).actions, state = b => JSON.stringify([...b.snapshot().units.values()].map(u => [u.id, u.pos, u.vel, u.rot, u.life, u.zones]));

test('一、聽命令：去、跟、攻擊、撤，換了命令就改', () => {
  const b = fight([armed('y', Y, 1, undefined, { do: 'goto', at: [6000, 0, 0] }), armed('k', K, 1, undefined, { do: 'follow', target: 'y' }, { at: [-800, 0, 400] })]);
  b.step(60 * 300); let [y, k] = units(b); assert.ok(Math.abs(wrap(y.hdg - Math.PI / 2)) < 20 * RAD, '往東去'); const dist = Math.hypot(y.pos[0] - k.pos[0], y.pos[2] - k.pos[2]); assert.ok(dist < 2500, `跟著，${dist.toFixed()} 公尺`);
  b.command({ to: 'y', do: 'goto', at: [y.pos[0], 0, 20000] }); b.step(60 * 300); [y] = units(b); assert.ok(Math.abs(wrap(y.hdg - Math.PI)) < 20 * RAD, '改往南');
});
test('二、沒有玩家也自己打：看得到敵機、敵船就開火，三艘都會', () => {
  for (const id of [Y, H, K]) { const b = fight([armed('s', id, 1, undefined, null, { speed: 0 }), drones('d', 1, [1200, 400, 0], { r: 1200, v: 120 })]); b.step(60 * 40); assert.ok(b.drain().filter(e => e.kind === 'fire').length > 5, id); }
  const b = fight([armed('s', Y, 1, undefined, null, { speed: 0 }), armed('t', K, 1, undefined, null, { side: 'blue', at: [6000, 0, 0], speed: 0 })]); b.step(60 * 120); assert.ok(b.drain().some(e => e.kind === 'fire' && e.weapon === 'pacific.jp-46cm-ap'), '主砲打船');
});
test('三、玩家開和電腦開接得上：接手那一下不跳，車鐘和舵有用，放手電腦接回去', () => {
  const x = setup(), seat = { ...ARMED[Y], seats: [{ seat: 'ship', preset: 'gunnery', takeover: true }] };
  const b = fight([armed('y', Y, 1, undefined, { do: 'goto', at: [0, 0, -60000] }, { side: 'blue' }), drones('d', 1, [1500, 400, 0], { r: 1500, v: 100 }, { side: 'red' })], { units: { [Y]: seat, jet: { ...x.tables.units.jet, sensors: [] } }, player: x.player, roles: [{ ...x.roles[0], main: 'd', start: { at: [0, 900, 9000], hdg: Math.PI, speed: 90 } }] }), me = () => [...b.snapshot().units.values()].find(u => u.group === 'y');
  b.step(60 * 20); const was = [...me().vel]; assert.equal(b.sit({ ...SIT, unit: me().id, seat: 'ship', preset: 'gunnery' }), ''); b.step(2); b.act('auto', 'guns'); b.step(120); const now = me().vel; assert.ok(Math.hypot(now[0] - was[0], now[2] - was[2]) < 0.5, '接手不跳');
  const keys = b.snapshot().player.keys; for (const a of ACTIONS) assert.ok(keys[a], a); assert.deepEqual(lacks(Object.fromEntries(ACTIONS.map(a => [a, keys[a]])), DEFS), []); b.drain();
  b.act('power.half'); b.act('steer', { x: 127, y: 0 }); b.step(60 * 60); const u = me(); assert.ok(head(u) > 20 * RAD, `右舵往右 ${head(u)}`); assert.ok(Math.hypot(...u.vel) < 9.5, '半速'); assert.equal(b.snapshot().player.keys['power.half'].on, true); assert.ok(b.drain().some(e => e.kind === 'fire' && e.who === u.id), '砲交給電腦，照打');
  b.leave(); b.step(60 * 400); assert.ok(Math.abs(head(me())) < 30 * RAD, `電腦照原來的命令開回去 ${head(me())}`);
});
test('四、各種武器打到：同一個接口，水下的開洞進水、炸彈壞分區著火、機槍打不穿', () => {
  for (const id of ['yamato-1945', 'yahagi-1945', 'kagero-1945']) {
    const what = ship(id), half = what.spec.size.hi[0], wet = by => { const b = boat(what); const r = b.hit({ ...blow(by, [-half, -2, 0]), ...(by === 'near' ? { local: [-half - 2, 0, 0] } : {}) }); b.run(20); return [b.s.wet, r]; };
    for (const by of ['fish', 'skimmer', 'near']) { const [w] = wet(by); assert.ok(w > 0, `${id} ${by} 進水`); } assert.equal(wet('mg')[0], 0);
    const b = boat(what), z = what.spec.zones.find(q => q.at && q.at[1] > 3 && q.hp < 400) ?? what.spec.zones[0]; for (let i = 0; i < 12; i++) b.hit(blow('bomb', z.at)); assert.ok(Object.values(b.s.zones).some(q => q.state !== 'ok'), `${id} 炸壞分區`); b.hit({ ...blow('bomb', z.at), by: 0 });
  }
});
test('五、存下再還原，接著跑一模一樣：開著打、著火、正在往後看有沒有救的時候都可以存', () => {
  const make = () => fight([armed('y', Y, 1, undefined, { do: 'goto', at: [0, 0, -60000] }), armed('k', K, 2, undefined, { do: 'follow', target: 'y' }, { at: [900, 0, 900] }), drones('d', 3, [1500, 400, 0], { r: 1500, v: 120 })]);
  const a = make(); a.step(1500); const j = structuredClone(a.save()), b = a.core.restoreBattle(j, a.rules); assert.equal(typeof b, 'object'); a.step(2400); b.step(2400); assert.equal(state(a), state(b));
});
