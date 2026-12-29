// 要真的瀏覽器：4,000 片一次畫完、片落在公式說的地方、風把煙吹向哪邊、白天黃昏夜各有各的亮度。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { DUSK, UPWIND, open } from './shoot.mjs';
let w;
before(async () => { w = await open({ size: [320, 180] }); });
after(async () => { await w?.close(); });
const page = async (run, arg) => { w.bad.length = 0; const out = await w.page.evaluate(run, arg); assert.deepEqual(w.bad, []); return out; };

test('4,000 片：一次繪製、8,000 個三角形；片落在公式算的位置', async () => {
  const r = await page(async () => {
    const T = await import('three'), { makeGpu } = await import('/engine/fx/draw/gpu.js'), { makePool, birth, where, KIND } = await import('/engine/fx/draw/pool.js'), { makeFog } = await import('/engine/base/draw/fog.js'), { ROW } = await import('/engine/fx/draw/decals.js');
    const c = document.createElement('canvas'); c.width = 320; c.height = 180; const gl = new T.WebGLRenderer({ canvas: c, preserveDrawingBuffer: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 16 / 9, 1, 5000), eye = [0, 0, 100], fwd = [0, 0, -1], pool = makePool(4000), gpu = makeGpu({ scene, fog: makeFog(), pool, marks: new Float32Array(ROW) }), veil = { white: 0, fog: 0, lens: 0, wide: 1 };
    cam.position.set(...eye); cam.updateMatrixWorld(); const draw = t => { gpu.frame(pool.draw(t, eye, fwd), 0, t, eye, veil, [], false); gl.render(scene, cam); return { calls: gl.info.render.calls, tris: gl.info.render.triangles }; };
    pool.at(0); for (const [room, { n }] of Object.entries(pool.rooms)) for (let i = 0; i < n; i++) pool.add(birth({ kind: i % 8, t: 0, life: 30, x: (i * 37 % 101 - 50) * 0.8, y: (i * 53 % 61 - 30) * 0.8, z: -(i * 29 % 97), s0: 0.6, s1: 0.8, r: 0.5, gr: 0.5, b: 0.5, heat: 1, cool: 9, len: 0 }), room, 2);
    const full = draw(1), one = { t: 0, life: 9, kind: KIND.glow, x: -20, y: 5, z: 0, vx: 26, vy: 9, wx: 3, k: 0.7, g: 3, rise: 5, q: 0.6, s0: 2, s1: 2, r: 1, gr: 1, b: 1, heat: 5, cool: 1e6 }, out = [];
    // 第一片走整張貼圖、之後的只補那一列：兩條路都要對
    for (const extra of [{}, { x: 10, vx: -14 }]) { pool.clear(); pool.at(0); draw(0); const b = birth({ ...one, ...extra }); pool.add(b, 'own', 3); for (const t of [0.5, 3]) { draw(t); const k = document.createElement('canvas'); k.width = 320; k.height = 180; const g = k.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, 320, 180).data; let s = 0, x = 0, y = 0; for (let i = 0; i < 320 * 180; i++) { const v = d[i * 4]; s += v; x += v * (i % 320 + 0.5); y += v * (Math.floor(i / 320) + 0.5); } const p = new T.Vector3(...where(b, t)).project(cam); out.push([x / s - (p.x + 1) * 160, y / s - (1 - p.y) * 90, s]); } }
    gpu.dispose(); gl.dispose(); return { full, out };
  });
  assert.deepEqual(r.full, { calls: 1, tris: 8000 }); for (const [x, y, s] of r.out) assert.ok(s > 100 && Math.abs(x) < 1 && Math.abs(y) < 1, JSON.stringify(r.out));
});
test('風反過來，畫面上的煙就倒向另一邊', async () => {
  const go = wind => page(async wind => { await window.open_({ env: wind ? { wind } : {} }); const S = window.S; Object.assign(S.eye, { at: [0, 40, 0], yaw: 1.2, far: 260 }); const grab = () => { S.step(1e-4); const k = document.createElement('canvas'); k.width = 320; k.height = 180; const g = k.getContext('2d'); g.drawImage(document.getElementById('c'), 0, 0); return g.getImageData(0, 0, 320, 90).data; }; S.fx.play('smoke.column', [0, 3, 0], { seed: 7 }); for (let i = 0; i < 300; i++) S.step(1 / 30, [], 1 / 30, i < 299); const a = grab(); S.fx.clear(); const b = grab(); let s = 0, x = 0; for (let i = 0; i < 320 * 90; i++) { const v = Math.max(0, b[i * 4] - a[i * 4] - 12); s += v; x += v * (i % 320 - 160); } return { x: x / s, s }; }, wind);
  const a = await go(null), b = await go(UPWIND); assert.ok(a.s > 1000 && b.s > 1000); assert.ok(a.x * b.x < 0 && Math.min(Math.abs(a.x), Math.abs(b.x)) > 6, `${a.x} ${b.x}`);
});
test('同一團白煙：白天最亮、黃昏偏暖、夜裡最暗；夜裡的火照亮自己的煙', async () => {
  const go = env => page(async env => { await window.open_({ env }); const S = window.S; Object.assign(S.eye, { at: [0, 14, 0], far: 120 }); const mid = () => { S.step(1e-4); const k = document.createElement('canvas'); k.width = 320; k.height = 180; const g = k.getContext('2d'); g.drawImage(document.getElementById('c'), 0, 0); const d = g.getImageData(140, 60, 40, 50).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] * 4 / d.length; return s; }; const run = (id, sec) => { S.fx.clear(); S.fx.play(id, [0, 3, 0], { seed: 7 }); for (let i = 0, n = sec * 30; i < n; i++) S.step(1 / 30, [], 1 / 30, i < n - 1); return mid(); }; return { smoke: run('smoke.screen', 6), fire: run('fire.ship', 4) }; }, env);
  const day = await go({}), dusk = await go(DUSK), night = await go({ time: '22:00', moon: 0.6 }), sum = c => c[0] + c[1] + c[2];
  assert.ok(sum(day.smoke) > sum(dusk.smoke) * 1.1 && sum(dusk.smoke) > sum(night.smoke) * 1.3); assert.ok(dusk.smoke[0] / dusk.smoke[2] > day.smoke[0] / day.smoke[2] * 1.05); assert.ok(night.fire[0] > night.smoke[0] * 1.5 && night.fire[0] > night.fire[2] * 1.5, `火沒有照亮黑煙 ${night.fire}`);
});
