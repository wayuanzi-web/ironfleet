// 後桅（雷達）、前後測距儀是會掉的零件。掉了以後，同一區的冒煙點還要貼著剩下的船，不可以懸在半空。
// 用原檔的網格，把每一件外框裡的三角形拿掉再量；砲塔不在這裡查（見交接檔：砲塔掉了，火要往下移到砲塔井）。
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { open } from '../../models/lib/classic.mjs'; import { flatten } from '../../models/lib/inspect/scene.mjs'; import { triGap } from '../../models/lib/inspect/touch.mjs';
const P = new URL('../../../packs/pacific/', import.meta.url); const hull = JSON.parse(fs.readFileSync(new URL('units/yamato-1945/hull.json', P), 'utf8')); const NEAR = 1.5; const LOOSE = 0.4; // 修補程式把小件移過最多 36 公分，原檔的框要放寬
const left = (p, { lo, hi }) => { const out = []; for (let t = 0; t < p.length; t += 9) { let gone = true; for (let k = 0; k < 9 && gone; k++) gone = p[t + k] >= lo[k % 3] - LOOSE && p[t + k] <= hi[k % 3] + LOOSE; if (!gone) out.push(t); } return out; };
const gap = (p, ts, at) => { const q = [...at, ...at, ...at]; let best = Infinity; for (const t of ts) { let far = 0; for (let k = 0; k < 3; k++) { const [a, b, c] = [p[t + k], p[t + 3 + k], p[t + 6 + k]]; far = Math.max(far, Math.min(a, b, c) - at[k], at[k] - Math.max(a, b, c)); } if (far < best) best = Math.min(best, triGap(p, t, q, 0)); } return best; };
test('雷達、前後測距儀掉了以後，那一區的冒煙點還貼著船；舊位置會被抓到', async () => {
  const { p } = flatten(await open(new URL('models/sea/yamato-1945/source.glb', P).pathname));
  for (const [drop, point, old] of [['mainmast', 'smoke_radar', [0, 38, 37]], ['director_fore', 'smoke_director', [0, 43.2, 4.5]], ['director_aft', 'smoke_aft_bridge', [0, 25.6, 40.5]]]) {
    const d = hull.drops[drop]; assert.equal(hull.points[point].zone, d.zone); const ts = left(p, d); assert.ok(ts.length < p.length / 9, `${drop} 沒有拿掉東西`);
    const now = gap(p, ts, hull.points[point].at); assert.ok(now <= NEAR, `${drop} 掉了以後，${point} 離船 ${now.toFixed(1)} 公尺`); assert.ok(gap(p, ts, old) > NEAR, `${point} 的舊位置應該會懸空`);
  }
});
