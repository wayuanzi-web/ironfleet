// 條件清單。戰役檔寫 {"代號": {參數}}，核心照這張表判。
//   args　自己的參數（COMMON 每一種都能寫）
//   hits　真＝還可以寫「怎麼打中」那一組篩選（HITS）
//   bare　真＝可以寫 {"代號": true}；"sec"＝可以直接寫秒數
//   hold　要不要守到收場：yes 一開場就成立，或成立了還會變壞；atMost 只寫「最多」才算；no 做到才成立。套了 not 的一律算
//   wait　停手以後還可能自己成立：shot 打出去的還沒落地；harm 再加已經打中的傷還在發作；travel 飛回去、開過去。沒寫＝停手就沒有了
//   later　還沒做，寫由誰做：戰役檔可以先寫，--draft 只提醒，完整檢查會擋
// 加一種條件：hold 一定要填，其他沒有就不寫。
import { T, WEAPON_CLASS, SINK_CLASS } from './types.js';
const { str, bool, code, weapon, num, int, deg, en, list, or, tup, any, grps, area, after, cond } = T;

export const COMMON = { by: en('player', 'ally'), within: num(0), after, segment: code, eachSegment: bool };
const SIDES = en('front', 'side', 'rear', 'port', 'starboard', 'above');
export const HITS = {
  withinM: num(0), beyondM: num(0), of: grps, aspect: or(SIDES, list(SIDES, 1)), angleDeg: tup(deg(0, 180), deg(0, 180)), aboveM: num(0),
  sameSalvo: bool, samePass: bool, distinct: bool, part: or(str, list(str, 1)), state: en('suppressed', 'destroyed'), missMaxM: num(0), clean: bool, pincer: bool,
  friendsBeyondM: num(0), playerState: en('afloat', 'moving', 'still'), aim: en('eye', 'radar'), how: en('magazine', 'track', 'burn'),
  weapon: or(en(...WEAPON_CLASS), weapon), store: weapon, maxShots: int(1), maxHits: int(1),
};
/** 點名彈種、枚數的四格：只准寫在史實、無雙關的任務裡 */
export const NAMING = ['weapon', 'store', 'maxShots', 'maxHits'];

const n = { atLeast: or(int(0), en('all')), atMost: num(0), atLeastFrac: num(0, 1) };
const who = { group: grps, ...n };

