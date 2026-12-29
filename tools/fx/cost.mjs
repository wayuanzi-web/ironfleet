// 量每個效果四圈各用幾片、幾個三角形，寫回效果檔的 cost。用法：node tools/fx/cost.mjs [--write] [編號的正規式]
// 量的是「一個效果從頭演到尾，最多的那一格」，再加一成五。draws 一律 0：全部效果共用同一次粒子、同一次貼花，多演一個不會多畫一次。
import { readFileSync, writeFileSync } from 'node:fs';
import { DATA, ROOT, doses, rig } from '../../test/fx/rig.mjs';
import { measure } from '../../engine/fx/director/size.js';
const write = process.argv.includes('--write'), only = new RegExp(process.argv.slice(2).find(a => a !== '--write') ?? '.'), RINGS = ['near', 'mid', 'far', 'outline'];
/** 一個效果的四圈 @param {string} id */
export function costOf(id) {
  const spec = DATA.table[id], cost = {}, up = /^(trail|break\.(balloon|aircraft)|smoke\.aircraft|fire\.aircraft|blast\.flak)/.test(id) && id !== 'trail.wake' && id !== 'trail.torpedo' ? 80 : 0;
  RINGS.forEach((ring, i) => {
    let bits = 0, tris = 0; for (const { dose } of [...doses(spec), { dose: {} }]) for (const seed of [5, 99]) for (const high of new Set([up, 0])) { // 空中的也在水面演一次：碎片落水要多用幾片
      const r = rig(), s = measure(spec, dose, DATA.scale).L / DATA.scale.rings.refM * 4, m = DATA.scale.rings.m; r.cam.pos = [0, high + 5, i === 0 ? 60 : i < 3 ? m[i] * s * 0.95 : m[2] * s * 1.3]; r.run(1 / 60);
      const at = [0, high, 0]; r.fx.play(id, at, { seed, dose }); if (i && !r.fx.stat.rings.every(x => x === ring || x === 'near') && process.env.DEBUG) console.log(id, ring, r.fx.stat.rings);
      const see = () => { bits = Math.max(bits, r.fx.stat.bits.live + (r.fx.stat.bits.quick ?? 0)); tris = Math.max(tris, r.fx.cost.tris); }; see();
      for (let k = 0; k < 30; k++) { r.run(1 / 30, [], 30); see(); } for (let k = 0; k < 24; k++) { r.run(k < 12 ? 0.25 : 1.5, [], 8); see(); }
    }
    cost[ring] = { particles: Math.ceil(bits * 1.15), draws: 0, tris: Math.ceil(tris * 1.15) };
  });
  return cost;
}
if (process.argv[1]?.endsWith('cost.mjs')) for (const id of Object.keys(DATA.table)) if (only.test(id)) {
  const cost = costOf(id); console.log(id.padEnd(20), Object.values(cost).map(c => `${c.particles}/${c.tris}`).join('  '));
  if (write) { const f = `${ROOT}packs/common/fx/${id}/fx.json`, s = readFileSync(f, 'utf8'); writeFileSync(f, s.replace(/ "cost": .*\n/, ` "cost": ${JSON.stringify(cost).replace(/,"/g, ', "').replace(/":/g, '": ')},\n`)); }
}
