// 第 37 題「做法比較二」的小樣：按鍵狀態多久算一次、怎麼放，每步新配置多少記憶體、花多久。
// 用法：node --expose-gc --min-semi-space-size=128 --max-semi-space-size=128 docs/plans/09-samples/bench-keys.mjs　只量搬資料的成本，不含「能不能射」本身的計算。
import fs from 'node:fs';
const dir = new URL('./seats/', import.meta.url);
const flat = (v) => v === null ? [] : typeof v === 'string' ? [v] : v.do ? [v.do] : (v.first ?? v.cycle).flatMap(flat);
const all = fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')));
const acts = all.map((s) => [...new Set([s.keys, ...Object.values(s.phases ?? {})].flatMap((k) => Object.values(k ?? {})).flatMap(flat))]).sort((a, b) => b.length - a.length)[0];
const N = 36000, sim = { ammo: 300, step: 0 }; // 10 分鐘，每秒 60 步
const one = (i) => ({ why: (sim.step >> 6) % 7 === i % 7 ? 'reloading' : '', sub: { n: sim.ammo - (sim.step >> 5) % 300 }, reload: (sim.step % 240) / 240 });
const fresh = () => Object.fromEntries(acts.map((a, i) => [a, one(i)]));
const kept = fresh();
const reuse = () => { for (let i = 0; i < acts.length; i++) { const k = kept[acts[i]]; k.why = (sim.step >> 6) % 7 === i % 7 ? 'reloading' : ''; k.sub.n = sim.ammo - (sim.step >> 5) % 300; k.reload = (sim.step % 240) / 240; } };
let sent = 0; const last = new Map(); // 只送有變的：圓環只在開始裝填時送一次，畫面自己轉
const diff = () => { for (let i = 0; i < acts.length; i++) { const why = (sim.step >> 6) % 7 === i % 7 ? 'reloading' : '', n = sim.ammo - (sim.step >> 5) % 300, p = last.get(i); if (!p || p.why !== why || p.n !== n) { last.set(i, { why, n }); sent++; } } };
let sink;
const run = (name, every, f) => {
  for (sim.step = 0; sim.step < 6000; sim.step++) if (sim.step % every === 0) sink = f();
  const t = performance.now();
  for (sim.step = 0; sim.step < N; sim.step++) if (sim.step % every === 0) sink = f();
  const ms = performance.now() - t, M = 1200; // 記憶體另外量短一點，中途才不會被回收而少算
  globalThis.gc(); const m = process.memoryUsage().heapUsed;
  for (sim.step = 0; sim.step < M; sim.step++) if (sim.step % every === 0) sink = f();
  const kb = (process.memoryUsage().heapUsed - m) / 1024 / M;
  console.log(`${name}：每步 ${(ms / N * 1000).toFixed(2)} 微秒、新配置 ${kb.toFixed(2)} KB`);
};
console.log(`最多動作的座位 ${acts.length} 個動作`);
run('每步重建', 1, fresh); run('每 6 步重建', 6, fresh); run('每步改寫同一份', 1, reuse); run('每 6 步改寫同一份', 6, reuse);
sent = 0; run('每步比對、只送有變的', 1, diff); console.log(`只送有變的：平均每步 ${(sent / N).toFixed(2)} 筆`);
