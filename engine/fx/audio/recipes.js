// 爆炸與特效的聲音：全部是「配方」，由底座的合成器當場算出波形，沒有任何音檔，也就沒有授權問題。
// 效果檔的 sound 寫的是哪一種聲音；同一種再照大小挑一份。一個爆炸由哪幾層疊起來寫在 SETS，每一層多大聲由 layers.js 照距離決定。
/** @typedef {import('../../base/sound/synth.js').Recipe} Recipe */
/** 碎片劈啪：很多下高低不一的短音，前面密、後面疏。頻率 0＝那一格不出聲 @param {number} n @param {number} lo @param {number} hi */
const patter = (n, lo, hi) => Array.from({ length: n }, (_, i) => ((i * 0.618034) % 1) > 0.25 + 0.7 * i / n ? Math.round(lo * (hi / lo) ** ((i * 0.754878) % 1)) : 0);
/** @type {Readonly<Record<string, Recipe>>} */
export const RECIPES = {
  // 體：低頻衝擊，0.5–2 秒
  'fx-blast-s': { kind: 'blast', size: 0.12, sec: 0.55, gain: 0.7, near: 60 }, 'fx-blast-m': { kind: 'blast', size: 0.4, sec: 1.1, gain: 0.9, near: 150 }, 'fx-blast-l': { kind: 'blast', size: 0.75, sec: 1.6, gain: 1, near: 350 }, 'fx-blast-xl': { kind: 'blast', size: 1, sec: 2, gain: 1, near: 1200 },
  'fx-flak': { kind: 'blast', size: 0.3, sec: 0.8, gain: 0.8, near: 110 }, 'fx-thud': { kind: 'blast', size: 1, sec: 1.8, gain: 0.95, near: 260 }, 'fx-pop': { kind: 'blast', size: 0, sec: 0.35, gain: 0.6, near: 40 },
  // 裂：尖銳的一聲，0.05–0.15 秒
  'fx-crack-s': { kind: 'gun', size: 0, sec: 0.07, gain: 0.6, near: 60 }, 'fx-crack-m': { kind: 'gun', size: 0.1, sec: 0.1, gain: 0.8, near: 140 }, 'fx-crack-l': { kind: 'gun', size: 0.25, sec: 0.15, gain: 0.9, near: 300 },
  // 屑：鋼片、土塊、落下來的水
  'fx-bits-steel': { kind: 'beep', hz: patter(80, 1400, 6200), on: 0.007, off: 0.009, gain: 0.45, near: 60 }, 'fx-bits-dirt': { kind: 'beep', hz: patter(70, 260, 1300), on: 0.009, off: 0.013, gain: 0.5, near: 60 }, 'fx-bits-water': { kind: 'splash', size: 1, sec: 2.6, gain: 0.6, near: 90 },
  // 尾：滾動的回聲，2–6 秒。波形只有起頭那一下高，所以 gain 要比 1 大，遠處才聽得到
  'fx-tail-s': { kind: 'splash', size: 0.5, sec: 2, gain: 1, near: 120 }, 'fx-tail-m': { kind: 'splash', size: 0.8, sec: 3.2, gain: 1.3, near: 300 }, 'fx-tail-l': { kind: 'splash', size: 1, sec: 4.6, gain: 1.6, near: 700 }, 'fx-tail-xl': { kind: 'splash', size: 1, sec: 6, gain: 1.9, near: 2200 },
  // 遠方很多個併成一片的隆隆聲
  'fx-far': { kind: 'splash', size: 0.9, sec: 4, gain: 1.6, near: 3000 },
  // 水裡：先「喀」、再「咚」；水下聽水面上的只剩悶的一聲
  'fx-click': { kind: 'gun', size: 0, sec: 0.05, gain: 0.7, near: 400 }, 'fx-thump': { kind: 'blast', size: 0.9, sec: 1.1, gain: 1, near: 500 },
  // 命中提示音：介面的聲音，不是爆炸聲。打中、打穿、打不穿、沒爆各一種
  'fx-mark-hit': { kind: 'beep', hz: [1320], on: 0.05, off: 0.01, gain: 0.4 }, 'fx-mark-pen': { kind: 'beep', hz: [1180, 1770], on: 0.035, off: 0.008, gain: 0.45 }, 'fx-mark-no-pen': { kind: 'hit', sec: 0.12, gain: 0.45 }, 'fx-mark-dud': { kind: 'beep', hz: [520, 330], on: 0.05, off: 0.012, gain: 0.45 },
  'fx-gun-s': { kind: 'gun', size: 0.08, gain: 0.5, near: 40 }, 'fx-gun-m': { kind: 'gun', size: 0.4, gain: 0.8, near: 100 }, 'fx-gun-l': { kind: 'gun', size: 0.7, gain: 0.95, near: 220 }, 'fx-gun-xl': { kind: 'blast', size: 0.9, sec: 1.8, gain: 1, near: 700 },
  'fx-splash-s': { kind: 'splash', size: 0.05, sec: 0.4, gain: 0.45, near: 25 }, 'fx-splash-m': { kind: 'splash', size: 0.6, gain: 0.7, near: 70 }, 'fx-splash-l': { kind: 'splash', size: 1, sec: 5, gain: 0.9, near: 220 }, 'fx-boil': { kind: 'splash', size: 1, sec: 6, gain: 0.6, near: 120 },
  'fx-metal': { kind: 'hit', sec: 0.3, gain: 0.7, near: 40 }, 'fx-clang': { kind: 'hit', sec: 1.1, gain: 0.95, near: 120 }, 'fx-ricochet': { kind: 'beep', hz: [2100, 2500, 3000], on: 0.045, off: 0.004, gain: 0.35, near: 60 },
  'fx-wood': { kind: 'gun', size: 0.02, sec: 0.12, gain: 0.5, near: 30 }, 'fx-dirt': { kind: 'gun', size: 0.6, sec: 0.16, gain: 0.45, near: 30 }, 'fx-crackle': { kind: 'gun', size: 0, sec: 0.5, gain: 0.55, near: 60 },
  'fx-fire': { kind: 'jet', size: 0, whine: 0, gain: 0.45, near: 45 }, 'fx-steam': { kind: 'jet', size: 1, whine: 0.05, hz: 3200, gain: 0.4, near: 40 }, 'fx-hiss': { kind: 'jet', size: 0.8, whine: 0.35, hz: 1500, gain: 0.6, near: 70 }, 'fx-wind': { kind: 'jet', size: 0.2, whine: 0, gain: 0.35, near: 60 },
  'fx-whoosh': { kind: 'whoosh', gain: 0.8, near: 60 }, 'fx-creak': { kind: 'rumble', sec: 4, gain: 0.9, near: 350 }, 'fx-collapse': { kind: 'blast', size: 0.9, sec: 2, gain: 0.8, near: 200 }, 'fx-rumble': { kind: 'rumble', sec: 5, gain: 0.7, near: 3000 }, 'fx-flap': { kind: 'splash', size: 0.2, sec: 0.7, gain: 0.5, near: 40 },
};
/**
 * 疊好幾層的：體是它自己，另外加哪一種裂、哪一種尾，有沒有屑。不在這張表的只有一聲
 * @type {Readonly<Record<string, { crack?: string, bits?: boolean, tail: string }>>}
 */
