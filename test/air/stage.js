// 瀏覽器裡開一場只有一架飛機的飛行：真的戰場核心＋真的海與天的查詢＋真的按鍵。觸控測試與試飛頁共用；`base` 是 repo 根目錄的網址
import { loadAll } from '../padkit/stage.js';
import { openPad } from '../../engine/padkit/index.js';
import { expandSeat } from '../../engine/padkit/seat.js';
import { ready } from '../../engine/schema/index.js';
import { makeCore } from '../../engine/core/index.js';
import { RULES, setup, WEAPONS } from '../../engine/core/test/fakes.js';
import { makeWorld } from '../../engine/world/index.js';
import { fixedWing } from '../../engine/air/index.js';
/** 四枚炸彈一共 1,800 公斤：和經典版自由飛行開場一樣重 */
const LOAD = { default: [{ store: 'bomb', count: 4 }] }, ARMS = { bomb: { class: 'bomb', massKg: 450 } };
/** @param {string} base */
export async function load(base) {
  const [pads, unit] = await Promise.all([loadAll(base), fetch(new URL('packs/common/units/fa18e/unit.json', base)).then((r) => r.json())]);
  return { pads, spec: { ...ready('unit', unit), loadouts: LOAD } };
}
export const ME = 1;
/** 組開場給世界的是弧度、當天第幾秒 */
const R = Math.PI / 180;
/** @param {any} all load 的結果 @param {{ at?: number[], hdg?: number, speed?: number, env?: any, assists?: string[], feel?: string }} [o] */
export function battle(all, { at = [0, 3000, 0], hdg = 0, speed = 230, env = {}, assists = ['pullup.auto'], feel = 'arcade' } = {}) {
  const kit = makeWorld({ terrain: null }), core = makeCore({ behaviors: { 'fixed-wing': fixedWing }, weapons: WEAPONS, world: kit, sense: { step() {} }, engine: '0', content: 'flight', marks: false });
  const s = setup({ env: { date: '2001-03-20', time: '15:40', timeSec: 56400, sea: 3, visibilityKm: 60, cloud: null, wind: [[0, 1.2, 8]], ...env }, world: { latLon: [15 * R, 165 * R], radiusKm: 400, bounds: {}, anchors: {} }, groups: [], tables: { units: { jet: all.spec }, weapons: ARMS, mode: { strike: {} } }, goal: { win: { t: 86400 }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, role: { start: { at, hdg, speed } } });
  const b = core.createBattle(s, RULES); b.sit({ unit: ME, seat: 'air', preset: 'modern', assists, turnFeel: feel }); return Object.assign(b, { kit, setup: s });
}
/** 接上按鍵 @param {any} all @param {any} b @param {any} o 多的照傳給 openPad */
export function pad(all, b, { root, settings, ...o }) {
  return openPad({ root, data: all.pads.data, spec: expandSeat(all.pads.files, 'air/modern'), settings, port: { act: (a, v, up) => b.act(a, v, up), why: (ref) => (ref === 'sys.pause' ? '' : b.why(ref)) }, gate: () => 0.85, nameOf: (t) => t, mains: () => [], level: () => 'easy', ...o });
}
/** 畫按鍵用的快照：核心只填模擬的鍵，暫停是外殼的，這裡補 @param {any} b */
export const seen = (b) => { const s = b.snapshot(); return { ...s, player: { ...s.player, keys: { ...s.player.keys, 'sys.pause': { why: '' } } } }; };
