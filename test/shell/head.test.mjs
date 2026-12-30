// 不開瀏覽器走一場：開場、打、存、收場、結算、重來。畫面換成空的，模擬是真的核心
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSetup, openCampaign, fitRun, RUN_SCHEMA } from '../../engine/schema/index.js';
import * as core from '../../engine/core/index.js';
import { makeFlow } from '../../engine/shell/flow.js';
import { openRun, SCHEMA } from '../../engine/shell/run.js';
import { makeWorld } from '../../engine/world/index.js';
import { BEHAVIORS, SENSE, WEAPONS } from './arms.js';
import { CAMPAIGN, FILES, PICK, reader } from './content.js';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), files = Object.fromEntries(FILES.map((f) => [f, JSON.parse(readFileSync(join(ROOT, f), 'utf8'))]));
const RULES = { id: 'plain', start: () => ({}), end: () => null };
export function rig(over, more = {}) {
  const campaign = openCampaign(reader(files, over), CAMPAIGN), log = [], shelf = new Map();
  const flow = makeFlow({
    campaign, draft: true, build: (run) => buildSetup(run, campaign, core), crew: () => ({ seed: 5, slots: core.openSlots(4, core.limits) }),
    stage: { async open(setup) { log.push('open'); return { setup, start() { log.push('start'); }, frame(ev) { for (const e of ev) log.push(e.kind); }, end() { log.push('part-end'); }, close() { log.push('close'); } }; } },
    battle: (setup, _p, saved) => { const made = core.makeCore({ behaviors: BEHAVIORS, weapons: WEAPONS, sense: SENSE, world: makeWorld({ terrain: null }), engine: '0', content: 'c', marks: false }); return saved ? made.restoreBattle(saved, RULES) : made.createBattle(setup, RULES); },
    save: { async putRun(r) { shelf.set('run', structuredClone(r)); shelf.delete('auto-a'); shelf.delete('auto-b'); return true; }, async putBattle(k, s) { shelf.set(k, s); return true; }, async clearBattle() { shelf.clear(); } },
    record: (c) => log.push(`record:${c.outcome}`), ui: { result: (c) => log.push(`result:${c.outcome}:${c.total}`) }, ...more,
  });
  return { flow, log, shelf, campaign };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
/** 一直往目標飛、鎖定、丟飛彈 */
export async function play(flow, sec) {
  for (let i = 0; i < sec * 4 && flow.state === 'fight'; i++) {
    if (i % 4 === 0) { if (!flow.battle.snapshot().player.target) flow.battle.act('target.next'); else flow.battle.act('drop.main'); }
    for (let k = 0; k < 15 && flow.state === 'fight'; k++) flow.frame(1 / 60);
    await settle();
  }
}

test('打得沉、會結算、再打一次從頭來', { timeout: 60000 }, async () => {
  assert.equal(SCHEMA, RUN_SCHEMA);
  const { flow, log, shelf } = rig(); await flow.begin(openRun(PICK)); assert.equal(flow.state, 'fight'); await settle(); assert.ok(shelf.has('seg-start'));
  const t0 = performance.now(); await play(flow, 400); console.log('ms', performance.now() - t0, flow.state, flow.battle?.snapshot().step, flow.battle?.snapshot().player.stat);
  console.log(Object.entries(log.reduce((a,x)=>(a[x]=(a[x]??0)+1,a),{})).join(' '), JSON.stringify(flow.run.path[0].result).slice(0,600));
  assert.equal(flow.state, 'result'); assert.ok(log.some((x) => x.startsWith('result:win'))); assert.equal(log.filter((x) => x.startsWith('record')).length, 1);
  flow.again(); await settle(); await settle(); assert.equal(flow.state, 'fight'); assert.equal(flow.run.path.length, 1); assert.equal(flow.chain, null);
});
