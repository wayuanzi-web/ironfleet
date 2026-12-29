// 外觀模組不用瀏覽器就驗得到的：色調曲線、材質表、分區換成圖、網格、外形表。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toneOf } from '../../engine/base/look/curve.js';
import { BARREL, finishOf, FROM, TYPES } from '../../engine/base/look/materials.js';
import { cover, hurtOf, LEVELS, makeMarks } from '../../engine/base/look/marks.js';
import { foamGeometry, MAX } from '../../engine/base/look/fleet.js';
import { linesOf, wireGeometry } from '../../engine/base/look/wires.js';
import { boxOf, makeSheet, rowsOf } from '../../engine/base/look/body.js';
import { noiseData, SIZE } from '../../engine/base/look/noise.js';
import { SKINS, TILE } from '../../engine/base/look/glsl.js';

test('色調曲線：越亮越亮、不爆掉、黑的還是黑的；暗部偏冷、亮部偏暖', () => {
  let was = -1; for (const x of [0, .001, .01, .05, .18, .5, 1, 2, 5, 20]) { const c = toneOf([x, x, x]), l = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; assert.ok(l >= was - 1e-6, `${x}：${l} < ${was}`); assert.ok(c.every(v => v >= 0 && v <= 1)); was = l; }
  assert.ok(Math.max(...toneOf([0, 0, 0])) < .001); const dark = toneOf([.02, .02, .02]), lit = toneOf([2, 2, 2]); assert.ok(dark[2] > dark[0]); assert.ok(lit[0] > lit[2]);
});
test('材質表：八種名字都有船與不是船兩格；不認得的名字當漆面；合併過的來源看第一個認得的；要用的表面細節都存在', () => {
  assert.deepEqual(Object.keys(TYPES).sort(), ['canvas', 'deck', 'emissive', 'glass', 'hull', 'metal', 'paint', 'rubber']);
  assert.deepEqual(finishOf('沒這種', undefined, true), TYPES.paint.ship); assert.equal(finishOf('paint', 'xx+skin+dd', false).skin, 'plane'); assert.equal(finishOf('hull', 'constructor', true).skin, 'hull');
  for (const f of [...Object.values(TYPES).flatMap(t => [t.ship, t.other]), ...Object.values(FROM)]) if (f.skin) assert.ok(SKINS[f.skin], f.skin);
  assert.ok(BARREL.name.test('gun_1') && !BARREL.name.test('turret_1'));
});
test('分區蓋到哪：分段、方塊、球、膠囊；有一軸不看就只看另外兩軸', () => {
  const soft = [.5, .5, 1], sec = { shape: 'section', y0: -8, y1: 9, z0: -30, z1: 20 }; assert.equal(cover(sec, [null, 0, 0], soft), 1); assert.equal(cover(sec, [null, 0, 40], soft), 0); assert.ok(cover(sec, [null, 0, 20.5], soft) > 0 && cover(sec, [null, 0, 20.5], soft) < 1);
  assert.equal(cover({ shape: 'box', at: [0, 10, 0], size: [4, 4, 4] }, [1, null, 1], soft), 1); assert.equal(cover({ shape: 'box', at: [0, 10, 0], size: [4, 4, 4] }, [5, null, 1], soft), 0);
  assert.equal(cover({ shape: 'sphere', at: [0, 0, 5], r: 2 }, [null, 0, 5], soft), 1); assert.equal(cover({ shape: 'capsule', at: [0, 0, 0], to: [0, 0, 20], r: 2 }, [0, null, 15], soft), 1); assert.equal(cover({ shape: 'capsule', at: [0, 0, 0], to: [0, 0, 20], r: 2 }, [9, null, 15], soft), 0);
  assert.deepEqual(LEVELS, [.35, .7, 1]); assert.equal(hurtOf({ state: 'ok', hpFrac: .3 }), .7); assert.equal(hurtOf({ state: 'destroyed', hpFrac: .5 }), 1);
});
const M = { body: { zones: [{ zone: 'bow', shape: 'section', y0: -5, y1: 5, z0: -50, z1: -10 }, { zone: 'mid', shape: 'section', y0: -5, y1: 5, z0: -10, z1: 50 }] }, box: { lo: [-5, -5, -50], hi: [5, 5, 50] } };
const unit = (bow, mid, o = {}) => ({ vel: [3, 0, 4], life: 'ok', zones: { bow: { state: 'ok', hpFrac: bow, fire: 0 }, mid: { state: 'ok', hpFrac: mid, fire: 0, ...o } } });
const cell = (t, slot, u, v) => { const W = TILE.w * TILE.cols, x = slot % TILE.cols * TILE.w + Math.round(u * (TILE.w - 1)), y = Math.floor(slot / TILE.cols) * TILE.h + Math.round(v * (TILE.h / 2 - 1)), o = (y * W + x) * 2; return [t.image.data[o], t.image.data[o + 1]]; };
test('每一台自己的受損：各一格、互不影響；沒變不重畫；一秒最多十次；離場就還回去', () => {
  const k = makeMarks(); k.begin(); const a = [...k.of(1, unit(.3, 1), M, 0)], b = [...k.of(2, unit(1, .1, { fire: 1 }), M, 0)], c = [...k.of(3, unit(1, 1), M, 0)]; k.end();
  assert.equal(a[1], 5); assert.equal(c[0], -1, '沒壞的不占格子'); assert.notEqual(a[0], b[0]); assert.deepEqual(cell(k.tex, a[0], .1, .5), [179, 0]); assert.deepEqual(cell(k.tex, a[0], .8, .5), [0, 0]); assert.deepEqual(cell(k.tex, b[0], .8, .5), [230, 255]);
  const n = k.stat.paints; k.begin(); k.of(1, unit(.3, 1), M, 1); assert.equal(k.stat.paints, n, '沒變'); k.of(1, unit(.2, 1), M, 2); assert.equal(k.stat.paints, n + 1); k.of(1, unit(.1, 1), M, 2.05); assert.equal(k.stat.paints, n + 1, '太快'); k.of(1, unit(.1, 1), M, 2.2); assert.equal(k.stat.paints, n + 2); k.end();
  assert.equal(k.stat.units, 1); k.begin(); assert.equal(k.of(9, unit(.5, .5), M, 3)[0], b[0], '離場的那一格拿回來用'); k.end(); k.clear(); assert.equal(k.stat.units, 0);
});
test('格子用完、或沒有分區位置：退成整台一起變髒，不丟例外', () => {
  const k = makeMarks(), all = TILE.cols * TILE.rows; k.begin(); for (let i = 0; i < all; i++) assert.ok(k.of(i, unit(.5, .5), M, 0)[0] >= 0); const o = k.of(all, unit(.5, .5), M, 0); assert.equal(o[0], -1); assert.ok(Math.abs(o[2] - .5) < .01); k.end();
  const q = makeMarks(); q.begin(); const p = q.of(1, unit(0, 1, { fire: .8 }), null, 0); assert.deepEqual([p[0], p[2], p[3]], [-1, .5, .8]); assert.ok(q.of(2, { ...unit(1, 1), life: 'dying' }, M, 0)[2] >= .5);
});
test('白沫、天線的網格：索引不越界；一段天線四個點；寫壞的線略過', () => {
  const { g, spray, all } = foamGeometry(), n = g.attributes.aFoam.count; assert.ok(spray > 0 && spray < all && all === g.index.count); assert.ok(Math.max(...g.index.array) < n); assert.ok(MAX >= 24);
  assert.deepEqual(linesOf('[[[0,0,0],[0,5,0],[0,5,9]],[[1,1,1]]]').length, 1); assert.deepEqual(linesOf(undefined), []); const w = wireGeometry([[[0, 0, 0], [0, 5, 0], [0, 5, 0], [0, 5, 9]]]); assert.equal(w.attributes.position.count, 8); assert.equal(w.index.count, 12); assert.ok(w.boundingSphere.radius > 10);
});
test('身體資料：有甲板才算船；沒有資料也做得出來', () => {
  assert.equal(rowsOf(null), null); const deck = [[-50, 8, 3, 2], [0, 6, 9, 8], [50, 6, 7, 6]]; assert.equal(rowsOf({ layout: { deck } }), deck);
  const s = makeSheet({ layout: { deck }, size: { lo: [-9, -5, -50], hi: [9, 30, 50] }, look: { grime: .4, deck: 'linoleum' } }, 60); assert.ok(s.ship); assert.equal(s.uniforms.uF.value.x, .4); assert.equal(s.uniforms.uF.value.z, 2); assert.equal(s.uniforms.uBoxS.value.z, 100);
  const p = makeSheet(null, 5); assert.equal(p.ship, false); assert.deepEqual(boxOf(null, 5).hi, [5, 5, 5]);
});
test('共用雜訊：每次算出來都一樣、四邊接得起來', () => {
  const a = noiseData(), S = SIZE, at = (x, y, c) => a[(y * S + x) * 4 + c]; assert.deepEqual(a, noiseData()); let seam = 0, inner = 0; for (let y = 0; y < S; y++) { seam += Math.abs(at(0, y, 0) - at(S - 1, y, 0)); inner += Math.abs(at(100, y, 0) - at(101, y, 0)); } assert.ok(seam < inner * 2 + S, `${seam} ${inner}`);
});
