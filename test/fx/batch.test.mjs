// 閃、球、煙、火、星、光、熱：跟著風走、大小照算式、熱浪什麼時候有。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { F, KIND } from '../../engine/fx/draw/pool.js';
import { SIDE, THICK, TILES, bake } from '../../engine/fx/draw/bake.js';
import { measure } from '../../engine/fx/director/size.js';
import { DATA, TIERS, rig } from './rig.mjs';
/** 現在畫的每一片在哪裡、多大、多熱（照著色器的公式再算一次） */
function bits(scene, t) {
  let m; scene.traverse(x => { if (x.name === 'fx-bits') m = x; }); const d = m.material.uniforms.tBits.value.image.data, out = [];
  for (let i = 0; i < m.geometry.instanceCount; i++) {
    const o = m.geometry.attributes.aId.array[i] * F, age = Math.max(0, t - d[o]), u = age / d[o + 1], k = d[o + 11], e = k > 1e-3 ? (1 - Math.exp(-k * age)) / k : age, fall = k > 1e-3 ? (age - e) / k : age * age / 2, at = j => d[o + 2 + j] + d[o + 8 + j] * age + (d[o + 5 + j] - d[o + 8 + j]) * e;
    out.push({ kind: d[o + 17], x: at(0), y: at(1) - d[o + 12] * fall + d[o + 13] * (1 - Math.exp(-d[o + 14] * age)), z: at(2), size: d[o + 15] + (d[o + 16] - d[o + 15]) * (1 - (1 - u) ** 2), heat: d[o + 24] * Math.exp(-age / d[o + 25]) });
  }
  return out;
}
const mean = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length, blow = w => (x, y, z, out) => { out.x = w; out.y = 0; out.z = 0; return out; };

test('風從兩邊吹：煙、塵、蒸汽、火場的煙都倒向下風；沒有風就直直往上', () => {
  for (const [id, sec] of [['smoke.column', 12], ['fire.ship', 12], ['blast.he', 8], ['dust.shelling', 6], ['leak.steam', 4], ['smoke.after-blast', 8]]) {
    const [east, west, calm] = [8, -8, 0].map(w => { const scene = new Scene(), r = rig({ scene, wind: blow(w) }); r.run(1 / 60); r.fx.play(id, [0, 0, 0], { seed: 5, dose: { medium: 'skin', mat: 'steel' } }); r.run(sec, [], 30); return mean(bits(scene, r.snap.t).filter(b => b.kind === KIND.puff), b => b.x); });
    assert.ok(east > calm + 4 && west < calm - 4, `${id} ${east} ${calm} ${west}`); assert.ok(Math.abs(calm) < 4, `${id} 沒有風卻偏了 ${calm}`);
  }
});
test('火球多大照算式：最大的時候，外緣和算出來的半徑差 10% 以內', () => {
  // 一團在自己那張貼片裡佔多寬：直接量烘好的圖（濃度過半的面積換成半徑）
  const pic = bake().a; let area = 0; for (let i = 3; i < pic.length; i += 4) if (1 - Math.exp(-((pic[i] / 255) ** 2) * THICK * 3.5) > 0.5) area++; const BODY = Math.sqrt(area / TILES / Math.PI) / (SIDE / 2) / 0.94; assert.ok(BODY > 0.7 && BODY < 0.9);
  for (const kg of [20, 121, 800]) {
    const z = measure(DATA.table['blast.he'], { chargeKg: kg, medium: 'air' }, DATA.scale); let most = 0;
    for (let seed = 1; seed < 9; seed++) { const scene = new Scene(), r = rig({ scene }); r.cam.pos = [0, 100, 60 * Math.cbrt(kg / 10)]; r.run(1 / 60); r.fx.play('blast.he', [0, 100, 0], { seed, dose: { chargeKg: kg, medium: 'air' } }); r.run(z.ballSec * 0.55, [], 120);
      const hot = bits(scene, r.snap.t).filter(b => b.kind === KIND.puff && b.heat > 0.15), side = hot.map(b => Math.hypot(b.x, b.z) + b.size * BODY).sort((a, b) => b - a); most += side[Math.floor(side.length * 0.1)] / 8; }
    assert.ok(Math.abs(most / z.ballM - 1) < 0.1, `${kg} 公斤：${most}，算式 ${z.ballM}`);
  }
});
test('熱浪：近看火場才有；省電檔、「晃動少一點」、離遠了都沒有', () => {
  const go = (o, far = 60) => { const r = rig(o); r.cam.pos = [0, 10, far]; r.run(1 / 60); r.fx.play('fire.ship', [0, 0, 0], { seed: 2 }); r.run(1); return r.fx.stat.haze; };
  assert.equal(go(), 1); assert.equal(go({ tier: TIERS.low }), 0); assert.equal(go({ calm: () => ({ shake: true }) }), 0); assert.equal(go({}, 5000), 0);
});
test('越燒越大：火勢加大，火焰更高、更熱的片更多；快滅了只剩煙', () => {
  const go = fire => { const scene = new Scene(), r = rig({ scene }); r.cam.pos = [0, 10, 80]; r.run(1 / 60); r.fx.play('fire.ship', [0, 0, 0], { seed: 4, dose: { fire } }); r.run(4, [], 30); const hot = bits(scene, r.snap.t).filter(b => b.heat > 0.4 && b.kind !== KIND.spark && b.kind !== KIND.glow); return hot.length ? Math.max(...hot.map(b => b.y + b.size)) : 0; };
  const [s, m, l] = [0.1, 0.5, 1].map(go); assert.ok(l > m * 1.15 && m > s, `${s} ${m} ${l}`);
});
