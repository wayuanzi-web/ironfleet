// 聲音：把「誰現在能響」接到瀏覽器的聲音環境。四軌、讓路、出聲許可、被電話打斷以後的重開都在這裡。
import { Quaternion, Vector3 } from 'three';
import { VOICES, makeMix } from './mix.js';
import { BUILTIN, loops, spin, synth } from './synth.js';
/** @typedef {import('./synth.js').Recipe} Recipe */
/** @typedef {import('../../public.d.ts').SoundBus} SoundBus */
/** 四段音量；警告響時音效降 6、音樂降 9 分貝；語音響時音樂降 6 分貝 */
export const STEPS = [0, 0.35, 0.65, 1], DUCK = { sfx: 0.5, musicAlert: 0.355, musicVoice: 0.5 };
/** @typedef {'calm' | 'battle' | 'result'} Mood */
/** 合成的一律用這個取樣率，環境不同由瀏覽器換；所以重建聲音環境時不必重做 */
const RATE = 44100;
const BUSES = /** @type {const} */ (['music', 'sfx', 'alert', 'voice']);

/**
 * @param {{ ledger: import('../../public.d.ts').MemoryLedger, recipes: Record<string, Recipe>, tier: string, limits?: any, volume?: Readonly<Record<SoundBus, number>>, get: (file: string, signal?: AbortSignal) => Promise<ArrayBuffer>,
 *   note?: (what: string, detail: unknown) => void, context?: () => BaseAudioContext, clock?: () => number }} o `context`、`clock`：測試用離線的聲音環境
 */
