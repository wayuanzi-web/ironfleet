// 測試用：好幾段的路線照秒數演。讀樣本戰役檔、組最小的場、照腳本走一條鏈。戰場是替身（route-play.mjs），判定全是真的核心（route-kit.mjs）。
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './route-kit.mjs';
import { play, byId } from './route-play.mjs';
export const dir = fileURLToPath(new URL('../../docs/plans/08-samples', import.meta.url)), KINDS = JSON.parse(fs.readFileSync(`${dir}/../08-conditions.json`, 'utf8'));
/** 一句一個測試 */
export const say = (ok, m) => { test(m, () => assert.ok(ok)); };
export const load = (n, edit = () => {}) => { const file = JSON.parse(fs.readFileSync(`${dir}/${n}.json`, 'utf8')); edit(file); return { file, swap: x => x === '@passRule' ? { inM: 2500, outM: 4000 } : x, kinds: KINDS }; };
export const seg = (P, id) => byId(P.file.segments, id), chain = (P, id) => byId(P.file.chains, id);
export const go = (P, id, arms, script, more = {}, rampage = 0) => play(P, fresh(P.file, chain(P, id), arms, rampage, more), script);
export const is = (r, o, n) => r.end?.outcome === o && r.end.total === n, star = (r, i) => r.end.stars[i].ok, from = (t, v, before = 0) => s => s >= t ? v : before;
export const groupsOf = o => Object.entries(o).map(([id, count]) => ({ id, side: 'red', unit: 'x', count })), role = (x = {}) => ({ side: 'blue', seat: 'sub', onPlayerLost: { do: 'end' }, ...x });
/** 題目裡還沒有戰役檔的場，用最小的一份 */ export const mini = (steps, segments, goal, x = {}) => ({ swap: n => n, kinds: KINDS, file: { id: 'mini', arms: { historic: { units: { me: 'u' } } }, chains: [{ id: 'c', scene: 's', arms: ['historic'], rampageArms: [], steps: steps.map(s => typeof s === 'string' ? { seg: s, roles: ['me'] } : s), ...(goal ? { goal: { historic: { stars: [{ win: true }, { hull: { atLeastFrac: 0.5 } }, { undetected: { until: 'end' } }], ...goal } } } : {}) }], segments, choices: [], transits: [], rampage: {}, result: { win: 'last', stars: 'whole' }, ...x } });
export const run = (P, script, more) => go(P, 'c', 'historic', script, more);
// 兩段的小場：只換任務，看疊法與段與段之間問的那幾題
export const two = (goal, x = {}, a = {}, b = {}) => mini(['a', 'b'], [{ id: 'a', groups: groupsOf({ cv: 2, foe: 3 }), endWhen: { t: 100 }, roles: { me: role(x.role) }, ...a }, { id: 'b', groups: groupsOf({ cv: 2, late: 2 }), endWhen: { t: 100 }, fresh: ['me', 'cv'], roles: { me: role(x.role) }, ...b }], goal, x.file), hit = (n, more = {}) => ({ hit: { group: 'cv', by: 'player', atLeast: n, ...more } });
