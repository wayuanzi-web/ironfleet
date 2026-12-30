// 壓力測試的場面：四段，名額擺滿。無雙那一段跑兩次，當年的與現代的兵器各一次。模型用現成的，還沒做的用照預算面數做的方塊；武器與行為是替身。
// 內容都在這裡，不進 packs/。要量的是「這麼多東西一起動」，不是好不好玩，也不是那一場戰役。
import { WORDS as SHELL_WORDS } from '../content.js';
export const PACK = '_stress', CAMPAIGN = `${PACK}.field`;
const P = 'packs/pacific/units', JET = 'common.fa18e', OLD = 'pacific.a6m2', FOE = 'pacific.a6m5';
const SHIPS = /** @type {const} */ ({ 'yamato-1945': [10.4, 72000], 'shokaku-1942-05': [9.3, 32000], 'zuikaku-1942-05': [9.3, 32000], 'zuikaku-1944-10': [9.3, 32000], 'genyo-1944': [8.6, 18000], 'kagero-1942': [3.8, 2500], 'kagero-1945': [3.8, 2500] });
/** 用到的場景，用現成的 */
export const TERRAIN = ['tanambogo-1942', 'pearl-harbor-1941'];
const LAND = 'packs/pacific/terrain', ABOUT = ['terrain.json', 'anchors.json'];
/** 真的船體檔、沉沒檔、規則檔、場景的接點 */
export const FILES = ['packs/common/units/fa18e/unit.json', 'packs/common/units/fa18e/hull.json', ...['score', 'sink', 'ammo', 'ground'].map((r) => `packs/common/rules/${r}.json`), `${P}/a6m2/hull.json`, `${P}/a6m5/hull.json`, ...Object.keys(SHIPS).flatMap((s) => [`${P}/${s}/hull.json`, `${P}/${s}/sink.json`]), ...TERRAIN.flatMap((t) => ABOUT.map((f) => `${LAND}/${t}/${f}`))];
/** 還沒做的兵器：外框（公尺）、最近一層與第二層的三角形數，照手冊7 的預算表 */
export const BLOCKS = /** @type {Record<string, { size: number[], tris: number[], cls: string }>} */ ({
  'post-a': { size: [9, 3, 9], tris: [12000, 1500], cls: 'fixed' }, 'post-b': { size: [6, 2.5, 6], tris: [12000, 1500], cls: 'fixed' }, 'post-c': { size: [7, 4, 7], tris: [12000, 1500], cls: 'fixed' }, 'post-d': { size: [5, 2, 5], tris: [12000, 1500], cls: 'fixed' },
  'car-a': { size: [2.5, 2.4, 5.5], tris: [15000, 3000], cls: 'vehicle' }, 'car-b': { size: [2.8, 2.6, 7.5], tris: [15000, 3000], cls: 'vehicle' },
  'men-a': { size: [12, 1.8, 12], tris: [4300, 1200], cls: 'squad' },
});
/** 四段，無雙拆成兩種兵器：一共五次。`long`＝全跑時開特效那一趟跑幾秒；其他一律 `SEC` */
export const SCENES = /** @type {const} */ ([
  { id: 'fleet', arms: 'breakthrough', rampage: 0, name: '四艘航母', long: 0 }, { id: 'landing', arms: 'breakthrough', rampage: 0, name: '登陸場', long: 0 }, { id: 'harbor', arms: 'breakthrough', rampage: 0, name: '港灣', long: 0 },
  { id: 'horde-old', arms: 'historic', rampage: 3, name: '無雙・當年的兵器', long: 180 }, { id: 'horde-new', arms: 'breakthrough', rampage: 3, name: '無雙・現代的兵器', long: 180 },
]);
/** @param {string} id 開哪一條鏈 */
export const pickOf = (id) => { const s = /** @type {typeof SCENES[number]} */ (SCENES.find((x) => x.id === id)); return { campaign: CAMPAIGN, scene: id, chain: id, arms: s.arms, rampage: s.rampage }; };

