// 試玩頁與測試用的假戰役：一架噴射機、一艘戰艦、開闊的海。兵器的外形、分區、沉沒檔用真的，武器與過關條件是假的，只求每一樣都走得到。
// `read(路徑)` 就是 `openCampaign()` 要的那一支。內容都在這裡，不進 packs/，正式的戰役檔由戰役線寫。
import { fit } from './arms.js';
const PACK = '_trial', JET = 'common.fa18e', SHIP = 'pacific.yamato-1945', ESCORT = 'pacific.kagero-1945', BANDIT = 'pacific.a6m5';
/** 要先讀好的真檔 */
export const FILES = ['packs/common/units/fa18e/unit.json', 'packs/common/units/fa18e/hull.json', 'packs/pacific/units/yamato-1945/hull.json', 'packs/pacific/units/yamato-1945/sink.json', 'packs/common/rules/score.json', 'packs/common/rules/sink.json', 'packs/common/rules/ammo.json', 'packs/common/rules/ground.json',
  'packs/pacific/units/a6m5/hull.json', 'packs/pacific/units/kagero-1945/hull.json', 'packs/pacific/units/kagero-1945/sink.json'];
const ENV = { date: '1945-04-07', time: '09:40', sea: 3, visibilityKm: 45, cloud: { cover: 0.35, baseM: 1700, topM: 2700, holes: 2 }, wind: [[0, 240, 6]] };
const role = (/** @type {any} */ x) => ({
  side: 'blue', seat: 'air', preset: 'modern', start: { from: 'air', at: [-350, -8000], hdg: 0, alt: 350, speed: 230 },
  goal: { historic: { win: { sink: { group: 'flag', atLeast: 1 } }, stars: [{ win: true }, { win: { within: 420 } }, { hit: { group: 'flag', by: 'player', atLeast: 3 } }] }, breakthrough: { win: { sink: { group: 'flag', atLeast: 1 } }, stars: [{ win: true }, { win: { within: 300 } }, { hit: { group: 'flag', by: 'player', atLeast: 4 } }] } }, onPlayerLost: { do: 'end' }, onDry: { do: 'return' }, ...x,
});
/** 出擊前選從哪裡進場：三個選項，三種開場 */
const WAY = {
  id: 'way', title: 'trial.way.title', seconds: null, default: 'low', options: [
    { id: 'low', text: 'trial.way.low' },
    { id: 'high', text: 'trial.way.high', effect: [{ set: 'segments.run.roles.pilot.start', to: { from: 'air', at: [-1500, -12000], hdg: 7, alt: 4500, speed: 230 } }] },
    { id: 'side', text: 'trial.way.side', cost: 'trial.way.side-cost', effect: [{ set: 'segments.run.roles.pilot.start', to: { from: 'air', at: [9000, 1500], hdg: 260, alt: 500, speed: 230 } }] },
  ],
};
/** 第三個場面：打無雙用的。護航 2 艘、敵機 6 架會變成 2 倍、3 倍分批來，戰艦還是一艘；會被打下來，過幾秒換一架 */
const HORDE = {
  id: 'swarm', play: 'strike', env: ENV, world: { terrain: 'open-sea', latLon: [30.6, 128.1], radiusKm: 30, anchors: {} },
  groups: [
    { id: 'flag', side: 'red', unit: SHIP, at: [0, 0], hdg: 60, speed: 8, order: { do: 'goto', at: [9000, 5000] }, initial: {} },
    { id: 'dd', side: 'red', unit: ESCORT, count: 2, at: [-1600, 1200], hdg: 60, speed: 9, order: { do: 'goto', at: [9000, 6000] }, initial: {} },
    { id: 'cap', side: 'red', unit: BANDIT, count: 6, at: [0, 3500], hdg: 180, alt: 1200, speed: 170, order: { do: 'attack', target: 'pilot' }, initial: {} },
  ],
  roles: { pilot: role({ goal: Object.fromEntries(['historic', 'breakthrough', 'rampage'].map((a) => [a, { win: { all: [{ sink: { group: 'flag', atLeast: 1 } }, { cleared: { group: ['dd', 'cap'], atLeastFrac: 0.8 } }] }, stars: [{ win: true }, { win: { within: 420 } }, { cleared: { group: ['dd', 'cap'], by: 'player', atLeastFrac: 0.5 } }] }])) }) },
  rampage: {
    scale: [
      { group: 'cap', batch: 4, liveMax: 8, nextAt: 3, from: [{ at: [9000, 7000], hdg: 230, alt: 1600 }, { at: [-9000, 7000], hdg: 130, alt: 1600 }, { at: [0, 13000], hdg: 180, alt: 2200 }] },
      { group: 'dd', batch: 2, liveMax: 4, nextAt: 1, from: [{ at: [7000, 6000], hdg: 230 }, { at: [-8000, 5000], hdg: 110 }] },
    ],
    byArms: { historic: { playerBoost: { damage: 2, blast: 1.5, reload: 2, salvo: 2 } } },
  },
};
/** 戰役檔。`x` 蓋掉第一段的哪幾格 @param {any} [x] */
export const campaign = (x = {}) => ({
  id: `${PACK}.first`, schema: 1, version: '0.1.0', tier: 'preview', status: {}, date: '1945-04-07', allowSwap: false, fictional: false, text: 'trial', substitutes: [], choices: [WAY], variants: [], challenges: [], transits: [], badges: [], defaults: { chain: 'one', role: 'pilot', arms: 'breakthrough', rampage: 0 },
  sides: [{ id: 'blue', playable: true }, { id: 'red', playable: false }], relations: [['blue', 'red', 'enemy']], friendlyFire: 'warn', intel: { friendlyId: 'always' }, rules: [],
  arms: { historic: { units: { pilot: JET, wing: JET }, loadouts: { pilot: ['light'], wing: ['light'] } }, breakthrough: { units: { pilot: JET, wing: JET } } },
  chains: [{ id: 'one', scene: 'a', arms: ['breakthrough'], rampageArms: [], steps: [{ seg: 'run', roles: ['pilot'] }] }, { id: 'ways', scene: 'b', arms: ['historic', 'breakthrough'], rampageArms: [], steps: [{ choices: 'way' }, { seg: 'run', roles: ['pilot', 'wing'] }] }, { id: 'horde', scene: 'c', arms: ['historic', 'breakthrough'], rampageArms: ['historic', 'breakthrough'], steps: [{ seg: 'swarm', roles: ['pilot'] }] }],
  rampage: { ammo: 'infinite', failAfterSec: 720 },
  segments: [{
    id: 'run', play: 'strike', env: ENV, world: { terrain: 'open-sea', latLon: [30.6, 128.1], radiusKm: 30, anchors: {} },
    groups: [{ id: 'flag', side: 'red', unit: SHIP, at: [0, 0], hdg: 60, speed: 8, order: { do: 'goto', at: [9000, 5000] }, initial: {} }], roles: { pilot: role({}), wing: role({ start: { from: 'air', at: [-7000, -5000], hdg: 55, alt: 1800, speed: 230 } }) }, ...x,
  }, HORDE],
});
/** 真的船體檔與沉沒檔，加上這一頁自己填的兵器表（那艘船的 unit.json 還是空的，等 1-7） */
const ship = { id: SHIP, schema: 1, class: 'ship', kind: 'battleship', move: [{ kind: 'surface', params: { maxSpeed: 14, accel: 0.1, turnRate: 1.1 } }], engines: [{ id: 'e1', power: 1, zone: 'engine-1' }], draft: 10.4, tons: 72000, sensors: [{ kind: 'eye', rangeM: 20000 }], mounts: [], loadouts: {}, seats: [], model: 'yamato-1945', sources: [], assumed: ['move', 'tons'] };
const escort = { ...ship, id: ESCORT, kind: 'destroyer', draft: 3.8, tons: 2500, model: 'kagero-1945' };
/** 敵機：照玩家那架的飛法，慢一點、不經打，只有機槍 @param {any} jet */
const bandit = (jet) => ({ ...jet, id: BANDIT, kind: 'fighter', move: [{ ...jet.move[0], params: { ...jet.move[0].params, massKg: 9000, cruise: 170 } }], mounts: [{ weapon: '_trial.popgun', zone: 'wingL', crew: 'ai', rounds: 400 }], loadouts: {}, seats: [], model: 'a6m5', sources: [], assumed: ['move', 'mounts'] });
/** @param {Record<string, any>} files 路徑 → 內容，`FILES` 讀好的 @param {any} [over] 蓋掉第一段的哪幾格 @returns {(path: string) => any} */
export function reader(files, over) {
  const jet = files[FILES[0]], all = {
    ...files, 'packs/pacific/units/yamato-1945/unit.json': ship, 'packs/pacific/units/kagero-1945/unit.json': escort, 'packs/pacific/units/a6m5/unit.json': bandit(jet), [`packs/${PACK}/campaigns/first.json`]: campaign(over),
    [FILES[0]]: { ...jet, ...fit },
    ...Object.fromEntries(Object.entries(ARMS).map(([id, w]) => [`packs/${PACK}/units/${id}/weapon.json`, { id: `${PACK}.${id}`, schema: 1, sources: [], assumed: [], ...w }])),
  };
  return (p) => (Object.hasOwn(all, p) ? all[p] : undefined);
}
/** 假武器：數字只求好玩、好算 */
const ARMS = {
  gun: { class: 'gun', speed: 900, rpm: 900, calMm: 20, chargeKg: 0.01, massKg: 0.1, maxM: 2500, spread: 0.004, damage: { kind: 'pierce', power: 12 } },
  popgun: { class: 'gun', speed: 800, rpm: 300, calMm: 20, chargeKg: 0.01, massKg: 0.1, maxM: 1200, spread: 0.02, damage: { kind: 'pierce', power: 3 } },
  dart: { class: 'missile', speed: 420, reloadSec: 0.6, chargeKg: 220, massKg: 520, maxM: 24000, damage: { kind: 'underwater', power: 0, holeM2: 26 } },
};
export const CAMPAIGN = `${PACK}.first`;
/** 公開清單的樣子（內容格式第 30 題）：首頁照它畫 */
export const LIST = { chapters: [{ id: 'trial', scenes: [{ campaign: `${PACK}.first`, scene: 'b', text: 'trial', card: 'trial', date: '1945-04-07', arms: ['historic', 'breakthrough'] }, { campaign: `${PACK}.first`, scene: 'c', text: 'trial', card: 'trial', date: '1945-04-07', arms: ['historic', 'breakthrough'] }] }] };
/** 第三個場面直接開打 */ export const SWARM = { campaign: CAMPAIGN, scene: 'c', chain: 'horde', arms: /** @type {const} */ ('historic'), rampage: /** @type {const} */ (3) };
export const PICK = { campaign: CAMPAIGN, scene: 'a', chain: 'one', arms: /** @type {const} */ ('breakthrough') };
/** 這一頁自己的字 */
export const WORDS = { 'unit.ship': '戰艦', 'trial.title': '試玩：第一次出擊', 'card.trial': '試玩用的一場：一架噴射機、一艘戰艦、一片海。開火、船和雷達是替身，看的是從選擇到結算走不走得順。\n遊戲改了：整場都是假的。',
  'trial.scene.a': '直接開打', 'trial.scene.b': '先選進場', 'trial.scene.c': '大群來襲', 'unit.escort': '驅逐艦', 'unit.bandit': '敵機', 'trial.role.wing': '僚機', 'trial.who': '你開一架噴射機，掛著反艦飛彈。', 'trial.ways.wing.who': '你是僚機，從西南方較高的地方來。', 'trial.goal': '擊沉前方 8 公里的戰艦。', 'trial.care': '高度低的時候先拉起來再轉彎。',
  'trial.way.title': '從哪裡進場', 'trial.way.low': '貼著海面，正前方 8 公里', 'trial.way.high': '4500 公尺高空，12 公里外', 'trial.way.side': '繞到東邊，貼近艦身', 'trial.way.side-cost': '最近，也最趕',
  'trial.star.historic.1': '擊沉它', 'trial.star.historic.2': '7 分鐘內擊沉', 'trial.star.historic.3': '命中 3 次', 'trial.brief': '一艘戰艦在前方 8 公里。飛過去，投彈，看它沉。', 'trial.star.breakthrough.1': '擊沉它', 'trial.star.breakthrough.2': '5 分鐘內擊沉', 'trial.star.breakthrough.3': '命中 4 次' };
