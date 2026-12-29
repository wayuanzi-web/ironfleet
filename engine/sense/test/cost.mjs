// 量感測每步多久：滿名額 84 個、互相都看得到，接真的世界。node --max-semi-space-size=256 engine/sense/test/cost.mjs
import { real, UNITS, eye, radar, quiet, group } from './kit.js';
const both = u => ({ ...u, sensors: [eye({ rangeM: 30000 }), radar()] }), units = Object.fromEntries(['hull', 'post', 'jet', 'track'].map(k => [k, both(UNITS[k])])), men = { ...UNITS.team, sensors: [eye({ rangeM: 3000 })] };
const groups = [group('a', 'red', 'hull', [0, 0, 0], { count: 12, speed: 10, ...quiet }), group('p', 'red', 'post', [2000, 0, 0], { count: 24, ...quiet }), group('j', 'blue', 'jet', [0, 800, 9000], { count: 24, speed: 150, ...quiet }), group('v', 'blue', 'track', [5000, 0, 0], { count: 12, ...quiet }), group('s', 'blue', 'team', [7000, 0, 0], { count: 12, ...quiet })];
const out = {}; for (const [name, land] of [['sea', false], ['land', true]]) {
  const b = real({ units: { ...units, team: men }, groups, env: { visibilityKm: 40, cloud: { baseM: 1000, topM: 2500, cover: 0.5, holes: 0 } } }, land, { marks: false }); b.step(300); const T = []; for (let i = 0; i < 1800; i++) { const t = performance.now(); b.step(1); T.push(performance.now() - t); } T.sort((x, y) => x - y); out[name] = { avg: T.reduce((x, y) => x + y) / T.length, p99: T[Math.floor(T.length * 0.99)], worst: T.at(-1), contacts: b.intel('blue').length + b.intel('red').length };
}
console.log(JSON.stringify(out));