const SKY = { date: '1942-06-04', time: '10:25', sea: 3, visibilityKm: 40, cloud: { cover: 0.4, baseM: 1500, topM: 2600, holes: 2 }, wind: [[0, 120, 5]] };
const sea = { terrain: 'open-sea', latLon: [30, 180], radiusKm: 40, anchors: {} };
/** 打不完的一場：要過這麼久才算贏，量的時候不會收場 */
const FOREVER = { win: { 'survive-until': 1700 }, stars: [{ win: true }, { win: { within: 1690 } }, { win: { within: 1680 } }] };
const start = (/** @type {number[]} */ at, /** @type {any} */ x = {}) => ({ from: 'air', at, hdg: 0, alt: 600, speed: 200, ...x });
const role = (/** @type {any} */ s, /** @type {any} */ x = {}) => ({ side: 'blue', seat: 'air', preset: 'modern', start: s, goal: { historic: FOREVER, breakthrough: FOREVER, rampage: FOREVER }, onPlayerLost: { do: 'next-unit', delaySec: 3 }, onDry: { do: 'return' }, ...x });
const team = (/** @type {string} */ id, /** @type {string} */ side, /** @type {string} */ unit, /** @type {number} */ count, /** @type {number[]} */ at, /** @type {any} */ x = {}) => ({ id, side, unit, count, at, hdg: 0, speed: 0, order: { do: 'hold' }, initial: {}, ...x });
const ring = (/** @type {number} */ n, /** @type {number} */ r, /** @type {number[]} */ [x, z] = [0, 0]) => Array.from({ length: n }, (_, i) => [Math.round(x + Math.sin(i / n * 6.283) * r), Math.round(z + Math.cos(i / n * 6.283) * r)]);
const cv = (/** @type {string} */ s) => `pacific.${s}`;

