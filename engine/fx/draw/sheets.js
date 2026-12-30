// 火球的貼圖序列：下載、解開、排進三張疊起來的貼圖（一種火球一層）。位子在開場就要好，圖到了只是填進去，所以記憶體不會再增加。
// 圖還沒到、或沒有交 `sheet` 進來時，`ready` 是空的，火球照舊用團塊演。
import { Box3, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RGFormat, Vector3, WebGLArrayRenderTarget } from 'three';
/** 哪一種火球在第幾層：高爆、燃料、殉爆 */
export const ROLLS = /** @type {const} */ (['he', 'fuel', 'powder']);
/** 幾格、一排幾格；大小與高度記幾個時刻 */
export const FRAMES = 64, ACROSS = 8, KNOTS = 22;
/** 三張貼圖原尺寸各多寬（點） */
const WIDE = { fire: 2048, light: 1024, move: 512 };
/** rolls.json 的一種 @typedef {{ files: { fire: string, light: string }, warp: number, sec: number, ref: number, move: number, track: readonly (readonly number[])[] }} Roll */
/** @param {number} detail 畫質檔的細節倍數 @returns {number} 縮小幾倍 */
export const shrinkOf = detail => detail >= 2 ? 1 : detail >= 1 ? 2 : 4;
/** 三張貼圖一共佔多少（含縮小圖） @param {number} k 縮小幾倍 */
export const bytesOf = k => Math.round(ROLLS.length * ((WIDE.fire / k) ** 2 * 2 + (WIDE.light / k) ** 2 * 4 + (WIDE.move / k) ** 2 * 2) * 4 / 3);

