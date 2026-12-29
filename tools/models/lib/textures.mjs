// 貼圖：從模型裡拆出來，出原尺寸與一半尺寸兩份 webp。模型檔只留 tex/<名字>.webp 這種代稱，引擎照產物清單換成真的檔。
import sharp from 'sharp';
import { sha } from './util.mjs';
import { tile } from './tiles.mjs';
sharp.concurrency(1);
export const webpRaw = (data, w, h, ch = 4, q = 80) => sharp(data, { raw: { width: w, height: h, channels: ch } }).webp({ quality: q, effort: 4 }).toBuffer().then((b) => new Uint8Array(b));
export const lossless = (data, w, h) => sharp(data, { raw: { width: w, height: h, channels: 4 } }).webp({ lossless: true }).toBuffer().then((b) => new Uint8Array(b));
export const pixels = async (img) => { const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const name = (s) => s.toLowerCase().replace(/^_+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tex';

export async function extract(doc, { quality = 80 } = {}) {
  const out = []; const used = new Set(); const normals = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage(); if (!img) continue; let n = name(t.getName() || t.getURI()); while (used.has(n)) n += 'x'; used.add(n);
    const { data, w, h } = await pixels(img); const swatch = n.startsWith('swatch-'); const q = normals.has(t) ? 90 : quality; const enc = (s) => (swatch ? s.webp({ lossless: true }) : s.webp({ quality: q, effort: 4 })).toBuffer(); const raw = () => sharp(data, { raw: { width: w, height: h, channels: 4 } });
    const full = t.getMimeType() === 'image/webp' && !swatch ? Buffer.from(img) : await enc(raw()); // 已經是 webp 的不重壓，免得越壓越糊
    const half = swatch ? full : await enc(raw().resize(Math.max(1, w >> 1), Math.max(1, h >> 1), { kernel: 'lanczos3' }));
    out.push({ name: n, w, h, pixelHash: sha(data, 16), full, half, vram: { full: vram(w, h), half: swatch ? vram(w, h) : vram(w >> 1, h >> 1) } });
    t.setName(n).setURI(`tex/${n}.webp`).setMimeType('image/webp').setImage(new Uint8Array([0])); // 內容不包在模型檔裡
  }
  return out;
}
export const vram = (w, h) => Math.round((w * h * 4 * 4) / 3); // 不壓縮加縮小版
export async function buildMaterial(m) { const t = tile(m); const out = []; for (const k of ['col', 'nrm', 'orm']) { const s = () => sharp(t[k], { raw: { width: t.px, height: t.px, channels: 3 } }); const o = { quality: k === 'nrm' ? 90 : 82, effort: 4 }; out.push({ name: `${m.id}-${k}`, w: t.px, h: t.px, full: await s().webp(o).toBuffer(), half: await s().resize(t.px / 2).webp(o).toBuffer(), vram: { full: vram(t.px, t.px), half: vram(t.px / 2, t.px / 2) } }); } return out; }
