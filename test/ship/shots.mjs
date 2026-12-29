// 浮沉測試共用：打法（大和十種沉法的落點、亂打）、照打法打一局、看是哪一種沉法。只給測試用；正式的沉法表是 1-7b 的。
import fs from 'node:fs';
export const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
export const classic = (id) => read(`classic/${id}.json`);
/** 經典版遊戲裡用的那一組旋鈕 */
export const game = (id) => { const s = classic(id); return { ...s, knobs: { ...s.knobs, ...s.game }, magazine: { capsize: id === 'bb' } }; };
export const unit = (id) => read(`../../packs/pacific/units/${id}/sink.json`);
export const dice = (seed) => { let s = seed % 2147483647 || 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) f(); return f; };

const AIM = { bow: [-95, -75], mid: [3, -25, 33], stern: [90, 70] };
/** 十種：[部位, 舷][]，每發隔幾秒 */
const WAYS = {
  'cap-left': [Array(4).fill(['mid', -1]), 6], 'cap-right': [Array(4).fill(['mid', 1]), 6], stern: [Array(6).fill(['stern', -1]), 6], stern2: [[1, 2, 3].flatMap(() => [['stern', -1], ['stern', 1]]), 4],
  'capsize-explode': [[['bow', -1], ...Array(4).fill(['mid', -1]), ['mid', 1]], 6], even: [['bow', 'stern', 'mid', 'bow', 'stern'].flatMap((p) => [[p, -1], [p, 1]]), 2], bow: [[1, 2, 3].flatMap(() => [['bow', -1], ['bow', 1]]), 4],
};
/** 一局的命中：[秒, 種類, [右, 上, 後]]。scale＝船比大和短幾成 */
export function way(name, rnd, { beam = 18.5, scale = 1, mags = [] } = {}) {
  const m = /^magazine-(\d)$/.exec(name); const off = () => (rnd() - 0.5) * 12;
  if (m) { const [x, y, z] = mags[m[1] - 1]; return Array.from({ length: 3 }, (_, i) => [i * 2, 'bomb', [x + off() / 3, y, z + off()]]); }
  const [list, gap] = WAYS[name]; const n = { bow: 0, mid: 0, stern: 0 }; const pair = new Set(list.map((x) => x[1])).size > 1 && name !== 'capsize-explode';
  return list.map(([p, side], i) => { const k = pair ? Math.floor(n[p]++ / 2) : n[p]++; return [i * gap, 'torpedo', [side * beam, -3, (AIM[p][k % AIM[p].length]) * scale + off()]]; });
}
export const TEN = ['cap-left', 'cap-right', 'stern', 'stern2', 'capsize-explode', 'even', 'bow', 'magazine-1', 'magazine-2', 'magazine-3'];
/** 亂打 lo～hi 枚，專挑邊緣 */
export const wild = (rnd, half, beam, lo, hi, bombs = 0.2) => { let t = 0; const same = rnd() < 0.6; const s0 = rnd() < 0.5 ? -1 : 1; return Array.from({ length: lo + Math.floor(rnd() * (hi - lo + 1)) }, () => { const at = [(same ? s0 : rnd() < 0.5 ? -1 : 1) * beam, -3, (rnd() - 0.5) * 1.6 * half]; const h = [t, rnd() < bombs ? 'bomb' : 'torpedo', at]; t += 2 + rnd() * 20; return h; }); };

/** 打一發。經典版的魚雷深度與破口用那艘船的旋鈕 */
export function shoot(flood, s, kind, [x, y, z]) {
  if (kind === 'bomb' || kind === 'missile') { flood.hole(s, { local: [x, y, z], kind: 'deck' }); flood.fire(s, { local: [x, y, z], by: kind }); return flood.strike(s, { by: kind, local: [x, y, z] }); }
  flood.hole(s, { local: [x, 1.6, z], kind: kind === 'near' ? 'near' : 'underwater' }); return null;
}
/** 打一局：沉不沉、幾秒進入沉沒中、哪一種沉法 */
export function play(flood, sink, tuned, hits, { sec = 420, depth = 5000, stagger = 0, keep = false } = {}) {
  const hz = flood.hz; const s = flood.create(sink, tuned); const news = []; let i = 0; let max = 0; const p = {};
  for (let n = 0; n < stagger; n++) flood.step(s, depth);
  for (let n = 0; n < sec * hz; n++) {
    while (i < hits.length && n / hz >= hits[i][0] - 1e-9) { shoot(flood, s, hits[i][1], hits[i][2]); i++; }
    flood.step(s, depth); if (s.news.length) news.push(...s.news.splice(0).map((x) => ({ ...x, t: n / hz })));
    flood.pose(s, p); max = Math.max(max, Math.abs(p.heel)); if (s.dyingAt >= 0) break;
  }
  const out = { sinks: s.dyingAt >= 0, sec: s.dyingAt, last: hits.at(-1)[0], heelDeg: (p.heel * 180) / Math.PI, trimDeg: (p.trim * 180) / Math.PI, floodT: p.floodT, maxHeelDeg: (max * 180) / Math.PI, news, ...(keep && { s }) };
  if (out.sinks) { const a = flood.ahead(s, depth); while (!flood.advance(a, 200)); out.facts = a.facts; }
  out.class = out.sinks ? classOf(sink, hits, out, a0(news)) : 'afloat'; return out;
}
const a0 = (news) => news.find((n) => n.kind === 'cookoff');
/** 手冊4 3.7 沉法共用表的簡化版：只夠比兩種跑法一不一樣 */
function classOf(sink, hits, r, boom) {
  const f = r.facts; const half = sink.stations.at(-1).z; const w = hits.filter((h) => h[1] !== 'bomb' && h[1] !== 'missile').map((h) => h[2]); const L = w.filter((h) => h[0] < 0).length; const R = w.length - L; const far = half * 0.4;
  if (boom) return `magazine-${sink.magazines.findIndex((m) => m.id === boom.magazine) + 1}`; if (r.news.some((n) => n.kind === 'break' || n.kind === 'crack')) return 'break';
  if (L >= 5 && L >= 2 * R && w[0][2] < -far && f.capsizeIn >= 0 && f.side === 'port' && f.magazineIn > f.capsizeIn) return 'capsize-explode'; if (w.filter((h) => h[2] > far).length > w.length / 2) return 'stern';
  if (r.trimDeg <= -2 && Math.abs(r.heelDeg) < 5) return 'bow'; if (Math.abs(L - R) <= 1 && Math.abs(r.heelDeg) < 5 && Math.abs(r.trimDeg) < 2 && r.maxHeelDeg < 10) return 'even';
  const h = Math.abs(r.heelDeg) >= 5 ? r.heelDeg : f.side === 'port' ? -9 : f.side ? 9 : 0; return h < 0 ? 'cap-left' : h > 0 ? 'cap-right' : 'none';
}
/** 長的那一套只在每日全套跑；自己要跑寫 FULL=1 */
export const FULL = process.env.GITHUB_WORKFLOW === 'check-full' || !!process.env.FULL;
/** 同一批局用兩種步長各打一次：沉不沉不同幾局、沉法不同幾成、時間最多差幾秒 */
export function compare(A, B, sink, list) {
  const r = { games: list.length, sunk: 0, differ: 0, way: 0, sec: 0 };
  for (const h of list) { const a = play(A, sink, {}, h); const b = play(B, sink, {}, h); if (a.sinks !== b.sinks) { r.differ++; continue; } if (!a.sinks) continue; r.sunk++; if (a.class !== b.class) r.way++; r.sec = Math.max(r.sec, Math.abs(a.sec - b.sec)); }
  return r;
}
