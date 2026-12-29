// 核對「只有一段的戰役怎麼判」與整場無雙那一格（0-5d 第 5 輪）。用法：node docs/plans/07-single/check.mjs [08-samples 資料夾]
// 沒有真的打：單位的狀態是假的，查的是任務有沒有換好、什麼時候結束、判出什麼。1-1、1-2 改成正式測試，然後刪掉。
import fs from 'node:fs';
import { isSingle, resolve, goalOf, rampageOf, times, leaves, guarded, holds, midway, timeUp, settleOne, STEP_SEC, GUARD } from './single.mjs';
const dir = process.argv[2] ?? 'docs/plans/08-samples', files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(), load = (/** @type {string} */ n) => JSON.parse(fs.readFileSync(`${dir}/${n}.json`, 'utf8'));
let bad = 0; const say = (/** @type {boolean} */ ok, /** @type {string} */ m) => { if (!ok) bad++; console.log(ok ? '對' : '✗ 不對', m); }, must = (/** @type {any} */ ok, /** @type {string} */ m) => { if (!ok) { bad++; console.log('✗', m); } };
const swap = (/** @type {string} */ n) => ({ place: n.slice(1) }), nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const run = (/** @type {any} */ B, /** @type {any} */ ch, /** @type {any} */ x = {}) => ({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms: x.arms, rampage: x.rampage ?? 0, difficulty: x.difficulty ?? 'normal', challenges: x.challenges ?? [], variants: x.variants ?? [], pickedOrder: null,
  path: [...ch.steps.filter((/** @type {any} */ s) => s.choices).map((/** @type {any} */ s) => ({ kind: 'choice', step: s.id ?? s.choices, choice: s.choices, picked: B.choices.find((/** @type {any} */ c) => c.id === s.choices).default })), { kind: 'seg', step: ch.steps.at(-1).seg, seg: ch.steps.at(-1).seg, role: x.role ?? ch.steps.at(-1).roles[0], result: null }] });
/** 照數量看成不成立 @param {Record<string, [number, number]>} have 條件名 → [做到多少, 總共多少] */
const facts = have => (/** @type {any} */ c) => { const n = nameOf(c), a = typeof c[n] === 'object' ? c[n] : {}, [h, of] = have[n + (a.by ? ':' + a.by : '')] ?? have[n] ?? [0, 1]; const f = (/** @type {number} */ x) => Math.ceil(x * of - 1e-9);
  if (a.atLeast === 'all') return h >= of; if (a.atLeast !== undefined && h < a.atLeast) return false; if (a.atLeastFrac !== undefined && h < f(a.atLeastFrac)) return false; if (a.atMost !== undefined) return h <= a.atMost; return a.atLeast !== undefined || a.atLeastFrac !== undefined || h > 0; };

