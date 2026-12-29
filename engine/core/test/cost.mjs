// 量每步耗時與記憶體配置。單獨開一支程式跑（要能強制回收）：node --expose-gc --max-semi-space-size=256 engine/core/test/cost.mjs
// 滿名額：12 船、24 機、24 火點、12 車、12 隊。假單位很輕，量到的是核心自己的份；真的行為與船的物理接上以後要重量。
import { open, BUSY } from './lab.js';
import { group } from './fakes.js';
const none = { more: { ammo: {} } }, alone = { player: null, roles: [], goal: null };
const FULL = { ...alone, groups: [group('a', 'red', 'hull', [0, 0, 0], { count: 12, speed: 10, ...none }), group('p', 'red', 'post', [2000, 0, 0], { count: 24, ...none }), group('j', 'blue', 'jet', [0, 800, 9000], { count: 24, speed: 150, ...none }), group('v', 'red', 'track', [5000, 0, 0], { count: 12, ...none }), group('s', 'red', 'team', [7000, 0, 0], { count: 12 })] };
const kb = () => process.memoryUsage().heapUsed / 1024, out = {};
// 配置：安靜的滿名額（事件與輸入紀錄本來就會留下，不算在門檻裡）
{ const b = open(FULL); b.step(600); b.drain(); globalThis.gc(); const h0 = kb(); b.step(3600); const h1 = kb(); b.drain(); globalThis.gc(); out.newKB = (h1 - h0) / 3600; out.keptKB = (kb() - h0) / 3600; }
// 耗時：滿名額，再加打得最兇的
const time = x => { const b = open(x); b.step(300); const t = performance.now(), n = b.step(1800); return (performance.now() - t) / n; };
out.fullMs = time(FULL); out.fightMs = time({ ...FULL, groups: FULL.groups.map(g => ({ ...g, more: g.id === 'j' ? { loadout: 'fish' } : {}, order: g.id === 'j' ? { to: 'j', do: 'attack', target: 'a' } : g.id === 's' ? null : { to: g.id, do: 'attack', target: 'j' } })) }); out.busyMs = time({ ...BUSY(), ...alone });
console.log(JSON.stringify(out));
