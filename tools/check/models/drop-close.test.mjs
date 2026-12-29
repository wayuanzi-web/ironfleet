// 會掉的零件碰上近景分段與沉沒版：整塊算在一段、合併版留著同名的節點，拿掉以後三種畫法都真的少那一塊
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAny } from '../../models/lib/check.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ } from '../../models/lib/gallery/shots.mjs';
import { find } from '../../models/lib/doc.mjs';
import { writeJson } from '../../models/lib/util.mjs';
import { sand } from './helper.mjs';
import { level5, open, own } from './close-helper.mjs';
test('自己做的 5 級船：會掉的桅杆跨過切面，近景整塊在一段；沉沒版留著節點；拿掉以後不會長回來', async (t) => {
  const s = await sand(t); const d = s.at('models/sea/fake-ship-a'); level5(d); writeJson(`${d}/detail/5.json`, [{ id: 'locker-9', part: 'fake-locker', at: [2.2, 'deck', 6], yaw: 0, why: '多一個箱子', src: '測試', conf: '假設' }]);
  s.edit('models/sea/fake-ship-a/params.json', (p) => { p.closeCuts = [-7, 14]; p.drops = { mast: { zone: 'bridge', pick: [{ x: [-1, 1], y: [9.5, 19], z: [-8, -5] }] } }; }); const R = s.repo(); const r = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(r.rules.bad, []); const { near, close, sinking } = r.index.layers; const N = 'drop_mast'; const tris = async (l) => { const n = find(await open(s, l), N); return n ? own(n) : 0; };
  const whole = await tris(near); assert.ok(whole > 0); const each = await Promise.all(close.map(tris)); assert.equal(each.filter(Boolean).length, 1, `只在一段：${each}`); for (const l of sinking) assert.ok(find(await open(s, l), 'moving').getSkin().listJoints().some((n) => n.getName() === N), `${l.of} 的合併版留著 ${N}`);
  const g = await buildGallery(s.repo(), { out: s.out, only: new Set(['_fake.fake-ship-a']) }); const c = await camera(g.dir, { w: 400, h: 260 }); t.after(() => c.close()); const shot = async (o) => (await c.shot({ ref: '_fake.fake-ship-a', az: 80, el: 10, zoom: 3, look: [0, 12, -6], ...o })).png;
  const views = [{ lod: 'LOD0' }, { lod: 'CLOSE' }, ...['A', 'B', 'C'].map((seg) => ({ lod: 'CLOSE', seg })), { lod: 'SINK_NEAR' }, { lod: 'SINK_CLOSE' }]; const bare = []; for (const lod of ['LOD0', 'CLOSE']) bare.push(await shot({ lod, gone: true })); for (const v of views) { const [a, b] = [await shot(v), await shot({ ...v, gone: true })]; const why = JSON.stringify(v); const back = Math.min(...await Promise.all(bare.map(async (x) => (await differ(b, x)).frac))); assert.ok((await differ(a, b)).frac > 0.003, `${why} 拿掉看得出來`); assert.ok(back < 0.001, `${why} 拿掉以後沒有長回來：${back}`); }
});
