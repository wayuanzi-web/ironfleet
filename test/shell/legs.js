// 兩段、兩個角色的假戰役：接在試玩那一份後面，多一條鏈、兩段。第一段撐過幾秒就過，選下一段的天氣，第二段擊沉戰艦。四種組合都能打。
// 目標寫在整條鏈上的，最後一段要自己寫 `endWhen`，贏了才會收（核心的規矩）。場面與兵器照用試玩頁的，這裡只多「怎麼接」。內容不進 packs/。
import { CAMPAIGN, FILES, LIST as ONE, reader as trial, WORDS as OLD } from './content.js';
export { CAMPAIGN, FILES };
const goal = { common: { win: { sink: { group: 'flag', atLeast: 1 } } }, ...Object.fromEntries(['historic', 'breakthrough', 'rampage'].map((a) => [a, { stars: [{ win: true }, { win: { within: 700 } }, { hit: { group: 'flag', by: 'player', segment: 'near', atLeast: 1 } }] }])) };
/** @param {any} j 試玩的那一份戰役檔 */
function more(j) {
  const base = j.segments.find((/** @type {any} */ s) => s.id === 'swarm'), roles = Object.fromEntries(['pilot', 'wing'].map((r, i) => { const { goal: _g, ...x } = base.roles.pilot; return [r, { ...x, start: { ...x.start, at: [i ? 1500 : -350, -7000] }, ifNotChosen: 'ai', order: { do: 'attack', target: 'flag' } }]; }));
  const leg = (/** @type {string} */ id, /** @type {any} */ x) => ({ ...base, id, roles, ...x }), carry = ['flag', 'dd'].map((group) => ({ from: 'far', group, fields: ['zones', 'flood', 'heel', 'alive'] }));
  return {
    ...j, choices: [...j.choices, { id: 'sky', title: 'trial.sky.title', seconds: null, default: 'same', options: [{ id: 'same', text: 'trial.sky.same' }, { id: 'haze', text: 'trial.sky.haze', effect: [{ set: 'segments.near.env.visibilityKm', to: 12 }] }] }],
    segments: [...j.segments, leg('far', { endWhen: { t: 6 } }), leg('near', { endWhen: { any: [{ win: true }, { t: 600 }] }, carry, ifSkipped: { flag: {}, dd: {} } })],
    chains: [...j.chains, { id: 'legs', scene: 'd', arms: ['historic', 'breakthrough'], rampageArms: ['historic', 'breakthrough'], steps: [{ seg: 'far', roles: ['pilot', 'wing'] }, { id: 'between', choices: 'sky' }, { seg: 'near', roles: ['pilot', 'wing'] }], goal }],
  };
}
/** 同 `content.js` 的 `reader`，戰役檔多一條鏈 @param {Record<string, any>} files */
export function reader(files) { const read = trial(files), at = `packs/${CAMPAIGN.split('.')[0]}/campaigns/first.json`; return (/** @type {string} */ p) => (p === at ? more(read(p)) : read(p)); }
/** 四種組合 @type {{ arms: 'historic' | 'breakthrough', rampage: 0 | 2 | 3 }[]} */
export const FOUR = [{ arms: 'historic', rampage: 0 }, { arms: 'historic', rampage: 2 }, { arms: 'breakthrough', rampage: 0 }, { arms: 'breakthrough', rampage: 3 }];
export const LEGS = { campaign: CAMPAIGN, scene: 'd', chain: 'legs' };
export const WORDS = { ...OLD, 'trial.scene.d': '兩段', 'trial.sky.title': '下一段的天氣', 'trial.sky.same': '一樣', 'trial.sky.haze': '起霧' };
export const LIST = { chapters: [...ONE.chapters, { id: 'trial', scenes: [{ campaign: CAMPAIGN, scene: 'd', text: 'trial', card: 'trial', date: '1945-04-07', arms: ['historic', 'breakthrough'] }] }] };
