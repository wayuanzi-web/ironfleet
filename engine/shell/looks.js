// 核心不管的那幾顆鍵：暫停、大地圖、看哪裡。座位檔有寫的才給；核心自己填了的不蓋。這些都不進模擬，也不影響結果。
import { binds, splitRef } from '../padkit/seat.js';
/** @typedef {import('../public.d.ts').SeatSpec} SeatSpec */
/** @typedef {import('../public.d.ts').Snapshot} Snapshot */
/** @typedef {import('../public.d.ts').KeyState} KeyState */
/** @typedef {import('../public.d.ts').SeatLook} SeatLook */
/** 按一下看那邊，再按一下回來 */
const SIDES = /** @type {const} */ (['target', 'fore', 'port', 'starboard']);
const MINE = /^(sys\.(pause|map)|view\.)/;
/** 這個動作歸外殼管 @param {string} ref */
export const mine = (ref) => MINE.test(ref);

/** @param {{ spec: SeatSpec, goto: (view: string) => void, view: () => string, has?: (view: string) => boolean }} o `has`＝這個單位有那個畫面要的裝備嗎，沒給當作都有 */
export function makeLooks({ spec, goto, view, has = () => true }) {
  const refs = new Set(), sight = (spec.sight ?? []).filter((v) => has(v) && spec.views.some((x) => x.id === v)), home = spec.startView ?? spec.views[0]?.id ?? 'main';
  for (const keys of [spec.keys, ...Object.values(spec.phases), ...spec.views.map((v) => v.keys ?? {})]) for (const bind of Object.values(keys)) if (bind) for (const b of binds(bind)) { const { id } = splitRef(b.do); if (mine(id)) refs.add(id); }
  let map = false, key = /** @type {SeatLook['key']} */ (null), yaw = 0, pitch = 0, held = false, target = false;
  const nextSight = () => sight[(sight.indexOf(view()) + 1) % sight.length];

  /** 能不能按；`none`＝這個座位沒有 @param {string} ref */
  function why(ref) {
    const { id } = splitRef(ref);
    if (id === 'sys.pause') return '';
    if (!refs.has(id)) return 'none';
    if (id === 'view.sight') return sight.length > 1 ? '' : 'none';
    return id === 'view.target' && !target ? 'no-target' : '';
  }
  return {
    why,
    /** @param {string} ref @param {unknown} [v] @param {true} [up] @returns {string} */
    act(ref, v, up) {
      const { id } = splitRef(ref), no = up ? '' : why(id); if (no) return no;
      if (id === 'sys.map' && !up) map = v === 'open' ? true : v === 'shut' ? false : !map;
      else if (id === 'view.sight' && !up) { key = null; goto(typeof v === 'string' && sight.includes(v) ? v : nextSight()); }
      else if (id === 'view.home' && !up) { key = null; yaw = pitch = 0; held = false; if (view() !== home) goto(home); }
      else if (id === 'view.aft') key = up ? null : 'aft';
      else if (!up) { const side = SIDES.find((x) => id === `view.${x}`); if (side) key = key === side ? null : side; }
      return '';
    },
    /** 手指拖畫面 @param {number} y @param {number} p @param {boolean} end */
    drag(y, p, end) { yaw = end ? 0 : y; pitch = end ? 0 : p; held = !end; },
    /** 現在看哪裡，給座位的鏡頭 @returns {SeatLook} */ get look() { return { yaw, pitch, held, key }; },
    /** 快照加上這幾顆的樣子，給畫按鍵的看 @param {Snapshot} snap @returns {Snapshot} */
    show(snap) {
      target = !!snap.player.target; if (!target && key === 'target') key = null;
      const keys = /** @type {Record<string, KeyState>} */ ({});
      for (const id of refs) keys[id] = { why: why(id), ...(id === 'sys.map' && { on: map, next: map ? 'shut' : 'open' }), ...(id === 'view.sight' && sight.length > 1 && { at: nextSight(), next: nextSight() }), ...((id === 'view.aft' || SIDES.some((x) => id === `view.${x}`)) && { on: key !== null && id === `view.${key}` }) };
      return { ...snap, player: { ...snap.player, keys: { ...keys, 'sys.pause': { why: '' }, ...real(snap.player.keys) } } };
    },
  };
}
/** 核心真的有填的（不是 `none`） @param {Snapshot['player']['keys']} keys */
const real = (keys) => Object.fromEntries(Object.entries(keys).filter(([k, v]) => !mine(k) || (v && v.why !== 'none')));
/** @typedef {ReturnType<typeof makeLooks>} Looks */
