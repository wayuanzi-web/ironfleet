// 通用分艙：沒有專屬沉沒資料的次要船，用長、寬、吃水、排水量、船種五樣算出一份，格式和沉沒檔（sink.json）一樣。
// 段數、縱隔、彈藥庫、油槽照 docs/plans/08-content-format.md 第 3 題第 9 條；比例都是預設值，等 1-7b 試沉後校正。
import { makePhysics } from './phys.js';
import { toPhys } from './data.js';
const RHO = 1.025, G = 9.81, N = 48;
const r2 = (/** @type {number} */ v) => +v.toFixed(2);

/**
 * 一段一格［名稱, 佔船長幾分, 浸水率］。名稱第一個字決定種類：M 彈藥庫、BO 鍋爐、E 主機、V 兩舷空艙、U 上層，其他是一般的艙。
 * `side`＝兩舷空艙從哪一段到哪一段；`rows`＝這幾段左中右各一；`wing`＝空艙佔半寬幾成；`fb`＝乾舷是吃水的幾倍；`cf`＝反注水上限佔排水量幾成；
 * `bend`＝船體斷裂的彎矩是「排水量 × 船長」的幾成；`tdmg`＝150 公尺以下的船，一枚魚雷打掉那一段多少強度
 */
const TYPES = {
  capital: { seg: [['B1', 8, .92], ['B2', 9, .7], ['M1', 14, .6], ['BO1', 7, .85], ['BO2', 7, .85], ['BO3', 7, .85], ['BO4', 7, .85], ['EO1', 8, .85], ['EO2', 8, .85], ['M2', 11, .6], ['A1', 7, .8], ['A2', 7, .85]], side: ['M1', 'M2'], wing: .28, fb: .85, gm: .07, cf: .036, bend: .045, tdmg: .86, mag: .01, armor: .3 },
  carrier: { seg: [['B1', 8, .92], ['AV', 7, .75], ['M1', 10, .62], ['BO1', 9, .82], ['BO2', 9, .82], ['BO3', 9, .82], ['EO1', 8, .82], ['EO2', 8, .82], ['M2', 9, .62], ['AG', 6, .75], ['A1', 8, .85], ['A2', 9, .9]], side: ['M1', 'M2'], wing: .28, fb: 1.6, gm: .055, cf: .036, bend: .035, tdmg: .86, mag: .007, armor: .15 },
  destroyer: { seg: [['B1', 10, .95], ['M1', 11, .7], ['B2', 9, .85], ['BO1', 12, .8], ['BO2', 12, .8], ['EO1', 10, .82], ['EO2', 10, .82], ['M2', 14, .7], ['A1', 12, .92]], fb: 1.2, gm: .092, cf: .05, bend: .014, tdmg: .86, mag: .04, armor: .05 },
  cargo: { seg: [['B1', 9, .95], ['H1', 17, .6], ['H2', 17, .6], ['EO1', 17, .8], ['H3', 16, .6], ['H4', 15, .6], ['A1', 9, .95]], fb: .45, gm: .05, bend: .04, tdmg: .45, cf: 0, mag: 0, armor: 0 },
  tanker: { seg: [['B1', 8, .95], ['T1', 11, .35], ['T2', 11, .35], ['T3', 11, .35], ['T4', 11, .35], ['T5', 11, .35], ['T6', 11, .35], ['B2', 4, .85], ['EO1', 14, .8], ['A1', 8, .95]], rows: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'], wing: .4, fb: .35, gm: .08, bend: .04, tdmg: .45, cf: 0, mag: 0, armor: 0 },
};
/** 甲板寬、水線寬沿船長的胖瘦：0＝船中，1＝兩端 */
const fat = (/** @type {number} */ u, /** @type {number} */ p) => Math.max(0, 1 - Math.pow(Math.abs(u), p));

/**
 * @param {{ id: string, lengthM: number, beamM: number, draftM: number, massT: number, type: 'capital' | 'carrier' | 'destroyer' | 'cargo' | 'tanker', ammoT?: number }} ship `ammoT`＝貨艙載的彈藥（噸），只給貨輪：載了整個貨艙都算彈藥庫
 * @param {{ mainTarget?: boolean, sinkWays?: readonly string[] }} [use] 這艘在戰役裡的用法。主要目標、有指定沉法的船不准用
 * @returns {any} 沉沒檔的內容
 */
export function generic({ id, lengthM: L, beamM: B, draftM: T, massT, type, ammoT = 0 }, { mainTarget = false, sinkWays = [] } = {}) {
  if (mainTarget || sinkWays.length) throw Error(`通用分艙：${id} 是${mainTarget ? '主要目標' : '有指定沉法的船'}，要用專屬的沉沒資料`);
  const K = /** @type {any} */ (TYPES)[type]; if (!K) throw Error(`通用分艙：${id} 的船種 ${type} 不認得；能用的是 ${Object.keys(TYPES).join('、')}`);
  for (const [k, v] of Object.entries({ lengthM: L, beamM: B, draftM: T, massT })) if (!(v > 0)) throw Error(`通用分艙：${id} 少了 ${k}`);
  const cb = massT / RHO / (L * B * T); if (!(cb > .3 && cb < .95)) throw Error(`通用分艙：${id} 的長、寬、吃水、排水量對不起來（方形係數 ${cb.toFixed(2)}，要在 0.3–0.95）`);
  if (ammoT && type !== 'cargo') throw Error(`通用分艙：${id} 不是貨輪，不能寫 ammoT`);
  const half = L / 2, fb = T * K.fb, low = r2(fb * .34), n = 2 + 10 * Math.max(0, cb - .45);
  // 剖面：水線下超橢圓、水線上直到甲板；胖瘦調到排水量剛好
  const wide = (/** @type {number} */ z, /** @type {number} */ y, /** @type {number} */ p) => { const u = z / half, w = B / 2 * fat(u, p), d = B / 2 * fat(u, p * 1.6), k = -T * Math.min(1, 6 * (1 - Math.abs(u))); return y >= 0 ? w + (d - w) * Math.min(1, y / fb) : y <= k ? 0 : w * Math.pow(Math.max(0, 1 - Math.pow(y / k, n)), 1 / n); };
  /** 一塊的體積與中心：半寬從 a 成到 b 成 */
  const block = (/** @type {number} */ z0, /** @type {number} */ z1, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ p, a = 0, b = 1) => { let V = 0, X = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const w = wide(z0 + (z1 - z0) * (i + .5) / N, y0 + (y1 - y0) * (j + .5) / N, p), v = w * (b - a) * (z1 - z0) * (y1 - y0) / N / N; V += v; X += v * w * (a + b) / 2; } return { V, x: V ? X / V : 0 }; };
  let lo = 1.05, hi = 40; for (let i = 0; i < 30; i++) { const p = (lo + hi) / 2; if (2 * block(-half, half, -T, 0, p).V * RHO > massT) hi = p; else lo = p; } const p = (lo + hi) / 2;
  const stations = Array.from({ length: 25 }, (_, i) => { const u = -1 + i / 12, z = half * u, end = Math.abs(u) === 1; return { z: r2(z), deck: r2(Math.max(.3, B / 2 * fat(u, p * 1.6))), wl: r2(B / 2 * fat(u, p)), deckY: r2(fb * (u < -.6 ? 1 + (-.6 - u) * .9 : 1)), keelY: r2(end ? .3 : -T * Math.min(1, 6 * (1 - Math.abs(u)))), flat: 0, n: r2(n) }; });
  // 分艙
  const total = K.seg.reduce((/** @type {number} */ s, /** @type {any} */ q) => s + q[1], 0), edge = [-half * .985]; for (const q of K.seg) edge.push(r2(edge[edge.length - 1] + L * .985 * q[1] / total)); edge[0] = r2(edge[0]);
  /** @type {any[]} */ const C = [], seg = K.seg.map((/** @type {any} */ q, /** @type {number} */ i) => ({ id: q[0], perm: q[2], z0: edge[i], z1: edge[i + 1] })), at = (/** @type {string} */ k) => seg.findIndex((/** @type {any} */ q) => q.id === k);
  const put = (/** @type {any} */ c, a = 0, b = 1) => { const q = block(c.z0, c.z1, c.y0, c.y1, p, a, b), two = c.side === 'C' ? 2 : 1, V = q.V * two; C.push({ name: c.id, ...c, volM3: r2(V), xM: c.side === 'C' ? 0 : r2(q.x * (c.side === 'P' ? -1 : 1)), capT: r2(V * c.perm * RHO * .85), to: [] }); };
  const [s0, s1] = K.side ? K.side.map(at) : [0, -1], wing = K.wing ?? 0;
  seg.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
    const y0 = r2(-T * (Math.max(Math.abs(q.z0), Math.abs(q.z1)) > half * .8 ? .8 : 1)), c = { z0: q.z0, z1: q.z1, y0, y1: low, perm: q.perm }, split = K.rows?.includes(q.id);
    put({ id: split ? q.id + 'C' : q.id, side: 'C', ...c }, 0, split || (i >= s0 && i <= s1) ? 1 - wing : 1);
    if (split) for (const s of ['P', 'S']) put({ id: q.id + s, side: s, ...c }, 1 - wing, 1);
  });
  if (K.side) { const m = r2((seg[s0].z0 + seg[s1].z1) / 2); for (const s of ['P', 'S']) { put({ id: 'VF' + s, side: s, z0: seg[s0].z0, z1: m, y0: -T, y1: low, perm: .6 }, 1 - wing, 1); put({ id: 'VA' + s, side: s, z0: m, z1: seg[s1].z1, y0: -T, y1: low, perm: .6 }, 1 - wing, 1); } }
  const a = seg[2].z0, b = seg.at(-1).z0; for (const s of ['P', 'S']) put({ id: 'U' + s, side: s, z0: a, z1: b, y0: low, y1: r2(fb * .96), perm: .9 }); put({ id: 'UF', side: 'C', z0: edge[0], z1: a, y0: low, y1: r2(fb * 1.1), perm: .92 }); put({ id: 'UA', side: 'C', z0: b, z1: edge.at(-1), y0: low, y1: r2(fb * .96), perm: .92 });
  // 相鄰：上下前後碰得到，而且不是隔著中間那一排的左右兩舷
  const touch = (/** @type {any} */ c, /** @type {any} */ d) => { const dz = Math.min(c.z1, d.z1) - Math.max(c.z0, d.z0), up = c.id[0] === 'U', ud = d.id[0] === 'U'; if (dz < -.01) return false; if (up && ud) return true; if (up !== ud) return dz > .5 && (c.side === d.side || c.side === 'C' || d.side === 'C'); return c.side === d.side ? true : dz > .5 && (c.side === 'C' || d.side === 'C'); };
  for (const c of C) c.to = C.filter(d => d !== c && touch(c, d)).map(d => d.id);
  const small = L < 150, eng = seg.filter((/** @type {any} */ q) => /^(BO|E)/.test(q.id)), mags = type === 'cargo' ? (ammoT ? seg.filter((/** @type {any} */ q) => q.id[0] === 'H') : []) : seg.filter((/** @type {any} */ q) => /^(M\d|AV|AG)/.test(q.id)), cuts = edge.slice(1, -1);
  const box = (/** @type {string} */ k, /** @type {number} */ tons, kind = 'oil') => C.filter(c => c.id === k || (c.id.startsWith(k) && K.rows)).map(c => ({ id: c.id, z0: c.z0, z1: c.z1, side: c.side, tons: Math.round(tons / (K.rows ? 3 : 1)), kind }));
  const tanks = type === 'capital' ? [{ id: 'BO2', z0: seg[s0].z0, z1: seg[s1].z1, side: 'C', tons: Math.round(massT * .08), kind: 'oil' }] : type === 'carrier' ? [...box('AV', massT * .005, 'avgas'), ...box('AG', massT * .005, 'avgas')] : type === 'destroyer' ? [...box('B2', massT * .1), ...box('EO2', massT * .08)] : type === 'cargo' ? box('EO1', massT * .06) : K.rows.flatMap((/** @type {string} */ k) => box(k, massT * .11));
  const out = {
    id, schema: 1, from: { kind: 'generic', type }, estimated: ['stations', 'compartments', 'weights', 'magazines', 'tanks', 'gmM', 'rollSec', 'floodT', 'counterFloodMaxM3', 'innerBreach', 'clockScale'],
    lengthM: L, z0: -half, z1: half, beamWlM: B, draftM: T, massT, gmM: r2(K.gm * B), rollSec: r2(.8 * B / Math.sqrt(K.gm * B)), stations, compartments: C, cuts,
    segments: [{ id: '艏', z0: -half, z1: eng[0].z0 }, { id: '舯', z0: eng[0].z0, z1: eng.at(-1).z1 }, { id: '艉', z0: eng.at(-1).z1, z1: half }],
    weights: [{ z0: eng[0].z0, z1: eng.at(-1).z1, tons: Math.round(massT * .14) }, ...(K.armor ? [{ z0: seg[2].z0, z1: seg.at(-2).z0, tons: Math.round(massT * K.armor) }] : []), ...(K.rows || type === 'cargo' ? seg.filter((/** @type {any} */ q) => /^[HT]\d/.test(q.id)).map((/** @type {any} */ q, /** @type {number} */ _, /** @type {any[]} */ l) => ({ z0: q.z0, z1: q.z1, tons: Math.round((massT * .5 - ammoT) / l.length) })) : [])],
    spotWeights: [], turrets: [], tanks,
    magazines: mags.map((/** @type {any} */ q) => ({ id: q.id, z0: q.z0, z1: q.z1, turret: null, tons: Math.round(ammoT ? ammoT / mags.length : massT * K.mag), kind: q.id[0] === 'A' ? 'gas' : 'shell' })),
    openings: { '*': [[r2(fb * .62), .1], [r2(fb * .93), .35]], UF: [[r2(fb * .7), .1], [r2(fb * 1.05), .35]] },
    floodT: Math.round(massT * .22), capsizeDeg: 35, holdSec: 3, clockScale: 30, counterFloodMaxM3: Math.round(massT * K.cf), innerBreach: .2, burnPumpSec: 0,
    magazine: { direct: true, igniteBy: ['bomb', 'missile', 'shell-ap'], directHits: 3, fuseSec: 40, fire: true, burnSec: 100, capsize: false, tiltDeg: 120 }, classify: {},
    physics: { small: small ? r2(L / 263) : 0, ...(small && { sr: Math.max(.3, r2(L / 118.5)), snap: r2(Math.min(6, L * .044)) }), sinkY: r2(fb * .85), bombY: r2((low + fb * .96) / 2), hinge: r2(fb * .8), cfp: K.side ? 3 : 1, upl: small ? .25 : 1, bridge: [0, r2(fb * 2.5), r2(-L * .15)], funnel: [0, r2(fb * 2.5), 0], nsub: { UP: 4, US: 4, ...(K.side && { VFP: 2, VFS: 2, VAP: 2, VAS: 2 }) } },
    knobs: { torpY: r2(-T * .43), upA: .5, tdmg: K.tdmg, ...(small ? { torpA: 4, cfRate: 1, cutk: .12, upk: .05, leak: .0004, tcV: .5, Tf: 7, bhFail: 9, tear: 30, hinge: .05, rollZ: .05 } : { torpA: 9, cfRate: r2(massT * 2e-4) }) },
  };
  const P = makePhysics(toPhys(out)); P.init(null, []); /** @type {any} */ (out.knobs).kappa = r2(K.bend * massT * G * L / /** @type {any} */ (P.M).Msw); return out;   // 強度照船的大小給，不隨載重怎麼排變來變去
}
