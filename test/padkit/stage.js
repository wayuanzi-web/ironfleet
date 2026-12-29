// page.js 再加一具最簡單的鏡頭：抬頭顯示要知道敵人在畫面哪裡。測試與展示頁共用
import { loadAll as load, SEATS, start as open } from './page.js';
export { SEATS };
/** @param {string} base */
export async function loadAll(base) {
  const [all, words] = await Promise.all([load(base), fetch(new URL('test/padkit/demo/hud.json', base)).then((r) => r.json())]);
  Object.assign(all.data.lang, words);
  return all;
}
/** @param {any} all @param {any} o 和 page.js 的 start 一樣，多的照傳給 openPad */
export function start(all, o) {
  let g = null;
  /** 跟在後上方，只跟航向與俯仰 */
  const project = (p) => {
    if (!g) return null;
    const m = g.battle.me, c = [Math.sin(m.yaw), Math.cos(m.yaw)], dx = p[0] - m.x + c[0] * 60, dy = p[1] - m.y - 14, dz = p[2] - m.z - c[1] * 60;
    const side = dx * c[1] + dz * c[0], ahead = dx * c[0] - dz * c[1], q = m.pitch * 0.5, f = ahead * Math.cos(q) + dy * Math.sin(q), up = dy * Math.cos(q) - ahead * Math.sin(q);
    if (f < 1) return null;
    const w = o.root.clientWidth, h = o.root.clientHeight, k = w / 1.5;
    return [w / 2 + (side / f) * k, h / 2 - (up / f) * k];
  };
  g = open(all, { project, nameOf: (type) => all.data.lang[`demo.${type}`], mains: () => [100], level: () => 'easy', ...o });
  return { ...g, project };
}
