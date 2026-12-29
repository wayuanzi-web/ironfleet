// 合成：一份「配方」→ 一段波形。引擎只認得配方的種類，不認得它是誰的聲音。同一份配方每次算出來都一樣。
/**
 * `kind` 決定用哪些欄位；`gain` 大小；`near` 幾公尺內是全音量（之後照距離變小）；`loop` 會不會一直響
 * @typedef {{ kind: 'piston' | 'jet' | 'hum' | 'blast' | 'gun' | 'whoosh' | 'splash' | 'hit' | 'rumble' | 'beep' | 'tick', gain?: number, near?: number, loop?: boolean, file?: string,
 *   cyl?: number, rpm?: readonly [number, number], blades?: number, growl?: number, whine?: number, size?: number, hz?: number | readonly number[], on?: number, off?: number, sec?: number }} Recipe
 */
const { sin, exp, PI, min, max, round, tanh } = Math, TAU = 2 * PI;
/** @param {string} s */
function seeded(s) { let a = 2166136261; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; }; }
/** 會一直響的配方有哪幾種 @param {Recipe} r */
export const loops = r => r.loop ?? (r.kind === 'piston' || r.kind === 'jet' || r.kind === 'hum');
/** 引擎類：錄的時候是全速的八成；實際轉速 0–1 → 播放倍率 @param {Recipe} r @param {number} power */
export const spin = (r, power) => { const [a, b] = r.rpm || [0.55, 1]; return (a + (b - a) * min(1, max(0, power))) / (b * 0.8); };

