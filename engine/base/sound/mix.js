// 誰現在能響：晚到、名額、讓路、快轉與放慢。只決定，不碰聲音環境，所以沒有瀏覽器也測得到。
/** @typedef {import('../../public.d.ts').SoundBus} SoundBus */
/** @typedef {import('../../public.d.ts').SoundOpts} SoundOpts */
/** @typedef {{ x: number, y: number, z: number }} P */
/** 真的在響的那一個 @typedef {{ set(gain: number, pan: number, muffle: number, rate: number): void, stop(fadeSec: number): void }} Out */
/** 正在響或還在路上的一個 @typedef {{ n: number, id: string, bus: SoundBus, blast: boolean, loop: boolean, keep: boolean, prio: number, gain: number, pitch: number, near: number, cut: number, follow: number | null, at: P | null, t0: number, out: Out | null, ends: number, loud: number, was: number, dead: boolean, power: number }} Voice */
export const VOICES = /** @type {Record<string, readonly [number, number]>} */ ({ unlimited: [64, 32], auto: [64, 32], fine: [48, 24], standard: [32, 16], low: [20, 8] });
export const AIR = 340, WATER = 1500, LATE_SEC = 30;
/** 幾公尺外還剩多大聲 @param {number} d @param {number} near */
export const fade = (d, near) => near / (near + d);

/**
 * @param {{ cap: readonly [number, number], start: (v: Voice) => { out: Out, sec: number } | null, note?: (what: string, detail: unknown) => void }} o `start`＝真的開始放，回傳長度（一直響的是 Infinity）；放不了回傳 null
 */
