// 世界讀得懂組開場給的資料：時刻、經緯度、接點方向。先驗存下來的一份；repo 裡有組開場的程式就再現組一次，兩邊用同一套規則。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWorld, skyOf } from '../../engine/world/index.js';
import { days, newSky, skyAt } from '../../engine/world/sky.js';
import { battle } from '../../engine/world/test/island.js';
import { build, REAL } from './setup.mjs';

const D = Math.PI / 180, saved = JSON.parse(readFileSync(new URL('setup.json', import.meta.url), 'utf8')), fresh = await build();
const open = (/** @type {any} */ x, /** @type {any} */ kit = makeWorld()) => { const b = battle(), live = { ...b.live, areas: x.setup.world.areas }; return kit.create({ setup: x.setup, live, env: structuredClone(x.setup.env), step: () => 0 }); };
/** 檔案的［東, 北］問得到，南北翻過來的那一點問不到 */
function anchors(/** @type {any} */ x) {
  const w = open(x); let n = 0; for (const [id, a] of Object.entries(x.raw.anchors)) {
    const r = a.r ?? 0, p = r ? a.at : a.poly ? null : a.line && a.w ? a.line[0].map((/** @type {number} */ v, /** @type {number} */ i) => (v + a.line[1][i]) / 2) : null; if (!p) continue;
    n++; assert.ok(w.inArea(id, p[0], -p[1]), `${x.name} ${id}`); if (r) { assert.ok(w.inArea(`@${id}`, p[0], -p[1] - r * .9) && !w.inArea(id, p[0], -p[1] - r * 1.1), `${x.name} ${id} 大小`); if (Math.abs(p[1]) > r) assert.ok(!w.inArea(id, p[0], p[1]), `${x.name} ${id} 南北反了`); }
  } return n;
}
/** 太陽在檔案寫的那個時刻、那個地方該在的位置；不是中午的，也要和中午不同 */
function clock(/** @type {any} */ x) {
  const { date, time, latLon } = x.raw, [h, m] = time.split(':').map(Number), at = (/** @type {number} */ t) => skyAt(days(date), t, latLon[0], latLon[1], newSky()), got = skyOf(x.setup.env, makeWorld().latLon(x.setup), 0, newSky()), want = at(h + m / 60);
  got.sun.dir.forEach((v, i) => assert.ok(Math.abs(v - want.sun.dir[i]) < 1e-9, `${x.name} ${time}`)); assert.ok(Math.acos(Math.min(1, at(12).sun.dir.reduce((s, v, i) => s + v * got.sun.dir[i], 0))) > 15 * D, `${x.name} 被當成中午`);
  const hour = h + m / 60; assert.equal(got.sun.dir[0] > 0, hour < 12, `${x.name}：上午太陽在東邊`); const light = open(x).light(0, 20, 0); if (hour > 7 && hour < 17) assert.equal(light, 1); if (hour > 20 || hour < 4) assert.ok(light < .2, `${x.name} ${light}`);
}
for (const [say, list] of /** @type {[string, any[] | null][]} */ ([['存下來的一份', saved], ['現組的', fresh]])) {
  const skip = list ? false : 'repo 裡還沒有組開場的程式';
  test(`${say}：接點在檔案寫的那一邊，南北沒有反`, { skip }, () => { let n = 0; for (const x of list ?? []) n += anchors(x); assert.ok(n >= 6, String(n)); });
  test(`${say}：時刻、經緯度照檔案，不是一律中午`, { skip }, () => { const l = list ?? []; for (const x of l) clock(x); assert.ok(l.length >= 5 && new Set(l.map(x => x.raw.time)).size >= 4); });
  test(`${say}：真的場景，每一個寫了水深的泊位都在水裡，而且夠深`, { skip }, () => {
    const dir = new URL(`../../packs/${REAL[1]}/terrain/${REAL[0]}/`, import.meta.url), kit = makeWorld({ terrain: { info: JSON.parse(readFileSync(new URL('terrain.json', dir), 'utf8')), height: new Uint8Array(readFileSync(new URL('height.bin', dir))).buffer, png: readFileSync(new URL('ground.png', dir)) } });
    const x = (list ?? []).find(y => y.scene === REAL[0]), w = open(x, kit); let n = 0, off = 0; for (const [id, a] of Object.entries(x.setup.world.anchors)) if (id.startsWith('moor_') && a.m < 0) { n++; assert.ok(w.depth(a.at[0], a.at[2]) > -a.m - 1.5, `${id} 深 ${w.depth(a.at[0], a.at[2])}，要 ${-a.m}`); assert.equal(w.ground(a.at[0], a.at[2]), 'water'); if (w.depth(a.at[0], -a.at[2]) < -a.m - 1.5) off++; }
    assert.ok(n >= 20 && off >= 5, `${n} 個泊位，翻過來有 ${off} 個不對`);
  });
}
test('沒給時刻、日期、經緯度，或給了檔案的寫法（"08:00"、度），開場就丟例外，不猜', () => {
  const x = saved[0], go = (/** @type {any} */ env, /** @type {any} */ world = {}) => () => open({ setup: { ...x.setup, env: { ...x.setup.env, ...env }, world: { ...x.setup.world, ...world } } });
  assert.doesNotThrow(go({})); assert.doesNotThrow(go({ timeSec: 0 })); for (const e of [{ timeSec: undefined }, { timeSec: undefined, time: '08:00' }, { timeSec: '08:00' }, { timeSec: null }, { date: undefined }]) assert.throws(go(e), /timeSec/, JSON.stringify(e));
  for (const latLon of [undefined, null, [11.5, 126.3], [.2]]) assert.throws(go({}, { latLon }), /latLon/, JSON.stringify(latLon));
});
