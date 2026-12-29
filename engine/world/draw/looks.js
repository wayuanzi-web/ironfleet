// 天光：太陽多高、雲多厚、能見度多遠，決定全場的光、天色、霧色。數字搬自經典版的光照預設（換成場景線性、含各自的曝光），夜裡兩列是新加的【預設】。
// 純計算，不碰畫面，所以測得到；全部是「場景線性」的顏色，色調曲線由底座最後套。
import { clamp, mix, smooth } from '../num.js';

/** 照太陽仰角（度）排。zen 天頂、mid 中段、hor 地平線、fog 遠處的空氣、sun 太陽顏色、p 太陽強度（已除過 π）、up／dn 天空與海面的環境光（已除過 π）、sea 深水的顏色 */
const LOOKS = [
  { at: -18, zen: [.0070, .0115, .0250], mid: [.0110, .0165, .0320], hor: [.0190, .0270, .0440], fog: [.0125, .0185, .0310], sun: [1, .8, .6], p: 0, up: [.0200, .0275, .0450], dn: [.0050, .0068, .0105], sea: [.0200, .0400, .0560] },
  { at: -6, zen: [.0085, .0150, .0430], mid: [.0400, .0360, .0560], hor: [.1900, .1000, .0640], fog: [.0620, .0420, .0400], sun: [1, .4, .15], p: 0, up: [.034, .034, .050], dn: [.014, .013, .018], sea: [.0040, .0070, .0110] },
  { at: 1, zen: [.0105, .0190, .0560], mid: [.0838, .0560, .0660], hor: [.444, .215, .105], fog: [.170, .088, .052], sun: [1, .42, .15], p: .55, up: [.085, .075, .092], dn: [.048, .040, .048], sea: [.0050, .0075, .0110] },
  { at: 12, zen: [.0194, .0323, .0705], mid: [.145, .113, .100], hor: [.601, .385, .217], fog: [.199, .125, .078], sun: [1, .62, .32], p: .73, up: [.30, .29, .34], dn: [.050, .046, .055], sea: [.0050, .0085, .0115] },
  { at: 32, zen: [.0210, .0560, .138], mid: [.122, .196, .286], hor: [.420, .437, .432], fog: [.150, .184, .208], sun: [1, .95, .86], p: .668, up: [.40, .44, .52], dn: [.032, .036, .045], sea: [.0055, .0140, .0180] },
];
/** 陰天，和 32 度那一列一樣亮的時候 */
const OVER = { zen: [.112, .122, .133], mid: [.189, .199, .209], hor: [.307, .314, .314], fog: [.150, .158, .162], sun: [1, .97, .93], p: .06, up: [.42, .43, .45], dn: [.055, .058, .063], sea: [.0060, .0105, .0115] };
const COLORS = /** @type {const} */ (['zen', 'mid', 'hor', 'fog', 'sun', 'up', 'dn', 'sea']);
/** 全場一起乘：讓中午的灰卡在底座現在的色調曲線（ACES、曝光 1）底下落在中間。1-6d 定了正式的曲線以後只改這一個數 */
const GAIN = 1.3;
/** 看到能見度那麼遠時，空氣剩下的透光是 e 的負這麼多次方（約 5%，和查詢「看不到」的距離對得上） */
const AIR = 3;
/** 霧的兩層：[占幾成, 降到 1/e 的高度（公尺）] */
export const LAYERS = [[.6, 8000], [.4, 1000]];

