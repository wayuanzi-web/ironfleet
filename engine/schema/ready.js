// 檔案裡的寫法 → 引擎用的寫法：補上預設，角度換一次。整個遊戲只有這裡換角度。
//   人填的內容檔：度、順時針　模型產物（船體、沉沒檔）：弧度、向左　　引擎：弧度、順時針
// 帶 Deg 的格子換完改叫 Rad。補丁（patch、effect）裡的字照檔案的寫法，要先套完再來這裡。
import { OBJECTS, FORMATS, CONDITIONS, COMMANDS, COMMAND_ALL, COMMON, HITS, ACTIONS, ANCHORS, MOVES, DEG_PER_RAD, defaultOf } from './tables/index.js';
import { fits, byArms, isObj, clone } from './shape.js';
import { kindOf } from './checks/anchors.js';

const rad = (d) => d / DEG_PER_RAD;
/** 留著度的：和投射記錄（diveDeg、aspectDeg）、無雙的 fromDeg 比大小的門檻 */
const KEEP = { 標準俯衝: ['minDeg'], 投放條件: ['dive'], 條件: ['angleDeg'] };
/** 向左為正的，換成順時針為正；兩端的對調 */
const FLIP = {
  砲座位置: (o) => ({ ...o, yaw: neg(o.yaw), ...(o.arc && { arc: [neg(o.arc[1]), neg(o.arc[0])] }) }),
  // 只有繞上下那一軸轉的分左右；沿軸滑動的是公尺
  關節: (o) => (o.slide || !(o.axis[1] && !o.axis[0] && !o.axis[2]) ? o : { ...o, min: neg(o.max), max: neg(o.min), ...(o.base !== undefined && { base: neg(o.base) }) }),
};
const neg = (x) => (x === 0 ? 0 : -x);
const renamed = (k) => (k === 'deg' ? 'rad' : k.replace(/Deg$/, 'Rad'));
const angled = (t) => Boolean(t && (t.u === 'deg' || (Array.isArray(t.t) ? t.t.some(angled) : t.k !== 'o' && angled(t.t))));

/** 一組格子：[名稱 → 型別]。keep＝這幾格留著度 */
function fields(v, types, keep = []) {
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const t = types[k];
    if (!t || keep.includes(k)) out[k] = clone(x);
    else out[angled(t) ? renamed(k) : k] = turn(t, x);
  }
  return out;
}
const typesOf = (n) => Object.fromEntries(Object.entries(OBJECTS[n]).map(([k, [t]]) => [k, t]));
/** 沒寫的格子補上預設；預設是一句話的（「同 id」「武器的」）不補，由用的人照那一句做 */
function filled(n, v) {
  const out = { ...v };
  for (const [k, d] of Object.entries(OBJECTS[n])) if (out[k] === undefined) { const x = defaultOf(d); if (x !== undefined) out[k] = x; }
  return out;
}
const anchors = (v) => Object.fromEntries(Object.entries(v ?? {}).map(([name, a]) => {
  const d = ANCHORS[kindOf(name)];
  const more = Object.fromEntries(Object.entries(d?.more ?? {}).filter(([, x]) => x !== null));
  return [name, object('接點', { snap: d?.snap ?? 'ground', up: d?.up ?? 0, ...more, ...a })];
}));
const OWN = {
  世界: (v) => ({ ...fields(filled('世界', v), typesOf('世界')), ...(v.anchors && { anchors: anchors(v.anchors) }) }),
  接點檔: (v) => ({ ...filled('接點檔', v), anchors: anchors(v.anchors) }),
  動法: (v) => ({ ...v, params: Object.fromEntries(Object.entries(v.params).map(([k, x]) => [k, MOVES[v.kind][k][0] === '度／秒' ? rad(x) : x])) }),
};
function object(n, v) {
  if (OWN[n]) return OWN[n](v);
  const out = fields(filled(n, v), typesOf(n), KEEP[n]);
  return FLIP[n] ? FLIP[n](out) : out;
}
/** 一個值照型別換 */
export function turn(t, v) {
  if (v === null || v === undefined) return v;
  switch (t.k) {
    case 'num': return t.u === 'deg' && typeof v === 'number' ? rad(v) : v;
    case 'list': return v.map((x) => turn(t.t, x));
    case 'map': return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, turn(t.t, x)]));
    case 'tup': return v.map((x, i) => turn(t.t[i], x));
    case 'arms2': return byArms(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, turn(t.t, x)])) : turn(t.t, v);
    case 'or': { const x = t.t.find((y) => fits(y, v)); return x ? turn(x, v) : clone(v); }
    case 'o': return object(t.n, v);
    case 'spots': return Array.isArray(v) ? v.map((x) => (isObj(x) ? object('進場點', x) : clone(x))) : v;
    case 'cond': return condition(v);
    case 'order': return command(v);
    case 'action': return action(v);
    default: return clone(v);
  }
}
export function condition(v) {
  if (Array.isArray(v)) return v.map(condition);
  for (const k of ['all', 'any', 'of']) if (v[k]) return { ...v, [k]: v[k].map(condition) };
  if (v.not) return { not: condition(v.not) };
  const [k] = Object.keys(v);
  return { [k]: isObj(v[k]) ? fields(v[k], { ...COMMON, ...HITS, ...CONDITIONS[k].args }, KEEP.條件) : v[k] };
}
export const command = (v) => fields(v, { ...COMMAND_ALL, ...COMMANDS[v.do].args });
export function action(v) {
  const [k] = Object.keys(v).filter((x) => ACTIONS[x]);
  return fields(v, { ...ACTIONS[k].beside, [k]: ACTIONS[k].value });
}
/** 一份已經查過的檔 → 引擎用的。要變體的先用 withVariant 合併好 */
export function ready(format, j) {
  if (!FORMATS[format]) throw new Error(`沒有格式 ${format}`);
  return object(FORMATS[format], j);
}
