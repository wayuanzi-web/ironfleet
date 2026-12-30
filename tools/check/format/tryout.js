// 真的組一次開場：每一種玩法、每一個角色，加上兩樣疊在一起可能互相影響的。組不起來、或用到最後那兩招（整個不套、全部不套），就是檔案要修。
// 只有一段的鏈才組得出來；好幾段的規則還沒搬進來（engine/schema/setup.js），先不看。
'use strict';
const { buildSetup, lastResort, mixesOf, openCampaign, picksOf, stepId } = require('../../../engine/schema/index.js');

const ROOMY = { factor: 1, ship: 99, air: 99, vehicle: 99, fixed: 99, squad: 99, attackers: { air: 9, ship: 9, fixed: 9, vehicle: 9 }, inflight: { missile: 99, bomb: 99, torpedo: 99 } };
/** 核心那幾支純函式的替身：只看組不組得起來，不看數字 */
const CORE = { chainState: () => ({ restarts: {}, livesLeft: null, chose: {}, counts: {} }), howMany: (c) => c.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (g) => g };
const optionsOf = (file, s) => file.choices?.find((c) => c.id === s.choices);

/** file＝已經過了格式檢查的戰役檔；read＝讀檔的那一支；others＝其他的包。回傳 [{ path, say }] */
function tryout(file, read, id, others) {
  const own = `packs/${id.split('.')[0]}/campaigns/${id.split('.')[1]}.json`;
  const ready = file.chains.filter((ch) => ch.steps.filter((s) => s.seg).length === 1 && ch.steps.at(-1).seg && !ch.steps.some((s) => s.transit));
  if (!ready.length) return [];
  const bundle = openCampaign((f) => (f === own ? file : read(f)), id, others);
  const out = new Map();
  for (const { label, pick } of [...picksOf(file), ...mixesOf(file)]) {
    const ch = ready.find((c) => c.id === pick.chain);
    if (!ch) continue;
    const last = ch.steps.at(-1);
    const asked = ch.steps.slice(0, -1).map((s) => ({ kind: 'choice', step: stepId(s), choice: s.choices, picked: pick.choices.find(([q]) => q === s.choices)?.[1] ?? optionsOf(file, s).default }));
    for (const role of last.roles) {
      const run = {
        schema: 1, campaign: file.id, scene: ch.scene, chain: ch.id, arms: pick.arms, rampage: pick.rampage, difficulty: pick.difficulty, challenges: pick.challenges, variants: pick.variants, pickedOrder: pick.order,
        path: [...asked, { kind: 'seg', step: stepId(last), seg: last.seg, role, loadout: null, assists: [], seed: 1, slots: ROOMY, restarts: 0, result: null }],
      };
      const put = (path, say) => { if (!out.has(`${path} ${say}`)) out.set(`${path} ${say}`, { path, say: `組開場 ${label}・${role}：${say}` }); };
      try { for (const l of buildSetup(run, bundle, CORE).skipped ?? []) if (lastResort(l)) put(l.slice(0, l.indexOf('：')), l.slice(l.indexOf('：') + 1)); } catch (e) { put(`chains.${ch.id}`, `組不起來，${e.message}`); }
    }
  }
  return [...out.values()];
}
module.exports = { tryout };
