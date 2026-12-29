// 全部欄位表合在一起。別的檔只從這裡拿，不直接讀單張表。
import { T, MUST, MAY } from './types.js';
import campaign from './campaign.js';
import segment from './segment.js';
import role from './role.js';
import rampage from './rampage.js';
import pack from './pack.js';
import unit from './unit.js';
import weapon from './weapon.js';
import hull from './hull.js';
import sink from './sink.js';
import scene from './scene.js';
import fx from './fx.js';

const all = [campaign, segment, role, rampage, pack, unit, weapon, hull, sink, scene, fx];
/** 時間表的 env 只寫要變的那幾格 */
const { date: _date, time: _time, ...sky } = segment.環境;
const extra = {
  環境的改變: Object.fromEntries(Object.entries(sky).map(([k, [type, , , cap, note]]) => [k, [type, MAY, '不變', cap, note]])),
  // 地面種類多一格顏色：只給地面圖的色盤與展示頁
  地面種類的底: { ...scene.地面種類, color: [T.tup(T.int(0, 255), T.int(0, 255), T.int(0, 255)), MUST, '—', '', '地面圖的色盤'] },
};
/** 物件名 → 格名 → [型別, 必填, 預設, 能力, 說明] */
export const OBJECTS = Object.assign({}, ...all, extra);
if (Object.keys(OBJECTS).length !== [...all, extra].reduce((n, t) => n + Object.keys(t).length, 0)) throw new Error('兩張欄位表有同名的物件');

/** 一種檔 → 最外層是哪一個物件。鎖定清單、升級程式、產生器都照這張 */
export const FORMATS = {
  campaign: '戰役檔', pack: '包', timeline: '時間線', rules: '規則包', overrides: '替換表', mode: '玩法零件',
  unit: '兵器表', weapon: '武器', hull: '船體', sink: '沉沒檔', terrain: '地形檔', anchors: '接點檔',
  ground: '地面種類表', score: '分數檔', ammo: '武器量', 'sink-kinds': '沉法表', fx: '效果檔', impact: 'impact',
};
/** 預設那一欄讀成值；不是一個值（寫成一句話的、看情況的）回傳 undefined，由用的人照那一句補 */
export function defaultOf([, , text]) {
  const m = /^`([^`]+)`(?:$|[＝（])/.exec(text ?? '');
  if (!m) return undefined;
  try { return JSON.parse(m[1]); } catch { return undefined; }
}
export * from './types.js';
export * from './conditions.js';
export * from './commands.js';
export { default as MOVES, DEG_PER_RAD } from './moves.js';
export { MEDIUMS, MATS, RESULTS, HITTERS } from './fx.js';