// ── 一、每一條「只有一段」的鏈 × 兵器 × 關、2 倍、3 倍 × 三種難度 × 每一個變化、每一張挑戰卡
let combos = 0, chains = 0, single3 = 0;
for (const f of files) {
  const B = load(f.slice(0, -5));
  for (const ch of B.chains.filter(isSingle)) { chains++;
    for (const [arms, rampage] of [...ch.arms.map((/** @type {string} */ a) => [a, 0]), ...(ch.rampageArms ?? ch.arms).flatMap((/** @type {string} */ a) => [[a, 2], [a, 3]])]) for (const role of ch.steps.at(-1).roles) for (const difficulty of ['easy', 'normal', 'hard'])
      for (const extra of [{}, ...(B.variants ?? []).map((/** @type {any} */ v) => ({ variants: [v.id] })), ...(arms === 'breakthrough' ? (B.challenges ?? []).filter((/** @type {any} */ c) => (c.rampage ?? [0, 2, 3]).includes(rampage)).map((/** @type {any} */ c) => ({ challenges: [c.id] })) : [])]) {
        combos++; const r = /** @type {any} */ (run(B, ch, { arms, rampage, role, difficulty, ...extra })), p = `${B.id} ${ch.id} ${arms} ×${rampage || 1} ${role} ${difficulty} ${JSON.stringify(extra)}`, D = resolve(r, B), S = D.segments.find((/** @type {any} */ s) => s.id === r.path.at(-1).seg);
        const g = goalOf(r, B, swap); must(g.stars.length === 3 && !JSON.stringify(g).includes('"@'), p + '：任務沒換好');
        // 剛開場：守住的都還成立，其他都還沒做到 → 不可以結束
        const start = (/** @type {any} */ c) => GUARD.includes(nameOf(c)); must(midway(g, start) === null, p + '：一開場就結束了');
        // 該做的都做到、該守的都守住 → 贏，至少一顆；什麼都沒做到也沒守住 → 不會贏
        const pos = new Map(); const sign = (/** @type {any} */ c, /** @type {boolean} */ up) => { const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null); if (l) l.forEach((/** @type {any} */ x) => sign(x, up)); else if (c.not) sign(c.not, !up); else pos.set(JSON.stringify(c), up); }; sign(g.win, true); g.stars.forEach(s => sign(s, true));
        const done = (/** @type {any} */ c) => pos.get(JSON.stringify(c)) ?? false, w = settleOne(g, 'over', done, { sec: 60 }); must(w.outcome === 'win' && w.total >= 1, p + '：都做到了卻沒贏'); if (w.total === 3) single3++;
        must(settleOne(g, 'over', c => !(pos.get(JSON.stringify(c)) ?? true), { sec: 60 }).outcome !== 'win', p + '：什麼都沒做到卻贏了');
        must(settleOne(g, 'failed', done, { sec: 60 }).outcome !== 'win' && settleOne(g, 'lost', () => false, { sec: 90, wonAt: 60 }).outcome === 'win', p + '：輸的條件成立要輸；達成以後才沒了要贏');
        // 有要守的：一定要有收得了場的東西
        if (guarded(g.win)) must(S.endWhen || (S.events ?? []).some((/** @type {any} */ e) => [e.do].flat().some((/** @type {any} */ a) => a?.end)), p + '：贏要等收場，可是沒有寫什麼時候收');
        const R = rampageOf(r, B, [{ id: 'x.bomb', gun: false }, { id: 'x.gun', gun: true }]); must(!!R === !!rampage, p);
        if (R) { const w2 = g.stars.find(s => s.win?.within)?.win.within; must(R.failAfterSec > (w2 ?? 0) && R.refillSec['x.bomb'] >= 0 && R.refillSec['x.gun'] === 0 && R.respawnSec > 0 && R.comboSec > 0 && R.usedSec === 0, p + '：無雙那一格沒換好'); }
      } } }
console.log(`${files.length} 份樣本，${chains} 條只有一段的鏈，${combos} 種組合；全部做到時三顆星的 ${single3} 種`);

