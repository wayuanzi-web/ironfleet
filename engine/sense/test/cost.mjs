// 量每步多久：滿名額 84 個、互相都看得到，接真的世界。只列出，不擋。node --max-semi-space-size=256 engine/sense/test/cost.mjs [跑幾次]
// `quiet`＝只看；`busy`＝每一隊都有命令、一直在開火。每一步取幾次裡最快的，去掉機器的雜訊
import { real, UNITS, eye, radar, quiet, group, setup } from './kit.js';
const T = setup().tables.weapons, GUN = { ...T.gun, maxM: 12000, rpm: 60, damage: { kind: 'blast', power: 0, radiusM: 0 } }, gun = { weapons: [{ weapon: 'gun', range: 12000 }], loadouts: {} };
const both = u => ({ ...u, sensors: [eye({ rangeM: 30000 }), radar()] }), units = Object.fromEntries(['hull', 'post', 'jet', 'track'].map(k => [k, both(UNITS[k])])), men = { ...UNITS.team, sensors: [eye({ rangeM: 3000 })] }, armed = Object.fromEntries(Object.entries({ ...units, team: men }).map(([k, u]) => [k, { ...u, ...gun }]));
const TARGET = { a: 'v', p: 'any', j: 'a', v: 'a', s: 'any' }, SQUADS = [['a', 'red', 'hull', [0, 0, 0], { count: 12, speed: 10 }], ['p', 'red', 'post', [2000, 0, 0], { count: 24 }], ['j', 'blue', 'jet', [0, 800, 9000], { count: 24, speed: 150 }], ['v', 'blue', 'track', [5000, 0, 0], { count: 12 }], ['s', 'blue', 'team', [7000, 0, 0], { count: 12 }]];
const groupsOf = busy => SQUADS.map(([id, side, unit, at, x]) => group(id, side, unit, at, { ...x, ...(busy ? { more: { ammo: { gun: 1e6 } }, order: { to: id, do: 'attack', target: TARGET[id] } } : quiet) }));
const out = {}, times = Number(process.argv[2] ?? 3);
for (const [name, land] of [['sea', false], ['land', true]]) for (const busy of [false, true]) {
  const best = new Float64Array(1800).fill(Infinity); let fired = 0, b;
  for (let k = 0; k < times; k++) { b = real({ units: busy ? armed : { ...units, team: men }, weapons: { gun: GUN }, groups: groupsOf(busy), env: { visibilityKm: 40, cloud: { baseM: 1000, topM: 2500, cover: 0.5, holes: 0 } } }, land, { marks: false }); b.step(300); b.drain(); fired = 0; for (let i = 0; i < best.length; i++) { const t = performance.now(); b.step(1); best[i] = Math.min(best[i], performance.now() - t); if (i % 60 === 59) for (const e of b.drain()) if (e.kind === 'fire') fired++; } }
  const l = [...best].sort((x, y) => x - y); out[`${name}-${busy ? 'busy' : 'quiet'}`] = { avg: +(l.reduce((x, y) => x + y) / l.length).toFixed(3), p99: +l[Math.floor(l.length * 0.99)].toFixed(3), worst: +l.at(-1).toFixed(3), fired, contacts: b.intel('blue').length + b.intel('red').length };
}
console.log(JSON.stringify(out, null, 1));
