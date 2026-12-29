// 爆炸與特效的聲音：全部是「配方」，由底座的合成器當場算出波形，沒有任何音檔，也就沒有授權問題。
// 效果檔的 sound 寫的是哪一種聲音；同一種再照大小挑一份。
/** @typedef {import('../../base/sound/synth.js').Recipe} Recipe */
/** @type {Readonly<Record<string, Recipe>>} */
export const RECIPES = {
  'fx-blast-s': { kind: 'blast', size: 0.12, sec: 0.7, gain: 0.7, near: 60 }, 'fx-blast-m': { kind: 'blast', size: 0.4, sec: 2, gain: 0.9, near: 150 }, 'fx-blast-l': { kind: 'blast', size: 0.75, sec: 3.2, gain: 1, near: 350 }, 'fx-blast-xl': { kind: 'blast', size: 1, sec: 5.5, gain: 1, near: 1200 },
  'fx-flak': { kind: 'blast', size: 0.3, sec: 1.1, gain: 0.8, near: 110 }, 'fx-thud': { kind: 'blast', size: 1, sec: 2.6, gain: 0.95, near: 260 }, 'fx-pop': { kind: 'blast', size: 0, sec: 0.35, gain: 0.6, near: 40 },
  'fx-gun-s': { kind: 'gun', size: 0.08, gain: 0.5, near: 40 }, 'fx-gun-m': { kind: 'gun', size: 0.4, gain: 0.8, near: 100 }, 'fx-gun-l': { kind: 'gun', size: 0.7, gain: 0.95, near: 220 }, 'fx-gun-xl': { kind: 'blast', size: 0.9, sec: 3.4, gain: 1, near: 700 },
  'fx-splash-s': { kind: 'splash', size: 0.05, sec: 0.4, gain: 0.45, near: 25 }, 'fx-splash-m': { kind: 'splash', size: 0.6, gain: 0.7, near: 70 }, 'fx-splash-l': { kind: 'splash', size: 1, sec: 5, gain: 0.9, near: 220 }, 'fx-boil': { kind: 'splash', size: 1, sec: 6, gain: 0.6, near: 120 },
  'fx-metal': { kind: 'hit', sec: 0.3, gain: 0.7, near: 40 }, 'fx-clang': { kind: 'hit', sec: 1.1, gain: 0.95, near: 120 }, 'fx-ricochet': { kind: 'beep', hz: [2100, 2500, 3000], on: 0.045, off: 0.004, gain: 0.35, near: 60 },
  'fx-wood': { kind: 'gun', size: 0.02, sec: 0.12, gain: 0.5, near: 30 }, 'fx-dirt': { kind: 'gun', size: 0.6, sec: 0.16, gain: 0.45, near: 30 }, 'fx-crackle': { kind: 'gun', size: 0, sec: 0.5, gain: 0.55, near: 60 },
  'fx-fire': { kind: 'jet', size: 0, whine: 0, gain: 0.45, near: 45 }, 'fx-steam': { kind: 'jet', size: 1, whine: 0.05, hz: 3200, gain: 0.4, near: 40 }, 'fx-hiss': { kind: 'jet', size: 0.8, whine: 0.35, hz: 1500, gain: 0.6, near: 70 }, 'fx-wind': { kind: 'jet', size: 0.2, whine: 0, gain: 0.35, near: 60 },
  'fx-whoosh': { kind: 'whoosh', gain: 0.8, near: 60 }, 'fx-creak': { kind: 'rumble', sec: 4, gain: 0.9, near: 350 }, 'fx-collapse': { kind: 'blast', size: 0.9, sec: 5, gain: 0.8, near: 200 }, 'fx-rumble': { kind: 'rumble', sec: 5, gain: 0.7, near: 3000 }, 'fx-flap': { kind: 'splash', size: 0.2, sec: 0.7, gain: 0.5, near: 40 },
};
/** 照大小分的：S 到多少用哪一份 @type {Readonly<Record<string, readonly (readonly [number, string])[]>>} */
const BY = { blast: [[1, 'fx-blast-s'], [3.4, 'fx-blast-m'], [11, 'fx-blast-l'], [Infinity, 'fx-blast-xl']], gun: [[0.6, 'fx-gun-s'], [1.3, 'fx-gun-m'], [2.6, 'fx-gun-l'], [Infinity, 'fx-gun-xl']], splash: [[0.5, 'fx-splash-s'], [2.2, 'fx-splash-m'], [Infinity, 'fx-splash-l']] };
/** 效果檔可以寫哪幾種聲音 */
export const SOUNDS = [...Object.keys(BY), ...Object.keys(RECIPES).map(k => k.slice(3)).filter(k => !/-(s|m|l|xl)$/.test(k))];
/** @param {string} name @param {number} S @returns {string} 配方的代號；不認得回空字串 */
export const recipeOf = (name, S) => BY[name]?.find(([to]) => S <= to)?.[1] ?? (Object.hasOwn(RECIPES, `fx-${name}`) ? `fx-${name}` : '');
/** 一直響的 @param {string} id */
export const loops = id => RECIPES[id]?.kind === 'jet';
/** 有衝擊波的：要晚到、飛機會一震 @param {string} id */
export const heavy = id => RECIPES[id]?.kind === 'blast';
