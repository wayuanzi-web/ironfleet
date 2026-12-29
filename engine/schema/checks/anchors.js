// 接點：每一種開頭的位置寫法、必填、能寫哪幾格。場景的 anchors.json 與純海面段的 world.anchors 用同一套。
import { ANCHORS, OUTER_OK } from '../tables/index.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const point = (v, more = 0) => Array.isArray(v) && v.length >= 2 && v.length <= 2 + more && v.every(num);
const HOW = { at: '一個點 at [東, 北]', line: '一串點 line [[東, 北], …]，至少兩點', poly: '多邊形 poly [[東, 北], …]，至少三點' };
/** 多邊形自己的邊有沒有交叉 */
export function selfCross(poly) {
  const n = poly.length;
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
    const [a, b, c, d] = [poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n]];
    if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true;
  }
  return false;
}
export const kindOf = (name) => Object.keys(ANCHORS).find((k) => name.startsWith(k)) ?? null;
/** 這個接點碰得到的最遠的點，離中心幾公尺 */
export function reachOf(a) {
  return Math.max(0, ...(a.at ? [a.at] : a.line ?? a.poly ?? []).map(([x, y]) => Math.hypot(x, y) + (a.r ?? 0)));
}
export function checkAnchor(name, a, p, c) {
  const { report } = c;
  const kind = kindOf(name);
  if (!/^[a-z]+_[a-z0-9]+([_-][a-z0-9]+)*$/.test(name)) report.bad(p, '接點名要是「開頭字_代號」，全部小寫');
  if (!kind) return report.bad(p, `接點的開頭只收 ${Object.keys(ANCHORS).join(' ')}`);
  const d = ANCHORS[kind];
  c.object('接點', a, p);
  if (a === null || typeof a !== 'object') return undefined;
  const places = ['at', 'line', 'poly'].filter((k) => a[k] !== undefined);
  const [how] = places;
  const right = places.length === 1 && d.as.includes(how)
    && (how === 'at' ? point(a.at) : Array.isArray(a[how]) && a[how].length >= (how === 'line' ? 2 : 3) && a[how].every((x) => point(x, kind === 'lane_' ? 1 : 0)));
  if (!right) report.bad(p, `${d.what}的位置要寫 ${d.as.map((k) => HOW[k]).join('，或 ')}，只寫一種`);
  else if (how === 'poly' && selfCross(a.poly)) report.bad(`${p}.poly`, '多邊形的邊自己交叉了');
  if (d.as.length > 1 && how === 'at' && a.r === undefined) report.bad(`${p}.r`, '寫圓心 at 就要寫半徑 r');
  for (const k of d.must ?? []) if (a[k] === undefined) report.bad(`${p}.${k}`, `${kind} 必填`);
  for (const k of Object.keys(a)) if (!['at', 'line', 'poly', 'hdg', 'up', 'snap'].includes(k) && !(k in (d.more ?? {}))) report.bad(`${p}.${k}`, `${kind} 用不到這一格，能寫的是 ${Object.keys(d.more ?? {}).join('、') || '位置、hdg、up、snap'}`);
  return undefined;
}
/** 整份 anchors.json。terrain：同一個場景的 terrain.json，有才查出界 */
export function checkAnchorFile(j, terrain, c) {
  const { report } = c;
  c.object('接點檔', j, '');
  if (!j?.anchors || typeof j.anchors !== 'object') return;
  for (const [name, a] of Object.entries(j.anchors)) {
    const p = `anchors.${name}`;
    checkAnchor(name, a, p, c);
    // 這個接點自己寫錯了，先改它；位置算不出來
    if (!terrain || report.list.some((x) => x.level === 'bad' && (x.path === p || x.path.startsWith(`${p}.`)))) continue;
    const n = reachOf(a);
    const out = terrain.outer?.radiusM;
    if (n > terrain.radiusM * Math.SQRT2) {
      if (!out || n > out * Math.SQRT2) report.bad(p, `在場景外面：離中心 ${Math.round(n)} 公尺，場景半徑 ${out ?? terrain.radiusM}`);
      else if (!OUTER_OK.includes(kindOf(name))) report.bad(p, `在外圈；外圈只准放 ${OUTER_OK.join(' ')}`);
    }
    for (const x of a.links ?? []) if (!j.anchors[x.replace(/^@/, '')]) report.bad(`${p}.links`, `沒有接點 ${x}`);
  }
  for (const [name, list] of Object.entries(j.sets ?? {})) {
    if (j.anchors[name]) report.bad(`sets.${name}`, '和接點同名');
    for (const x of Array.isArray(list) ? list : []) if (!j.anchors[x]) report.bad(`sets.${name}`, `沒有接點 ${x}`);
  }
}
/** 凍結以後只准新增：少了、改了位置的列出來 */
export function frozenDiff(old, now) {
  if (!old?.frozen) return [];
  const bad = now.frozen ? [] : ['frozen 不可以改回 false'];
  for (const [name, a] of Object.entries(old.anchors)) {
    if (!now.anchors?.[name]) bad.push(`凍結以後少了接點 ${name}`);
    else if (JSON.stringify(a) !== JSON.stringify(now.anchors[name])) bad.push(`凍結以後改了接點 ${name}`);
  }
  return bad;
}
