// 聽到與感到：每一聲、每一次震動先排隊，照音速走到鏡頭那裡才出來；名額、遠的合併、一直響的、命中提示音、手機震動都在這裡。
import { shakeOf } from '../director/size.js';
import { MARKS, layersOf, secOf } from './layers.js';
import { RECIPES } from './recipes.js';
/** @typedef {import('./layers.js').Noise} Noise */
/** @typedef {import('../director/types.js').Hear} Hear */
/** 還在路上的一個 @typedef {{ t: number, at: readonly number[], own: boolean, hand: boolean, prio: number, gain: number, pitch: number, noise: Noise | null, ballM: number }} Wave */
/** 一直響的一個；`voice` 由這裡管 @typedef {{ id: string, d: number, at?: readonly number[], unit?: number, gain: number, pitch: number, holder: { voice: any } }} Hum */
/** 幾秒追不上就算了（和底座一樣）；一直響的最多幾個、多遠以內；替玩家留幾個名額；遠的佔到幾個名額以後就合併；合併的多久出一聲；提示音最密多久一次；剛才的巨響蓋住後來的，多久退掉 */
const LOST = 30, LOOPS = 6, HUM_M = 1500, KEEP = 4, FAR_MOST = 6, FAR_SEC = 1.2, MARK_SEC = 0.06, MASK_SEC = 0.4;
const far3 = (/** @type {readonly number[]} */ a, /** @type {readonly number[]} */ b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * @param {{ sound?: any, shake?: (size: number, inSec: number, sec: number) => void, buzz?: (ms: number) => void, scale: import('../director/types.js').Scale, voices: number, buzzOn: () => boolean, marks: () => boolean }} o
 * `voices`＝爆炸聲源的名額；`buzzOn`＝設定裡手機震動開著嗎；`marks`＝這一場要不要命中提示音
 */
export function makeEars({ sound, shake, buzz, scale, voices, buzzOn, marks }) {
  const k = scale.hear, keep = Math.min(KEEP, voices / 2);
  /** @type {Wave[]} */ let waves = [];
  /** 正在響的爆炸聲：到第幾秒（真實時間） @type {{ till: number, far: boolean }[]} */ let busy = [];
  /** @type {{ t: number, at: readonly number[], id: string }[]} */ let tails = [];
  /** @type {{ t: number, at: readonly number[], name: string }[]} */ let heard = [];
  let real = 0, buzzAt = -Infinity, markAt = -Infinity, farAt = -Infinity, merged = 0, load = 0; const bin = { power: 0, at: [0, 0, 0] };

  /** 放一層 @param {import('./layers.js').Layer} l @param {Wave} w @param {number} d */
  const play = (l, w, d, ease = 1) => {
    sound.play(l.id, { at: w.at, gain: l.gain * w.gain * ease, pitch: l.pitch * w.pitch, priority: w.hand ? 3 : w.prio }, { t: w.t + l.late, blast: l.part !== 'one', cut: l.cut });
    if (l.part !== 'one') busy.push({ till: real + secOf(l), far: d > k.zoneM[1] });
  };
  /** 傳到耳朵有多大聲 @param {Wave} w @param {import('./layers.js').Layer} l @param {number} d */
  const loudAt = (w, l, d) => { const r = RECIPES[l.id], near = r.near ?? 50; return l.gain * w.gain * (r.gain ?? 1) * near / (near + d); };
  /** 太遠或沒有名額的：能量加起來，之後一起出一聲 @param {Wave} w @param {import('./layers.js').Layer} l @param {number} d */
  const pour = (w, l, d) => { const p = loudAt(w, l, d) ** 2, all = bin.power + p; for (let i = 0; i < 3; i++) bin.at[i] += (w.at[i] - bin.at[i]) * (all ? p / all : 1); bin.power = all; merged++; };

  return {
    /** 發生了一聲。同一處同一瞬間的只出兩聲 @param {Wave} w */
    add(w) {
      const n = w.noise;
      if (n && sound) { heard = heard.filter(h => h.t > w.t - 1); if (heard.filter(h => h.name === n.name && Math.abs(h.t - w.t) < 0.1 && far3(h.at, w.at) < 250).length >= 2) w.noise = null; else heard.push({ t: w.t, at: w.at, name: n.name }); }
      if (w.noise || w.ballM > 0) waves.push(w);
    },
    /** 玩家打中了：這一刻就響，不等爆炸聲走過來。同時好幾種只響最要緊的 @param {readonly string[]} results */
    mark(results) {
      if (!sound || !marks()) return; const kinds = results.map(r => MARKS[r]).filter(Boolean), id = ['pen', 'hit', 'dud', 'no-pen'].find(x => kinds.includes(x)); if (!id || real - markAt < MARK_SEC) return;
      markAt = real; sound.play(`fx-mark-${id}`, {}, {});
    },
    /** @param {Hum[]} list 現在一直在響的 @param {readonly { voice: any }[]} all 全部有機會響的 */
    hum(list, all) {
      if (!sound) return; const want = list.filter(x => x.d < HUM_M).sort((a, b) => a.d - b.d).slice(0, LOOPS), on = new Set(want.map(x => x.holder));
      for (const h of all) if (h.voice && !on.has(h)) { h.voice.stop(0.4); h.voice = null; }
      for (const { id, at, unit, gain, pitch, holder } of want) if (!holder.voice) holder.voice = sound.play(id, { at: unit === undefined ? at : undefined, follow: unit, loop: true, priority: 1, gain, pitch }, {}); else holder.voice.set?.({ gain, pitch });
    },
    /** 每一格一次，效果都開演以後叫 @param {{ now: number, dt: number, ear: readonly number[], water: boolean, rate: number }} f `now`＝模擬時間 */
    frame({ now, dt, ear, water, rate }) {
      real += dt; load *= Math.exp(-dt / MASK_SEC); busy = busy.filter(b => b.till > real); const speed = water ? k.waterMps : scale.soundMps, here = /** @type {{ w: Wave, d: number }[]} */ ([]);
      waves = waves.filter(w => { const gone = now - w.t; if (gone < 0) return true; const d = w.own ? 0 : far3(w.at, ear); if (gone * speed >= d) { here.push({ w, d }); return false; } return gone < LOST; });
      here.sort((a, b) => +b.w.hand - +a.w.hand || b.w.prio - a.w.prio || a.d - b.d); let felt = 0;
      for (const { w, d } of here) {
        const size = w.ballM > 0 ? shakeOf(d, w.ballM, scale) * (w.own ? Math.min(1, w.ballM / k.ownBallM) : 1) : 0; if (size >= 0.03) { shake?.(size, 0, 0.5); felt = Math.max(felt, size); }
        if (!w.noise || !sound) continue; let list = layersOf(w.noise, d, water, k); if (!list.length) continue;
        if (list[0].part === 'one') { play(list[0], w, d); continue; }
        // 快轉時底座自己會併，只交體
        if (rate >= 2) list = list.slice(0, 1);
        const away = d > k.zoneM[1], room = Math.floor(voices - busy.length - (w.hand ? 0 : keep));
        if (!w.hand && away && busy.filter(b => b.far).length >= FAR_MOST || room < 1) { pour(w, list[0], d); continue; }
        // 一整串：每一顆都有體，尾只留一條，聽起來是滾過去的
        tails = tails.filter(x => real - x.t < 1.2); const tail = list.find(l => l.part === 'tail'); if (tail) { if (tails.some(x => x.id === tail.id && far3(x.at, w.at) < 600)) list = list.filter(l => l !== tail); else tails.push({ t: real, at: w.at, id: tail.id }); }
        // 一連串巨響疊起來會破音：後來的照剛才有多吵壓下去
        const ease = 1 / (1 + 1.2 * load); for (const l of list.slice(0, room)) { load += loudAt(w, l, d) ** 2; play(l, w, d, ease); }
      }
      if (bin.power > 0 && real - farAt >= FAR_SEC && busy.length < voices) {
        const r = RECIPES['fx-far'], near = r.near ?? 1, d = far3(bin.at, ear); farAt = real; busy.push({ till: real + (r.sec ?? 4), far: false });
        sound.play('fx-far', { at: [...bin.at], gain: Math.min(1.2, Math.sqrt(bin.power) * (near + d) / near), priority: 2 }, { t: now - d / speed, blast: true, cut: Math.min(k.tailHz, k.cutHz[0] + k.cutHz[1] * Math.exp(-d / k.cutM)) }); bin.power = 0; bin.at = [0, 0, 0];
      }
      // 手機震動：三種長短，太密的不震；關掉就完全不震
      const ms = felt >= 0.85 ? k.buzzMs[2] : felt >= 0.6 ? k.buzzMs[1] : felt >= 0.35 ? k.buzzMs[0] : 0; if (ms && buzz && buzzOn() && real - buzzAt >= k.buzzGapSec) { buzzAt = real; buzz(ms); }
    },
    /** 還沒到的不要了 */
    clear() { waves = []; heard = []; tails = []; bin.power = 0; bin.at = [0, 0, 0]; load = 0; },
    get stat() { return { waiting: waves.length, voices: busy.length, merged }; },
  };
}
/** 先把配方算成波形，免得第一次爆炸時卡一下。一次算一份，回傳還剩幾份 @param {any} sound */
export function makeWarm(sound) { const left = Object.keys(RECIPES); return () => { const id = left.shift(); if (id && sound?.open) Promise.resolve(sound.open(id, new AbortController().signal)?.value).catch(() => {}); return left.length; }; }