export function makeMix({ cap, start, note = () => {} }) {
  /** @type {Voice[]} */ let on = [];
  /** @type {Voice[]} */ let due = [];
  let n = 0, clock = 0, merge = 0, mergeAt = -1, merged = /** @type {P | null} */ (null);
  const ui = (/** @type {Voice} */ v) => !v.at && v.follow === null && v.bus === 'sfx';
  const stop = (/** @type {Voice} */ v, sec = 0.03) => { v.dead = true; v.out?.stop(sec); };
  /** 有沒有位子；滿了就請最不重要、最小聲的那一個停 @param {Voice} v @param {Voice[]} list @param {number} max */
  function seat(v, list, max) {
    if (list.length < max) return true;
    let worst = null; for (const u of list) if (!u.keep && !u.dead && (!worst || u.prio < worst.prio || (u.prio === worst.prio && u.loud < worst.loud))) worst = u;
    if (!worst) return v.keep;
    if (!v.keep && (v.prio < worst.prio || (v.prio === worst.prio && v.loud <= worst.loud))) return false;
    stop(worst); on = on.filter(u => u !== worst); return true;
  }
  /** @param {Voice} v */
  function begin(v) {
    if ((v.blast && !seat(v, on.filter(u => u.blast), cap[1])) || !seat(v, on, cap[0])) { v.dead = true; return; }
    const r = start(v); if (!r) { v.dead = true; note('sound', v.id); return; }
    v.out = r.out; v.ends = clock + r.sec; on.push(v);
  }
  return {
    get active() { return on.length; }, get blasts() { return on.filter(v => v.blast).length; }, get waiting() { return due.length; }, list: () => on.map(v => v.id),
    /**
     * 發生了一個聲音。`t`＝模擬時間幾秒發生；有位置的要等聲音走到
     * @param {string} id @param {SoundOpts} o @param {{ t: number, own: number | null, blast?: boolean, near?: number, base?: number, loop?: boolean, cut?: number }} k `cut`＝高於幾赫茲的先濾掉；和底座照距離算的取比較低的那一個
     */
    play(id, o, k) {
      const bus = o.bus || 'sfx', mine = o.follow !== undefined && o.follow === k.own;
      /** @type {Voice} */
      const v = { n: n++, id, bus, blast: !!k.blast, loop: !!(o.loop ?? k.loop), keep: bus !== 'sfx' || o.priority === 3 || mine, prio: bus !== 'sfx' ? 9 : mine ? 3 : o.priority ?? 2, gain: (o.gain ?? 1) * (k.base ?? 1), pitch: o.pitch ?? 1, near: k.near ?? 50, cut: k.cut ?? Infinity, follow: o.follow ?? null, at: o.at ? { x: o.at[0], y: o.at[1], z: o.at[2] } : null, t0: k.t, out: null, ends: Infinity, loud: 0, was: -1, dead: false, power: 0.8 };
      due.push(v);
      return { stop: (sec = 0.15) => stop(v, sec), set: (/** @type {{ gain?: number, pitch?: number, power?: number }} */ p) => { if (p.gain !== undefined) v.gain = p.gain * (k.base ?? 1); if (p.pitch !== undefined) v.pitch = p.pitch; if (p.power !== undefined) v.power = p.power; } };
    },
    /**
     * 每一格一次
     * @param {{ ear: P, right: P, water: boolean, t: number, rate: number, dt: number, own: number | null, where: (id: number) => P | null, spin: (v: Voice) => number }} f
     * @returns {{ alert: boolean, voice: boolean, mute: boolean }} 給讓路用；`mute`＝只留警告與介面音
     */
    frame(f) {
      clock += f.dt; const speed = f.water ? WATER : AIR, only = f.rate >= 4, blend = f.rate >= 2;
      const place = (/** @type {Voice} */ v) => { if (v.follow !== null) { const p = f.where(v.follow); if (p) v.at = { x: p.x, y: p.y, z: p.z }; } return v.at; };
      const far = (/** @type {P} */ p) => Math.hypot(p.x - f.ear.x, p.y - f.ear.y, p.z - f.ear.z);
      const later = [];
      for (const v of due) {
        if (v.dead) continue;
        const p = place(v), d = p && !(v.follow !== null && v.follow === f.own) ? far(p) : 0; v.loud = v.gain * fade(d, v.near);
        if (v.loop || !p) { if (only && v.bus === 'sfx' && !ui(v) && !v.loop) continue; begin(v); continue; }
        const gone = f.t - v.t0;
        if (gone < 0) { later.push(v); continue; }
        // 跟著單位的聲音記住發生的地方，不跟著跑
        if (v.follow !== null && !v.loop) v.follow = null;
        if (gone * speed < d) { if (gone < LATE_SEC) later.push(v); continue; }
        if (only) continue;
        if (blend && v.blast) { merge += v.loud * v.loud; merged ||= p; if (mergeAt < 0) mergeAt = clock + 0.4; continue; }
        begin(v);
      }
      due = later;
      if (mergeAt >= 0 && clock >= mergeAt) {
        if (!only && merge > 0) begin({ n: n++, id: 'rumble', bus: 'sfx', blast: true, loop: false, keep: false, prio: 2, gain: Math.min(1, Math.sqrt(merge)), pitch: 1, near: 1e9, cut: Infinity, follow: null, at: merged, t0: f.t, out: null, ends: Infinity, loud: Math.sqrt(merge), was: -1, dead: false, power: 1 });
        merge = 0; mergeAt = -1; merged = null;
      }
      // 放慢時音高跟著低，最低 0.7；快轉不變調；停住就停在原處
      const slow = f.rate <= 0 ? 0 : f.rate < 1 ? Math.max(0.7, f.rate) : 1;
      let alert = false, voice = false;
      on = on.filter(v => {
        const own = v.follow !== null && v.follow === f.own, p = place(v), d = p && !own ? far(p) : 0;
        if (v.dead || clock >= v.ends) return false;
        if (v.loop && v.follow !== null && !f.where(v.follow)) { stop(v, 0.3); return false; }
        const calm = v.bus === 'alert' || v.bus === 'voice';
        if (v.bus === 'alert') alert = true; if (v.bus === 'voice') voice = true;
        const quiet = only && !calm && !ui(v); if (quiet && !v.loop) { stop(v); return false; }
        v.loud = v.gain * fade(d, v.near);
        // 靠近變高、遠離變低：只算跟著東西跑的
        let shift = 1; if (v.loop && p && !own && v.was >= 0 && f.dt > 0) shift = Math.min(1.4, Math.max(0.7, speed / (speed + Math.max(-0.7 * speed, (d - v.was) / f.dt * (f.rate > 0 ? 1 / Math.max(1, f.rate) : 0))))); v.was = d;
        const pan = p && d > 1 ? Math.max(-1, Math.min(1, ((p.x - f.ear.x) * f.right.x + (p.y - f.ear.y) * f.right.y + (p.z - f.ear.z) * f.right.z) / d)) * 0.8 : 0;
        const rate = calm || ui(v) ? v.pitch : v.pitch * slow * shift * (v.loop ? f.spin(v) : 1);
        if (!v.loop && rate === 0) v.ends += f.dt; // 停住的時間不算
        v.out?.set(quiet ? 0 : v.loud, pan, Math.min(v.cut, f.water && !own ? 900 : 20000 / (1 + d / 900)), rate);
        return true;
      });
      return { alert, voice, mute: only };
    },
    /** 換段：還沒到的不要了，正在響的淡掉 @param {(v: Voice) => boolean} [which] */
    clear(which = () => true) { for (const v of [...on, ...due]) if (which(v)) stop(v, 0.2); on = on.filter(v => !v.dead); due = due.filter(v => !v.dead); },
  };
}
