// 世界的「查詢」那一半：給模擬問地形、海、天氣、視線。不碰畫面、沒有自己的狀態：答案只由「不變的資料、種子、核心手上那一份、第幾步」決定，所以存檔不用存這裡的任何東西。
import { clamp } from './num.js';
import { bake, makeClouds, setClouds } from './clouds.js';
import { calm, lift, scaleOf, shoalAt } from './waves.js';
import { days, moonFactor, newSky, NIGHT, skyAt } from './sky.js';
import { liveGround, makeGround, makePlaces } from './terrain.js';
import { makeSpots } from './places.js';
import { makeSight } from './sight.js';
import { windAt } from './wind.js';
/** @typedef {import('../public.d.ts').World} World */
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */

/** 沒有場景的海多深（公尺） */
export const OPEN_SEA = 4000;
/** 每幾步重算一次太陽月亮 */
const SKY_STEPS = 60;

/** 這一刻的天。`env` 是組開場換好的：`date`、`timeSec`（當天第幾秒）；沒給就丟例外，不猜成中午。寫了 `moon` 就照它亮，而且月亮一定在天上（不低於 30 度） @param {any} env @param {readonly number[]} latLon 北緯、東經（弧度） @param {number} t 秒 @param {import('./sky.js').Sky} out */
export function skyOf(env, latLon, t, out) {
  if (!Number.isFinite(env.timeSec) || !env.date) throw new Error(`世界：env 要有 timeSec（當天第幾秒）和 date，收到 ${env.timeSec}、${env.date}`);
  skyAt(days(env.date), (env.timeSec + t * (env.clock ?? 1)) / 3600, latLon[0] * 180 / Math.PI, latLon[1] * 180 / Math.PI, out);
  if (env.moon !== undefined) {
    out.lit = env.moon; const m = out.moon, up = Math.PI / 6;
    if (env.moon > 0 && m.alt < up) { const c = Math.cos(up); m.alt = up; m.dir[0] = Math.sin(m.az) * c; m.dir[1] = Math.sin(up); m.dir[2] = -Math.cos(m.az) * c; }
  }
  return out;
}

/**
 * 一個場景（或純海面）的世界。`create` 就是核心要的那一個零件；其他幾格給畫面用，讓兩邊讀同一份資料
 * @param {{ terrain?: import('./terrain.js').Files | null }} [o]
 */
