// 檔案裡的寫法 → 引擎用的寫法：補上預設，角度換一次。整個遊戲只有這裡換角度。
//   人填的內容檔：度、順時針　模型產物（船體、沉沒檔）：弧度、向左　　引擎：弧度、順時針
// 帶 Deg 的格子換完改叫 Rad。補丁（patch、effect 裡的 set、add）裡的字照檔案的寫法，要先套完再來這裡。
import { OBJECTS, FORMATS, CONDITIONS, COMMANDS, COMMAND_ALL, COMMON, HITS, ACTIONS, ANCHORS, MOVES, DEG_PER_RAD, defaultOf } from './tables/index.js';
import { fits, byArms, isObj, clone } from './shape.js';
import { kindOf } from './checks/anchors.js';

const rad = (d) => d / DEG_PER_RAD;
/** 留著度的：和投射記錄（diveDeg、aspectDeg）、無雙的 fromDeg 比大小的門檻 */
const KEEP = { 標準俯衝: ['minDeg'], 投放條件: ['dive'], 條件: ['angleDeg', 'atLeast'] }; // 條件的 atLeast 只有 heel 是角度，核心拿度比
/** 向左為正的，換成順時針為正；兩端的對調 */
const FLIP = {
  砲座位置: (o) => ({ ...o, yaw: neg(o.yaw), ...(o.arc && { arc: [neg(o.arc[1]), neg(o.arc[0])] }) }),
  // 只有繞上下那一軸轉的分左右；沿軸滑動的是公尺
  關節: (o) => (o.slide || !(o.axis[1] && !o.axis[0] && !o.axis[2]) ? o : { ...o, min: neg(o.max), max: neg(o.min), ...(o.base !== undefined && { base: neg(o.base) }) }),
};
const neg = (x) => (x === 0 ? 0 : -x);
const renamed = (k) => (k === 'deg' ? 'rad' : k.replace(/Deg$/, 'Rad'));
const angled = (t) => Boolean(t && (t.u === 'deg' || (Array.isArray(t.t) ? t.t.some(angled) : t.k !== 'o' && angled(t.t))));

/** 一組格子：[名稱 → 型別]。keep＝這幾格留著度；x＝位置與接點怎麼換，沒給就留著檔案的寫法 */
function fields(v, types, keep = [], x) {
  const out = {};
  for (const [k, y] of Object.entries(v)) {
    const t = types[k];
    if (!t || keep.includes(k)) out[k] = clone(y);
    else out[angled(t) ? renamed(k) : k] = turn(t, y, x);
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
const anchors = (v, x) => Object.fromEntries(Object.entries(v ?? {}).map(([name, a]) => {
  const d = ANCHORS[kindOf(name)];
  const more = Object.fromEntries(Object.entries(d?.more ?? {}).filter(([, x]) => x !== null));
  const out = object('接點', { snap: d?.snap ?? 'ground', up: d?.up ?? 0, ...more, ...a });
  return [name, x ? x.anchor(out) : out];
}));
const OWN = {
  世界: (v, x) => ({ ...fields(filled('世界', v), typesOf('世界'), [], x), ...(v.anchors && { anchors: anchors(v.anchors, x) }) }),
  接點檔: (v, x) => ({ ...filled('接點檔', v), anchors: anchors(v.anchors, x) }),
  // 一開始就有的、時間表才放的，都走這裡
  遮蔽區: (v, x) => { const out = fields(filled('遮蔽區', v), typesOf('遮蔽區'), [], x); return x ? x.area(out, v) : out; },
  動法: (v) => ({ ...v, params: Object.fromEntries(Object.entries(v.params).map(([k, x]) => { const [unit] = MOVES[v.kind][k]; return unit === '度' ? [k.replace(/Deg$/, 'Rad'), rad(x)] : [k, unit === '度／秒' ? rad(x) : x]; })) }),
};
function object(n, v, x) {
  if (OWN[n]) return OWN[n](v, x);
  const out = fields(filled(n, v), typesOf(n), KEEP[n], x);
  return FLIP[n] ? FLIP[n](out) : out;
}
const PLACES = ['pos', 'poss', 'path', 'spots', 'anchor'];
/** 一個值照型別換。x＝placer() 給的：把位置換成座標，組開場時才給 */
export function turn(t, v, x) {
  if (v === null || v === undefined) return v;
  if (t.k === 'spots' && Array.isArray(v)) return v.flatMap((y) => (isObj(y) ? [{ ...(x && x.hdgOf(y.at)), ...object('進場點', y, x) }] : !x ? [clone(y)] : typeof y === 'string' ? x.place('spots', y) : [{ at: x.place('pos', y) }]));
  if (x && PLACES.includes(t.k)) return x.place(t.k, v);
  switch (t.k) {
    case 'num': return t.u === 'deg' && typeof v === 'number' ? rad(v) : v;
    case 'list': return v.map((y) => turn(t.t, y, x));
    case 'map': return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, turn(t.t, y, x)]));
    case 'tup': return v.map((y, i) => turn(t.t[i], y, x));
    case 'arms2': return byArms(v) ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, turn(t.t, y, x)])) : turn(t.t, v, x);
    case 'or': { const u = t.t.find((y) => fits(y, v)); return u ? turn(u, v, x) : clone(v); }
    case 'o': return object(t.n, v, x);
    case 'cond': return condition(v, x);
    case 'order': return command(v, x);
    case 'action': return action(v, x);
    // 選項的效果：補丁與跳步照檔案的寫法，命令與時間表的動作要換
    case 'effect': return v.map((y) => ('set' in y || 'add' in y || 'remove' in y || 'goto' in y ? clone(y) : isObj(y.order) && y.group !== undefined ? { ...clone(y), order: command(y.order, x) } : action(y, x)));
    default: return clone(v);
  }
}
export function condition(v, x) {
  if (Array.isArray(v)) return v.map((y) => condition(y, x));
  for (const k of ['all', 'any', 'of']) if (v[k]) return { ...v, [k]: v[k].map((y) => condition(y, x)) };
  if (v.not) return { not: condition(v.not, x) };
  const [k] = Object.keys(v);
  return { [k]: isObj(v[k]) ? fields(v[k], { ...COMMON, ...HITS, ...CONDITIONS[k].args }, KEEP.條件, x) : v[k] };
}
export const command = (v, x) => fields(v, { ...COMMAND_ALL, ...COMMANDS[v.do].args }, [], x);
export function action(v, x) {
  const [k] = Object.keys(v).filter((y) => ACTIONS[y]);
  return fields(v, { ...ACTIONS[k].beside, [k]: ACTIONS[k].value }, [], x);
}
/** 一份已經查過的檔 → 引擎用的。要變體的先用 withVariant 合併好 */
export function ready(format, j) {
  if (!FORMATS[format]) throw new Error(`沒有格式 ${format}`);
  return object(FORMATS[format], j);
}
/** 只換其中一種物件（欄位表裡的名稱），位置照 x 換成座標 */
export const readyPart = (name, v, x) => object(name, v, x);
/** 同上，但沒寫的格子不補預設：疊在別的東西上面用 */
export const readySome = (name, v, x) => fields(v, typesOf(name), KEEP[name], x);
