// 戰役頁的選擇：現在選了什麼、還能選什麼、每一格寫什麼。純函式，不碰畫面；畫面只照 `view()` 給的畫。
// 選好的那一份 `Sel`：場次、角色、兵器、無雙、難度、掛載、挑戰。換一樣，別的盡量不動；選不到的才換成選得到的。
import { bestCell } from '../../padkit/score.js';
import { starLine, starsOf } from '../stars.js';
/** @typedef {import('../../public.d.ts').Arms} Arms */
/** @typedef {import('../../public.d.ts').RampageLevel} RampageLevel */
/** @typedef {import('../../public.d.ts').DifficultyLevel} DifficultyLevel */
/** @typedef {import('../../public.d.ts').RecordEntry} RecordEntry */
/** @typedef {import('../../padkit/panels/kit.js').Line} Line */
/** 掛載：哪一組、標準或加量 @typedef {{ name: string | null, ammo: 'standard' | 'plus' }} Load */
/** @typedef {{ scene: string, role: string, arms: Arms, rampage: RampageLevel, level: DifficultyLevel, loads: Partial<Record<Arms, Load>>, challenges: readonly string[] }} Sel */
/** 記住的上一次；兵器與無雙、兩種兵器的掛載各記各的 @typedef {Partial<Sel>} Last */
const SIDES = /** @type {const} */ (['historic', 'breakthrough']), LEVELS = /** @type {const} */ (['easy', 'normal', 'hard']);

/** 無雙開著時哪幾種兵器走這條鏈；沒寫和平常一樣 @param {any} ch @returns {Arms[]} */
const rampageArms = (ch) => ch.rampageArms ?? ch.arms;
const first = (/** @type {any} */ ch) => ch.steps.find((/** @type {any} */ s) => s.seg);
/** 這一場有哪幾個角色，照鏈的先後 @param {any} c @param {string} scene @returns {string[]} */
export const rolesOf = (c, scene) => [...new Set(c.chains.filter((/** @type {any} */ x) => x.scene === scene).flatMap((/** @type {any} */ x) => first(x)?.roles ?? []))];
/** @param {any} c @returns {string[]} */
export const scenesOf = (c) => [...new Set(c.chains.map((/** @type {any} */ x) => x.scene))];
/** 這種組合走哪一條鏈；沒有這種打法是 null @param {any} c @param {{ scene: string, role: string, arms: Arms, rampage: RampageLevel }} s */
export const chainOf = (c, s) => c.chains.find((/** @type {any} */ x) => x.scene === s.scene && (s.rampage ? rampageArms(x) : x.arms).includes(s.arms) && first(x)?.roles.includes(s.role)) ?? null;
/** 這個角色用這種兵器能不能玩：空字串＝能；`none`＝這一場沒有；`wip`＝還在製作 @param {any} c @param {string} scene @param {string} role @param {Arms} arms @returns {'' | 'none' | 'wip'} */
export function whyNot(c, scene, role, arms) {
  const a = c.arms[arms]; if (!a) return 'none';
  if (!chainOf(c, { scene, role, arms, rampage: 0 }) && !chainOf(c, { scene, role, arms, rampage: 2 })) return 'none';
  return a.wip?.includes(role) ? 'wip' : '';
}
/** 這一場到底有哪幾種兵器的卡 @param {any} c @param {string} scene @returns {Arms[]} */
const armsOf = (c, scene) => SIDES.filter((a) => rolesOf(c, scene).some((r) => whyNot(c, scene, r, a) !== 'none'));
const canPlay = (/** @type {any} */ c, /** @type {string} */ scene, /** @type {string} */ role) => SIDES.some((a) => !whyNot(c, scene, role, a));

/** 選得到的掛載：史實無雙關照戰役檔列的；別的是兵器表的全部，推薦的排前面 @param {any} c @param {Pick<Sel, 'role' | 'arms' | 'rampage'>} s @param {(type: string) => any} unit @returns {{ id: string, best: boolean, stores: readonly any[] }[]} */
export function loadsOf(c, s, unit) {
  const a = c.arms[s.arms], type = a?.units?.[s.role], all = (type && unit(type)?.loadouts) ?? {}, named = a?.recommend?.[s.role] ?? [], only = s.arms === 'historic' && !s.rampage ? a?.loadouts?.[s.role] : null;
  const ids = only ?? [...new Set([...named, ...Object.keys(all).filter((k) => all[k].recommended), ...Object.keys(all)])];
  return ids.filter((/** @type {string} */ k) => all[k]).map((/** @type {string} */ id, /** @type {number} */ i) => ({ id, best: i < 3 && (named.length ? named.includes(id) : i === 0 || !!all[id].recommended), stores: Array.isArray(all[id]) ? all[id] : all[id].stores, ...(all[id].text && { text: all[id].text }) }));
}

