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
  const pad = openPad({ root, data, spec, settings, port: battle.port, gate: () => (spec.preset.includes('modern') ? 0.85 : null), attitude: () => ({ yaw: battle.me.yaw, pitch: battle.me.pitch }), onMiss: (w) => missed.push(w), onHint: (code, a) => hints.push(`${a}:${code}`), ...rest });
  return { pad, battle, spec, missed, hints, frame(dt = 1 / 60, t = performance.now() / 1000) { battle.advance(dt); pad.frame({ snap: battle.snapshot(), dt, alpha: 1 }, t); } };
}