// ── 二、點名的情形
const P = load('pearl-harbor-1941'), A = load('alpha-1944'), ch = (/** @type {any} */ B, /** @type {string} */ id) => B.chains.find((/** @type {any} */ c) => c.id === id);
{ // 難度：保住 5 艘
  const of = (/** @type {string} */ d) => goalOf(/** @type {any} */ (run(P, ch(P, 'air-modern'), { arms: 'breakthrough', difficulty: d })), P, swap), five = facts({ protect: [5, 8], 'shoot-down': [9, 30] });
  say(settleOne(of('easy'), 'over', five, { sec: 300 }).outcome === 'win' && settleOne(of('normal'), 'over', five, { sec: 300 }).outcome === 'lose', '四波空襲保住 5 艘：簡單（要 5）贏，普通（要 6）輸 → 結算讀得到難度');
  const n = of('normal'), one = facts({ protect: [8, 8], 'shoot-down': [1, 30] });
  say(midway(n, one) === null && settleOne(n, 'over', one, { sec: 320 }).outcome === 'win', '四波空襲打下第一架 → 不結束，守到收場才判贏');
  say(midway(n, facts({ protect: [5, 8], 'protect-failed': [6, 8] })) === 'failed' && n.lose['protect-failed'].atLeast === 6, '守不住 → 當場輸；輸的那一格沒寫數量，讀贏的那一格，跟著難度走'); }
{ // 主要目標的致命傷，和擊沉大和同一種寫法
  const g = goalOf(/** @type {any} */ (run(A, ch(A, 'air-modern'), { arms: 'breakthrough' })), A, swap), hit = facts({ doomed: [1, 1], sink: [1, 1], close: [1, 1] });
  say(midway(g, hit) === 'won' && settleOne(g, 'won', hit, { sec: 200, wonAt: 110 }).total === 3, '單段打主力艦：致命傷 → 當場贏，之後補的近身與沉沒算進星星');
  say(settleOne(g, 'lost', hit, { sec: 130, wonAt: 110 }).outcome === 'win', '致命傷以後自己才被擊落 → 還是贏');
  say(settleOne(g, 'lost', facts({}), { sec: 100 }).outcome === 'lose', '還沒打到就被擊落 → 輸');
  say(settleOne(g, 'won', hit, { sec: 200, wonAt: 110, cap: 1 }).total === 1, '電腦接手而沒做到最低貢獻 → 最多一顆'); }
{ // 時間乘數：由 schema/ 乘
  const T = (/** @type {string} */ arms, /** @type {number} */ x) => { const r = /** @type {any} */ (run(A, ch(A, 'air-modern'), { arms, rampage: x })); return goalOf(r, A, swap).stars[1].win.within; };
  say(T('breakthrough', 2) === 300 && T('historic', 2) === 480 && T('breakthrough', 3) === 450 && T('historic', 3) === 540, `目標時間：穿越 2 倍 300、史實 2 倍 300×1.6＝480、穿越 3 倍 300×1.5＝450、史實 3 倍 720 夾到上限 540`);
  const r = /** @type {any} */ (run(A, ch(A, 'air-modern'), { arms: 'breakthrough', rampage: 2 })), g = goalOf(r, A, swap), all = facts({ doomed: [1, 1], cleared: [99, 99], 'cleared:player': [99, 99] });
  say(settleOne(g, 'won', all, { sec: 400, wonAt: 300 }).stars[1].ok && !settleOne(g, 'won', all, { sec: 400, wonAt: 301 }).stars[1].ok, '第二顆星看贏的那一刻，不看收場的那一刻'); }
{ // 場長上限跨段；補彈、換機、連殺
  const B = load('tarawa-1943'), c = ch(B, 'landing'), base = /** @type {any} */ ({ ...run(B, { ...c, steps: [c.steps.at(-1)] }, { arms: 'breakthrough', rampage: 2 }), chain: 'landing' }), before = { kind: 'seg', step: 'bombard', seg: 'bombard', role: 'pilot', result: { step: 500 / STEP_SEC } };
  const one = rampageOf(base, B, []), two = rampageOf({ ...base, path: [before, ...base.path] }, B, []);
  say(one?.failAfterSec === 1200 && !timeUp(one, 1000 / STEP_SEC) && two?.usedSec === 500 && !timeUp(two, 699 / STEP_SEC) && timeUp(two, 700 / STEP_SEC), '場長上限 1,200 秒：前段用掉 500，後段 699 秒還沒到、700 秒到；只打後段 1,000 秒沒到');
  const again = rampageOf({ ...base, path: [{ ...before, restarts: 2, result: { step: 300 / STEP_SEC } }, ...base.path] }, B, []); say(again?.usedSec === 300, '前段重來過 → 只算留著的那一次');
  say(rampageOf(/** @type {any} */ (run(A, ch(A, 'air-modern'), { arms: 'historic', rampage: 2 })), A, [{ id: 'example.torpedo-heavy', gun: false }, { id: 'example.bomb', gun: false }])?.refillSec['example.torpedo-heavy'] === 4, '個別武器的補彈秒數：重魚雷 4 秒，其他 2 秒');
  const X = load('special-1945-b'), x = rampageOf(/** @type {any} */ (run(X, ch(X, 'sweep'), { arms: 'historic', rampage: 2 })), X, [{ id: 'pacific.special-store', gun: false }]); say(x?.showCombo === false && !('pacific.special-store' in x.refillSec), '任務物件不補；不顯示連殺的那幾場 showCombo 是 false');
  const M = load('midway-1942'), t = (/** @type {number} */ n) => { const r = /** @type {any} */ (run(M, ch(M, 'air-modern'), { arms: 'breakthrough', rampage: n })); return times(r, resolve(r, M), M.segments.find((/** @type {any} */ s) => s.id === 'four-decks')).failAfter; }; say(t(2) === 720 && t(3) === 960, '上限分倍數寫的：2 倍 720、3 倍 960'); }
console.log(bad ? `不對 ${bad}` : '全部對'); process.exit(bad ? 1 : 0);