/** 把選不到的換成選得到的。沒給的用上次的，再沒有用戰役檔的預設；第一次玩是「穿越、無雙關」 @param {any} c @param {Last} want @param {(type: string) => any} unit @returns {Sel} */
export function settle(c, want, unit) {
  const d = c.defaults ?? {}, scenes = scenesOf(c), start = c.chains.find((/** @type {any} */ x) => x.id === d.chain)?.scene;
  const scene = scenes.find((s) => s === want.scene) ?? scenes.find((s) => s === start) ?? scenes[0], roles = rolesOf(c, scene), open = roles.filter((r) => canPlay(c, scene, r));
  const role = [want.role, d.role, ...open, ...roles].find((r) => r && (open.length ? open : roles).includes(r)) ?? '';
  const arms = /** @type {Arms} */ ([want.arms, d.arms, 'breakthrough', 'historic'].find((a) => a && !whyNot(c, scene, role, a)) ?? armsOf(c, scene)[0] ?? 'breakthrough');
  const times = rampsOf(c, scene, role, arms), rampage = /** @type {RampageLevel} */ (times.includes(want.rampage ?? 0) ? want.rampage ?? 0 : times[0] ?? 0);
  const s = /** @type {Sel} */ ({ scene, role, arms, rampage, level: LEVELS.find((l) => l === want.level) ?? 'normal', loads: {}, challenges: arms === 'breakthrough' ? (want.challenges ?? []).filter((id) => cardsOf(c).some((x) => x.id === id)) : [] });
  const loads = /** @type {Partial<Record<Arms, Load>>} */ ({});
  for (const a of SIDES) {
    if (!c.arms[a]) continue; const ids = loadsOf(c, { role, arms: a, rampage }, unit).map((x) => x.id), old = want.loads?.[a];
    loads[a] = { name: old?.name && ids.includes(old.name) ? old.name : ids[0] ?? null, ammo: old?.ammo ?? c.arms[a].ammoDefault ?? 'plus' };
  }
  return { ...s, loads };
}
/** 這個角色、這種兵器開得了哪幾種無雙；0＝關 @param {any} c @param {string} scene @param {string} role @param {Arms} arms @returns {RampageLevel[]} */
function rampsOf(c, scene, role, arms) {
  if (whyNot(c, scene, role, arms)) return [];
  return /** @type {RampageLevel[]} */ ([0, ...(c.rampage?.choices ?? [2, 3])].filter((r) => chainOf(c, { scene, role, arms, rampage: /** @type {RampageLevel} */ (r) })));
}
/** 換一樣 @param {any} c @param {Sel} s @param {Partial<Sel>} patch @param {(type: string) => any} unit @returns {Sel} */
export const change = (c, s, patch, unit) => settle(c, { ...s, ...patch }, unit);
/** @param {any} c @returns {any[]} */
const cardsOf = (c) => (c.challenges ?? []).slice(0, 3);

/** 玩家自己的兵器加強了什麼，照戰役檔的 `playerBoost`；沒有加強是空的 @param {any} c @param {Sel} s @returns {Line[]} */
export function boostOf(c, s) {
  if (s.arms !== 'historic' || !s.rampage) return []; const ch = chainOf(c, s), seg = c.segments.find((/** @type {any} */ x) => x.id === first(ch)?.seg), at = (/** @type {any} */ x) => x?.byArms?.historic?.playerBoost, b = { ...at(c.rampage), ...at(seg?.rampage), ...at(seg?.rampage)?.byRole?.[s.role] };
  const out = /** @type {Line[]} */ ([]);
  for (const k of ['damage', 'blast', 'shellSpeed', 'reload']) if (b[k] > 1) out.push({ text: `ui.boost.${k === 'shellSpeed' ? 'shell-speed' : k}`, args: { n: b[k] } });
  if (b.salvo > 1) out.push({ text: 'ui.boost.salvo', args: { n: b.salvo } }); if (b.aimAssist) out.push('ui.boost.aim-assist');
  return out;
}

/** 首頁與戰役頁的成績四格：某一場裡挑好的那幾筆 @param {any} c @param {readonly RecordEntry[]} records @param {{ scene: string, role?: string, level?: DifficultyLevel }} at @returns {{ historic: any, breakthrough: any, fictional?: true }} */
export function cellsOf(c, records, at) {
  const mine = records.filter((r) => { const [id, scene, role, , , level] = r.key.split('/'); return id === c.id && scene === at.scene && (!at.role || role === at.role) && (!at.level || level === at.level); });
  const roles = at.role ? [at.role] : rolesOf(c, at.scene);
  const side = (/** @type {Arms} */ a) => { const why = roles.map((r) => whyNot(c, at.scene, r, a)); if (why.every((w) => w === 'none')) return null; return { off: bestCell(mine, a, false), on: bestCell(mine, a, true), ...(!why.includes('') && { wip: true }) }; };
  return { historic: side('historic'), breakthrough: side('breakthrough'), ...(c.fictional && { fictional: /** @type {const} */ (true) }) };
}

/**
 * 畫面照這一份畫。`has(id)`＝語言檔有沒有這一句；沒有的那一行就不出，不印代號
 * @param {any} c 戰役檔，就是 openCampaign() 給的那一包
 * @param {Sel} s
 * @param {{ records: readonly RecordEntry[], unit: (type: string) => any, has: (id: string) => boolean }} o
 */