/** 解開一張灰階圖，一條一條交出來，不必整張攤開 @param {ArrayBuffer} buf @param {(y: number, h: number, w: number, px: Uint8ClampedArray) => void} each */
async function grey(buf, each) {
  const img = await createImageBitmap(new Blob([buf]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), H = 256, c = document.createElement('canvas'); c.width = img.width; c.height = H; const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
  for (let y = 0; y < img.height; y += H) { const h = Math.min(H, img.height - y); g.drawImage(img, 0, y, img.width, h, 0, 0, img.width, h); each(y, h, img.width, g.getImageData(0, 0, img.width, h).data); if (y % 1024 === 768) await new Promise(r => setTimeout(r)); }
  img.close(); c.width = c.height = 0;
}
/** 把圖裡的一塊（從 `X, Y` 起、`W` 見方）縮小 `k` 倍，放進 `out` 的第 `ch` 個顏色 @param {Float32Array} sum @param {Uint8Array} out @param {number} many @param {number} ch @param {number} W @param {number} k */
const pour = (sum, out, many, ch, W, k) => { const n = W / k; for (let i = 0; i < n * n; i++) { out[i * many + ch] = Math.round(sum[i] / (k * k)); sum[i] = 0; } };

/**
 * @param {{ gl: any, sheet: (file: string) => Promise<ArrayBuffer>, detail: number, note?: (what: string, why: string) => void }} o `gl`＝畫圖的那一個；`sheet`＝檔名 → 內容；說明 `rolls.json` 也從它拿
 */
export function makeSheets({ gl, sheet, detail, note = () => {} }) {
  const k = shrinkOf(detail), make = (/** @type {number} */ w, /** @type {any} */ format) => { const t = new WebGLArrayRenderTarget(w / k, w / k, ROLLS.length, { depthBuffer: false }); Object.assign(t.texture, { format, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }); return t; };
  const room = { fire: make(WIDE.fire, RGFormat), light: make(WIDE.light, RGBAFormat), move: make(WIDE.move, RGFormat) }, ready = new Set(), wait = /** @type {{ to: keyof typeof room, layer: number, data: Uint8Array, last: string | null }[]} */ ([]); let dead = false, round = 0, going = false, rolls = /** @type {Readonly<Record<string, Roll>>} */ ({});
  const held = () => !!gl.properties.get(room.fire.texture).__webglTexture;
  function open() { const was = gl.getRenderTarget(); for (const t of Object.values(room)) { gl.setRenderTarget(t, 0); gl.clear(true, false, false); } gl.setRenderTarget(was); }
  /** 下載、解開一種；`mine` 是第幾輪，圖形環境重開過的舊工作不算 @param {typeof ROLLS[number]} id @param {number} layer @param {number} mine */
  async function load(id, layer, mine) {
    const r = rolls[id], F = WIDE.fire, L = WIDE.light, M = WIDE.move, off = () => dead || mine !== round; if (!r) return;
    const cut = (/** @type {number} */ W) => new Float32Array((W / k) ** 2), take = (/** @type {Float32Array} */ to, /** @type {number} */ W, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ w, /** @type {Uint8ClampedArray} */ px) => { const n = W / k; for (let j = Math.max(0, Y - y); j < h && y + j < Y + W; j++) for (let i = 0, a = (j * w + X) * 4, b = Math.floor((y + j - Y) / k) * n; i < W; i++, a += 4) to[b + Math.floor(i / k)] += px[a]; };
    /** @param {string} file @param {readonly { to: Uint8Array, many: number, ch: number, W: number, X: number, Y: number }[]} parts */
    const read = async (file, parts) => { const buf = await sheet(file); if (off()) return; const sums = parts.map(p => cut(p.W)); await grey(buf, (y, h, w, px) => parts.forEach((p, i) => { if (y < p.Y + p.W && y + h > p.Y) take(sums[i], p.W, p.X, p.Y, y, h, w, px); })); parts.forEach((p, i) => pour(sums[i], p.to, p.many, p.ch, p.W, k)); };
    const fire = new Uint8Array((F / k) ** 2 * 2), light = new Uint8Array((L / k) ** 2 * 4), move = new Uint8Array((M / k) ** 2 * 2);
    await read(r.files.fire, [0, 1].map(ch => ({ to: fire, many: 2, ch, W: F, X: 0, Y: F * ch }))); if (off()) return;
    await read(r.files.light, [...[0, 1, 2, 3].map(ch => ({ to: light, many: 4, ch, W: L, X: L * (ch & 1), Y: L * (ch >> 1) })), ...[0, 1].map(ch => ({ to: move, many: 2, ch, W: M, X: M * ch, Y: 2 * L }))]); if (off()) return;
    wait.push({ to: 'light', layer, data: light, last: null }, { to: 'move', layer, data: move, last: null }, { to: 'fire', layer, data: fire, last: id });
  }
  function start() { round++; ready.clear(); wait.length = 0; open(); const mine = round; going = true; void (async () => { try { if (!rolls.he) { rolls = JSON.parse(new TextDecoder().decode(await sheet('rolls.json'))); if (!dead) learn(); } } catch (e) { if (!dead) note('效果', `火球的說明拿不到，先用團塊：${/** @type {any} */ (e)?.message ?? e}`); } for (const [i, id] of ROLLS.entries()) try { await load(id, i, mine); } catch (e) { if (!dead) note('效果', `火球的圖拿不到，先用團塊：${/** @type {any} */ (e)?.message ?? e}`); } if (mine === round) going = false; })(); }
  const box = new Box3(), at = new Vector3(), knots = new Float32Array(ROLLS.length * KNOTS * 2), looks = new Float32Array(ROLLS.length * 4);
  const learn = () => ROLLS.forEach((id, i) => { const r = rolls[id]; if (!r) return; for (let j = 0; j < KNOTS; j++) { const [h, y] = r.track[Math.min(j, r.track.length - 1)]; knots[(i * KNOTS + j) * 2] = h / r.ref; knots[(i * KNOTS + j) * 2 + 1] = y / r.ref; } looks.set([1 / r.warp, r.move, 0, 0], i * 4); });
  start();
  return {
    bytes: bytesOf(k), ready,
    /** 這一種的說明，圖還沒到是 null @param {string} id */
    roll: id => ready.has(id) ? rolls[id] : null, /** 還有圖在路上 */ get busy() { return going || wait.length > 0; }, knots, looks, fire: room.fire.texture, light: room.light.texture, move: room.move.texture,
    /** 每一格叫一次：一格最多送一張。圖形環境重開過就重來 */
    frame() {
      if (!held()) { start(); return; } const w = wait.shift(); if (!w) return; const n = WIDE[w.to] / k, t = new DataTexture(w.data, n, n, w.to === 'light' ? RGBAFormat : RGFormat); box.min.set(0, 0, 0); box.max.set(n - 1, n - 1, 0);
      // 先切到第 0 格，理由和 `bits.js` 送貼圖那一段一樣
      gl.state.activeTexture(gl.getContext().TEXTURE0); gl.copyTextureToTexture3D(box, at.set(0, 0, w.layer), t, room[w.to].texture); if (w.last) ready.add(w.last);
    },
    dispose() { dead = true; ready.clear(); wait.length = 0; for (const t of Object.values(room)) t.dispose(); },
  };
}
/** @typedef {ReturnType<typeof makeSheets>} Sheets */
