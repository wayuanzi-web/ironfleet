// 錄製的事件 → 效果編號。炸藥、多寬、多重照錄製的數字，大小由效果那邊的算式決定；這裡不自己畫火和水。同一件事每次一樣。
import { holder, largest, where } from './cams.js';
import { alive, surf } from '../../ship/flood/record.js';
import { dice } from './shape.js';
/** 要演的一個。`at` 是錄製的世界；`sec` 有寫才是一直冒的；`id` 是哪一塊 @typedef {{ fx: string, at: [number, number, number], dose: Record<string, any>, sec?: number, body: number, lp?: readonly number[] }} Cue */
/** @typedef {import('./shape.js').Shape} Shape */
/** 同一種最少隔幾秒，太密的只留第一個 */ const GAP = /** @type {Record<string, number>} */ ({ airJet: .5, drain: 1, bulkhead: 1.5, impact: .7, splash: .4, deckEdge: 6, vertical: 4 });

/** 整卷先排好：[錄製的第幾秒, 效果] @param {any} rec @param {Shape} S @returns {{ t: number, cue: Cue }[]} */
export function script(rec, S) {
  const k = S.size, R = dice((rec.seed | 0) + 9), out = /** @type {{ t: number, cue: Cue }[]} */ ([]), last = /** @type {Record<string, number>} */ ({}), sink = S.sink;
  const add = (/** @type {number} */ t, /** @type {string} */ fx, /** @type {readonly number[]} */ at, /** @type {Record<string, any>} */ dose, /** @type {Partial<Cue>} */ more = {}) => { out.push({ t, cue: { fx, at: [at[0], at[1], at[2]], dose, body: 0, ...more } }); };
  /** 掛在船上一點的 */ const on = (/** @type {number} */ t, /** @type {string} */ fx, /** @type {readonly number[]} */ lp, /** @type {Record<string, any>} */ dose, /** @type {number} */ sec) => { const id = holder(rec, t, Math.max(S.z0 + .1, Math.min(S.z1 - .1, lp[2]))); if (id >= 0) add(t, fx, where(rec, id, t, lp), { medium: 'skin', mat: 'steel', ...dose }, { sec, body: id, lp }); };
  const boom = (/** @type {number} */ t, /** @type {string} */ id, /** @type {number} */ tons, /** @type {boolean} */ fresh) => {
    const m = sink.magazines.find((/** @type {any} */ x) => x.id === id), z = m ? (m.z0 + m.z1) / 2 : 0, body = Math.max(0, holder(rec, t, z)), p = where(rec, body, t, [0, S.topM * .6, z]), deep = p[1] < -8, gas = m?.kind === 'gas', kg = Math.max(2000, Math.min(400000, (tons || (m?.tons ?? 90) / 3) * 1000));
    if (fresh) { add(t, gas ? 'blast.hangar' : 'blast.magazine', p, { chargeKg: gas ? Math.min(5000, kg * .2) : kg, medium: deep ? 'under' : 'skin', depthM: deep ? -p[1] : 0 }); if (gas) for (let i = 0; i < 4; i++) on(t + .4 + i * .6, 'blast.fuel', [(R() - .5) * S.beamM * .7, S.topM, z + (R() - .5) * S.lengthM * .2], { fuelKg: 900 * k + 200 }, 0); }
    if (!deep) for (let i = 0; i < 3; i++) on(t + .5 + i * .4, 'fire.ship', [(R() - .5) * S.beamM * .6, S.topM * .9, z + (i - 1) * S.lengthM * .06], { sizeM: (10 + R() * 8) * k + 2, fire: gas ? 1 : .65 }, 45);
  };
  for (const id of rec.before?.boom ?? []) boom(0, id, 0, true);
  for (const e of rec.ev) {
    const t = Math.max(0, e.t); if (GAP[e.type] && t - (last[e.type] ?? -99) < GAP[e.type]) continue; last[e.type] = t; const b = rec.bodies[e.b], span = b ? b.z1 - b.z0 : S.lengthM, big = !b || b.kind === 'turret' || span > S.lengthM * .25, p = e.p, wet = p ? [p[0], 0, p[2]] : [0, 0, 0], deep = p && p[1] < -3;
    switch (e.type) {
      case 'hit': add(t, e.below ? 'blast.torpedo' : 'blast.he', p, { chargeKg: (e.below ? 400 : 250) * (e.E || 1), medium: e.below ? 'surface' : 'skin' }); break;
      case 'keelBlast': add(t, 'blast.torpedo', wet, { chargeKg: 500, medium: 'under', how: 'keel', depthM: 8 }); break;
      case 'mag': boom(t, e.id, e.yield, true); break;
      case 'airJet': if (p[1] > -14) add(t, p[1] < 1 ? 'splash.surface' : 'leak.steam', p[1] < 1 ? wet : p, { sizeM: Math.min(26, 5 + (e.rate ?? 100) / 60) * Math.max(.35, k), medium: p[1] < 1 ? 'surface' : 'skin' }, { sec: p[1] < 1 ? undefined : e.dur ?? 3, body: typeof e.b === 'number' ? e.b : 0, lp: e.lp }); break;
      case 'drain': case 'bulkhead': if (e.lp && p[1] > 0) add(t, 'leak.flood', p, { sizeM: (3 + R() * 3) * k + 1, medium: 'skin' }, { sec: 5, body: typeof e.b === 'number' ? e.b : largest(rec, t), lp: e.lp }); break;
      case 'crackStart': case 'crackArrest': on(t, 'debris.spark', [0, S.topM, e.z ?? e.lp?.[2] ?? 0], { calMm: 50 }, 0); if (!deep) add(t, 'break.hull', p ?? wet, { sizeM: Math.min(60, S.beamM * .6), medium: 'skin' }); break;
      case 'split': add(t, 'break.hull', p ? [p[0], Math.max(0, p[1]), p[2]] : wet, { sizeM: Math.min(60, S.beamM * 1.3), how: 'split', medium: 'surface' }); for (const d of [-1, 1]) on(t + .4, 'fire.ship', [(R() - .5) * S.beamM * .5, S.topM * .4, (e.z ?? 0) + d * S.lengthM * .025], { sizeM: 7 * k + 1.5, fire: .8 }, 30); break;
      case 'breakDone': add(t, 'break.hull', wet, { sizeM: Math.min(60, S.beamM * .5), how: 'split', medium: 'surface' }); break;
      case 'turretOff': if (!deep) add(t, 'debris.steel', p, { chargeKg: 300 * k + 20, medium: 'skin' }); break;
      case 'bridgeOff': case 'funnelOff': if (big) add(t, 'splash.slam', wet, { massKg: 400000 * k ** 2 + 4000, medium: 'surface' }); break;
      case 'splash': case 'impact': if (p[1] > -12) add(t, 'splash.slam', wet, { massKg: Math.max(2000, Math.min(3e6, (e.m ?? 100) * 1000 * (e.type === 'impact' ? .12 : 1))), medium: 'surface', vel: [0, -(e.v ?? 8), 0] }); break;
      case 'deckEdge': add(t, 'splash.surface', wet, { sizeM: 26 * k + 4, medium: 'surface' }); break;
      case 'capsize': case 'vertical': if (big) add(t, 'splash.capsize', wet, { sizeM: Math.min(60, S.beamM * 1.3), medium: 'surface' }); break;
      case 'submerged': add(t, 'splash.sink', wet, { sizeM: Math.min(260, span * .8), medium: 'surface' }); if (big) { add(t + 1.5, 'leak.slick', wet, { sizeM: Math.min(400, span * .9), medium: 'surface' }); add(t + 2.5, 'debris.float', wet, { sizeM: Math.min(250, span * .7), medium: 'surface' }); } break;
      case 'lightsOut': on(t, 'debris.spark', [0, S.topM * 1.1, S.z0 + S.lengthM * .45], { calMm: 40 }, 0); break;
      case 'bottom': if (big && p[1] > -60) add(t, 'splash.surface', wet, { sizeM: 30, medium: 'surface' }); break;
    }
  }
  // 水線上翻得最兇的地方：每 0.7 秒挑一站冒一次白水
  const torn = rec.ev.find((/** @type {any} */ e) => e.type === 'split'); const W = new Float32Array(rec.NS * 8); for (let t = .7; t < rec.dur; t += .7) { surf(rec, t, W); let at = -1, most = 6 * k * k + .4; for (let i = 0; i < rec.NS; i++) { const d = Math.abs(W[i * 8 + 7]); if (W[i * 8] === W[i * 8] && d > most) { most = d; at = i; } } if (at < 0) continue; const s = R() < .5 ? 0 : 3, near = torn && t > torn.t && Math.abs(rec.stZ[at] - torn.z) < S.beamM ? .45 : 1;   // 斷口旁邊的小一點，不擋艙裡
     add(t, 'splash.surface', [W[at * 8 + s], 0, W[at * 8 + s + 2]], { sizeM: Math.max(1.2, Math.min(30, (6 + Math.sqrt(most)) * Math.max(.25, k)) * near), medium: 'surface' }); }
  return out.sort((a, b) => a.t - b.t);
}
/** 這一塊還在、那一點還在水面上嗎：火沉下去就熄 @param {any} rec @param {Cue} c @param {number} t */
export const dry = (rec, c, t) => { if (!c.lp) return true; const id = holder(rec, t, c.lp[2]); return id >= 0 && alive(rec, id, t) && where(rec, id, t, c.lp)[1] > .3; };