export function view(c, s, o) {
  const T = c.text ?? String(c.id).split('.').at(-1), ch = chainOf(c, s), pick = (/** @type {string[]} */ ...ids) => ids.find(o.has), line = (/** @type {string} */ k) => pick(`${T}.${ch?.id}.${s.role}.${k}`, `${T}.${ch?.id}.${k}`, `${T}.${k}`);
  const roles = rolesOf(c, s.scene), sides = armsOf(c, s.scene), scenes = scenesOf(c), cells = cellsOf(c, o.records, { scene: s.scene, role: s.role, level: s.level }), ramps = rampsOf(c, s.scene, s.role, s.arms), loads = loadsOf(c, s, o.unit), load = s.loads[s.arms], boost = boostOf(c, s);
  const why = (/** @type {Arms} */ a, r = s.role) => ({ '': undefined, none: 'ui.front.none', wip: 'ui.front.wip.why' })[whyNot(c, s.scene, r, a)];
  const now = whyNot(c, s.scene, s.role, s.arms), ready = !now && !!ch, goal = ready && (s.rampage || s.level !== 'normal') ? starsOf(c, sortie(c, s)) : [];
  return {
    title: `${T}.title`, chain: /** @type {string | null} */ (ch?.id ?? null), ready, why: ready ? undefined : now === 'wip' ? 'ui.front.wip.role' : 'ui.front.none',
    ...(c.fictional ? { tag: 'ui.tag.fictional' } : {}),
    scenes: scenes.length > 1 ? scenes.map((id) => ({ id, text: pick(`${T}.scene.${id}`) ?? { text: 'ui.as-is', args: { s: id } } })) : [],
    roles: roles.map((id) => ({ id, text: pick(`${T}.role.${id}`, `ui.role.${id}`) ?? { text: 'ui.as-is', args: { s: id } }, sides: sides.map((a) => ({ arms: a, ok: !why(a, id) })), why: canPlay(c, s.scene, id) ? undefined : 'ui.front.wip.role' })),
    arms: sides.map((id) => ({ id, text: `play.${id}${c.fictional && id === 'historic' ? '@fictional' : ''}`, about: `ui.arms.${id}`, on: id === s.arms, why: why(id), cells: cells[id] })),
    rampage: { why: ready ? undefined : 'ui.front.wip.role', options: [0, ...(c.rampage?.choices ?? [2, 3])].map((n) => ({ id: String(n), text: n ? { text: 'ui.rampage.n', args: { n } } : 'ui.rampage.off', why: ramps.includes(n) ? undefined : now ? 'ui.front.wip.role' : 'ui.front.none' })), about: pick(`${T}.rampage`) ?? 'ui.rampage.about' },
    levels: LEVELS.map((id) => ({ id, text: `play.level.${id}` })), level: `ui.level.${s.level}`,
    brief: ['who', 'goal', 'care'].map(line).filter(Boolean).map(String),
    notes: /** @type {Line[]} */ ([...(s.rampage ? [{ text: 'ui.rampage.note', args: { n: s.rampage } }] : []), ...(boost.length ? [{ text: 'ui.boost' }] : [])]), boost,
    stars: [1, 2, 3].map((n) => pick(...['', `${s.role}.`].flatMap((r) => [`${T}.star.${first(ch)?.seg}.${r}${s.rampage ? 'rampage' : s.arms}.${n}`, `${T}.star.${ch?.id}.${r}${s.rampage ? 'rampage' : s.arms}.${n}`]), `${T}.star.${s.rampage ? 'rampage' : s.arms}.${n}`)).flatMap((t, i) => (t ? [starLine(goal[i], t, { rampage: s.rampage, level: s.level })] : [])),
    load: { options: loads, now: load ?? null, best: loads.findIndex((x) => x.id === load?.name) < 3, one: loads.length < 2, wip: !loads.length, ammo: s.arms === 'breakthrough' && !s.rampage && (c.arms.breakthrough?.ammo?.length ?? 0) > 1, endless: !!s.rampage, cards: s.arms === 'breakthrough' ? cardsOf(c).map((x) => ({ id: x.id, text: x.text ?? `challenge.${x.id}`, on: s.challenges.includes(x.id) })) : [] },
  };
}
/** @typedef {ReturnType<typeof view>} View */

/** 出擊：交給外殼的那兩份。掛載存檔時照原樣記，組開場時才套 @param {any} c @param {Sel} s */
export function sortie(c, s) {
  const ch = chainOf(c, s), l = s.loads[s.arms]; if (!ch) throw new Error('這種打法沒有鏈');
  return {
    pick: { campaign: String(c.id), scene: s.scene, chain: String(ch.id), arms: s.arms, rampage: s.rampage, difficulty: s.level, challenges: s.challenges },
    crew: { role: s.role, loadout: l?.name ? { name: l.name, ...(s.arms === 'breakthrough' && !s.rampage && { ammo: l.ammo }) } : null },
  };
}
