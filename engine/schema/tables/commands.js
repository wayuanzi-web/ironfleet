// 命令、時間表的動作、接點的開頭字、名額。
// 命令：{"do": 名稱, 參數…}。動作：{"名稱": 值, 旁邊還能寫…}。
import { T } from './types.js';
const { str, bool, code, weapon, num, int, deg, en, list, map, or, nul, any, o, pos, path, fx, text, grp, grps, team, teams, area, anchor, order } = T;

/** 命令的對象只收分隊、角色、合稱，不收接點：對地點下的命令用 area、at、via、route */
const target = teams;
/** 每個命令都能寫的 */
export const COMMAND_ALL = {
  with: list(team), arriveAt: or(num(0), nul), spotter: or(team, en('drone'), nul), spreadNoSpotter: num(1),
  releaseWith: or(en('leader'), team, nul), speedFrac: num(0, 1), ifTargetGone: en('next', 'standing', 'nearest', 'leave'),
};
/** must＝一定要寫的參數 */
export const COMMANDS = {
  goto: { args: { at: pos, aheadM: num(1), hdg: deg(), speed: num(0), alt: num(0) } },
  'follow-route': { args: { route: path, loop: bool } },
  follow: { args: { target, slot: int(0) }, must: ['target'] },
  patrol: { args: { area, alt: num(0) } },
  escort: { args: { target, maxM: num(0) }, must: ['target'] },
  // releaseM、releaseAltM：在多遠、多高投，公尺。沒寫由電腦駕駛自己決定
  attack: { args: { target, part: or(str, list(str, 1)), side: en('left', 'right', 'any'), weapon, releaseM: num(0), releaseAltM: num(0) }, must: ['target'], foe: true },
  'attack-area': { args: { area, at: pos, rounds: int(1), creep: num(0) } },
  intercept: { args: { target: or(teams, en('any')), within: num(0) }, must: ['target'], foe: true },
  'set-depth': { args: { depthM: num(0) } },
  convoy: { args: { route: path, zigzag: or(bool, o('之字')), scatterWhen: en('hit', 'lost2', 'never') } },
  retreat: { args: { from: teams } },
  withdraw: { args: { via: pos } },
  hold: { args: { at: pos, radiusM: num(0) } },
  launch: { args: { group: teams, count: int(1), then: order } },
  unload: { args: { at: pos, then: order } },
  ram: { args: { target }, must: ['target'], foe: true, cap: 'CAP-68' },
  lure: { args: { target }, must: ['target'] },
  clear: { args: { withinM: num(0) } },
};
/** value＝動作自己的值；beside＝旁邊還能寫的 */
export const ACTIONS = {
  spawn: { value: grps },
  order: { value: grps, beside: { to: order } },
  env: { value: o('環境的改變'), beside: { overSec: num(0) } },
  area: { value: o('遮蔽區') },
  'area-off': { value: code },
  power: { value: grps, beside: { to: en('on', 'off') } },
  light: { value: grps, beside: { to: en('on', 'off'), what: en('searchlight', 'lamp') } },
  zone: { value: grps, beside: { set: map(en('ok', 'suppressed', 'destroyed'), '分區') } },
  report: { value: text, beside: { from: grp, about: grps } },
  bar: { value: or(o('任務條'), nul) },
  promote: { value: grps, beside: { count: int(1) } },
  choice: { value: code },
  fx: { value: fx, beside: { at: pos, sec: or(num(0), nul) } },
  blast: { value: o('大爆炸'), cap: 'CAP-70' },
  end: { value: en(true, 'win', 'lose'), beside: { ask: bool } },
};

/** 每一種接點：as 位置寫法、must 必填、hdg 航向必填、snap 預設貼哪裡、還能寫哪幾格與預設。沒列的格子寫了就擋 */
export const ANCHORS = {
  spawn_: { as: ['at'], what: '出生點' },
  beach_: { as: ['at'], must: ['w', 'hdg'], more: { w: null, boats: 1 }, what: '灘頭，hdg 朝岸上' },
  pier_: { as: ['line'], must: ['w'], more: { w: null, deckM: 2 }, what: '碼頭' },
  moor_: { as: ['at'], must: ['m', 'hdg'], more: { m: null, tol: 0.5 }, snap: 'water', what: '泊位，m 是水深' },
  rwy_: { as: ['line'], must: ['w'], more: { w: null, segs: null }, what: '跑道，兩端' },
  pad_: { as: ['at'], more: { r: 10 }, what: '停機坪' },
  gun_: { as: ['at'], must: ['hdg'], more: { arcDeg: 120 }, what: '火點' },
  cave_: { as: ['at'], must: ['hdg'], more: { links: [] }, what: '坑口' },
  tgt_: { as: ['at'], more: { prop: null }, what: '目標；prop 對到擺放表的 id' },
  obs_: { as: ['at'], more: {}, up: 2, what: '觀測點' },
  wall_: { as: ['line'], more: { segM: 12 }, what: '海堤，可以打出缺口' },
  line_: { as: ['line'], more: {}, what: '線' },
  lane_: { as: ['line'], more: {}, what: '走廊；每點第三個數是離地高度' },
  area_: { as: ['at', 'poly'], more: { r: null }, what: '範圍；圓要 r' },
  depth_: { as: ['at'], must: ['m'], more: { m: null, tol: 0.2 }, what: '水深核對點' },
  dig_: { as: ['at', 'poly'], more: { r: null, depthMaxM: 3, max: 16 }, what: '可以被打出坑的地面' },
  burn_: { as: ['at'], more: { sizeM: 4, fx: 'fire.building' }, what: '會起火的點' },
  blast_: { as: ['at'], more: { sizeM: 4, fx: 'blast.he' }, what: '會爆的點' },
  smoke_: { as: ['at'], more: { r: 150, fx: 'smoke.column' }, what: '冒煙的點' },
  cam_: { as: ['at'], more: { fov: 50 }, what: '鏡頭' },
};
/** 外圈（粗地形）只准放這幾種 */
export const OUTER_OK = ['spawn_', 'lane_', 'line_', 'area_', 'obs_', 'moor_', 'depth_', 'burn_', 'smoke_', 'cam_'];
/** 潮位名稱寫在 terrain.json 的 tides，用 "@tide_…" 指，不是接點 */
export const TIDE = 'tide_';
export const PREFIXES = [...Object.keys(ANCHORS), TIDE];

/** 一種兵器 class 算哪一類名額；同場的預設名額 */
export const SLOT_OF = { ship: 'ship', sub: 'ship', air: 'air', vehicle: 'vehicle', fixed: 'fixed', squad: 'squad' };
export const SLOTS = { ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12 };
/** 分隊、角色、集合不可以叫這些 */
export const RESERVED = ['player', 'leader', 'wingman', 'drone', 'any'];
