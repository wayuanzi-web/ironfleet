// 通用樣板：車輛、設施（1–3 級）。外形全部寫在 blocks，會動的寫在 joints。
import { shapes } from '../geom.mjs';
export const body = (P) => ({ body: [...shapes(P.blocks || []).values()] });
