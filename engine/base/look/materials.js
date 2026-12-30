// 材質表：看材質叫什麼名字，決定它是什麼質感。模型檔只寫名字，不寫質感；要換全場的漆面，改這裡一格就好。
// 數字搬自經典版。沒寫的那一格就用模型檔自己的。`metal` 金屬度、`rough` 粗糙度、`env` 映出天光的強度、`coat` [清漆幾成, 清漆多霧]
// `skin`＝用哪一套表面細節（`glsl.js`）：hull 船殼、deck 甲板、top 上層結構、all 一片到底的小船、plane 機身的蒙皮接縫；空的就沒有

/** @typedef {{ metal?: number, rough?: number, env?: number, coat?: [number, number], color?: [number, number, number], opacity?: number, glow?: [number, number, number], glowNight?: number, clear?: boolean, skin?: string, cloth?: boolean, bounce?: boolean, relief?: number }} Finish */
/** 模型檔固定的八種名字。單位有甲板資料的（船）走 `ship`，其他走 `other`
 * @type {Record<string, { ship: Finish, other: Finish }>} */
export const TYPES = {
  hull: { ship: { metal: 0, rough: .63, env: .4, skin: 'hull', relief: 1.1 }, other: { metal: 0, rough: .6, env: .5 } },
  deck: { ship: { metal: 0, rough: .87, env: .4, skin: 'deck', relief: .7 }, other: { metal: 0, rough: .87, env: .4 } },
  paint: { ship: { metal: 0, rough: .63, env: .4, skin: 'top', bounce: true }, other: { metal: .08, rough: .5, env: .55, coat: [.25, .4] } },
  metal: { ship: { env: .7 }, other: { env: 1 } },
  glass: { ship: { metal: 0, rough: .07, env: 1.3, color: [.012, .016, .021] }, other: { metal: .1, rough: .03, env: 2.2, coat: [1, .02], color: [.17, .19, .17], opacity: .38 } },
  rubber: { ship: { metal: 0, rough: .9, env: .2 }, other: { metal: 0, rough: .9, env: .2 } },
  canvas: { ship: { metal: 0, rough: .9, env: .32 }, other: { metal: 0, rough: .9, env: .32 } },
  emissive: { ship: { metal: 0, rough: .4, env: .3 }, other: { metal: 0, rough: .4, env: .3 } },
};
/** 模型檔另外記著原本叫什麼（附加資料 `from`，合併過的用 + 連起來，看第一個認得的）。這裡寫的蓋過上面那一格
 * @type {Record<string, Finish>} */
export const FROM = {
  dd: { skin: 'all' },
  skin: { metal: .12, rough: .52, env: .55, coat: [.35, .38], skin: 'plane' },
  nozzle: { metal: .92, rough: .34, env: 1.3, color: [.42, .39, .35] },
  strut: { metal: .85, rough: .3, env: 1 },
  duct: { metal: .05, rough: .6, env: .5 },
  gold: { metal: 1, rough: .38, env: .7 },
  flag: { metal: 0, rough: .92, env: .6, cloth: true },
  visor: { metal: .6, rough: .08, env: 1, coat: [1, 0], color: [.05, .05, .06], opacity: 1 },
  glassW: { metal: 0, rough: .05, env: 1.5, color: [.03, .038, .043], opacity: .3, clear: true },
  glassLamp: { glow: [1, .86, .62], glowNight: 1.9 },
  propDisc: { metal: 0, rough: .8, env: .25 },
  formation: { rough: .4, color: [.55, .8, .5], glow: [.175, .375, .15], glowNight: 2.8 },
  navR: { glow: [1.6, .12, .08], glowNight: 1.6 }, navG: { glow: [.12, 1.4, .35], glowNight: 1.6 }, navW: { glow: [1.4, 1.4, 1.3], glowNight: 1.6 },
  canvasB: { rough: .9, env: .32 },
};
/** 會動的部位裡，砲管比砲塔亮一點 */
export const BARREL = { name: /gun|barrel/i, rough: .45 };

/** 一種材質該有的樣子 @param {string} name 八種之一 @param {string | undefined} from @param {boolean} ship @returns {Finish} */
export function finishOf(name, from, ship) {
  const t = TYPES[name] || TYPES.paint, base = ship ? t.ship : t.other;
  for (const k of (from || '').split('+')) if (Object.hasOwn(FROM, k)) return { ...base, ...FROM[k] };
  return { ...base };
}
