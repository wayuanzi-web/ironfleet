// 煙、塵、水的顏色（場景線性的反照率）。煙的顏色告訴玩家什麼在燒，所以全遊戲只有這一份。
/** @typedef {readonly [number, number, number]} RGB */
/** @type {Readonly<Record<string, RGB>>} */
export const SMOKE = {
  oil: [0.018, 0.017, 0.016], he: [0.075, 0.072, 0.07], grey: [0.2, 0.2, 0.2], flak: [0.022, 0.021, 0.021], powder: [0.36, 0.32, 0.26], yellow: [0.3, 0.23, 0.12],
  steam: [0.85, 0.87, 0.9], screen: [0.8, 0.82, 0.84], coolant: [0.7, 0.75, 0.82], water: [0.86, 0.9, 0.93], mud: [0.34, 0.31, 0.25], cloud: [0.6, 0.55, 0.56],
};
/** 打到什麼，揚起什麼顏色 @type {Readonly<Record<string, RGB>>} */
export const DUST = {
  soil: [0.165, 0.115, 0.075], sand: [0.45, 0.35, 0.22], coral: [0.62, 0.57, 0.47], mud: [0.14, 0.1, 0.06], concrete: [0.5, 0.49, 0.47], rock: [0.38, 0.36, 0.33], grass: [0.15, 0.12, 0.075],
  wood: [0.33, 0.23, 0.13], steel: [0.09, 0.09, 0.09], water: SMOKE.water, fuel: SMOKE.oil, none: [0.165, 0.115, 0.075],
};
/** 碎片：硬的那一種 @type {Readonly<Record<string, RGB>>} */
export const CHIP = { plate: [0.06, 0.06, 0.065], wood: [0.3, 0.2, 0.11], stone: [0.36, 0.34, 0.31], clod: [0.13, 0.085, 0.045], cloth: [0.55, 0.56, 0.55], foil: [0.95, 0.97, 1], crate: [0.42, 0.33, 0.2] };
/** 光：火、砲口、火箭、照明彈、探照燈 @type {Readonly<Record<string, RGB>>} */
export const LIGHT = { fire: [1, 0.48, 0.16], flash: [1, 0.86, 0.62], white: [1, 0.97, 0.9], cold: [0.85, 0.93, 1], tracer: [1, 0.42, 0.14] };
/** @param {string | undefined} name @param {string | undefined} mat @returns {RGB} */
export const smoke = (name, mat) => name === 'mat' || !name ? DUST[mat ?? 'soil'] ?? DUST.soil : SMOKE[name] ?? DUST[name] ?? SMOKE.grey;