export function makeWorld({ terrain = null } = {}) {
  const ground = terrain ? makeGround(terrain) : null, maps = new Map(), shoals = new Map();
  /** 同一個種子的雲圖只算一次 @param {number} seed @returns {Uint8Array} */
  const cloudMap = seed => { let m = maps.get(seed); if (!m) { maps.clear(); maps.set(seed, m = bake(seed)); } return m; };
  /** 靠岸變小的浪 @param {number} tide @returns {import('./waves.js').Shoal | null} */
  function shoal(tide) {
    if (!ground) return null; let s = shoals.get(tide); if (s) return s;
    const w = ground.wide, half = Math.max(-w.x0, w.x1, -w.n0, w.n1), step = Math.max(12, 2 * half / 767), n = Math.ceil(2 * half / step) + 1, v = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v[j * n + i] = calm(tide - ground.bare(i * step - half, j * step - half));
    shoals.clear(); shoals.set(tide, s = { n, half, step, v }); return s;
  }
  /** 這一場的北緯、東經，弧度。場景檔的那一格是度，由組開場換好放進 `setup.world`，這裡不再換 @param {any} setup @returns {readonly number[]} */
  const latLon = setup => { const l = setup.world?.latLon; if (!(Math.abs(l?.[0]) <= Math.PI / 2 && Math.abs(l?.[1]) <= Math.PI)) throw new Error(`世界：setup.world.latLon 要是 [北緯, 東經]，弧度，收到 ${JSON.stringify(l)}`); return l; };
  /** @param {any} setup */
  const cloudsOf = setup => makeClouds({ map: cloudMap(setup.seed), seed: setup.seed, radiusKm: setup.world?.radiusKm ?? 40, env: setup.env });

  /** @param {{ setup: BattleSetup, live: any, env: any, step: () => number }} x @returns {World} */
  function create({ setup, live, env, step }) {
    const W = /** @type {any} */ (setup.world), tide = typeof W.tideM === 'number' ? W.tideM : 0, at = latLon(setup);
    const earth = liveGround(ground, live, OPEN_SEA), place = makePlaces(ground, W.anchors), shallow = shoal(tide), sky = newSky();
    let field = /** @type {import('./clouds.js').Field | null} */ (null), was = '';
    const none = /** @type {any} */ ({ thr: 2 }), now = () => step() / 60;
    const clouds = () => { if (!env.cloud) return none; field ??= cloudsOf(setup); setClouds(field, env.cloud, now()); return field; };
    /** 太陽月亮每秒才動一次；算的是整秒的那一刻，讀檔回來也一樣 */
    const heaven = () => { const n = Math.floor(step() / SKY_STEPS), k = `${n}|${env.date}|${env.timeSec}|${env.clock}|${env.moon}`; if (k !== was) { was = k; skyOf(env, at, n * SKY_STEPS / 60, sky); } return sky; };
    const see = makeSight({ earth, clouds, areas: () => live.areas, visibilityM: () => (env.visibilityKm ?? 20) * 1000 });
    const depth = (/** @type {number} */ x, /** @type {number} */ z) => Math.max(0, tide - earth.height(x, z));
    skyOf(env, at, 0, sky); // 時刻、日期不對，開場就說，不等有人問；這時還不能問 `step`
    return {
      height: earth.height, depth,
      slope(x, z, out) { const s = earth.span(x, z), a = (earth.height(x + s, z) - earth.height(x - s, z)) / (2 * s), b = (earth.height(x, z + s) - earth.height(x, z - s)) / (2 * s); out.deg = Math.atan(Math.hypot(a, b)) * 180 / Math.PI; out.dir = a || b ? Math.atan2(-a, b) : 0; },
      ground: (x, z) => depth(x, z) > 0 ? 'water' : earth.kind(x, z),
      cover: (x, z) => depth(x, z) > 0 ? 0 : earth.cover(x, z),
      props: earth.near,
      block(a, b, out) {
        const p = earth.built(a, b), who = earth.hitProp(), t = Math.min(p, earth.wrecks(a, b), earth.land(a, b));
        out.hit = t <= 1; out.t = out.hit ? clamp(t, 0, 1) : 1; out.prop = out.hit && p === t ? who : -1;
      },
      sight: see,
      wave(x, z) { if (depth(x, z) <= 0) return 0; return lift(x, z, now(), scaleOf(env.sea ?? 2)) * shoalAt(shallow, x, z); },
      wind(_x, y, _z, out) { windAt(env.wind ?? [], y, out); },
      light(x, y, z) {
        const s = heaven(); let f = moonFactor(s.lit, s.moon.alt, env.cloud?.cover ?? 0);
        for (let i = 0; i < live.fires.length; i++) f = Math.max(f, glow(live.fires[i], x, y, z));
        for (let i = 0; i < live.slicks.length; i++) if (live.slicks[i].burning) f = Math.max(f, glow(live.slicks[i], x, y, z));
        return Math.min(1, s.day * (1 - NIGHT) + NIGHT * f);
      },
      inArea: place,
    };
  }
  /** 接點換成真的座標：`spots(setup)` 給一支函式，交接點、還換好的 @param {any} setup */
  const spots = setup => makeSpots({ height: ground ? ground.bare : () => -OPEN_SEA, tideM: typeof setup.world?.tideM === 'number' ? setup.world.tideM : 0 });
  /** 記憶體大約多少位元組：高度、地面種類、粗格 */
  const bytes = () => ground ? ground.blocks.reduce((n, b) => n + b.v.byteLength, 0) + (ground.map?.cells.byteLength ?? 0) + ground.high.byteLength + ground.props.length * 200 : 0;
  return { create, ground, cloudMap, cloudsOf, shoal, latLon, spots, bytes };
}
/** 一團火照得多亮（夜裡的倍率）：近處 3 倍，往外淡到 1。照得多遠看火多大【預設】 @param {any} f @param {number} x @param {number} y @param {number} z */
function glow(f, x, y, z) { const r = clamp((f.radiusM ?? 10) * 25, 150, 1500), d = Math.hypot(x - f.at[0], y - f.at[1], z - f.at[2]); return 1 + 2 * clamp(1.5 * (1 - d / r), 0, 1); }
/** @typedef {ReturnType<typeof makeWorld>} Kit */
