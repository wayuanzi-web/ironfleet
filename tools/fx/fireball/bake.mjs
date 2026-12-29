// 離線算火球、拍成 64 格。用法：node tools/fx/fireball/bake.mjs 哪一種 [--n 192] [--out out/fireball] [--hands 4] [--pack 圖放哪裡] [--set burn.cool=0.6,K=80]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { bytesOf, kernels, levels, useLook, FIELD } from './flow.mjs';
import { SHOTS, lookKernels } from './look.mjs';
import { pack } from './pack.mjs';
import { makeTeam } from './team.mjs';
export const KINDS = JSON.parse(readFileSync(new URL('./kinds.json', import.meta.url), 'utf8')), FRAMES = 64;
const { max, min, abs } = Math;
/** 折線：第 `t` 秒是多少 @param {readonly (readonly number[])[]} P @param {number} t */
const line = (P, t) => { if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t < P[i][0]) { const [a, x] = P[i - 1], [b, y] = P[i]; return x + (y - x) * (t - a) / (b - a); } return P[P.length - 1][1]; };

/** 算一種 @param {any} K @param {{ N: number, hands: number, say?: (s: string) => void }} o @returns {Promise<{ N: number, shots: Float32Array[], track: number[][] }>} */
export async function simulate(K, { N, hands, say = () => {} }) {
  useLook(lookKernels); const extra = { N, seed: K.seed, fireball: true }, team = makeTeam('./flow.mjs', bytesOf(N) + SHOTS * N * N * 4, hands, kernels, extra), L = levels(N), out = new Float32Array(team.mem, team.mem.byteLength - SHOTS * N * N * 4, SHOTS * N * N), S = K.start, B = K.burn;
  const most = (/** @type {Float64Array} */ s) => { let m = -1; for (let i = 0; i < N; i++) m = max(m, s[i]); return m; };
  /** 壓力：兩趟 V 形 */
  const solve = () => { for (let c = 0; c < 2; c++) { const go = (/** @type {number} */ l) => { const n = L[l], many = l === L.length - 1 ? 24 : 2; for (let i = 0; i < many; i++) { team.run('relax', n, [l, 0]); team.run('relax', n, [l, 1]); } if (l === L.length - 1) return; team.run('left', n, [l]); team.run('down', L[l + 1], [l]); go(l + 1); team.run('up', n, [l]); for (let i = 0; i < 2; i++) { team.run('relax', n, [l, 1]); team.run('relax', n, [l, 0]); } }; go(0); } };
  let half = 1, high = 0, grow = 0, lift = 0, t = 0, steps = 0; team.run('seed', N, [S.R, S.lump, S.fine, S.hot, S.swirl, S.eddy, S.up, S.blobs, S.spread]);
  const shots = [], track = [], when = (/** @type {number} */ i) => K.sec * (i / (FRAMES - 1)) ** K.warp; let quick = 10, reach = S.R * 1.2, began = Date.now();
  for (let i = 0; i < FRAMES; i++) {
    while (t < when(i) - 1e-9) {
      const h = 2 * half / N, dt = min(when(i) - t, 1.6 * h / max(quick, 0.05), 0.03); steps++;
      const box = [dt / h, grow, lift];
      team.run('trace', N, box); team.run('move1', N, []); team.run('move2', N, []); team.run('keep', N, []);
      half += grow * dt; high += lift * dt; const h2 = 2 * half / N;
      team.run('burn', N, [dt, B.rate, B.heat, B.rad, B.cool, B.lift, line(B.skin, t), line(K.grow, t), line(B.stirs ?? [[0, B.stir]], t), B.eddy, h2, B.thin, t, half, high, B.weigh]);
      team.run('comb', N, [B.comb]);
      if (B.curl) { team.run('spin1', N, []); team.run('spin2', N, [B.curl * dt]); }
      const all = team.run('need', N, [h2]).slice(0, N).reduce((a, b) => a + b, 0); team.run('rim', N, [all]); solve(); quick = max(most(team.run('fix', N, [all])), abs(grow)); t += dt;
      // 盒子跟著火球：留兩成邊
      const x = most(team.run('span', N, [0])), y1 = most(team.run('span', N, [1])), y0 = -most(team.run('span', N, [2])), cy = (y1 + y0) / 2, r = max(x, y1, -y0), speed = (r - reach) * half / dt + grow * r; reach = r; if (r > 0.98) throw Error(`火球碰到盒子的邊（第 ${t.toFixed(3)} 秒）：開場的 R、lump、spread 收小一點`);
      const want = max(0, speed / 0.8 + (r / 0.8 - 1) * half / 0.06); grow += (want - grow) * min(1, dt / 0.015); lift += (cy * half / 0.12 - lift) * min(1, dt / 0.05);
    }
    const gap = i < FRAMES - 1 ? when(i + 1) - t : 0; team.run('glow1', N, [N * 0.045]); team.run('glow2', N, [N * 0.045]);
    const k = K.K * (K.fade ? line(K.fade, t / K.sec) : 1), g = 2 * half / N; team.run('front', N, [k, K.shine, grow, lift, gap / g]); team.run('side', N, [k]); team.run('over', N, [k]); shots.push(out.slice()); track.push([half, high]);
    say(`第 ${i} 格 ${t.toFixed(3)} 秒 ${steps} 步 半寬 ${half.toFixed(2)} 高 ${high.toFixed(2)} 伸到 ${reach.toFixed(2)} 最快 ${quick.toFixed(1)}　${((Date.now() - began) / 1000).toFixed(0)} 秒`);
  }
  await team.close(); return { N, shots, track };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '-')) {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, kind = process.argv[2], N = +arg('n', '192'), dir = arg('out', 'out/fireball');
  const K = structuredClone(KINDS[kind]); for (const x of (arg('set', '') || '').split(',').filter(Boolean)) { const [a, b] = x.split('='), q = a.split('.'); let o = K; for (const y of q.slice(0, -1)) o = o[y]; o[q[q.length - 1]] = JSON.parse(b); }
  const r = await simulate(K, { N, hands: +arg('hands', String(availableParallelism())), say: s => console.log(s) }); mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${kind}.f32`, Buffer.concat(r.shots.map(s => Buffer.from(s.buffer, s.byteOffset, s.byteLength)))); writeFileSync(`${dir}/${kind}.json`, JSON.stringify({ N, track: r.track })); if (arg('pack', '')) await pack(kind, K, r, arg('pack', '')); process.exit(0);
}
