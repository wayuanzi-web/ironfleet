// 拍飛機、對空、砲口、尾跡這一組的連續圖。用法（在 repo 根目錄）：node test/fx/air.mjs 輸出資料夾 [場面的正規式] [day|dusk|night] [鏡頭拉遠幾倍]
// 每一個場面自己擺單位、自己動鏡頭；一個場面出一張長條圖，每一格是一個時刻。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { DUSK, open } from './shoot.mjs';

/** 場面。`go(S)` 擺好、開演，回傳鏡頭每一刻看哪裡；都在網頁裡跑，所以不能用外面的東西 */
export const SCENES = {
  breakup5: { secs: [0.1, 0.4, 1, 2, 3.5, 6], go(S) { const v = [0, -6, -105], p = [0, 420, 0]; S.fx.play('break.aircraft', p, { seed: 7, dose: { sizeM: 9.1, vel: v, medium: 'air', mat: 'steel', massKg: 2700 } }); return t => { const k = 0.09, e = (1 - Math.exp(-k * t)) / k; return { at: [0, p[1] + v[1] * e - 9.8 * (t - e) / k * 0.8, v[2] * e * 0.93], far: 34 + 16 * t, yaw: 1.25, pitch: -0.1 }; }; } },
  breakup7: { secs: [0.1, 0.4, 1, 2, 3.5, 6], go(S) { const v = [0, -4, -95], p = [0, 420, 0]; S.fx.play('break.aircraft', p, { seed: 9, dose: { sizeM: 20, vel: v, medium: 'air', mat: 'steel', massKg: 12000, pieces: 7 } }); return t => { const k = 0.09, e = (1 - Math.exp(-k * t)) / k; return { at: [0, p[1] + v[1] * e - 9.8 * (t - e) / k * 0.8, v[2] * e * 0.93], far: 62 + 20 * t, yaw: 1.25, pitch: -0.1 }; }; } },
  steep: { secs: [0.1, 0.5, 1.2, 2.2, 4, 7], go(S) { S.fx.play('break.crash', [0, 0, 0], { seed: 5, dose: { massKg: 2700, vel: [0, -150, -45], normal: [0, 1, 0], medium: 'surface', mat: 'water', how: 'steep', fuelKg: 250 } }); return () => ({ at: [0, 13, -6], far: 85, yaw: 1.3, pitch: -0.07 }); } },
  slant: { secs: [0.1, 0.5, 1.2, 2.2, 4, 7], go(S) { S.fx.play('break.crash', [0, 0, 0], { seed: 5, dose: { massKg: 2700, vel: [0, -75, -105], normal: [0, 1, 0], medium: 'surface', mat: 'water', how: 'steep', fuelKg: 250 } }); return () => ({ at: [0, 13, -14], far: 85, yaw: 1.3, pitch: -0.07 }); } },
  shallow: { secs: [0.1, 0.5, 1.2, 2.2, 4, 7], go(S) { S.fx.play('break.crash', [0, 0, 0], { seed: 5, dose: { massKg: 2700, vel: [0, -18, -110], normal: [0, 1, 0], medium: 'surface', mat: 'water', how: 'flat', fuelKg: 250 } }); return () => ({ at: [0, 10, -34], far: 118, yaw: 1.3, pitch: -0.09 }); } },
  fuel: { secs: [0.07, 0.3, 0.8, 1.6, 3, 6], go(S) { const v = [0, 0, -100], p = [0, 300, 0]; S.fx.play('blast.fuel', p, { seed: 5, dose: { fuelKg: 350, vel: v, medium: 'air', mat: 'fuel' } }); return t => ({ at: [0, 300 - t * 3, -18 * (1 - Math.exp(-t))], far: 95, yaw: 1.2, pitch: -0.08 }); } },
  burning: { secs: [0.5, 2, 4], go(S) { const u = S.put(1, 'plane', [0, 200, 0], 0, [0, 0, -100]), w = S.put(2, 'plane', [26, 197, 12], 0, [0, 0, -100]); u.zones.nose.fire = 0.9; u.zones.nose.state = 'destroyed'; w.zones.nose.state = 'suppressed'; return () => ({ at: [u.pos[0] + 12, u.pos[1], u.pos[2] + 14], far: 46, yaw: 0.9, pitch: -0.12 }); } },
  flak: { secs: [0.05, 0.3, 1.5, 5, 10, 18], go(S) { const spots = [[0, 0, 0], [38, 10, -30], [-42, -8, -55], [15, 22, -95], [-20, -14, 26]]; spots.forEach((s, i) => S.fx.play('blast.flak', [s[0], 300 + s[1], s[2]], { seed: 11 + i * 7, dose: { chargeKg: i === 1 ? 1.1 : 3.3, vel: [30, 260, -200], medium: 'air', mat: 'none' } })); return () => ({ at: [0, 302, -20], far: 85, yaw: 0.4, pitch: 0.02 }); } },
  beehive: { secs: [0.06, 0.4, 1, 2, 3.5, 5], go(S) { S.fx.play('blast.beehive', [0, 520, 0], { seed: 4, dose: { chargeKg: 24, vel: [0, 130, -380], medium: 'air', mat: 'none' } }); return () => ({ at: [0, 520, -130], far: 420, yaw: 1.25, pitch: 0.03 }); } },
  gun: { secs: [0.02, 0.05, 0.09, 0.3], go(S) { S.put(1, 'plane', [0, 200, 0], 0, [0, 0, -100]); const shot = i => { for (const x of [-2.2, 2.2]) S.fx.play('muzzle.gun', [x, 200.1, -3.4 - 100 * (S.snap.t - S.t0)], { seed: 40 + i * 3 + x, dose: { calMm: 20, vel: [0, 0, -100], normal: [0, 0, -1], medium: 'air', mat: 'steel' } }); }; shot(0); S.every = [0.07, shot]; return t => ({ at: [0.6, 200, -3.6 - 100 * t], far: 10, yaw: 1, pitch: -0.12 }); } },
  naval: { secs: [0.04, 0.2, 0.7, 2, 4, 6], go(S) { S.put(1, 'ship', [0, 0, 0], 0); [[-1, 0], [1, 0.05]].forEach(([k, d], i) => S.fx.play('muzzle.naval', [14, 11, -50 + k * 1.3], { unit: 1, seed: 21 + i, dose: { calMm: 127, vel: [0, 0, 0], normal: [0.94, 0.34, 0], medium: 'air', mat: 'steel' } })); return () => ({ at: [18, 12, -45], far: 62, yaw: 0.55, pitch: -0.12 }); } },
  main: { secs: [0.05, 0.3, 0.8, 2, 5, 10], go(S) { S.put(1, 'ship', [0, 0, 0], 0); let n = 0; for (const z of [-62, -42, 58]) for (const k of [-1, 0, 1]) S.fx.play('muzzle.main', [20, 13, z + k * 3.1], { unit: 1, seed: 31 + n++, hand: false, dose: { calMm: 406, vel: [0, 0, 0], normal: [0.95, 0.3, 0], medium: 'air', mat: 'steel' } }); return () => ({ at: [35, 18, 0], far: 230, yaw: 0.65, pitch: -0.2 }); } },
  rocket: { secs: [0.3, 1, 2, 4], go(S) { S.shots.set(1, { id: 1, weapon: 'demo.dart', by: 0, pos: [0, 200, 60], vel: [0, 8, -240] }); return t => ({ at: [0, 200 + 8 * t, 60 - 240 * t + 22], far: 46, yaw: 0.95, pitch: -0.12 }); } },
  fish: { secs: [1, 4, 8, 12], go(S) { S.shots.set(1, { id: 1, weapon: 'demo.fish', by: 0, pos: [0, -4, 90], vel: [0, 0, -21] }); return t => ({ at: [0, 0, 90 - 21 * t + 40], far: 95, yaw: 0.6, pitch: -0.32 }); } },
  tracer: { secs: [0.2, 0.6, 1], go(S) { let n = 3; const shot = () => { for (const x of [-2, 2]) { S.shots.set(n, { id: n, weapon: 'demo.gun', by: 0, pos: [x, 60, 0], vel: [x * 0.4, 14, -780] }); n += 3; } }; shot(); S.every = [0.1, shot]; return () => ({ at: [0, 62, -20], far: 34, yaw: 0.22, pitch: -0.06 }); } },
  flare: { secs: [0.3, 1.2, 2.5, 4], go(S) { for (let i = 0; i < 5; i++) S.fx.play('trail.flare', [0, 260, -i * 14], { seed: 60 + i, dose: { vel: [(i % 2 ? 1 : -1) * 22, -6, -75], medium: 'air', mat: 'none' } }); return t => ({ at: [0, 255 - 9 * t, -40 - 20 * t], far: 105, yaw: 0.8, pitch: -0.05 }); } },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/fx-air', only = '.', hour = 'day', pull = '1'] = process.argv.slice(2), w = await open({ size: [720, 405] }); mkdirSync(dir, { recursive: true });
  try {
    for (const [name, s] of Object.entries(SCENES)) if (new RegExp(`^(${only})$`).test(name) || only === '.') {
      await w.page.evaluate(o => window.open_(o), { night: hour === 'night', env: hour === 'dusk' ? DUSK : {} });
      await w.page.evaluate(({ go, pull }) => { const S = window.S; S.t0 = S.snap.t; S.every = null; const eye = eval(`(${go})`)(S); S.look = t => { const e = eye(t); Object.assign(S.eye, e, { far: e.far * pull }); }; S.look(0); S.fired = 0; }, { go: `function ${s.go.toString()}`, pull: +pull });
      const shots = [];
      for (const sec of s.secs) {
        const r = await w.page.evaluate(sec => { const S = window.S; while (S.snap.t < S.t0 + sec - 1e-6) { const left = S.t0 + sec - S.snap.t, d = Math.min(1 / 30, left), t = S.snap.t - S.t0; if (S.every && t >= (S.fired + 1) * S.every[0]) { S.fired++; S.every[1](S.fired); } S.look(t + d); S.step(d, [], d, left - d > 0.12); } return { ...S.fx.cost, live: S.fx.stat.live, notes: S.notes.slice(-2) }; }, sec);
        shots.push(await w.page.screenshot()); console.log(name, sec, JSON.stringify(r));
      }
      const cols = Math.min(3, shots.length), rows = Math.ceil(shots.length / cols); await sharp({ create: { width: 720 * cols, height: 405 * rows, channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: 720 * (i % cols), top: 405 * Math.floor(i / cols) }))).jpeg({ quality: 88 }).toFile(join(dir, `${name}-${hour}.jpg`));
      if (w.bad.length) { console.log(w.bad.slice(0, 3).join('\n')); w.bad.length = 0; }
    }
  } finally { await w.close(); }
}
