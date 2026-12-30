// 每一種格式現在是第幾版，和舊版怎麼升上來。
// 要升版（改名、刪除、改型別、改意思、改預設、選填變必填、收窄範圍）：
//   1. 寫 migrate/<格式>/<舊>-<新>.js，匯出 default (舊檔) => 新檔；純函式，不改傳進來的那一份，不用補 schema
//   2. 旁邊放 <舊>-<新>.test.js：一份舊檔、一份手寫的升完的樣子
//   3. 在 STEPS 登記，VERSIONS 加一
// 不升版：新增選填格、新增代號、放寬範圍。
import { FORMATS } from '../tables/index.js';
import timeline1 from './timeline/1-2.js';

export const VERSIONS = { ...Object.fromEntries(Object.keys(FORMATS).map((k) => [k, 1])), timeline: 2 };
/** 格式 → { 舊版號: 升到下一版的函式 } */
export const STEPS = { timeline: { 1: timeline1 } };
