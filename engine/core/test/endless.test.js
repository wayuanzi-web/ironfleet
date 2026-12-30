// 彈藥無限（CAP-95）：每一種武器一直按 3 分鐘，不出現「用完」；一頁連開 10 局 3 倍無雙，記憶體回到起點。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { open, run, of } from './lab.js';
import { SPECS, SIT, SLOTS, group, setup } from './fakes.js';

const R = { refillSec: { gun: 0, egg: 3, fish: 3, dart: 3 }, comboSec: 10, showCombo: true, respawnSec: 3, failAfterSec: 1200, usedSec: 0 };
for (const [w, n] of [['gun', 400], ['egg', 4], ['fish', 2], ['dart', 8]]) test(`${w}：連射 3 分鐘，最多等補滿那幾秒，不說「用完」`, () => {
  const jet = { ...SPECS.jet, weapons: [{ weapon: 'gun', range: 900 }, { weapon: w, range: 900 }] }, hull = { ...SPECS.hull, tons: 1e9, zones: [], weapons: [], loadouts: {} };
  const b = open({ tables: { ...setup().tables, units: { ...SPECS, jet, hull } }, rampage: R, slots: { ...SLOTS, factor: 4, inflight: { missile: 200, bomb: 200, torpedo: 180 } }, groups: [group('bb', 'red', 'hull', [0, 0, 5000])], role: { more: { ammo: { gun: 400, [w]: n } }, start: { at: [0, 9000, 6000], hdg: 0, speed: 160 } } }); b.sit(SIT); run(b, 0.2);
  const codes = new Set(); let wait = 0, most = 0; b.act('steer', { as: 'stick', x: 90, y: 0 }); if (w === 'gun') b.act('fire.main');
  const ev = run(b, 180, (_b, i) => { const ref = w === 'gun' ? 'fire.main' : 'drop.main'; if (i % 10) return; const y = b.why(ref); codes.add(y); wait = y === 'reloading' ? wait + 10 : 0; most = Math.max(most, wait); if (w !== 'gun') b.act(ref, 1); });
  assert.ok(!codes.has('empty'), [...codes].join()); assert.equal(of(ev, 'dry').length, 0); assert.ok(most <= 190, String(most)); assert.ok(of(ev, 'fire').some(e => e.weapon === w && e.step > 175 * 60 - 400), '最後那幾秒還在射'); if (w !== 'gun') assert.ok(codes.has('reloading'));
});
test('一頁連開 10 局 3 倍無雙：記憶體回到起點', t => {
  const r = JSON.parse(execFileSync(process.execPath, ['--expose-gc', fileURLToPath(new URL('./again.mjs', import.meta.url))], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); t.diagnostic(`第 2 局後 ${r.first.toFixed(1)} MB，第 10 局後 ${r.last.toFixed(1)} MB`); assert.ok(r.last - r.first < 1.5, JSON.stringify(r)); assert.ok(r.came >= 36, String(r.came));
});
test('同時在飛的滿了：說「前面的還沒落地」，不是按了沒反應', () => {
  const b = open({ rampage: R, slots: { ...SLOTS, inflight: { ...SLOTS.inflight, bomb: 3 } }, groups: [group('bb', 'red', 'hull', [0, 0, -9000])], role: { more: { ammo: { gun: 400, egg: 9 } }, start: { at: [0, 6000, 6000], hdg: 0, speed: 160 } } }); b.sit(SIT); run(b, 0.2); assert.equal(b.why('drop.main'), ''); b.act('drop.main', 5); run(b, 0.5);
  assert.equal(b.why('drop.main'), 'inflight-full'); assert.equal(b.why('fire.main'), ''); assert.equal(b.snapshot().player.keys['drop.main'].why, 'inflight-full'); run(b, 40); assert.equal(b.why('drop.main'), '');
});
