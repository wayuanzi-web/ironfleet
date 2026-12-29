// 水柱、碎片與互動海面，要真的瀏覽器才驗得到的（1-f3）。畫面用軟體算，速度不代表手機。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { DATA } from './rig.mjs';
import { measure } from '../../engine/fx/director/size.js';
import { open } from './shoot.mjs';
let w;
before(async () => { w = await open({ size: [320, 180] }); await w.page.evaluate(SETUP); });
after(async () => { await w?.close(); });
const page = async (run, arg) => { w.bad.length = 0; const out = await w.page.evaluate(run, arg); assert.deepEqual(w.bad, []); return out; };
const SETUP = async () => {
  window.grab = S => { const c = document.getElementById('c'), k = window.k_ ??= document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d', { willReadFrequently: true }); S.step(1e-4); g.drawImage(c, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  window.go = (S, sec) => { for (let i = 0, n = Math.round(sec * 30); i < n; i++) S.step(1 / 30, [], 1 / 30, i < n - 1); };
};
/** 五段深度各取中間的一個深度（公尺，300 公斤） */
const DEPTH = { thin: 1.5, crown: 8, feather: 16, patch: 40, deep: 120 }, DOSE = { medium: 'surface', mat: 'water', chargeKg: 300 };

test('水柱多高：從畫面上量到的最高點，和算式差不到一成（砲彈、魚雷、深水炸彈，大小、深淺都量）', async () => {
  const cases = [['splash.shell', { chargeKg: 3.3, weapon: 'shell' }], ['splash.shell', { chargeKg: 30, weapon: 'shell' }], ['blast.torpedo', { chargeKg: 270, depthM: 1.5 }], ['blast.torpedo', { chargeKg: 270, depthM: 8 }], ['blast.depth', { chargeKg: 130, depthM: 13 }], ['blast.he', { chargeKg: 120 }]].map(([id, d]) => { const dose = { ...DOSE, ...d }, z = measure(DATA.table[id], dose, DATA.scale); return { id, dose, H: z.plumeM, wait: z.waitSec }; });
  const got = await page(async cases => {
    await window.open_({ sea: 2, cloud: { cover: 0, baseM: 1500, topM: 2600, holes: 0 } }); const S = window.S, V = S.base.view.cam.position.constructor, out = [];
    for (const { id, dose, H, wait } of cases) for (const seed of [1, 2]) {
      // 平平地看：往下看的話，往後倒的那幾股會被看成比較高。背後是藍天，只看紅色變亮多少
      S.fx.clear(); S.eye.at = [0, H * 0.5, 0]; S.eye.far = H * 3.2; S.eye.pitch = -0.03; S.eye.yaw = 0.5; const up = Math.sqrt(2 * H / 9.8), clean = window.grab(S); S.fx.play(id, [0, 0, 0], { seed, dose }); window.go(S, wait + 0.05 + up * 0.8); let row = 1e9;
      const cam = S.base.view.cam, W = document.getElementById('c').width, h = document.getElementById('c').height;
      for (let n = 0; n < 6; n++) { window.go(S, up * 0.08); const d = window.grab(S); find: for (let y = 0; y < h; y++) { let hot = 0; for (let x = W * 0.3 | 0; x < W * 0.7; x++) { const i = (y * W + x) * 4; if (d[i] - clean[i] > 10) hot++; } if (hot >= 2) { row = Math.min(row, y); break find; } } }
      let top = 0; for (let y = 0; y < H * 2; y += H / 400) { const p = new V(0, y, 0).project(cam); if ((0.5 - p.y * 0.5) * h >= row) top = y; } out.push({ id, seed, H, top });
    }
    return out;
  }, cases);
  console.log(got.map(g => `${g.id} 算式 ${g.H.toFixed(1)} 公尺，量到 ${g.top.toFixed(1)}（${((g.top / g.H - 1) * 100).toFixed(0)}%）`).join('\n'));
  for (const g of got) assert.ok(Math.abs(g.top / g.H - 1) <= 0.1, `${g.id}：算式 ${g.H.toFixed(1)}，量到 ${g.top.toFixed(1)}`);
});
test('五種深度五種樣子：高度、寬度、水面上的白、什麼時候冒出來，兩兩至少一樣明顯不同', async () => {
  const got = await page(async ({ DEPTH, DOSE }) => {
    await window.open_({ sea: 2 }); const S = window.S, out = {}; S.eye.at = [0, 20, 0]; S.eye.far = 170; S.eye.pitch = -0.45; S.eye.yaw = 0.5; const W = 320, h = 180;
    for (const [name, depthM] of Object.entries(DEPTH)) {
      S.fx.clear(); const clean = window.grab(S); S.fx.play('blast.torpedo', [0, 0, 0], { seed: 4, dose: { ...DOSE, depthM } }); const at = [];
      for (const dt of [0.8, 1.2, 3]) { window.go(S, dt); const d = window.grab(S); let n = 0, x0 = W, x1 = 0, y0 = h, c0 = W, c1 = 0; for (let y = 0; y < h; y++) for (let x = 40; x < 280; x++) { const i = (y * W + x) * 4; if (d[i] - clean[i] > 40) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); if (y < h * 0.5) { c0 = Math.min(c0, x); c1 = Math.max(c1, x); } } } at.push({ n, wide: Math.max(0, x1 - x0), top: h - y0, column: Math.max(0, c1 - c0) }); }
      out[name] = at;
    }
    return out;
  }, { DEPTH, DOSE });
  const tall = n => Math.max(...got[n].map(a => a.top)), names = Object.keys(DEPTH), show = JSON.stringify(got);
  assert.ok(tall('thin') > tall('feather') * 1.25 && tall('crown') > tall('feather') * 1.15, show); assert.ok(got.crown[1].column > got.thin[1].column * 1.25, show); assert.ok(got.feather[0].top < got.crown[0].top, show);   // 畫面中線以上只有柱子，沒有水面的白；尾羽要等氣泡縮回來才衝
  assert.ok(got.deep.every(a => a.n < 60), show); assert.ok(got.patch[0].n > 150 && tall('patch') < tall('feather') * 0.9, show);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const a = got[names[i]].flatMap(q => [q.n, q.wide, q.top]), b = got[names[j]].flatMap(q => [q.n, q.wide, q.top]); assert.ok(a.some((v, k) => Math.abs(v - b[k]) > 0.25 * Math.max(v, b[k], 20)), `${names[i]} 和 ${names[j]} 太像`); }
});
test('互動海面：每格長短亂跳、中間還卡住，跑 10 分鐘，沒有壞值、不越推越高、停手以後平息', async () => {
  const r = await page(async k => {
    const T = await import('three'), { makeSea } = await import('/engine/fx/sea/index.js'), { stream } = await import('/engine/fx/rand.js'); await window.open_({}); const S = window.S, sim = 64;
    const tNoise = { value: new T.DataTexture(new Uint8Array(4).fill(128), 1, 1) }; tNoise.value.needsUpdate = true; const sea = makeSea({ scene: new T.Scene(), gl: S.base.view.renderer, shared: S.view.shared, noise: tNoise, sim, mesh: 8, k }), rnd = stream(2026), half = v => { const s = v & 0x8000 ? -1 : 1, e = v >> 10 & 31, m = v & 1023; return e === 31 ? NaN : s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); };
    let t = 0, bad = 0, high = 0, frames = 0, pushed = 0, looks = 0, passes = 0, foamy = 0, next = 0; const eye = [0, 20, 60], check = () => { looks++; const a = sea.read(); let top = 0; for (let i = 0; i < a.length; i++) { const v = half(a[i]); if (!Number.isFinite(v)) bad++; else if (i % 4 === 0) top = Math.max(top, Math.abs(v)); else if (i % 4 === 2) foamy = Math.max(foamy, v); } high = Math.max(high, top); return top; };
    sea.frame(0);
    while (t < 600) {
      const q = rnd(); t += q < 0.004 ? 1 + 6 * rnd() : q < 0.1 ? 0.08 + 0.2 * rnd() : 0.004 + 0.03 * rnd(); frames++;
      if (t >= next) { next = t + 0.2 + 2.5 * rnd(); pushed += +sea.push({ t, x: (rnd() - 0.5) * 40, z: (rnd() - 0.5) * 40, R: 3 + 6 * rnd(), lift: (rnd() < 0.3 ? -1 : 1) * 4 * rnd() ** 2, foam: rnd(), milk: rnd(), dur: rnd() * 0.6, seed: rnd() }, eye); }
      sea.frame(t); passes += sea.draws; if (frames % 250 === 0) check();
    }
    check(); const busy = high; for (let i = 0; i < 100; i++) sea.frame(t += 0.2); high = 0; const calm = check(); const out = { bad, busy, calm, frames, pushed, looks, passes, foamy }; sea.dispose(); return out;
  }, DATA.scale.sea);
  console.log(JSON.stringify(r)); assert.equal(r.bad, 0, JSON.stringify(r)); assert.ok(r.pushed > 200 && r.passes > 30000 && r.looks > 40, JSON.stringify(r)); assert.ok(r.busy > 0.3 && r.busy < 12, JSON.stringify(r)); assert.ok(r.calm < 0.1, JSON.stringify(r)); assert.ok(r.foamy > 0.5);
});
test('互動海面裡塞了壞值也會自己好，不會整片壞掉', async () => {
  const r = await page(async k => {
    const T = await import('three'), { makeSea } = await import('/engine/fx/sea/index.js'); await window.open_({}); const S = window.S, tNoise = { value: new T.DataTexture(new Uint8Array(4).fill(128), 1, 1) }; tNoise.value.needsUpdate = true;
    const sea = makeSea({ scene: new T.Scene(), gl: S.base.view.renderer, shared: S.view.shared, noise: tNoise, sim: 64, mesh: 8, k }), wrong = a => a.reduce((n, v) => n + +((v >> 10 & 31) === 31), 0); sea.frame(0); sea.push({ t: 0, x: 0, z: 0, R: 6, lift: NaN, foam: 1 }, [0, 20, 60]); sea.push({ t: 0, x: 4, z: 0, R: 6, lift: 1e9, foam: 1 }, [0, 20, 60]); for (let i = 1; i < 90; i++) sea.frame(i / 60); const out = wrong(sea.read()); sea.dispose(); return out;
  }, DATA.scale.sea);
  assert.equal(r, 0);
});
test('同一顆魚雷，畫面每秒 60 格和 23 格：3 秒後的海面一樣', async () => {
  const [a, b, still] = await page(async () => { const out = []; for (const fps of [60, 23]) { await window.open_({ tier: 'standard' }); const S = window.S; S.eye.far = 120; S.fx.play('blast.torpedo', [0, 0, 0], { seed: 7 }); for (let t = 0; t < 3 - 1e-9;) { const d = Math.min(1 / fps, 3 - t); S.step(d, [], d, true); t += d; } out.push([...S.fx.water.read()]); } return [...out, out[0].filter((v, i) => i % 4 === 0 && v & 0x7fff).length]; });
  assert.ok(still > 1000, `海面沒動 ${still}`); let far = 0; for (let i = 0; i < a.length; i++) far += +(a[i] !== b[i]); assert.ok(far / a.length < 0.001, `${far} 格不同`);
});
test('四檔都演得出來：低檔沒有互動海面，改用貼花；圖形與貼圖開場就備好，打起來不增加', async () => {
  const r = await page(async () => { const out = {}; for (const tier of ['unlimited', 'fine', 'standard', 'low']) { await window.open_({ tier }); const S = window.S; S.eye.far = 160; const look = () => { const { geometries, textures } = S.base.stat; return [geometries, textures]; }; S.fx.play('smoke.light', [0, 5, 0]); S.fx.play('leak.slick', [0, 0, 0]); window.go(S, 0.2); S.fx.clear(); const a = look(); for (let i = 0; i < 6; i++) S.fx.play(i % 2 ? 'splash.shell' : 'blast.torpedo', [i * 12 - 30, 0, 0], { seed: i }); window.go(S, 1.2); const b = look(), cells = S.fx.water?.win?.cell ?? 0; out[tier] = { a, b, sea: cells, marks: S.fx.stat.marks ?? S.fx.stat.decals, draws: S.fx.cost.draws, budget: S.tier.draws }; } return out; });
  for (const [tier, v] of Object.entries(r)) { assert.deepEqual(v.b, v.a, `${tier} ${JSON.stringify(v)}`); assert.equal(v.sea > 0, tier !== 'low', `${tier} ${JSON.stringify(v)}`); assert.ok(v.draws <= v.budget, `${tier} ${JSON.stringify(v)}`); }
});
