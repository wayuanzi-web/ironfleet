// 測試用的假島：一座直徑 400 公尺的圓島、一座丘、一圈礁、一條斜路、一段平的跑道、一道牆。每一個數字都是手算得出來的
'use strict';
const V = require('../lib/verify.js');
const { proxy } = require('../lib/proxy.js');

const circle = (r, k = 72) => Array.from({ length: k }, (_, i) => [Math.round(Math.sin((i / k) * 2 * Math.PI) * r * 10) / 10, Math.round(Math.cos((i / k) * 2 * Math.PI) * r * 10) / 10]);
const need = () => ({
  schema: 1, note: '測試', origin: [-9, 160], radiusM: 400, outerRadiusM: 1200, seaM: -20, tides: { normal: 0, low: -0.5 },
  islands: [{ id: 'main', poly: circle(200), beachM: 12, beachH: 1.2, landM: 40, landH: 3, reef: { w: 60, m: -0.9, edgeM: 60 } }],
  hills: [{ id: 'hill', at: [-80, 0], r: 60, topM: 28 }],
  strokes: [
    { do: 'level', id: 'ramp', line: [[60, -60, 3], [120, -60, 9]], w: 12, blendM: 6, why: '斜路', src: '測試' },
    { do: 'level', id: 'strip', line: [[-60, 110, 3], [90, 110, 3]], w: 24, why: '跑道', src: '測試' },
    { do: 'level', id: 'wall', line: [[100, 40, 4.5], [140, 40, 4.5]], w: 3, blendM: 1, why: '海堤', src: '測試' },
    { do: 'paint', id: 'strip-top', line: [[-60, 110], [90, 110]], w: 20, ground: 'concrete', why: '跑道', src: '測試' },
  ],
  zones: [{ id: 'base', tag: 'military', poly: [[-200, -200], [200, -200], [200, 200], [-200, 200]] }],
  buildings: [{ id: 'hut', at: [60, 20], size: [8, 14, 4] }, { id: 'depot', at: [40, -110], size: [10, 10, 5] }, { id: 'jetty', at: [0, 215], size: [5, 40, 2.1] }],
  scatter: [{ id: 'palm', part: 'p', shape: 'palm', per10k: 40, sizeM: [7, 12], ground: ['grass'], collide: 'line', why: '樹' }],
  anchors: {
    beach_east: { at: [199, 0], hdg: 270, w: 60 }, area_mid: { at: [0, 0], r: 15 }, gun_flat: { at: [0, 40], hdg: 90 }, gun_south: { at: [0, -150], hdg: 180 }, rwy_main: { line: [[-60, 110], [90, 110]], w: 20 }, wall_sea: { line: [[102, 40], [138, 40]] },
    pier_north: { line: [[0, 196], [0, 234]], w: 5, deckM: 1.2 }, tgt_depot: { at: [40, -110], prop: 'depot' }, depth_reef: { at: [230, 0], m: -0.9 }, spawn_boat: { at: [330, 0], snap: 'water' }, spawn_ship: { at: [900, 100], snap: 'water' }, lane_in: { line: [[330, 0], [280, 0]] }, lane_land: { line: [[180, 0], [100, 0], [20, 0]] },
  },
  sets: { guns_all: ['gun_flat', 'gun_south'] }, paths: { lane_in: 'boat', lane_land: 'tank' },
});
// change(需求表) 可以先改一點再做
function island(change = () => {}) { const n = need(); change(n); const r = proxy(n, { id: 'example-1944', target: 5, refs: { sources: {}, credits: [] } }); return { ...r, world: V.world({ id: 'example-1944', params: r.s.params, anchors: r.s.anchors, terrain: r.b.terrain, buffer: r.b.buffer, seaM: -20 }) }; }
module.exports = { need, island };