export const CONDITIONS = {
  // 贏、沉、壞
  win: { args: {}, bare: true, hold: 'no' },
  sink: { args: { ...who, cargo: en('oil', 'ammo', 'general', 'troops') }, hits: true, hold: 'atMost', wait: 'harm' },
  destroy: { args: who, hits: true, hold: 'atMost', wait: 'harm' },
  cleared: { args: who, hold: 'atMost', wait: 'harm' },
  doomed: { args: who, hold: 'atMost', wait: 'harm' },
  disabled: { args: { ...who, what: en('power', 'rudder', 'guns', 'aa'), leftAtMost: num(0, 1) }, hold: 'atMost', wait: 'harm' },
  heel: { args: { group: grps, atLeast: deg(0, 180) }, hold: 'no', wait: 'harm' },
  'flightdeck-out': { args: who, hold: 'atMost', wait: 'harm' },
  'sink-class': { args: { ...who, class: en(...SINK_CLASS, '@order') }, hold: 'atMost', wait: 'harm' },
  tonnage: { args: { group: grps, atLeast: num(0), countDoomed: bool }, hold: 'no', wait: 'harm' },
  'fire-spread': { args: who, hold: 'atMost', wait: 'harm', later: '4-3b' },
  // 打法
  hit: { args: { ...who, exploded: bool }, hits: true, hold: 'atMost', wait: 'shot' },
  straddle: { args: { group: grps, bySalvo: int(1) }, hits: true, hold: 'no', wait: 'shot', later: 'CAP-62' },
  close: { args: { rule: en('@passRule'), group: grps, atLeast: int(1) }, hits: true, hold: 'no', wait: 'shot' },
  dive: { args: { rule: en('@weapon'), ...who }, hits: true, hold: 'atMost', wait: 'shot' },
  'strafe-chain': { args: { group: grps, count: int(2), times: int(1) }, hits: true, hold: 'no', wait: 'shot' },
  streak: { args: { group: grps, count: int(2), windowSec: num(1) }, hold: 'no', wait: 'shot' },
  sequence: { args: { steps: list(cond, 2) }, hold: 'no' },
  'shoot-down': { args: who, hits: true, hold: 'atMost', wait: 'harm' },
  released: { args: { store: weapon, ...who, countKills: bool }, hold: 'atMost' },
  'hit-rate': { args: { area, atLeastFrac: num(0, 1) }, hold: 'no', wait: 'shot', later: 'CAP-44' },
  'forced-turn': { args: { ...who, countKills: bool, attacking: grps }, hold: 'atMost', wait: 'shot' },
  'enemy-withdraw': { args: { ...who, countKills: bool }, hold: 'atMost', wait: 'shot' },
  seal: { args: { group: grps, area, atLeast: int(1) }, hold: 'no', wait: 'shot', later: 'CAP-71' },
  breach: { args: { group: grps, area: T.anchor('wall_', 'line_', 'area_'), atLeast: int(1) }, hold: 'no', wait: 'shot', later: 'CAP-43' },
  // 保住、活著、沒被發現
  protect: { args: { ...who, notIn: area }, hold: 'yes' },
  'protect-failed': { args: { ...who, notIn: area }, hold: 'atMost' },
  'damage-taken': { args: { group: grps, kind: en('any', 'fired-upon', 'ram', 'track', 'torpedo', 'magazine'), atMost: num(0) }, hold: 'yes' },
  usable: { args: { target: grps, atLeastFrac: num(0, 1) }, hold: 'yes' },
  hull: { args: { group: grps, atLeastFrac: num(0, 1) }, hold: 'yes' },
  survive: { args: { group: grps }, bare: true, hold: 'yes' },
  undetected: { args: { until: or(en('end'), cond), from: grps }, bare: true, hold: 'yes' },
  escort: { args: { group: grps, maxM: num(0), awaySec: num(0) }, hold: 'yes' },
  'deny-arrival': { args: { group: grps, area, around: grps, withinM: num(0), holdSec: num(0) }, hold: 'yes' },
  'cease-fire': { args: { group: grps, withinM: num(0) }, hold: 'yes', later: 'CAP-51' },
  fuel: { args: { atLeast: num(0, 1) }, hold: 'yes' },
  'no-friendly-fire': { args: { atMost: int(0) }, bare: true, hold: 'yes' },
  'no-hit-tag': { args: { tag: en('civil', 'forbidden', 'industry', 'military'), atMost: int(0) }, hold: 'yes' },
  restarts: { args: { atMost: int(0) }, hold: 'yes' },
  'player-lost': { args: {}, bare: true, hold: 'no' },
  // 去哪裡、多久
  returned: { args: { ditchNear: any }, bare: true, hold: 'no', wait: 'travel' },
  escape: { args: { sec: num(0) }, hold: 'no', wait: 'travel' },
  reach: { args: { ...who, area }, hold: 'atMost', wait: 'travel' },
  capture: { args: { area, sec: num(0) }, hold: 'no' },
  hold: { args: { area, sec: num(0) }, hold: 'no' },
  'survive-until': { args: { sec: num(0) }, hold: 'no' },
  t: { args: { sec: num(0) }, bare: 'sec', hold: 'no' },
  // 沒寫 group＝敵方全部的船
  'time-bought': { args: { group: grps, atLeast: num(0), capSec: num(1) }, hold: 'no' },
  'state-time': { args: { who: grps, state: en('turn-fight', 'lit', 'exposed', 'stopped', 'bogged', 'above-alt'), atLeast: num(0), atMost: num(0), atMostFrac: num(0, 1), maxRun: num(0), altM: num(0), area }, hold: 'atMost' },
  pinned: { args: { group: grps, sec: num(0) }, hold: 'no', later: '潛艦線' },
  dodged: { args: { kind: en('torpedo', 'shell', 'depth'), atLeast: int(1) }, hold: 'no', later: '潛艦線' },
  // 其他
  chose: { args: { choice: code, option: code }, hold: 'no' },
  coverage: { args: { area, grid: code, atLeastFrac: num(0, 1), fresh: bool }, hold: 'no', later: 'CAP-44' },
  procedure: { args: { what: en('miss-m', 'visual-frac', 'release-sec', 'turn-sec', 'shock-range-m', 'fuel-frac'), atMost: num(0), atLeast: num(0) }, hold: 'no', later: '階段 10' },
  'keep-in-box': { args: { box: any, of: grps, sec: num(0), breaks: int(0) }, hold: 'no', later: 'CAP-84' },
  inflight: { args: { kind: en('missile', 'bomb', 'torpedo', 'shell'), from: grps, atMost: int(0), atLeast: int(1) }, hold: 'atMost' },
};
