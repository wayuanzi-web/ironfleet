// 材質同時有共用材質（lib）和自己的貼圖：展示頁照自己的漆色畫，共用貼圖只疊紋路，不可以整片蓋成別的顏色。
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { ship } from './helper.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ } from '../../models/lib/gallery/shots.mjs';
const mean = async (png) => (await sharp(png).removeAlpha().stats()).channels.map((c) => c.mean);
const shots = async (t, steps) => { const { s, only, build } = await ship(t, steps); await build(); const g = await buildGallery(s.repo(), { out: s.out, only, dir: path.join(s.out, 'g') }); const c = await camera(g.dir, { w: 320, h: 200, scale: 1 }); try { const at = { ref: '_fake.big', view: 'near', zoom: 6 }; return { deck: (await c.shot({ ...at, az: 90, el: 85, look: [0, 9, -100] })).png, side: (await c.shot({ ...at, az: 90, el: 5, look: [0, 4, 60] })).png }; } finally { await c.close(); } };

test('大和的船身、甲板各有自己的貼圖，再寫共用材質：顏色不變，多出紋路', async (t) => {
  const plain = await shots(t, []); const both = await shots(t, [{ do: 'material', from: 'deck', to: 'deck', lib: 'linoleum', why: '紋路' }, { do: 'material', from: 'hull', to: 'hull', lib: 'steel-hull', why: '紋路' }]);
  for (const k of ['deck', 'side']) { const [a, b] = [await mean(plain[k]), await mean(both[k])]; const off = Math.max(...a.map((v, i) => Math.abs(v - b[i]))); t.diagnostic(`${k} ${a.map(Math.round)} → ${b.map(Math.round)}`); assert.ok(off < 12, `${k} 平均顏色差 ${off.toFixed(1)}（0–255）`); assert.ok((await differ(plain[k], both[k])).frac > 0, `${k} 沒有疊上紋路`); }
});
