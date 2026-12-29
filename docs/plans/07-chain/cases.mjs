// 【未定案，由 0-5e 定】點名的情形與故意寫壞的路線（0-5d 第 4 輪留下的）。用法：node docs/plans/07-chain/cases.mjs <08-samples 資料夾>
import fs from 'node:fs';
import { nextStep, endSegment, settleChain, carryIn, chainState, checkRoutes, condKey, stepId } from './chain.mjs';
import { walk } from './walk.mjs';
const dir = process.argv[2] ?? 'docs/plans/08-samples', load = (/** @type {string} */ n) => JSON.parse(fs.readFileSync(`${dir}/${n}.json`, 'utf8'));
const seg = (/** @type {any} */ B, /** @type {string} */ id) => B.segments.find((/** @type {any} */ s) => s.id === id), chain = (/** @type {any} */ B, /** @type {string} */ id) => B.chains.find((/** @type {any} */ c) => c.id === id);
let bad = 0; const say = (/** @type {boolean} */ ok, /** @type {string} */ m) => { if (!ok) bad++; console.log(ok ? '對' : '✗ 不對', m); };

/** 照腳本走一條鏈：段寫 `[收場, 做到什麼, 其他]`，選擇寫選項 @param {any} B @param {string} id @param {string} arms @param {any[]} script */
function play(B, id, arms, script) {
  /** @type {any} */ let run = { schema: 1, campaign: B.id, scene: '', chain: id, arms, rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [] }; const opens = [];
  for (const act of script) {
    const n = nextStep(run, B); if (n.kind === 'end') throw Error('已經結束了');
    /** @type {any} */ let s;
    if (n.kind === 'choice') s = { kind: 'choice', step: n.step, choice: n.choice, picked: act };
    else if (n.kind === 'transit') s = { kind: 'transit', step: n.step, transit: n.transit, in: {}, out: { units: [] }, picked: act };
    else {
      const [ended, did, x = {}] = act, role = x.role ?? n.roles[0], open = { kind: 'seg', step: n.step, seg: n.seg, role, loadout: null, assists: [], seed: 1, slots: null, restarts: x.restarts ?? 0, result: null }, r0 = { ...run, path: [...run.path, open] }, into = carryIn(r0, B); opens.push(into);
      const S = seg(B, n.seg), units = [...S.groups.map((/** @type {any} */ g) => g.id), ...Object.keys(into.crew).filter(r => into.crew[r] !== 'absent')].map((g, i) => ({ id: i, group: g, life: x.gone?.includes(g) ? 'gone' : 'ok', rest: null, left: null, zones: { at: n.step }, flood: {}, heel: 0, fires: [], ammo: { at: n.step }, fuel: .5, speed: 0, cause: null }));
      const tally = Object.fromEntries((did ?? []).map((/** @type {any} */ d) => [condKey(d[0]), { have: d[1] ?? 1, of: d[2] ?? 1 }])), got = /** @type {any} */ ({ tally, chose: x.chose ?? {}, units, livesLeft: x.left ?? null, starCap: x.cap ?? 3 });
      s = { ...open, result: { ...got, ...endSegment(ended, got, r0, B), worldState: {} } };
    }
    run = { ...run, path: [...run.path, s] };
  }
  const n = nextStep(run, B); return { run, next: n, opens, end: n.kind === 'end' ? settleChain(run, B) : null };
}
const is = (/** @type {any} */ r, /** @type {string} */ o, /** @type {number} */ n, /** @type {string} */ at) => r.end?.outcome === o && r.end.total === n && r.end.at === at;