/** @param {Recipe} r @param {number} rate 每秒幾個取樣 @param {string} [seed] @returns {Float32Array} */
export function synth(r, rate, seed = r.kind) {
  const rnd = seeded(seed), size = min(1, max(0, r.size ?? 0.5));
  const make = (/** @type {number} */ sec) => new Float32Array(max(1, round(sec * rate)));
  /** 一次低通的雜訊；`cut` 可以隨時間變 @param {Float32Array} o @param {(t: number) => number} cut @param {(t: number) => number} amp */
  const noise = (o, cut, amp) => { let y = 0, z = 0; for (let i = 0; i < o.length; i++) { const t = i / rate, k = 1 - exp(-TAU * min(cut(t), rate * 0.45) / rate); y += (rnd() - y) * k; z += (y - z) * k; o[i] += z * amp(t); } };
  /** 頭尾接起來不會喀一聲：多做一小段，疊回開頭 @param {number} sec @param {(o: Float32Array) => void} f */
  const seam = (sec, f) => { const m = round(rate * 0.25), o = make(sec + 0.25); f(o); const n = o.length - m, w = o.slice(0, n); for (let i = 0; i < m; i++) { const k = i / m; w[i] = o[i] * Math.sqrt(k) + o[n + i] * Math.sqrt(1 - k); } return w; };
  const level = (/** @type {Float32Array} */ o, top = 0.9) => { let p = 1e-6; for (const v of o) p = max(p, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= top / p; return o; };
  switch (r.kind) {
    case 'piston': {
      // 每兩轉一輪；整段放得下整數輪，接起來就沒有縫
      const rps = (r.rpm?.[1] ?? 2700) * 0.8 / 60, cyc = rps / 2, sec = round(2 * cyc) / cyc, cyl = r.cyl ?? 12, blades = r.blades ?? 0, g = r.growl ?? 0.5;
      const uneven = Array.from({ length: cyl }, () => 1 + rnd() * 0.25 * g);
      const o = seam(sec, w => noise(w, () => 900, () => 0.8));
      for (let i = 0; i < o.length; i++) {
        const ph = (i / o.length) * round(sec * cyc), f = (ph * cyl) % cyl, k = Math.floor(f);
        o[i] = o[i] * 0.5 + uneven[k] * exp(-(f - k) * (3 + 3 * g)) * sin(TAU * (f - k)) * 0.9 + (blades ? sin(TAU * ph * 2 * blades) * 0.35 + sin(TAU * ph * 4 * blades) * 0.15 : 0) + (r.whine ?? 0) * sin(TAU * ph * 2 * 11) * 0.3;
        o[i] = tanh(o[i] * 1.4);
      }
      return level(o);
    }
    case 'jet': {
      const o = seam(3, w => { noise(w, () => 500 + 700 * size, () => 1.6); noise(w, () => 5000, () => 0.25); });
      const hz = round((Array.isArray(r.hz) ? r.hz[0] : r.hz ?? 2400) * 3) / 3, whine = r.whine ?? 0.2;
      for (let i = 0; i < o.length; i++) { const t = i / rate; o[i] += whine * (sin(TAU * hz * t) * 0.12 + sin(TAU * round(hz * 1.51 * 3) / 3 * t) * 0.07); }
      return level(o);
    }
    case 'hum': {
      const hz = round((Array.isArray(r.hz) ? r.hz[0] : r.hz ?? 55) * 2) / 2, o = seam(2, w => noise(w, () => 220, () => 0.9));
      for (let i = 0; i < o.length; i++) { const t = i / rate; o[i] += sin(TAU * hz * t) * 0.35 + sin(TAU * hz * 2 * t) * 0.2 + sin(TAU * hz * 3 * t) * 0.1; }
      return level(o);
    }
    case 'blast': {
      const sec = r.sec ?? 1.2 + 3.3 * size, o = make(sec), f0 = 110 - 60 * size;
      noise(o, t => 200 + (7000 - 4500 * size) * exp(-t * (9 - 5 * size)), t => 2.4 * exp(-t * 4.2 / sec)); let ph = 0;
      for (let i = 0; i < o.length; i++) { const t = i / rate; ph += TAU * (24 + f0 * exp(-t * 7)) / rate; o[i] = tanh((o[i] + sin(ph) * 0.9 * exp(-t * 3 / (0.4 + size))) * 1.8) * min(1, (sec - t) * 8); }
      return level(o);
    }
    case 'gun': { const sec = r.sec ?? 0.18 + 0.7 * size, o = make(sec); noise(o, t => 500 + 8000 * exp(-t * (40 - 25 * size)), t => 2 * exp(-t * 7 / sec)); let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / rate; ph += TAU * (45 + 170 * (1 - size * 0.6) * exp(-t * 30)) / rate; o[i] = tanh((o[i] + sin(ph) * exp(-t * 9 / sec)) * 2); } return level(o); }
    case 'whoosh': { const sec = r.sec ?? 1.6, o = make(sec); noise(o, t => 700 + 2600 * exp(-t * 2.2), t => min(1, t * 30) * exp(-t * 2 / sec) * min(1, (sec - t) * 6)); return level(o); }
    case 'splash': { const sec = r.sec ?? 0.8 + 1.6 * size, o = make(sec); noise(o, t => 900 + 2500 * exp(-t * 3), t => min(1, t * 18) * exp(-t * 4 / sec)); return level(o, 0.7); }
    case 'hit': { const sec = r.sec ?? 0.35, o = make(sec); noise(o, () => 5000, t => exp(-t * 60)); for (let i = 0; i < o.length; i++) { const t = i / rate; for (const [f, a] of [[410, 0.6], [983, 0.4], [1670, 0.25], [2711, 0.15]]) o[i] += sin(TAU * f * t) * a * exp(-t * (12 + f / 160)); } return level(o); }
    case 'rumble': { const sec = r.sec ?? 3, o = make(sec); noise(o, () => 120, t => (0.7 + 0.3 * sin(t * 9)) * min(1, t * 5) * min(1, (sec - t) * 1.5)); return level(o, 0.8); }
    case 'beep': {
      const list = Array.isArray(r.hz) ? r.hz : [r.hz ?? 1000], on = r.on ?? 0.1, off = r.off ?? 0.08, o = make((on + off) * list.length);
      list.forEach((hz, k) => { const a = round(k * (on + off) * rate), n = round(on * rate); for (let i = 0; i < n; i++) { const t = i / rate, e = min(1, t * 250, (on - t) * 250); o[a + i] = (sin(TAU * hz * t) + 0.25 * sin(TAU * 3 * hz * t)) * e * 0.6; } });
      return o;
    }
    default: { const sec = r.sec ?? 0.03, hz = Array.isArray(r.hz) ? r.hz[0] : r.hz ?? 1800, o = make(sec); for (let i = 0; i < o.length; i++) { const t = i / rate; o[i] = sin(TAU * hz * t) * exp(-t * 160) * 0.6; } return o; }
  }
}
/** 引擎自己帶的：別人沒給配方時用這幾種，永遠不會沒聲音 @type {Record<string, Recipe>} */
export const BUILTIN = {
  'blast.s': { kind: 'blast', size: 0.15, gain: 0.8, near: 60 }, 'blast.m': { kind: 'blast', size: 0.45, gain: 0.9, near: 150 }, 'blast.l': { kind: 'blast', size: 0.75, gain: 1, near: 350 }, 'blast.xl': { kind: 'blast', size: 1, gain: 1, near: 700 },
  'gun.s': { kind: 'gun', size: 0.1, gain: 0.6, near: 40 }, 'gun.m': { kind: 'gun', size: 0.5, gain: 0.9, near: 120 }, 'gun.l': { kind: 'gun', size: 1, gain: 1, near: 400 },
  'whoosh': { kind: 'whoosh', gain: 0.8, near: 50 }, 'splash': { kind: 'splash', size: 0.6, gain: 0.7, near: 60 }, 'hit': { kind: 'hit', gain: 0.8, near: 40 }, 'rumble': { kind: 'rumble', gain: 0.7, near: 4000 },
  'ui.key': { kind: 'tick', gain: 0.35 }, 'ui.no': { kind: 'beep', hz: 220, on: 0.07, gain: 0.35 }, 'ui.ok': { kind: 'beep', hz: [660, 880], on: 0.05, off: 0.02, gain: 0.35 },
  'alert.incoming': { kind: 'beep', hz: [1400, 1400, 1400], on: 0.06, off: 0.05, gain: 0.8 }, 'alert.pull-up': { kind: 'beep', hz: [700, 950], on: 0.16, off: 0.04, gain: 0.8 }, 'alert.lock': { kind: 'beep', hz: 1050, on: 0.4, off: 0.05, gain: 0.7, loop: true },
};
