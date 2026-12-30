// 只有型別，沒有程式：特效線裡面互相交的資料長什麼樣。
/** @typedef {readonly [number, number, number]} V3 */
/** @typedef {{ to: number, name: string, h: number, w: number, wait?: number }} Band */
/** packs/common/fx/scale.json
 * @typedef {{ all: number, ball: { radiusS: number, sec: number, secPerS: number, maxSec: number }, powder: { radiusS: number, sec: number, columnR: number, columnMaxM: number },
 *   fuel: { diameter: number, sec: number, burn: Readonly<Record<string, number>> }, wave: { radiusS: number, sec: readonly number[], seaS: number }, crater: { widthS: number, buried: number, buriedM: number },
 *   smokeTopS: number, chips: { rangeS: number, maxM: number }, medium: { surface: number, concrete: number },
 *   water: { heightM: number, rootM: number, refKg: number, heightPow: number, bubbleR: number, bubbleT: number, airM: number, bands: readonly Band[] },
 *   falling: { h: number, w: number, mjPerKg: number, share: number }, sea: import('../sea/steps.js').SeaK, own: number, calMmPerS: number, shakeR: number, soundMps: number, hear: Hear,
 *   rings: { m: readonly number[], refM: number }, flash: { perSec: number, screen: number, calm: number } }} Scale */
/** 聽起來怎樣：`waterMps` 水裡的音速、`cutHz`＋`cutM` 越遠越悶（門檻＝第一個＋第二個 × e 的 −距離／cutM 次方）、`dullHz` 水下聽水面上的、`tailHz` 尾音最亮到哪、`zoneM` 近與中的分界、`ownBallM` 火球多大以上打在自己身上才算滿震、`buzzMs` 手機震動三種長短、`buzzGapSec` 最密多久一次
 * @typedef {{ waterMps: number, cutHz: readonly number[], cutM: number, dullHz: number, tailHz: number, zoneM: readonly number[], ownBallM: number, buzzMs: readonly number[], buzzGapSec: number }} Hear */
/** 一個零件。`p` 哪一種、`t` 第幾秒開始、`dur` 幾秒、`size` 照算式大小的幾倍、`n` 幾片（完整版）、`rate` 每秒幾片
 * @typedef {{ p: string, t?: number, dur?: number, size?: number, n?: number, rate?: number, color?: string, up?: number, speed?: number, life?: number, power?: number, wide?: number, fuel?: number, along?: string, kind?: string, wait?: string, every?: number, times?: number }} Part */
/** @typedef {{ medium?: readonly string[], mat?: readonly string[], result?: readonly string[], weapon?: readonly string[], how?: readonly string[] }} When */
/** @typedef {{ when?: When, then?: readonly string[], lightSec?: number, parts: 'default' | readonly Part[] }} Look */
/** 效果檔 fx.json
 * @typedef {{ id: string, family: string, level: number, targetLevel: number, flags?: Readonly<Record<string, boolean>>, reads: readonly string[], priority: 1 | 2 | 3, then?: readonly string[],
 *   cost: Readonly<Record<string, { particles: number, draws: number, tris: number }>>, lightSec?: number, sound?: string, shake?: boolean, moved?: Readonly<Record<string, string>>, lenS?: number, lenM?: number,
 *   drive?: { by: string, def: number, min?: number, max?: number, burn?: string, speed?: number, hold?: number | null }, looks?: Readonly<Record<string, Look>>, parts?: readonly Part[], note?: string }} Spec */
/** 演一次要的物理量：和模擬交來的 impact 同名，多出來的是導演自己查的。`hurt` 傷得多重 0–1、`who` 哪一架、`spanM` 翼展、`pieces` 散成 5 或 7 塊、`jet` 噴射機；`vents` 打中的那艘附近張開的口、`hull` 打中的那一段船身（半寬、甲板高、打在哪），都是船自己的座標
 * @typedef {{ chargeKg?: number, ownKg?: number, fuelKg?: number, massKg?: number, calMm?: number, sizeM?: number, depthM?: number, radiusM?: number, vel?: readonly number[], normal?: readonly number[],
 *   medium?: string, mat?: string, result?: string, weapon?: string, fire?: number, how?: string,
 *   hurt?: number, who?: number, spanM?: number, pieces?: number, jet?: boolean,
 *   vents?: readonly { at: readonly number[], dir: readonly number[], sizeM: number }[], hull?: { half: number, y: number, x: number, z: number } }} Dose */
/** 打在船上時的兩舷：`p` 另一邊同樣高的那一點、`half` 船身半寬、`f` 往船尾、`sides` 兩舷舷窗那一排的中間與往外的方向 @typedef {{ p: number[], half: number, f: number[], sides: { p: number[], d: number[] }[] }} Across */
/** @typedef {{ S: number, kg: number, L: number, ballM: number, ballSec: number, fuel: number, waveM: number, waveSec: number, seaM: number, craterM: number, topM: number, chipM: number, columnM: number, plumeM: number, rootM: number, waitSec: number, periodSec: number, band: string, speed: number }} Size */
/** 決定好要演的一個
 * @typedef {{ id: string, at: V3, t: number, seed: number, dose: Dose, unit?: number, local?: readonly number[] | null, zone?: string, hand?: boolean, sec?: number | null, why?: string }} Cue */
export {};
