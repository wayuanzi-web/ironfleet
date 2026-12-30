// 壓力測試的場面在 Node 裡跑：node test/shell/stress/sim.mjs [哪一段] [幾秒]。印最多同時幾個、幾枚彈、一步幾毫秒、存一次幾毫秒（這台機器的，不是手機的）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSetup, openCampaign } from '../../../engine/schema/index.js';
import * as core from '../../../engine/core/index.js';
import { makeWorld } from '../../../engine/world/index.js';
import { ALONE } from '../../../engine/shell/flow.js';
import { openRun } from '../../../engine/shell/run.js';
import { BEHAVIORS, SENSE, WEAPONS } from './arms.js';
import { CAMPAIGN, FILES, pickOf, reader, SCENES } from './field.js';
import { LOW, makePilot } from './pilot.js';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), raw = (/** @type {string} */ f) => readFileSync(join(ROOT, f)), files = Object.fromEntries(FILES.map((f) => [f, JSON.parse(raw(f).toString())]));
export const RULES = { id: 'plain', start: () => ({}), end: () => null };
/** @param {string} id @param {{ sec: number, seed?: number }} o */
export async function sim(id, { sec, seed = 7 }) {
  const campaign = openCampaign(reader(files), CAMPAIGN), run = openRun(pickOf(id)), slots = core.openSlots(core.limits.guard.stepMs, core.limits), seg = { kind: 'seg', step: id, seg: id, role: 'pilot', loadout: null, assists: [], seed, slots, restarts: 0, result: null };
  const setup = buildSetup({ ...run, path: [seg] }, campaign, { carryIn: core.carryIn, applyCarry: core.applyCarry, howMany: core.howMany, chainState: ALONE.chainState }), T = setup.world.terrain, dir = `packs/pacific/terrain/${T}`;
  const world = T && T !== 'open-sea' ? makeWorld({ terrain: { info: JSON.parse(raw(`${dir}/terrain.json`).toString()), height: raw(`${dir}/height.bin`), png: raw(`${dir}/ground.png`) } }) : makeWorld({ terrain: null });
  const make = () => core.makeCore({ behaviors: BEHAVIORS, weapons: WEAPONS, sense: SENSE, world, engine: '0', content: 'c', limits: core.limits, marks: false }), b = make().createBattle(setup, RULES), pilot = makePilot({ low: LOW[id] });
  const most = /** @type {Record<string, number>} */ ({}); let rounds = 0, sum = 0, ms = 0, worst = 0, ended = false, lost = 0;
  const sit = () => { const p = b.snapshot().player; if (p.unit !== null) b.sit({ unit: p.unit, seat: 'air', preset: 'modern', assists: [], turnFeel: 'arcade' }); };
  sit(); for (let i = 0; i < sec * 4 && !ended; i++) {
    pilot.turn(b); const t = performance.now(), n = b.step(15), d = (performance.now() - t) / 15; ms += d; worst = Math.max(worst, d); ended = n < 15;
    for (const e of b.drain()) if (e.kind === 'player-lost') lost++;
    const s = b.snapshot(), now = /** @type {Record<string, number>} */ ({}); for (const u of s.units.values()) if (u.life === 'ok' || u.life === 'doomed') { const k = setup.tables.units[u.unit].class; now[k] = (now[k] ?? 0) + 1; } for (const k in now) most[k] = Math.max(most[k] ?? 0, now[k]);
    const live = s.shots.size; rounds = Math.max(rounds, live); sum += live;
  }
  const t = performance.now(), kept = b.save(), saveMs = performance.now() - t, again = make().restoreBattle(kept, RULES).save();
  return { state: ended ? 'end' : 'fight', why: '', odd: setup.skipped ?? [], most, rounds, mean: Math.round(sum / sec / 4), stepMs: ms / sec / 4, worst, saveMs, bytes: kept.bytes.length, same: again.step === kept.step && Buffer.compare(kept.bytes, again.bytes) === 0, lost };
}
if (import.meta.filename === process.argv[1]) for (const s of SCENES.filter((x) => !process.argv[2] || process.argv[2] === 'all' || x.id === process.argv[2])) {
  const x = await sim(s.id, { sec: Number(process.argv[3] ?? 30) }); console.log(`${s.name}：${JSON.stringify(x.most)}，彈最多 ${x.rounds}（平均 ${x.mean}），一步平均 ${x.stepMs.toFixed(2)}、最慢 0.25 秒 ${x.worst.toFixed(2)} 毫秒，存一次 ${x.saveMs.toFixed(1)} 毫秒、${(x.bytes / 1024).toFixed(0)} KB，換 ${x.lost} 架，${x.state}`, x.odd.length ? x.odd : '');
}
