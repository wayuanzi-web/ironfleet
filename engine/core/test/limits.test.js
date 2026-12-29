// 分類名額與硬保護（CAP-19），每步耗時與配置；核心的規矩：不出現兵器名稱、型別對得上公開宣告。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { limits, overSlots, sayOver, stepCost, openSlots } from '../index.js';
import { open, named } from './lab.js';
import { SLOTS, group, setup } from './fakes.js';
const CORE = fileURLToPath(new URL('..', import.meta.url)), ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const OF = { ship: ['hull', 12], air: ['jet', 24], vehicle: ['track', 12], fixed: ['post', 24], squad: ['team', 12] };
for (const [slot, [spec, max]] of Object.entries(OF)) test(`名額 ${slot} 超過一個：列得出是哪一類、超過幾個，不擋；多的那一個待命`, () => {
  const x = setup({ player: null, roles: [], goal: null, groups: [group('many', 'red', spec, [0, 0, 0], { count: max + 1 })] }), l = overSlots(x); assert.deepEqual(l, [{ item: 'slots.' + slot, have: max + 1, max, over: 1, why: '' }]); assert.match(sayOver(l)[0], /超過 1 個（未說明）/);
  assert.match(sayOver(overSlots(x, [{ item: 'slots.' + slot, why: '史實上就這麼多' }]))[0], /理由：史實上就這麼多/); const b = open(x); assert.equal(named(b, 'many').length, max); assert.equal(b.step(60), 60); assert.equal(b.drain().filter(e => e.kind === 'wave' && e.data.state === 'standby').length, 1);
  assert.deepEqual(overSlots({ ...x, slots: { ...SLOTS, [slot]: max + 1 } }), [], '戰役檔放寬以後就不算超過');
});
test('玩家自己也佔一個名額；沒超過就不列', () => { const x = n => setup({ groups: [group('a', 'red', 'jet', [0, 900, 0], { count: n })] }); assert.deepEqual(overSlots(x(23)), []); assert.equal(overSlots(x(24))[0].over, 1); });
test('預設名額和手冊一樣', () => { const s = limits.slots; assert.deepEqual([s.ship, s.air, s.vehicle, s.fixed, s.squad, s.attackers, s.inflight], [12, 24, 12, 24, 12, { air: 6, ship: 4, fixed: 8, vehicle: 4 }, { missile: 16, bomb: 24, torpedo: 8 }]); assert.deepEqual([limits.guard.stepMs, limits.guard.memoryMB], [4, 800]); });
test('每步耗時：剛好在門檻上不擋，超過才擋；手機倍數先乘', () => { assert.deepEqual([stepCost(4, limits.guard).ok, stepCost(4.01, limits.guard).ok, stepCost(1, limits.guard, 5).ok], [true, false, false]); });
test('有餘裕就放開名額，最多兩倍；沒有餘裕不縮', () => { assert.deepEqual([openSlots(0.1, limits).ship, openSlots(1.5, limits).factor, openSlots(3.9, limits).factor, openSlots(0.1, limits).inflight.bomb], [24, 1.25, 1, 48]); assert.deepEqual(Object.keys(openSlots(1, limits)).sort(), Object.keys(SLOTS).sort()); });
test('滿名額：每步耗時過得了硬保護；配置每步不超過 4 KB、留下的不超過 0.5 KB', t => {
  const r = JSON.parse(execFileSync(process.execPath, ['--expose-gc', '--max-semi-space-size=256', fileURLToPath(new URL('./cost.mjs', import.meta.url))], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  t.diagnostic(`滿名額 ${r.fullMs.toFixed(3)} 毫秒／步，全部開打 ${r.fightMs.toFixed(3)}；配置 ${r.newKB.toFixed(2)} KB／步，留下 ${r.keptKB.toFixed(3)}`); for (const k of ['fullMs', 'fightMs', 'busyMs']) assert.ok(stepCost(r[k], limits.guard).ok, `${k} ${r[k]}`); assert.ok(r.newKB <= 4, `配置 ${r.newKB}`); assert.ok(r.keptKB <= 0.5, `留下 ${r.keptKB}`);
});
test('核心裡找不到兵器的名稱：哪一種兵器只在開場以前換好', () => { for (const f of fs.readdirSync(CORE).filter(f => /\.(js|json)$/.test(f))) assert.doesNotMatch(fs.readFileSync(CORE + f, 'utf8'), /historic|breakthrough/, f); });
test('每一支都通過嚴格的型別檢查：實作和公開宣告對得上', () => {
  const files = fs.readdirSync(CORE).filter(f => f.endsWith('.js')).map(f => CORE + f); let said = '';
  try { execFileSync(process.execPath, [ROOT + 'node_modules/typescript/bin/tsc', '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', ...files], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { said = String(e.stdout || e.message); } assert.equal(said, '');
});
