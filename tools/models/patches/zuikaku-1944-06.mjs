// 瑞鶴 1944 年 6 月（菲律賓海）：機砲與翔鶴 1944-06 相同；沒有 13 號雷達，甲板的字是「ス」，桅頂是中將旗（6 月 20 日中午起機動部隊旗艦）。
import { hoist, letter, noLadder } from './shokaku-years.mjs';
export default async function (d) { noLadder(d); await letter(d, true); await hoist(d, ['ensign', 'vadm']); }
// 共用檔 7c8af209de29
