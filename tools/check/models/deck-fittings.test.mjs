// 艦首與甲板小零件：別艘船在參數檔寫了就做得出來，寫錯要講得出是哪一格
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { validate } from '../../models/lib/format.mjs';
import { body } from '../../models/lib/templates/warship.mjs';
import { readJson } from '../../models/lib/util.mjs';

const YAMATO = path.resolve(import.meta.dirname, '../../../packs/pacific/models/sea/yamato-1945'); const NO = process.env.MODELS_PYTHON || process.env.CI ? false : '沒有裝 Blender（MODELS_PYTHON）';
const { stations, hull: { portholes, ...hull } } = readJson(path.join(YAMATO, 'params.json')); const own = readJson(path.join(YAMATO, 'ship.json')).bow;
const bow = { scale: 0.7, hawse: own.hawse, bulwark: own.bulwark, anchor: { out: 1.5, fluke: 18 }, chain: own.chain, stopperZ: own.stopperZ, gypsy: own.gypsy, navel: own.navel, capstan: own.capstan, jack: own.jack, bitts: own.bitts };
const ship = (more) => ({ schema: 1, type: 'ship', dims: { length: 263 }, stations, hull, blocks: [], ...more });
const points = (soups) => soups.flatMap((s) => { const out = []; for (let i = 0; i < s.p.length; i += 3) out.push(s.p.slice(i, i + 3)); return out; });

test('艦首、甲板小零件的格子：少必填、寫錯名字都擋', () => {
  assert.deepEqual(validate('params', ship({ bow, fittings: { bitts: [10], wires: [{ from: ['jack'], to: [0, 20, 0], sag: 1, both: true }] } })), []);
  const { hawse, ...no } = bow; assert.ok(hawse); assert.match(validate('params', ship({ bow: no })).join(), /hawse/);
  assert.match(validate('params', ship({ fittings: { bollards: [10] } })).join(), /bollards/); assert.match(validate('params', ship({ bow: { ...bow, scale: 0 } })).join(), /scale/);
});
test('沒寫就沒有；寫了，錨與甲板零件都在船上，纜線接得到旗桿頂；接到沒有的地方就停', { skip: NO }, () => {
  assert.ok(portholes.length); assert.ok(!('fine' in body(ship({}), { level: 3 })));
  const b = body(ship({ bow, fittings: { bitts: [10], vents: [[3, 40]], wires: [{ from: ['jack'], to: [0, 20, 0], sag: 1 }, { from: ['jack', 1, 0, 0], to: [4, 20, 0], both: true }] } }), { level: 3 });
  const p = points(b.fine); assert.ok(p.length > 3000); const near = (z0, z1) => p.filter((q) => q[2] > z0 && q[2] < z1);
  assert.ok(near(8, 12).some((q) => q[0] > 5) && near(8, 12).some((q) => q[0] < -5), '繫纜樁左右各一'); assert.ok(near(39, 41).length); assert.ok(Math.min(...p.map((q) => q[2])) > -135);
  const k = own.jack; assert.equal(b.wires.length, 3); const top = b.wires[0].flat().slice(0, 3); assert.ok(Math.abs(top[2] - k.z) < 1, `旗桿頂 z ${top[2]}`);
  assert.throws(() => body(ship({ fittings: { wires: [{ from: ['mast0.top'], to: [0, 20, 0] }] } }), { level: 3 }), /mast0\.top/);
});
