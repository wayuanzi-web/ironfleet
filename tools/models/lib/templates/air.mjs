// 通用樣板：飛機替身（1–3 級）。外形寫在 blocks，會動的寫在 joints。真正的飛機樣板由 1-4b 做。
import { shapes } from '../geom.mjs';
export const body = (P) => ({ airframe: [...shapes(P.blocks || []).values()] });