const M = load('midway-1942'), A = load('alpha-1944'), T = load('tarawa-1943'), X = load('special-1945-b'), D = load('doolittle-1942');
const ship = { doomed: { group: ['kaga', 'kirishima', 'nagara'], by: 'player' } }, lost = { 'player-lost': true }, esc = { escape: { sec: 60 } }, bb = { hit: { group: 'bb1', by: 'player' } }, drop = { released: { group: 'captain' } };
say(is(play(M, 'sub', 'historic', [['lost', [[ship, 1, 3], [lost]], { gone: ['skipper'] }]]), 'partial', 1, 'inside'), '中途島潛艦：第一段打沉一艘、自己也沉了 → 鏈停在第一段，部分達成一顆星，不會再走 pinned');
say(is(play(M, 'sub', 'historic', [['lost', [[lost]], { gone: ['skipper'] }]]), 'lose', 0, 'inside'), '同一段沉了、什麼都沒打到 → 鏈停、輸');
say(is(play(M, 'sub', 'historic', [['over', [[ship, 1, 3]]], ['lost', [[lost], [esc]], { gone: ['skipper'] }]]), 'win', 1, 'pinned'), '前一段打沉、這一段已經甩掉敵人才被擊沉 → 兩個條件都到了，還是贏');
{ const r = play(A, 'air', 'historic', [['won', [[bb, 1, 9]]]]); say(r.next.kind === 'choice' && r.next.step === 'after-wave-1', 'alpha：第一波自己的任務贏了 → 鏈往下走，不是結束'); }
say(is(play(A, 'air', 'historic', [['won', [[bb, 1, 9]]], 'home']), 'win', 1, 'wave-1'), 'alpha：第一波贏了就選回家 → 看最後走到的那一段，贏');
say(is(play(A, 'air', 'historic', [['won', [[bb, 1, 9]]], 'aa', ['failed', []]]), 'lose', 0, 'wave-2'), 'alpha：第一波贏、第二波沒投中 → 看最後走到的那一段，輸');
{ const r = play(A, 'air', 'historic', [['trip', [[lost]], { gone: ['pilot'], left: 2 }], 'aa', ['won', [[bb, 2, 9]]]]); say(is(r, 'win', 1, 'wave-2') && chainState(r.run, A).livesLeft === 2, 'alpha：第一波被擊落、還有兩條命 → 換新機打第二波，贏'); }
say(is(play(A, 'air', 'historic', [['lost', [[lost]], { gone: ['pilot'], left: 0 }]]), 'lose', 0, 'wave-1'), 'alpha：命用完 → 鏈停、輸');
for (const role of ['gunner', 'captain']) { const r = play(T, 'landing', 'historic', ['beach', ['over', [], { role }]]); say(r.next.kind === 'seg' && r.next.step === 'ashore', `塔拉瓦：${role} 砲彈打光（finish）是中間段 → 這一段打完，接著登陸`); }
{ const g = [[{ reach: { group: 'player', area: '@area_airstrip' } }], [{ cleared: { group: 'strip' } }, 3, 3]], d = { destroy: { group: ['guns-mid', 'guns-boat', 'nests'], by: 'player' } };
  const r = play(T, 'landing', 'historic', ['beach', ['over', [[d, 2, 9]], { role: 'pilot' }], ['won', g, { role: 'tank' }]]); say(is(r, 'win', 1, 'ashore') && r.opens[1].vals.leftAmmo?.at === 'bombard' && r.opens[0].crew.gunner === 'ai', '塔拉瓦：選飛行員，主砲手由電腦開 → 剩彈照樣帶進登陸段；前一段的戰果算進整條鏈');
  say(r.opens[1].crew.squad === 'absent', '塔拉瓦：沒選的步兵寫 absent → 不出場'); }
{ const r = play(X, 'second', 'historic', [['over', []], ['over', []], ['over', [[drop]]], 'near']); say(is(r, 'win', 2, 'run-1'), '鎖住場：投完就收場、選完降落地 → 停在「打完」的段也有人判，贏'); }
say(is(play(X, 'second', 'historic', [['over', []], ['over', []], ['lost', [[drop], [lost]], { gone: ['captain'] }]]), 'lose', 0, 'run-1'), '鎖住場：投了但沒回來 → 回來才算贏，輸');
{ const r = play(X, 'second-escort', 'breakthrough', [['over', []], ['over', []]]); say(r.opens[1].crew.captain === 'ai' && r.opens[1].init.captain.zones[0].at === 'sneak' && r.opens[1].init.escort.zones[0].at === 'sneak', '鎖住場：選護航時，電腦開的機長從 sneak 帶著損傷與油彈過來，和玩家開的一樣'); }
{ const r = play(X, 'second-escort', 'breakthrough', [['over', [], { gone: ['captain'] }], ['over', []]]); say(r.opens[1].crew.captain === 'absent', '鎖住場：電腦開的機長在前一段就掉了 → 下一段不出場，不會變回全新的'); }
{ const r = play(D, 'escort', 'breakthrough', [['over', [[lost]]], ['failed', []]]); say(is(r, 'lose', 0, 'escort'), '杜立德護航：輸的條件成立 → 輸'); }
{ const C = load('samar-1944'); say(is(play(C, 'charge', 'historic', [['over', [[{ protect: { group: 'cve' } }, 6, 6], [{ 'forced-turn': { group: ['heavies'], by: 'player' } }]], { gone: ['captain'], cap: 1 }]]), 'win', 1, 'charge'), '薩馬島：自己沉了、電腦接手守住，貢獻不夠 → 贏，最多一顆星'); }
{ const B = load('alpha-1944'); B.result.stars = 'average'; const s = [[bb, 9, 9], [{ dive: { rule: '@weapon', by: 'player' } }], [{ hit: { group: 'bb1', by: 'player', weapon: 'bomb' } }, 2, 9]]; say(is(play(B, 'air', 'historic', [['won', s], 'aa', ['won', s.slice(0, 1)]]), 'win', 2, 'wave-2') && is(play(B, 'air', 'historic', [['won', s], 'aa', ['failed', []]]), 'lose', 0, 'wave-2'), '改成 average：三顆加一顆，平均兩顆；後段輸就是輸'); }
{ const B = load('midway-1942'); seg(B, 'pm-strike').fresh = ['zeros']; seg(B, 'pm-strike').carry.push({ from: 'am-strike', group: 'pilot', fields: ['zones', 'fuel'] }); seg(B, 'pm-strike').ifSkipped.pilot = {};
  const a = play(B, 'air', 'historic', [['over', []], ['over', []]]).opens[1], b = play(B, 'air', 'historic', [['trip', [], { gone: ['pilot'], left: 1 }], ['over', []]]).opens[1]; say(a.init.pilot.zones?.[0].at === 'am-strike' && !b.init.pilot.zones, '玩家的角色有寫帶入：沒掉就帶舊機的損傷；掉了就是一架新的，不會帶著殘骸開場'); }
{ const B = load('doolittle-1942'); B.transits.find((/** @type {any} */ t) => t.id === 'leg-out').options = 'way-in'; const c = chain(B, 'raid'); c.steps = c.steps.filter((/** @type {any} */ s) => s.choices !== 'way-in'); const w = B.choices.find((/** @type {any} */ x) => x.id === 'way-in'), r = play(B, 'raid', 'historic', ['fuel', ['over', []], 'sea', ['over', []]]);
  say(chainState(r.run, B).chose['way-in'] === 'sea' && !!w && !checkRoutes(B).length, '選擇放在航程途中（picked）→ 一樣算選過，補丁一樣套'); }
{ const r = play(M, 'sub', 'historic', [['over', [[ship, 1, 3]], { restarts: 2 }], ['over', [[ship, 1, 3]]]]), a = chainState(r.run, M), b = chainState(JSON.parse(JSON.stringify(r.run)), M); say(a.counts[condKey(ship)].have === 2 && JSON.stringify(a) === JSON.stringify(b) && a.restarts.inside === 2, '累計只從紀錄疊：兩段各一艘是 2，疊幾次、存了再讀都是 2'); }