/** 四艘航母、八艘護航、上下各十二架 */
const FLEET = {
  id: 'fleet', play: 'strike', env: SKY, world: sea, roles: { pilot: role(start([0, 5000], { hdg: 180 })) },
  groups: [
    ...['shokaku-1942-05', 'zuikaku-1942-05', 'shokaku-1942-05', 'zuikaku-1942-05'].map((s, i) => team(`cv${i + 1}`, 'red', cv(s), 1, [i % 2 ? 1300 : -1300, i > 1 ? 1500 : -1500], { hdg: 40, speed: 12, order: { do: 'goto', at: [9000, 9000] } })),
    ...ring(8, 3600).map((at, i) => team(`dd${i + 1}`, 'red', cv('kagero-1942'), 1, at, { hdg: 40, speed: 12, order: { do: 'attack', target: 'pilot' } })),
    team('cap', 'red', FOE, 12, [0, 2500], { hdg: 180, alt: 1400, speed: 150, order: { do: 'attack', target: 'pilot' } }), team('strike', 'blue', OLD, 11, [-2500, -4000], { hdg: 20, alt: 1800, speed: 150, order: { do: 'attack', target: 'cap' } }),
  ],
};
/** 小島：24 個火點、12 輛車、12 個隊伍單位、外海幾艘船、天上 8 架 */
const LANDING = {
  id: 'landing', play: 'strike', env: { ...SKY, sea: 2 }, world: { terrain: 'tanambogo-1942', radiusKm: 12 }, roles: { pilot: role(start([-900, -2200], { hdg: 25, alt: 250, speed: 150 })) },
  groups: [
    ...Array.from({ length: 24 }, (_, i) => team(`post${i + 1}`, 'red', `${PACK}.post-${'abcd'[i % 4]}`, 1, [-290 + (i % 6) * 42, 200 + Math.floor(i / 6) * 44], { hdg: (i * 47) % 360, order: { do: 'attack', target: 'pilot' } })),
    ...['a', 'b'].map((k, i) => team(`car-${k}`, 'blue', `${PACK}.car-${k}`, 6, [-150 - i * 60, 300], { hdg: 270, order: { do: 'attack-area', at: [-250, 250], radiusM: 40 } })),
    team('men', 'blue', `${PACK}.men-a`, 12, [-130, 260], { hdg: 270, order: { do: 'attack-area', at: [-250, 250], radiusM: 40 } }),
    team('off', 'blue', cv('kagero-1942'), 4, [1700, 1500], { hdg: 0, order: { do: 'hold' } }), team('cap', 'red', FOE, 7, [0, 3500], { hdg: 180, alt: 900, speed: 140, order: { do: 'attack', target: 'pilot' } }),
  ],
};
/** 停泊八艘、機群 24 架、玩家貼著地形飛 */
const HARBOR = {
  id: 'harbor', play: 'strike', env: { ...SKY, sea: 1 }, world: { terrain: 'pearl-harbor-1941', radiusKm: 14 }, roles: { pilot: role(start([-2600, 1200], { hdg: 145, alt: 180, speed: 150 })) },
  groups: [
    ...(/** @type {[string, string][]} */ ([['yamato-1945', 'arizona'], ['shokaku-1942-05', 'tennessee'], ['genyo-1944', 'maryland'], ['kagero-1945', 'neosho'], ['zuikaku-1944-10', 'california'], ['yamato-1945', 'utah'], ['kagero-1942', 'helena'], ['kagero-1945', 'honolulu']])).map(([s, m], i) => team(`moor${i + 1}`, 'red', cv(s), 1, /** @type {any} */ (`@moor_${m}`), { hdg: 228, order: { do: 'attack', target: 'pilot' } })),
    team('cap', 'red', FOE, 12, [1500, -7500], { hdg: 350, alt: 1200, speed: 150, order: { do: 'attack', target: 'pilot' } }), team('wing', 'blue', OLD, 11, [-1500, 6500], { hdg: 180, alt: 1500, speed: 150, order: { do: 'attack', target: 'cap' } }),
  ],
};
/** 名額全滿：船 12、同一型飛機 24，打掉就補，玩家的加強開到最大 @param {string} id */
const horde = (id) => ({
  id, play: 'strike', env: SKY, world: sea, roles: { pilot: role(start([0, 4000], { hdg: 180 })) },
  groups: [...['shokaku-1942-05', 'yamato-1945'].map((s, i) => team(`big${i + 1}`, 'red', cv(s), 1, [i ? 1400 : -1400, 1500], { hdg: 40, speed: 10, order: { do: 'attack', target: 'pilot' } })), team('dd', 'red', cv('kagero-1942'), 12, [0, 0], { hdg: 40, speed: 10, order: { do: 'attack', target: 'pilot' } }), team('cap', 'red', FOE, 48, [0, 3000], { hdg: 180, alt: 1000, speed: 150, order: { do: 'attack', target: 'pilot' } })],
  rampage: {
    scale: [{ group: 'cap', batch: 12, liveMax: 23, nextAt: 20, gapSec: 1, from: [[9000, 7000, 230], [-9000, 7000, 130], [0, 9000, 180], [9000, -7000, 310]].map(([x, z, hdg]) => ({ at: [x, z], hdg, alt: 1200 })) }, { group: 'dd', batch: 5, liveMax: 10, nextAt: 8, gapSec: 1, from: ring(5, 5000).map((at) => ({ at, hdg: 40 })) }],
    byArms: { historic: { playerBoost: { damage: 5, blast: 3, shellSpeed: 2, reload: 3, salvo: 4, aimAssist: 2 } } },
  },
});
const units = (/** @type {string} */ pilot) => ({ units: { pilot } });
export const campaign = () => ({
  id: CAMPAIGN, schema: 1, version: '0.1.0', tier: 'preview', status: {}, date: '1942-06-04', allowSwap: false, fictional: false, text: 'stress', substitutes: [], choices: [], variants: [], challenges: [], transits: [], badges: [], defaults: { chain: 'fleet', role: 'pilot', arms: 'breakthrough', rampage: 0 },
  sides: [{ id: 'blue', playable: true }, { id: 'red', playable: false }], relations: [['blue', 'red', 'enemy']], friendlyFire: 'warn', intel: { friendlyId: 'always' }, rules: [],
  arms: { historic: { ...units(OLD), loadouts: { pilot: ['default'] } }, breakthrough: units(JET) }, rampage: { ammo: 'infinite', failAfterSec: 1750 },
  chains: SCENES.map((s) => ({ id: s.id, scene: s.id, arms: [s.arms], rampageArms: s.rampage ? [s.arms] : [], steps: [{ seg: s.id, roles: ['pilot'] }] })), segments: [FLEET, LANDING, HARBOR, horde('horde-old'), horde('horde-new')],
});