/** @typedef {{ sunDir: number[], sunColor: number[], sunPower: number, skyUp: number[], skyDown: number[], fog: { color: number[], layers: { density: number, topM: number }[] }, night: number }} Light 給底座與模型用的 */
/** @typedef {Light & { zen: number[], mid: number[], hor: number[], sea: number[], over: number, mist: number, sun: number[], moon: number[], lit: number, moonGlow: number }} Look */
export const newLook = () => /** @type {Look} */ ({ sunDir: [0, 1, 0], sunColor: [1, 1, 1], sunPower: 0, skyUp: [0, 0, 0], skyDown: [0, 0, 0], fog: { color: [0, 0, 0], layers: LAYERS.map(l => ({ density: 0, topM: l[1] })) }, night: 0, zen: [0, 0, 0], mid: [0, 0, 0], hor: [0, 0, 0], sea: [0, 0, 0], over: 0, mist: 0, sun: [0, 1, 0], moon: [0, -1, 0], lit: 0, moonGlow: 0 });
const bright = (/** @type {readonly number[]} */ c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const tmp = /** @type {Record<string, number[]>} */ (Object.fromEntries(COLORS.map(k => [k, [0, 0, 0]])));

/** @param {import('../sky.js').Sky} sky @param {number} cover 雲量 0–1；鏡頭在雲上面的，當作沒有雲 @param {number} visibilityKm @param {Look} out @param {number} [y] 鏡頭多高：越高，遠處的空氣越亮 */
export function lookAt(sky, cover, visibilityKm, out, y = 0) {
  const deg = sky.sun.alt * 180 / Math.PI; let i = 1; while (i < LOOKS.length - 1 && LOOKS[i].at < deg) i++;
  const a = /** @type {any} */ (LOOKS[i - 1]), b = /** @type {any} */ (LOOKS[i]), t = clamp((deg - a.at) / (b.at - a.at), 0, 1), top = LOOKS[LOOKS.length - 1];
  for (const k of COLORS) for (let j = 0; j < 3; j++) tmp[k][j] = mix(a[k][j], b[k][j], t);
  const over = smooth(.6, 1, cover), dim = bright(tmp.hor) / bright(top.hor), lit = sky.lit * smooth(-.02, .2, sky.moon.alt) * (1 - .8 * cover), night = 1 - smooth(-14, -2, deg);
  let power = mix(a.p, b.p, t) * smooth(-1.5, 1.5, deg) * mix(1, OVER.p / top.p, over);
  for (const k of COLORS) for (let j = 0; j < 3; j++) tmp[k][j] = mix(tmp[k][j], /** @type {any} */ (OVER)[k][j] * (k === 'sun' || k === 'sea' ? 1 : dim), over);
  // 太陽下山後換月亮當光源；換手那一刻兩邊都是 0，不會跳
  const byMoon = deg < -1.5, glow = lit * night; let c = tmp.sun, d = sky.sun.dir;
  if (byMoon) { power = .075 * lit * smooth(1.5, 9, -deg); c = [.72, .84, 1]; d = sky.moon.dir; }
  const moonlit = [.62, .8, 1.15], air = Math.max(.5 * (1 - smooth(4, 16, visibilityKm)), .6 * smooth(150, 4000, y));
  for (let j = 0; j < 3; j++) {
    const m = moonlit[j] * glow * GAIN; out.sunDir[j] = d[j]; out.sunColor[j] = c[j]; out.skyUp[j] = tmp.up[j] * GAIN + .034 * m; out.skyDown[j] = tmp.dn[j] * GAIN + .007 * m;
    out.zen[j] = tmp.zen[j] * GAIN + .012 * m; out.mid[j] = tmp.mid[j] * GAIN + .018 * m; out.hor[j] = tmp.hor[j] * GAIN + .026 * m; out.sea[j] = tmp.sea[j] * 1.5; out.sun[j] = sky.sun.dir[j]; out.moon[j] = sky.moon.dir[j];
    out.fog.color[j] = mix(tmp.fog[j] * GAIN + .016 * m, (out.hor[j] * .55 + out.mid[j] * .45) * .85, air);
  }
  out.sunPower = power * GAIN; out.night = night; out.over = over; out.lit = sky.lit; out.moonGlow = lit; out.mist = 1 - smooth(4, 16, visibilityKm);
  for (let k = 0; k < LAYERS.length; k++) out.fog.layers[k].density = LAYERS[k][0] * AIR / (visibilityKm * 1000);
  return out;
}