/** @type {[string, string, (B: any) => void][]} */ const BROKEN = [
  ['繞圈：選項跳回前面的步', 'alpha-1944', B => { B.choices[0].options.find((/** @type {any} */ o) => o.id === 'aa').effect = [{ goto: 'wave-1' }]; }],
  ['接不到：跳到不存在的步', 'alpha-1944', B => { B.choices[0].options.find((/** @type {any} */ o) => o.id === 'aa').effect = [{ goto: 'wave-9' }]; }],
  ['接不到：帶入的來源排在後面', 'special-1945-b', B => { seg(B, 'takeoff').carry = [{ from: 'meet', group: 'captain', fields: ['fuel'] }]; seg(B, 'takeoff').ifSkipped = { captain: {} }; }],
  ['沒有終點：最後一段和鏈都沒有任務', 'doolittle-1942', B => { delete chain(B, 'raid').goal; }],
  ['沒有終點：選了回家，可是停在沒有任務的段', 'doolittle-1942', B => { const c = chain(B, 'escort'); c.steps.splice(1, 0, { choices: 'china-coast' }); B.choices.find((/** @type {any} */ x) => x.id === 'china-coast').options[0].effect = [{ goto: 'end' }]; }],
  ['停在半路：中間段沒有 goal 也沒有 endWhen', 'midway-1942', B => { delete seg(B, 'inside').endWhen; }],
  ['一段都沒打就結束', 'alpha-1944', B => { const c = chain(B, 'air'); c.steps = [{ choices: 'after-wave-1' }, ...c.steps.filter((/** @type {any} */ s) => s.seg)]; }],
  ['任務要看的段不在這條鏈', 'midway-1942', B => { chain(B, 'sub').goal.historic.win.all[0].doomed.segment = 'am-strike'; }],
  ['悄悄變回全新：前面有的隊伍沒寫帶入也沒寫 fresh', 'midway-1942', B => { delete seg(B, 'pm-strike').fresh; }],
  ['可以選的角色在這種兵器沒有機種', 'doolittle-1942', B => { chain(B, 'raid').steps.find((/** @type {any} */ s) => stepId(s) === 'approach').roles = ['escort']; }],
];
for (const [n, f, m] of BROKEN) { const B = load(f); m(B); const e = checkRoutes(B); let ran = false; try { walk(f, B); ran = true; } catch { /* 擋下 */ } say(e.length > 0 && !ran, `擋下「${n}」：${e[0] ?? '沒擋'}`); }
console.log(bad ? `${bad} 個不對` : `都對；寫壞的 ${BROKEN.length} 份全擋下`); process.exitCode = bad ? 1 : 0;