export function makeSound(o) {
  const note = o.note || (() => {}), open = o.context || (() => new AudioContext({ latencyHint: 'interactive' }));
  /** @type {BaseAudioContext | null} */ let ctx = null;
  /** @type {Record<string, GainNode>} */ let bus = {};
  /** @type {Map<string, { buf: AudioBuffer, off: () => void }>} */ const made = new Map();
  /** @type {Map<string, AudioBuffer>} 抓得到音檔的，疊掉合成的 */ const files = new Map();
  let volume = /** @type {Record<string, number>} */ ({ music: 2, sfx: 3, alert: 3, voice: 3, ...o.volume }), hushed = false, fails = 0, wanted = false;
  const time = () => (o.clock ? o.clock() : ctx?.currentTime || 0);
  const recipe = (/** @type {string} */ id) => o.recipes[id] || BUILTIN[id];

  function build() {
    try { ctx = open(); } catch (e) { note('sound', e); return; }
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.2; limit.connect(ctx.destination);
    bus = {}; for (const b of BUSES) { const g = ctx.createGain(); g.gain.value = STEPS[volume[b]] ?? 1; g.connect(limit); bus[b] = g; }
  }
  /** @param {string} id @returns {AudioBuffer | null} */
  function bufferOf(id) {
    const f = files.get(id); if (f) return f;
    const was = made.get(id); if (was) return was.buf;
    const r = recipe(id); if (!r) return null;
    const w = synth(r, RATE, id), buf = new AudioBuffer({ length: w.length, sampleRate: RATE, numberOfChannels: 1 }); buf.getChannelData(0).set(w);
    made.set(id, { buf, off: o.ledger.add('audio', w.length * 4, id) }); return buf;
  }
  const mix = makeMix({
    cap: VOICES[o.tier] || VOICES.auto, note,
    start(v) {
      const c = ctx, buf = bufferOf(v.id); if (!c || !buf) return null;
      const src = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
      src.buffer = buf; src.loop = v.loop; low.type = 'lowpass'; low.frequency.value = 20000; g.gain.value = 0;
      src.connect(low); low.connect(g); if (pan) { g.connect(pan); pan.connect(bus[v.bus]); } else g.connect(bus[v.bus]);
      const t0 = time(); let first = true; src.start(t0);
      /** @param {AudioParam} p @param {number} x @param {number} k */
      const to = (p, x, k) => { const t = time(); if (first) p.setValueAtTime(x, t); else p.setTargetAtTime(x, t, k); };
      return { sec: v.loop ? Infinity : buf.duration + 0.05, out: {
        set(gain, side, muffle, rate) { to(g.gain, rate === 0 ? 0 : gain, 0.02); if (pan) to(pan.pan, side, 0.03); to(low.frequency, Math.min(muffle, c.sampleRate * 0.45), 0.05); to(src.playbackRate, rate, 0.03); first = false; },
        stop(sec) { const t = time(); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, sec / 3); try { src.stop(t + sec + 0.05); } catch { /* 已經停了 */ } },
      } };
    },
  });
  const duck = { sfx: 1, music: 1 };
  const setBus = () => { if (!ctx) return; for (const b of BUSES) bus[b]?.gain.setTargetAtTime((STEPS[volume[b]] ?? 1) * (b === 'sfx' ? duck.sfx : b === 'music' ? duck.music : 1), time(), 0.06); };

  // —— 音樂：三段同時放、只淡入現在要的，同速同調時接得起來。沒有曲子就什麼都不做 ——
  /** @type {Map<Mood, { src: AudioBufferSourceNode, g: GainNode }>} */ const music = new Map();
  /** @type {Mood | null} */ let mood = null;
  /** @type {Partial<Record<Mood, string>>} */ let tracks = {};
  function playMusic() {
    if (!ctx) return;
    const list = /** @type {Mood[]} */ (Object.keys(tracks)).filter(k => files.has(/** @type {string} */ (tracks[k])));
    const t = time() + 0.05;
    for (const k of list) if (!music.has(k)) { const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = files.get(/** @type {string} */ (tracks[k])) || null; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(bus.music); src.start(t); music.set(k, { src, g }); }
    for (const [k, v] of music) v.g.gain.setTargetAtTime(k === mood ? 1 : 0, time(), 0.5);
  }
  const cam = new Quaternion(), right = new Vector3();
  const live = () => /** @type {AudioContext} */ (ctx);

  /** 不是執行中就重開；重開兩次都失敗就整個重建 */
  async function check() {
    if (!ctx || o.context || hushed) return;
    if (live().state === 'running') { fails = 0; return; }
    try { await Promise.race([live().resume(), new Promise((_, no) => setTimeout(() => no(Error('timeout')), 700))]); } catch { /* 下面看狀態 */ }
    if (live().state === 'running') { fails = 0; return; }
    if (++fails >= 2) { fails = 0; const old = live(); mix.clear(); music.clear(); build(); void old.close().catch(() => {}); try { await live().resume(); } catch { /* 下一次按鍵再試 */ } playMusic(); }
  }
  /** @type {{ stop: (sec?: number) => void, set: (p: { gain?: number, pitch?: number, power?: number }) => void }} */
  const none = { stop() {}, set() {} };
  let t = 0, own = /** @type {number | null} */ (null);
  if (o.context) build();
  return {
    /** 玩家按下第一下的時候叫（手機規定要有手勢才准出聲）；之後每一次按鍵也叫，被打斷了就趁這時候重開 */
    unlock() { wanted = true; if (!ctx) { build(); playMusic(); } void check(); },
    /** 切到背景、回來 @param {boolean} on */
    quiet(on) { hushed = on; if (!ctx || o.context) return; if (on) void live().suspend().catch(() => {}); else if (wanted) void check(); },
    /** @param {Readonly<Record<SoundBus, number>>} v */
    volume(v) { volume = { ...volume, ...v }; setBus(); },
    /**
     * 放一個。有 `at` 的會晚到；`blast` 的歸爆炸的名額；`cut`＝高於幾赫茲的先濾掉。沒有這個聲音：不響、記一筆
     * @param {string} id @param {import('../../public.d.ts').SoundOpts} [opts] @param {{ blast?: boolean, t?: number, cut?: number }} [k]
     */
    play(id, opts = {}, k = {}) {
      if (!ctx) return none; const r = recipe(id); if (!r && !files.has(id)) { note('sound', id); return none; }
      return mix.play(id, opts, { t: k.t ?? t, own, blast: k.blast ?? r?.kind === 'blast', near: r?.near, base: r?.gain, loop: r ? loops(r) : false, cut: k.cut });
    },
    /** @param {{ cam: import('../../public.d.ts').CameraView, t: number, rate: number, own: number | null, dt: number, where: (id: number) => { pos: { x: number, y: number, z: number } } | null }} f */
    frame(f) {
      t = f.t; own = f.own; if (!ctx) return;
      right.set(1, 0, 0).applyQuaternion(cam.fromArray(f.cam.rot)); const [x, y, z] = f.cam.pos;
      const s = mix.frame({ ear: { x, y, z }, right, water: f.cam.medium === 'water', t: f.t, rate: f.rate, dt: f.dt, own: f.own, where: id => f.where(id)?.pos || null, spin: v => { const r = recipe(v.id); return r?.kind === 'piston' ? spin(r, v.power) : r?.kind === 'jet' ? 0.7 + 0.4 * v.power : 1; } });
      const a = s.alert ? DUCK.sfx : 1, m = s.mute ? 0 : s.alert ? DUCK.musicAlert : s.voice ? DUCK.musicVoice : 1;
      if (a !== duck.sfx || m !== duck.music) { duck.sfx = a; duck.music = m; setBus(); }
    },
    /** 換到哪一段音樂；`list`＝三段各是哪個音檔代號 @param {Mood | null} to @param {Partial<Record<Mood, string>>} [list] */
    music(to, list) { if (list) { for (const v of music.values()) { try { v.src.stop(); } catch { /* 沒開始 */ } } music.clear(); tracks = list; } mood = to; playMusic(); },
    /** `scope.audio()` 走這裡：配方有寫音檔的才抓；抓到以前、抓不到都用合成的 @param {string} id @param {AbortSignal} signal @returns {import('../load/scope.js').Res} */
    open(id, signal) {
      let off = () => {};
      const value = (async () => {
        const r = recipe(id); if (!r) throw Error(`沒有這個聲音：${id}`); if (!r.file) { bufferOf(id); return; }
        const raw = await o.get(r.file, signal), c = ctx || new OfflineAudioContext(1, 1, 44100), buf = await c.decodeAudioData(raw);
        if (signal.aborted) return; files.set(id, buf); off = o.ledger.add('audio', buf.length * buf.numberOfChannels * 4, r.file); playMusic();
      })();
      return { value, free() { files.delete(id); off(); } };
    },
    check, clear: () => mix.clear(), get stat() { return { active: mix.active, blasts: mix.blasts, waiting: mix.waiting, state: ctx ? /** @type {any} */ (ctx).state : 'off' }; },
    close() { mix.clear(); for (const m of made.values()) m.off(); made.clear(); files.clear(); if (ctx && !o.context) void live().close().catch(() => {}); ctx = null; },
  };
}
