// 量模擬每一步花多久：node test/shell/step.mjs [船 飛機 敵機]。船用真的浮沉、飛機用真的飛行模型，一邊飛一邊開火
import { buildSetup, openCampaign } from '../../engine/schema/index.js';
import * as core from '../../engine/core/index.js';
import { openRun } from '../../engine/shell/run.js';
import { makeWorld } from '../../engine/world/index.js';
import { BEHAVIORS, jet, SENSE, WEAPONS } from './arms.js';
import { CAMPAIGN, PICK, reader } from './content.js';
import { FILES_READ } from './rig.mjs';
const [ships = 1, own = 0, foe = 0] = process.argv.slice(2).map(Number), JET = 'common.fa18e';
const g = (id, side, unit, count, at, x = {}) => ({ id, side, unit, count, at, hdg: 0, order: { do: 'goto', at: [0, 6000] }, initial: {}, ...x });
const groups = [g('flag', 'red', 'pacific.yamato-1945', ships, [0, 0], { formation: { type: 'column', spacingM: 900 } }), ...(own ? [g('mates', 'blue', JET, own, [800, -8200], { alt: 900, order: { do: 'attack', target: 'flag' } })] : []), ...(foe ? [g('cap', 'red', JET, foe, [0, 7000], { alt: 1500, hdg: 180, order: { do: 'attack', target: 'mates' } })] : [])];
/** 電腦的飛機一直掃射、每 5 秒射一枚飛彈：量最忙的時候 */
const busy = { ...jet, control(s, p, w) { const c = jet.control(s, p, w); return { ...c, fire: [{ weapon: '_trial.gun', target: null }, ...(s.n % 300 === 0 ? [{ weapon: '_trial.dart', target: null }] : [])] }; } };
const campaign = openCampaign(reader(FILES_READ, { groups }), CAMPAIGN), run = { ...openRun(PICK), path: [{ kind: 'seg', step: 'run', seg: 'run', role: 'pilot', loadout: null, assists: [], seed: 5, slots: core.openSlots(4, core.limits), restarts: 0, result: null }] };
const b = core.makeCore({ behaviors: { ...BEHAVIORS, 'fixed-wing': busy }, weapons: WEAPONS, sense: SENSE, world: makeWorld({ terrain: null }), engine: '0', content: 'c', marks: false }).createBattle(buildSetup(run, campaign, core), { id: 'plain', start: () => ({}), end: () => null });
const role = [...b.snapshot().units.values()].find((u) => u.group === 'pilot'); b.sit({ unit: role.id, seat: 'air', preset: 'modern', assists: [], turnFeel: 'arcade' });
let most = 0; const t = []; for (let i = 0; i < 3600; i++) { if (i % 90 === 0) b.act(b.snapshot().player.target ? 'drop.main' : 'target.next'); if (i % 300 === 0) b.act('fire.main'); const t0 = performance.now(); if (!b.step(1)) break; t.push(performance.now() - t0); most = Math.max(most, b.snapshot().shots.size); }
const hot = t.slice(120).sort((x, y) => x - y), at = (p) => hot[Math.floor(hot.length * p)].toFixed(2);
console.log(`${b.snapshot().units.size} 個單位（船 ${ships}、我方機 ${own + 1}、敵機 ${foe}），${t.length} 步：平均 ${(hot.reduce((a, x) => a + x, 0) / hot.length).toFixed(3)} 毫秒，99% 在 ${at(0.99)} 以內，最慢 ${hot.at(-1).toFixed(2)}；最多同時 ${most} 枚在飛`); b.close();
