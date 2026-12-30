// 翔鶴的修補程式：艦島、煙囪、砲位改到實拍量到的位置，舷側走道與砲台重做。內容在 shokaku-class.mjs（瑞鶴共用）。
import { bare, bridge, mounts, rebuild, sides } from './shokaku-class.mjs';
import { detail } from './shokaku-close.mjs';
import { flags, moving } from './shokaku-moving.mjs';
export default async function (d) { const { director } = rebuild(d); moving(d, director); mounts(d); bare(d); await flags(d, ['ensign']); }
// 近景：平常版的複本加細節，走道與砲台換成圓的
export function close(d) { bare(d); detail(d, (K, fit) => bridge(sides(d, K, fit), fit)); }
// 共用檔 ba712c6e12fa
