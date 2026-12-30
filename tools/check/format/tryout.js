// 真的組一次開場：每一種玩法、每一個角色，加上兩樣疊在一起可能互相影響的。組不起來、或用到最後那兩招（整個不套、全部不套），就是檔案要修。
// 好幾段的鏈每一段都組：前面的段當成打完了、什麼都沒數到，選擇用預設的。有航程的還組不出來（CAP-08），先不看。
'use strict';
const { buildSetup, lastResort, mixesOf, openCampaign, picksOf, routeParts, stepId } = require('../../../engine/schema/index.js');
const { makeRoute } = require('../../../engine/core/index.js');

const ROOMY = { factor: 1, ship: 99, air: 99, vehicle: 99, fixed: 99, squad: 99, attackers: { air: 9, ship: 9, fixed: 9, vehicle: 9 }, inflight: { missile: 99, bomb: 99, torpedo: 99 } };
/** 帶入的替身：只看組不組得起來，不看數字。路線那幾支用核心真的：條件說不清楚是哪一段的誰，它會丟例外 */
const CARRY = { howMany: (c) => c.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (g) => g };
/** 打完了、什麼都沒發生的一段 */
const DONE = { outcome: 'done', step: 0, waited: 0, ended: 'over', chain: 'next', units: [], tally: {}, stars: null, partialStars: 0 };
const byId = (l, id) => l?.find((x) => x.id === id);

/** 這條鏈走得到的每一段，和走到那裡以前的步 */
function* stops(file, ch, pick) {
  const path = [];
  let to = null;
  for (const s of ch.steps) {
    if (to !== null && stepId(s) !== to) continue;
    to = null;
    if (s.seg) {
      yield { s, path: [...path] };
      path.push({ kind: 'seg', step: stepId(s), seg: s.seg, role: s.roles[0], loadout: null, assists: [], seed: 1, slots: ROOMY, restarts: 0, result: DONE });
      continue;
    }
    const q = byId(file.choices, s.choices);
    const picked = pick.choices.find(([x]) => x === s.choices)?.[1] ?? q.default;
    path.push({ kind: 'choice', step: stepId(s), choice: s.choices, picked });
    to = byId(q.options, picked)?.effect?.find((e) => e.goto)?.goto ?? null;
  }
}
/** file＝已經過了格式檢查的戰役檔；read＝讀檔的那一支；others＝其他的包。回傳 [{ path, say }] */
function tryout(file, read, id, others) {
  const own = `packs/${id.split('.')[0]}/campaigns/${id.split('.')[1]}.json`;
  const ready = file.chains.filter((ch) => !ch.steps.some((s) => s.transit));
  if (!ready.length) return [];
  const bundle = openCampaign((f) => (f === own ? file : read(f)), id, others);
  const core = { ...CARRY, ...makeRoute(routeParts()) };
  const out = new Map();
  for (const { label, pick } of [...picksOf(file), ...mixesOf(file)]) {
    const ch = byId(ready, pick.chain);
    if (!ch) continue;
    for (const { s, path } of stops(file, ch, pick)) for (const role of s.roles) {
      const run = {
        schema: 1, campaign: file.id, scene: ch.scene, chain: ch.id, arms: pick.arms, rampage: pick.rampage, difficulty: pick.difficulty, challenges: pick.challenges, variants: pick.variants, pickedOrder: pick.order,
        path: [...path, { kind: 'seg', step: stepId(s), seg: s.seg, role, loadout: null, assists: [], seed: 1, slots: ROOMY, restarts: 0, result: null }],
      };
      const put = (at, say) => { if (!out.has(`${at} ${say}`)) out.set(`${at} ${say}`, { path: at, say: `組開場 ${label}・${stepId(s)}・${role}：${say}` }); };
      try { for (const l of buildSetup(run, bundle, core).skipped ?? []) if (lastResort(l)) put(l.slice(0, l.indexOf('：')), l.slice(l.indexOf('：') + 1)); } catch (e) { put(`chains.${ch.id}`, `組不起來，${e.message}`); }
    }
  }
  return [...out.values()];
}
module.exports = { tryout };
