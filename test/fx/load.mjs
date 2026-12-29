// 量同時演很多個時的繪製次數、三角形、記憶體與電腦算的時間。用法：node test/fx/load.mjs [檔位，逗號隔開]。數字寫進 docs/HANDOFF-27.md
import { open } from './shoot.mjs';
const w = await open({ size: [320, 180] });
try {
  for (const tier of (process.argv[2] ?? 'unlimited,standard').split(',')) console.log(tier, JSON.stringify(await w.page.evaluate(async tier => {
    await window.open_({ tier }); const S = window.S, out = [], ids = ['blast.he', 'fire.ship', 'blast.torpedo', 'trail.rocket', 'splash.shell', 'blast.flak', 'blast.fuel', 'smoke.funnel']; S.eye.far = 400; S.step(1 / 60);
    for (const n of [0, 1, 10, 30, 60, 120, 240]) {
      S.fx.clear(); for (let i = 0; i < n; i++) S.fx.play(ids[i % 8], [(i % 12) * 50 - 300, 5, -Math.floor(i / 12) * 60], { seed: i, dose: i % 16 === 0 ? { medium: 'skin', mat: 'steel' } : undefined }); let peak = 0, sum = 0, most = 0;
      for (let i = 0; i < 90; i++) { const a = performance.now(); S.snap.step++; S.snap.t += 1 / 60; S.fx.frame({ snap: S.snap, dt: 1 / 60, alpha: 1 }, { pos: [200, 60, 330], rot: [0, 0.3, 0, 0.954], fovDeg: 55, medium: 'air', nearM: 1, farM: 6e4 }); const ms = performance.now() - a; sum += ms; most = Math.max(most, ms); peak = Math.max(peak, S.fx.cost.particles); if (i === 30) { S.step(1e-4); out.push({ n, draws: S.base.stat.draws, tris: S.base.stat.tris, fx: S.fx.cost.draws }); } }
      Object.assign(out.at(-1), { 片: peak, 擠掉: S.fx.stat.bits.lost, 平均毫秒: +(sum / 90).toFixed(2), 最長毫秒: +most.toFixed(1) });
    }
    return { 格: out, 特效位元組: S.fx.stat.bytes, 名額: S.tier };
  }, tier), null, 1).replace(/\n\s{3,}/g, ' '));
  if (w.bad.length) console.log(w.bad);
} finally { await w.close(); }
