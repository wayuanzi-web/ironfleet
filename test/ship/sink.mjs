// 沉法測試共用：真的船體檔與沉沒檔，直接叫船的行為（不開一整場，快很多），照落點打，跑到沉法定案。
import fs from 'node:fs';
import { makeShip } from '../../engine/ship/index.js';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { SHIPS } from './sea.mjs';

const read = (id, f) => JSON.parse(fs.readFileSync(new URL(`../../packs/pacific/units/${id}/${f}.json`, import.meta.url), 'utf8'));
export const TABLE = JSON.parse(fs.readFileSync(new URL('../../packs/common/rules/sink.json', import.meta.url), 'utf8'));
export const WEAPONS = {
  fish: { id: 'fish', class: 'torpedo', damage: { kind: 'underwater', holeM2: 9 } }, skimmer: { id: 'skimmer', class: 'missile', chargeKg: 220, damage: { kind: 'underwater', holeM2: 9 } },
  bomb: { id: 'bomb', class: 'bomb', chargeKg: 200, nearMiss: { withinM: 12, torpedoFrac: 1 } }, ap: { id: 'ap', class: 'shell', calMm: 460, chargeKg: 34 }, mg: { id: 'mg', class: 'gun', calMm: 20 },
};
/** 真的船；`x` 換兵器表的幾格 */
export const ship = (id, x = {}) => { const hull = read(id, 'hull'), sink = read(id, 'sink'), big = sink.massT > 20000; return { spec: { ...(big ? SHIPS.big : SHIPS.dd), id, tons: sink.massT, draft: sink.draftM, zones: hull.zones, size: hull.size, mounts: [], weapons: [], ...x }, sink }; };
export const flat = depth => ({ depth: () => depth, wind: (_x, _y, _z, o) => { o.x = o.y = o.z = 0; } });
/** 一筆傷害。`by`＝魚雷 fish、掠海飛彈 skimmer、近失 near、直擊 bomb、穿甲彈 ap、機槍 mg */
export function blow(by, at, x = {}) {
  const w = by === 'near' ? 'bomb' : by, k = { fish: 'underwater', skimmer: 'underwater', ap: 'pierce', mg: 'pierce' }[by] ?? 'blast', side = Math.sign(at[0]) || 1;
  const local = by === 'near' ? [side * 21.5, at[1], at[2]] : [...at];
  return { step: 0, tau: 0, target: 1, at: by === 'near' ? [local[0], 0, local[2]] : [...local], dir: [0, -1, 0], normal: [0, 1, 0], local, localDir: k === 'underwater' ? [-side, 0, 0] : [0, -1, 0], localNormal: k === 'underwater' ? [side, 0, 0] : [0, 1, 0], kind: k, power: { fish: 0, skimmer: 0, ap: 160, mg: 1 }[by] ?? 60, radiusM: k === 'blast' ? 15 : 0, penMm: k === 'pierce' ? (by === 'ap' ? 700 : 20) : null, holeM2: k === 'underwater' ? 9 : 0, igniteP: k === 'blast' ? 0.5 : 0, chargeKg: WEAPONS[w].chargeKg ?? 0, massKg: 0, fuelKg: 0, by: 9, side: 'blue', weapon: w, shot: 1, cause: WEAPONS[w].class, credit: 9, release: null, ...x };
}
/** 開一艘，照秒數走。回 { s, body, news, run(秒, 每步), hit(傷害) } */
export function boat({ spec, sink }, { tuned, initial = {}, depth = 5000, id = 1, kit = makeShip(), weapons = WEAPONS, carried = null, world = flat(depth) } = {}) {
  const tables = { units: { [spec.id]: spec }, sinks: { [spec.id]: sink }, sinkKinds: TABLE, weapons, hulls: {} };
  const it = { kit, tables, spec, world, n: 0, id, news: [], life: [], body: { pos: [0, 0, 0], vel: [0, 0, 0], rot: [0, 0, 0, 1], hdg: 0, aux: {}, news: [], zones: {}, sinkClass: null, also: [], sink: null },
    s: kit.create({ spec, at: [0, 0, 0], hdg: 0, speed: 0, initial, carried, tables, rng: [1, 2, 3, 4], step: 0, id, more: { sink: tuned } }),
    show() { const b = it.body, was = b.life; kit.pose(it.s, b); for (const e of b.news.splice(0)) it.news.push({ t: it.n / 60, ...e }); if (b.life !== was) it.life.push([it.n / 60, b.life, it.s.heel * 180 / Math.PI, it.s.trim * 180 / Math.PI]); },
    tick() { if (it.s.life !== 'gone') { it.s.t = it.n + 1; kit.step(it.s, { move: { throttle: 0, rudder: 0 } }, world, 0, 1); } if ((it.n + id) % 3 === 0) { kit.float(it.s, 3, world); it.show(); } it.n++; },
    run(sec, until) { for (let i = 0; i < sec * 60; i++) { it.tick(); if (until?.(it)) return true; } return false; }, hit(d) { it.s.t = it.n; const r = kit.hurt(it.s, { ...d, step: it.n }); it.show(); return r; },
    swap() { const j = JSON.parse(JSON.stringify(kit.save(it.s))); it.s = kit.restore(j, { spec, tables }); return j; } };
  it.show(); return it;
}
/** 照落點打到沉法定案 @param {any} what @param {any[]} hits `way()` 的 [秒, 種類, 位置] @param {string} [swap] 水下的那幾發換成哪一種武器 */
export function sinkBy(what, hits, { tuned, swap = 'fish', sec = 420, depth } = {}) {
  const b = boat(what, { tuned, depth }); let i = 0; b.run(sec, () => { while (i < hits.length && b.n / 60 >= hits[i][0]) { const [, kind, at] = hits[i++]; b.hit(blow(kind === 'bomb' ? 'bomb' : swap, at)); } return b.body.sinkClass !== null; }); return b;
}