/** 假武器：射速、數量往多的方向填；重量寫很輕，掛滿八十枚也飛得動 */
const ARMS = {
  cannon: { class: 'gun', speed: 850, rpm: 1200, calMm: 20, chargeKg: 0.01, massKg: 0.1, maxM: 2500, spread: 0.006, damage: { kind: 'pierce', power: 12 } },
  egg: { class: 'bomb', reloadSec: 0.6, chargeKg: 120, massKg: 5, damage: { kind: 'underwater', power: 0, holeM2: 12 } },
  dart: { class: 'missile', speed: 420, reloadSec: 0.25, chargeKg: 220, massKg: 5, maxM: 24000, damage: { kind: 'underwater', power: 0, holeM2: 26 } },
  flak: { class: 'flak', speed: 800, rpm: 240, calMm: 25, chargeKg: 0.1, massKg: 0.3, maxM: 5000, spread: 0.03, damage: { kind: 'pierce', power: 1 } },
};
const MOVE = /** @type {Record<string, any>} */ ({ fixed: { kind: 'static', params: {} }, vehicle: { kind: 'tracked', params: { maxSpeed: 4, accel: 1, turnRate: 30 } }, squad: { kind: 'walk', params: { speed: 1.5 } } });
const weapon = (/** @type {string} */ id) => `${PACK}.${id}`;
/** @param {Record<string, any>} files 路徑 → 內容，`FILES` 讀好的 @returns {(path: string) => any} */
export function reader(files) {
  const jet = files[FILES[0]], move = (/** @type {number} */ massKg) => [{ ...jet.move[0], params: { ...jet.move[0].params, massKg, cruise: 170 } }], more = { sources: [], assumed: ['move', 'mounts'] };
  const load = (/** @type {string} */ store) => ({ default: { stores: [{ station: 'bomb0', store: weapon(store), count: 40 }, { station: 'bomb1', store: weapon(store), count: 40 }], recommended: true } });
  const gun = (/** @type {string} */ crew, /** @type {string} */ zone, /** @type {string} */ id) => ({ weapon: weapon(id), zone, crew, rounds: 900 });
  const ship = (/** @type {string} */ s, /** @type {readonly number[]} */ [draft, tons]) => ({ id: cv(s), schema: 1, class: 'ship', kind: tons > 20000 ? 'battleship' : 'destroyer', move: [{ kind: 'surface', params: { maxSpeed: 14, accel: 0.1, turnRate: 1.1 } }], engines: [{ id: 'e1', power: 1, zone: 'engine-1' }], draft, tons, sensors: [{ kind: 'eye', rangeM: 20000 }], mounts: [], weapons: [{ weapon: weapon('flak'), range: 5000 }], loadouts: {}, seats: [], model: s, ...more });
  const block = (/** @type {string} */ id) => { const b = BLOCKS[id], [w, h, l] = b.size; return { id: weapon(id), schema: 1, class: b.cls, kind: b.cls, move: [MOVE[b.cls]], hp: 60, size: { lo: [-w / 2, 0, -l / 2], hi: [w / 2, h, l / 2] }, sensors: [{ kind: 'eye', rangeM: 6000 }], mounts: [], weapons: [{ weapon: weapon('flak'), range: b.cls === 'squad' ? 400 : 3000 }], loadouts: {}, seats: [], model: id, ...more }; };
  const all = /** @type {Record<string, any>} */ ({
    ...files, [`packs/${PACK}/campaigns/field.json`]: campaign(), [FILES[0]]: { ...jet, loadouts: load('dart'), mounts: [gun('player', 'nosebay', 'cannon')] },
    [`${P}/a6m2/unit.json`]: { ...jet, id: OLD, kind: 'fighter', move: move(9000), loadouts: load('egg'), mounts: [gun('player', 'wingL', 'cannon')], model: 'a6m2', ...more }, [`${P}/a6m5/unit.json`]: { ...jet, id: FOE, kind: 'fighter', move: move(9000), mounts: [gun('ai', 'wingL', 'cannon')], loadouts: {}, seats: [], model: 'a6m5', ...more },
    ...Object.fromEntries(TERRAIN.flatMap((t) => ABOUT.map((f) => [`packs/${PACK}/terrain/${t}/${f}`, files[`${LAND}/${t}/${f}`]]))), // 場景代號不寫包名，先在自己的包找
    ...Object.fromEntries(Object.entries(SHIPS).map(([s, x]) => [`${P}/${s}/unit.json`, ship(s, x)])), ...Object.fromEntries(Object.keys(BLOCKS).map((id) => [`packs/${PACK}/units/${id}/unit.json`, block(id)])),
    ...Object.fromEntries(Object.entries(ARMS).map(([id, w]) => [`packs/${PACK}/units/${id}/weapon.json`, { id: weapon(id), schema: 1, sources: [], assumed: [], ...w }])),
  });
  return (p) => (Object.hasOwn(all, p) ? all[p] : undefined);
}
/** 兵器代號 → 產物的名字 */
export const MODELS = { [JET]: 'fa18e', [OLD]: 'a6m2', [FOE]: 'a6m5', ...Object.fromEntries(Object.keys(SHIPS).map((s) => [cv(s), s])) };
/** 這一頁要的字：外殼要的先抄試玩頁的，再加這一頁自己的 */
export const WORDS = { ...SHELL_WORDS, 'stress.title': '壓力測試', 'unit.fixed': '火點', 'unit.vehicle': '車', 'unit.squad': '隊伍', 'stress.brief': '名額擺滿，自動飛。', 'stress.goal': '不用操作' };