export const SETS = {
  'fx-blast-s': { crack: 'fx-crack-s', bits: true, tail: 'fx-tail-s' }, 'fx-blast-m': { crack: 'fx-crack-m', bits: true, tail: 'fx-tail-m' }, 'fx-blast-l': { crack: 'fx-crack-l', bits: true, tail: 'fx-tail-l' }, 'fx-blast-xl': { crack: 'fx-crack-l', bits: true, tail: 'fx-tail-xl' },
  'fx-flak': { crack: 'fx-crack-s', tail: 'fx-tail-s' }, 'fx-thud': { bits: true, tail: 'fx-tail-m' }, 'fx-collapse': { bits: true, tail: 'fx-tail-m' },
  'fx-gun-m': { tail: 'fx-tail-s' }, 'fx-gun-l': { crack: 'fx-crack-m', tail: 'fx-tail-m' }, 'fx-gun-xl': { crack: 'fx-crack-l', tail: 'fx-tail-l' },
};
/** 照大小分的：S 到多少用哪一份；第三格是那一份的標準大小，比它大的低一點、大聲一點 @type {Readonly<Record<string, readonly (readonly [number, string, number])[]>>} */
const BY = { blast: [[1, 'fx-blast-s', 0.6], [3.4, 'fx-blast-m', 2], [11, 'fx-blast-l', 6], [Infinity, 'fx-blast-xl', 20]], gun: [[0.6, 'fx-gun-s', 0.3], [1.3, 'fx-gun-m', 1], [2.6, 'fx-gun-l', 1.8], [Infinity, 'fx-gun-xl', 4.5]], splash: [[0.5, 'fx-splash-s', 0.2], [2.2, 'fx-splash-m', 1.2], [Infinity, 'fx-splash-l', 5]] };
/** 效果檔可以寫哪幾種聲音 */
export const SOUNDS = [...Object.keys(BY), 'flak', 'thud', 'pop', 'boil', 'metal', 'clang', 'ricochet', 'wood', 'dirt', 'crackle', 'fire', 'steam', 'hiss', 'wind', 'whoosh', 'creak', 'collapse', 'rumble', 'flap'];
/** @param {string} name @param {number} S @returns {string} 配方的代號；不認得回空字串 */
export const recipeOf = (name, S) => BY[name]?.find(([to]) => S <= to)?.[1] ?? (SOUNDS.includes(name) ? `fx-${name}` : '');
/** 比那一份的標準大小大幾倍；不分大小的是 1 @param {string} name @param {number} S */
export const bigger = (name, S) => { const row = BY[name]?.find(([to]) => S <= to); return row ? Math.max(S, 0.05) / row[2] : 1; };
/** 一直響的 @param {string} id */
export const loops = id => RECIPES[id]?.kind === 'jet';
