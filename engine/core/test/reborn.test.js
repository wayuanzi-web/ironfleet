// 行為模組開場與還原各拿到什麼：還原時拿得到同一份兵器表，不用把它存進每一個單位。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run } from './lab.js';
import { BEHAVIORS, SPECS, group } from './fakes.js';

test('還原多給兵器表與資料表：沒存進檔的從那裡拿回來，接著跑一模一樣；開場多給這一隊寫的其他格', () => {
  const S = BEHAVIORS.surface, got = [], born = [];
  const surface = { ...S, create(d) { born.push(d.more.sink ?? null); return S.create(d); }, save: ({ spec, ...rest }) => rest, restore: (json, x) => { got.push([x.spec.class, Object.keys(x.tables.units).length]); return { ...json, spec: x.spec }; } };
  const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, 0], { speed: 9, more: { ammo: {}, sink: { clockScale: 2 } }, order: { to: 'bb', do: 'goto', at: [5000, 0, 0] } }), group('cv', 'red', 'deck', [900, 0, 0])] }, { behaviors: { ...BEHAVIORS, surface } });
  assert.deepEqual(born, [{ clockScale: 2 }, null]); run(b, 5); const save = b.save(), c = b.core.restoreBattle(structuredClone(save), b.rules); assert.deepEqual(got, [['ship', Object.keys(SPECS).length], ['ship', Object.keys(SPECS).length]]); assert.equal(c.hash(), b.hash()); run(b, 5); run(c, 5); assert.equal(c.hash(), b.hash());
});
