// 色調曲線：場景線性亮度 → 螢幕顏色。AgX 為底，再壓一點飽和、加一條 S 曲線、暗部偏冷亮部偏暖。
// 天、海、模型、效果都走 three 的 `tonemapping_fragment`，所以改這一處全場一起變。
import { CustomToneMapping, ShaderChunk } from 'three';
/** 進曲線前乘多少；飽和度；對比；暗部與亮部各偏多少 */
const K = 2.42, SAT = .86, CON = .5, SH = [-.009, .002, .017], HI = [.018, .004, -.013];
/** `world/` 給的光比經典版多乘 1.3（當初配 ACES），這裡除回來 */
export const EXPOSURE = 1 / 1.3;
const mm = (/** @type {number[][]} */ A, /** @type {number[][]} */ B) => A.map(r => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), mv = (/** @type {number[][]} */ M, /** @type {number[]} */ v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const R2020 = [[.6274, .3293, .0433], [.0691, .9195, .0113], [.0164, .0880, .8956]], R709 = [[1.6605, -.5876, -.0728], [-.1246, 1.1329, -.0083], [-.0182, -.1006, 1.1187]];
const INS = [[.856627153315983, .0951212405381588, .0482516061458583], [.137318972929847, .761241990602591, .101439036467562], [.11189821299995, .0767994186031903, .811302368396859]];
const OUTS = [[1.1271005818144368, -.11060664309660323, -.016493938717834573], [-.1413297634984383, 1.157823702216272, -.016493938717834257], [-.14132976349843826, -.11060664309660294, 1.2519364065950405]];
const MIN = mm(INS, R2020), clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.min(b, Math.max(a, x));
const mat = (/** @type {number[][]} */ M) => `mat3(${[0, 1, 2].map(c => [0, 1, 2].map(r => M[r][c].toFixed(7)).join(',')).join(',')})`, v3 = (/** @type {number[]} */ a) => `vec3(${a.map(x => x.toFixed(5)).join(',')})`;

/** 和下面給顯示卡的同一條，測試與反解用。回傳線性的螢幕顏色 0–1 @param {number[]} c @param {number} [exposure] @returns {number[]} */
export function toneOf(c, exposure = EXPOSURE) {
  let v = mv(MIN, c.map(x => x * K * exposure)).map(x => { x = clamp((Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5, 0, 1); const a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + .4298 * a + .1191 * x - .00232; });
  v = mv(R709, mv(OUTS, v).map(x => Math.max(0, x) ** 2.2)).map(x => clamp(x, 0, 1)); const l = .2126 * v[0] + .7152 * v[1] + .0722 * v[2], s = Math.sqrt(l);
  return v.map((x, i) => { let q = Math.sqrt(Math.max(0, l + (x - l) * SAT)); q += CON * q * (1 - q) * (q - .4243); q += SH[i] * Math.max(0, 1 - s / .4243) + HI[i] * clamp((s - .4243) / .5757, 0, 1); return clamp(q * q, 0, 1); });
}
const GLSL = `vec3 CustomToneMapping( vec3 color ) {
	color = ${mat(MIN)} * ( color * ( toneMappingExposure * ${K.toFixed(4)} ) );
	color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
	vec3 x2 = color * color, x4 = x2 * x2;
	color = 15.5 * x4 * x2 - 40.14 * x4 * color + 31.96 * x4 - 6.868 * x2 * color + 0.4298 * x2 + 0.1191 * color - 0.00232;
	color = clamp( ${mat(R709)} * pow( max( vec3( 0.0 ), ${mat(OUTS)} * color ), vec3( 2.2 ) ), 0.0, 1.0 );
	float cl = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ), cs = sqrt( cl );
	vec3 cg = sqrt( max( mix( vec3( cl ), color, ${SAT.toFixed(3)} ), 0.0 ) );
	cg += ${CON.toFixed(3)} * cg * ( 1.0 - cg ) * ( cg - 0.4243 );
	cg += ${v3(SH)} * max( 0.0, 1.0 - cs / 0.4243 ) + ${v3(HI)} * clamp( ( cs - 0.4243 ) / 0.5757, 0.0, 1.0 );
	return clamp( cg * cg, 0.0, 1.0 );
}`;
/** 換成這條曲線。three 留給人換的位置就是這個片段，換一次、全部的著色器都用到 @param {{ toneMapping: any, toneMappingExposure: number }} renderer */
export function useTone(renderer) {
  const S = /** @type {any} */ (ShaderChunk), bare = /vec3 CustomToneMapping\s*\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/;
  if (bare.test(S.tonemapping_pars_fragment)) S.tonemapping_pars_fragment = S.tonemapping_pars_fragment.replace(bare, GLSL);
  renderer.toneMapping = CustomToneMapping; renderer.toneMappingExposure = EXPOSURE;
}
