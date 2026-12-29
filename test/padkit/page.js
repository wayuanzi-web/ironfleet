// 瀏覽器裡開一個座位接假的仗。測試與展示頁共用；`base` 是 repo 根目錄的網址
import { openPad } from '../../engine/padkit/index.js';
import { expandSeat } from '../../engine/padkit/seat.js';
import { pseudo } from '../../engine/padkit/say.js';
import { openFake } from './fake.js';
export const SEATS = ['air/dive', 'air/escort-modern', 'air/escort', 'air/fighter', 'air/modern', 'air/torpedo', 'bomber/high', 'bomber/low', 'bomber/simple', 'infantry/rifle', 'ship/aa', 'ship/captain-night', 'ship/captain', 'ship/coast', 'ship/gunner-night', 'ship/gunner', 'sub/submerged', 'sub/surface-raid', 'tank/amphib', 'tank/medium', 'tank/spg'];
/** @param {string} base */
export async function loadAll(base) {
  const get = (f) => fetch(new URL(f, base)).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  const [a, c, l, type, classic, unified, words, ui, demo, ...seats] = await Promise.all(['engine/schema/pad/actions.json', 'engine/schema/pad/cells.json', 'engine/schema/pad/labels.json', 'engine/padkit/type.json', 'engine/padkit/layouts/classic.json', 'engine/padkit/layouts/unified.json', 'packs/common/lang/zh-TW/seats.json', 'packs/common/lang/zh-TW/ui.json', 'test/padkit/demo/text.json', ...SEATS.map((s) => `seats/${s}.json`)].map(get));
  return { files: Object.fromEntries(SEATS.map((s, i) => [s, seats[i]])), labels: l.labels, data: { actions: a.actions, cells: c.cells, type, layouts: { classic, unified }, lang: { ...words, ...ui, ...demo } } };
}
/** @param {any} all loadAll 的結果 @param {{ root: HTMLElement, seat: string, settings: any, fake?: any, fakeLang?: boolean }} o */
export function start(all, { root, seat, settings, fake = {}, fakeLang = false, ...rest }) {
  const spec = expandSeat(all.files, seat), battle = openFake({ spec, actions: all.data.actions, labels: all.labels, ...fake });
  const data = fakeLang ? { ...all.data, lang: pseudo(all.data.lang, all.data.type) } : all.data;
  const missed = [], hints = [];
  /** 最簡單的鏡頭：跟在後上方，只跟航向與俯仰 */
  const project = (p) => {
    const m = battle.me, c = [Math.sin(m.yaw), Math.cos(m.yaw)], dx = p[0] - m.x + c[0] * 60, dy = p[1] - m.y - 14, dz = p[2] - m.z - c[1] * 60;
    const side = dx * c[0 + 1] + dz * c[0], ahead = dx * c[0] - dz * c[1], q = m.pitch * 0.5, f = ahead * Math.cos(q) + dy * Math.sin(q), up = dy * Math.cos(q) - ahead * Math.sin(q);
    if (f < 1) return null;
    const w = root.clientWidth, h = root.clientHeight, k = w / 1.5;
    return [w / 2 + (side / f) * k, h / 2 - (up / f) * k];
  };
  const pad = openPad({ root, data, spec, settings, port: battle.port, gate: () => (spec.preset.includes('modern') ? 0.85 : null), attitude: () => ({ yaw: battle.me.yaw, pitch: battle.me.pitch }), project, nameOf: (type) => data.lang[`demo.${type}`], mains: () => [100], level: () => 'easy', onMiss: (w) => missed.push(w), onHint: (code, a) => hints.push(`${a}:${code}`), ...rest });
  return { pad, battle, spec, project, missed, hints, frame(dt = 1 / 60, t = performance.now() / 1000) { battle.advance(dt); pad.frame({ snap: battle.snapshot(), dt, alpha: 1 }, t); } };
}
