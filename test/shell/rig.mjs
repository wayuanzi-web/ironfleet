// 不開瀏覽器走一場用的：畫面換成空的，模擬是真的核心
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSetup, openCampaign } from '../../engine/schema/index.js';
import * as core from '../../engine/core/index.js';
import { makeFlow } from '../../engine/shell/flow.js';
import { makeWorld } from '../../engine/world/index.js';
import { BEHAVIORS, SENSE, WEAPONS } from './arms.js';
import { CAMPAIGN, FILES, reader } from './content.js';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** 假戰役要的真檔 */ export const FILES_READ = Object.fromEntries(FILES.map((f) => [f, JSON.parse(readFileSync(join(ROOT, f), 'utf8'))]));
const RULES = { id: 'plain', start: () => ({}), end: () => null };
/** `over`＝蓋掉假戰役第一段的哪幾格；`more`＝蓋掉 `makeFlow` 的哪幾樣；`place`＝場面多出來的；`hook`＝在原本那一支外面包一層：`{ battle: (原本的) => 新的 }`，`hook.place` 同 `place` */
export function rig({ over, place = {}, hook = {}, ...more } = {}) {
  const campaign = openCampaign(reader(FILES_READ, over), CAMPAIGN), log = [], shelf = new Map(), { place: odd = {}, ...around } = hook;
  const parts = {
    campaign, draft: true, build: (run) => buildSetup(run, campaign, core), crew: () => ({ seed: 5, slots: core.openSlots(4, core.limits) }),
    stage: { async open(setup) { log.push('open'); return { setup, start() { log.push('start'); }, frame(ev) { for (const e of ev) log.push(e.kind); }, end() { log.push('part-end'); }, close() { log.push('close'); }, ...place, ...odd }; } },
    battle: (setup, _p, saved) => { const made = core.makeCore({ behaviors: BEHAVIORS, weapons: WEAPONS, sense: SENSE, world: makeWorld({ terrain: null }), engine: '0', content: 'c', marks: false }); return saved ? made.restoreBattle(saved, RULES) : made.createBattle(setup, RULES); },
    save: { async putRun(r) { shelf.set('run', structuredClone(r)); shelf.delete('auto-a'); shelf.delete('auto-b'); return true; }, async putBattle(k, s) { shelf.set(k, s); return true; }, async clearBattle() { shelf.clear(); } },
    record: (c) => log.push(`record:${c.outcome}`), ui: { result: (c) => log.push(`result:${c.outcome}:${c.total}`) }, ...more,
  };
  for (const [k, wrap] of Object.entries(around)) parts[k] = wrap(parts[k]);
  const flow = makeFlow(parts);
  return { flow, log, shelf, campaign };
}
export const settle = () => new Promise((r) => setTimeout(r, 0));
/** 一直往目標飛、鎖定、丟飛彈 */
export async function play(flow, sec) {
  for (let i = 0; i < sec * 4 && flow.state === 'fight'; i++) {
    if (i % 4 === 0) { if (!flow.battle.snapshot().player.target) flow.battle.act('target.next'); else flow.battle.act('drop.main'); }
    for (let k = 0; k < 15 && flow.state === 'fight'; k++) flow.frame(1 / 60);
    await settle();
  }
}
