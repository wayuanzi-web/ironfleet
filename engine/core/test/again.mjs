// 一頁連開 10 局 3 倍無雙，每局打 40 秒、存一次、讀一次、丟掉；量留下多少。單獨一支程式跑（要能強制回收）：node --expose-gc engine/core/test/again.mjs
import { open, run } from './lab.js';
import { SPECS, SIT, group, setup } from './fakes.js';
const R = { refillSec: { gun: 0, egg: 3 }, comboSec: 10, showCombo: true, respawnSec: 3, failAfterSec: 1200, usedSec: 0 }, mb = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };
const units = { ...SPECS, post: { ...SPECS.post, hp: 5 } }, scale = [{ id: 'post', groups: ['post'], base: 12, total: 36, batch: 4, liveMax: 12, nextAt: 4, maxWaitSec: 5, gapSec: 1, lastTogether: 1, from: 'same', queue: [], spots: [], launchFrom: null, stoppedSec: 20 }];
let first = 0, last = 0, came = 0;
for (let i = 0; i < 10; i++) {
  const b = open({ seed: i + 1, tables: { ...setup().tables, units }, rampage: R, scale, boost: { gun: { damage: 3, blast: 1, shellSpeed: 1, reload: 2, salvo: 1, aimAssist: 1 } }, groups: [group('post', 'red', 'post', [0, 0, 4500], { count: 12, order: { to: 'post', do: 'attack', target: 'pals' } }), group('pals', 'blue', 'jet', [0, 500, 5400], { count: 8, speed: 160, order: { to: 'pals', do: 'attack', target: 'post' } })], role: { start: { at: [0, 300, 6000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'next-unit', when: 'now', from: '@same', lives: null } } });
  b.sit(SIT); b.act('fire.main'); run(b, 40); const c = b.core.restoreBattle(b.save(), b.rules); run(c, 1); came = Math.max(came, c.snapshot().rampage.groups[0].total); if (i === 1) first = mb();
}
last = mb(); console.log(JSON.stringify({ first, last, came }));
