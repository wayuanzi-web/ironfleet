// 翔鶴的修補程式：艦島、煙囪、砲位改到實拍量到的位置，舷側走道與砲台重做。內容在 shokaku-class.mjs（瑞鶴共用）。
import { mounts, rebuild } from './shokaku-class.mjs';
import { moving } from './shokaku-moving.mjs';
export default function (d) { const { director } = rebuild(d); moving(d, director); mounts(d); }
// 共用檔 e96161803529
