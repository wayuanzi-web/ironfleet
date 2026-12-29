// 只有一段的戰役怎麼判、整場無雙換到哪一格：用 9 份樣本戰役檔照秒數演。沒有真的打：單位的狀態是照秒數寫死的，查的是任務有沒有換好、什麼時候結束、判出什麼。
// 0-5d、0-5e 的核對程式搬過來的，每一句都沒少。真的打的那一半在 engine/core/test/。任務怎麼換（goal-of.mjs）是 1-2 的 engine/schema/ 做好以前的替身。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { reached, guarded, tick, begin, canRetry, canFast, hope, AFTER, STAY, settleOne, timeUp } from '../../engine/core/end.js';
import { isSingle, nextStep, judge, chainState } from '../../engine/core/route.js';
import { resolve, goalOf, orderIn, rampageOf, times, STEP_SEC } from './goal-of.mjs';
const dir = fileURLToPath(new URL('../../docs/plans/08-samples', import.meta.url)), files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(), load = n => JSON.parse(fs.readFileSync(`${dir}/${n}.json`, 'utf8'));
const KINDS = JSON.parse(fs.readFileSync(`${dir}/../08-conditions.json`, 'utf8'));
/** say：一句一個測試；must：格子太多，湊成一個測試，錯的全部列出來 */
let wrong = []; const say = (ok, m) => { test(m, () => assert.ok(ok)); }, must = (ok, m) => { if (!ok) wrong.push(m); }, total = name => { const list = wrong; wrong = []; test(name, () => assert.deepEqual(list, [])); };
const swap = n => ({ place: n.slice(1) }), nameOf = c => Object.keys(c)[0], chainOf = (B, id) => B.chains.find(c => c.id === id);
const run = (B, ch, x = {}) => ({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms: x.arms, rampage: x.rampage ?? 0, difficulty: x.difficulty ?? 'normal', challenges: x.challenges ?? [], variants: x.variants ?? [], pickedOrder: x.pickedOrder ?? null,
  path: [...ch.steps.filter(s => s.choices).map(s => ({ kind: 'choice', step: s.id ?? s.choices, choice: s.choices, picked: B.choices.find(c => c.id === s.choices).default })), { kind: 'seg', step: ch.steps.at(-1).seg, seg: ch.steps.at(-1).seg, role: x.role ?? ch.steps.at(-1).roles?.[0], result: null }] });
const goal = (B, id, x) => goalOf(run(B, chainOf(B, id), x), B, swap, KINDS);

// ── 一、開場那一步，每一種條件成不成立。**這張是另外照條件的意思寫的，不讀 08-conditions.json**，兩邊對不上就是有一邊錯
const zero = a => a.atLeast === 'all' || a.atLeast > 0 || a.atLeastFrac > 0 ? false : 'atMost' in a || 'atMostFrac' in a || 'maxRun' in a;   // 還沒有發生過任何一次
const yes = () => true, no = () => false;
const OPENING = {
  sink: zero, destroy: zero, cleared: zero, doomed: zero, disabled: zero, 'flightdeck-out': zero, 'sink-class': zero, hit: zero, dive: zero, 'shoot-down': zero, 'protect-failed': zero, 'state-time': zero, released: zero, 'enemy-withdraw': zero, 'forced-turn': zero, reach: zero, 'fire-spread': zero, inflight: zero,
  protect: yes, survive: yes, hull: yes, fuel: yes, usable: yes, undetected: yes, escort: yes,   // 都還在、還滿、還沒人看到
  'deny-arrival': yes,                                                                          // 敵人還沒走到
  'damage-taken': yes, 'no-friendly-fire': yes, 'no-hit-tag': yes, restarts: yes,                // 一次都還沒發生，本來就只准寫「最多」
  heel: no, straddle: no, close: no, 'strafe-chain': no, streak: no, sequence: no, 'player-lost': no, 'time-bought': no, tonnage: no, dodged: no, pinned: no, coverage: no, 'hit-rate': no, procedure: no, seal: no, breach: no, 'keep-in-box': no,
  returned: no, escape: no, capture: no, hold: no, 'survive-until': no, t: no, 'cease-fire': no, chose: no, win: no,
};
must(JSON.stringify(Object.keys(OPENING).sort()) === JSON.stringify(Object.keys(KINDS).sort()), '條件表和開場狀態的條件不一樣多：' + [...Object.keys(OPENING), ...Object.keys(KINDS)].filter(k => !(k in OPENING) || !(k in KINDS)));
const opening = c => { const a = c[nameOf(c)]; return OPENING[nameOf(c)](a && typeof a === 'object' ? a : {}); };
let forms = 0;
for (const k in KINDS) for (const a of [{ atLeast: 1 }, { atMost: 0 }, { atMostFrac: 0.3 }, {}]) for (const c of [{ [k]: a }, { not: { [k]: a } }]) {
  if (k === 'win' || (k === 'procedure' && a.atMost === 0)) continue;
  forms++; const at0 = c.not ? !opening(c.not) : opening(c); must(!at0 || guarded(c, KINDS), `${JSON.stringify(c)}：開場就成立，卻沒有算成要守的`);
}
must(JSON.stringify([...Object.keys(AFTER), ...STAY].sort()) === JSON.stringify(Object.keys(KINDS).sort()), '停手以後那張表和條件表的條件不一樣多');
total(`${Object.keys(KINDS).length} 種條件 × 寫法 ${forms} 個：開場就成立的都算要守`);

// ── 二、照秒數演一遍。`w` 給一秒的樣子；每秒判一次
function play(g, w, { afterWin = 0, max = 4000 } = {}) {
  let st = begin(), sec = 0, x; for (; sec <= max; sec++) { x = { sec, ...w(sec, st) }; st = tick(st, g, x, afterWin); if (st.ended) break; }
  if (!st.ended) return { text: '收不了場' };
  const r = settleOne(g, st.ended, x.seen, { wonAt: st.wonAt, cap: st.cap, can: st.can, due: reached(st), since: x.since }), s = r.stars.map(v => v.ok ? 1 : 0).join('');
  return { ...r, sec, wonAt: st.wonAt, stopAt: st.stopAt, text: `${st.ended} ${{ win: '贏', lose: '輸', partial: '部分' }[r.outcome]} ${r.outcome === 'partial' ? r.partialStars : s} ${sec}` };
}
/** 照數量看成不成立 @param {Record<string, [number, number]>} have 條件名（可加 `:player`、`:分隊`）→ [做到多少, 總共多少] */
const facts = have => c => { const n = nameOf(c), a = typeof c[n] === 'object' ? c[n] : {}, [h, of] = have[n + ':' + a.group] ?? have[n + ':' + a.by] ?? have[n] ?? [0, 1]; const f = x => Math.ceil(x * of - 1e-9);
  if (a.atLeast === 'all') return h >= of; if (a.atLeast !== undefined && h < a.atLeast) return false; if (a.atLeastFrac !== undefined && h < f(a.atLeastFrac)) return false; if (a.atMost !== undefined) return h <= a.atMost; return a.atLeast !== undefined || a.atLeastFrac !== undefined || h > 0; };
const from = (t, at, n = 1) => t >= at ? n : 0;

// ── 三、每一種收場 × 每一種任務 × 三顆星。答案是手寫的：收場、輸贏、三顆星、第幾秒
{
  const star = [{ win: true }];
  const M = {
    擊沉: { afterWin: 90, goal: { win: { sink: { group: 'bb', atLeast: 1 } }, stars: [...star, { all: [{ close: { atLeast: 2 } }, { not: { 'player-lost': true } }] }, { 'sink-class': { group: 'bb', class: 'cap-left' } }] },
      // 60、200 秒命中，225 致命傷，320 沉，330 沉法才定
      w: t => ({ hits: [60, 200], sinking: () => t >= 225 && t < 330, have: { sink: [from(t, 320), 1], close: [from(t, 60) + from(t, 200), 2], 'sink-class': [from(t, 330), 1] } }) },
    保住: { goal: { win: { all: [{ protect: { group: 'cv', atLeast: 4 } }, { hit: { atLeast: 1 } }] }, lose: { 'protect-failed': { group: 'cv', atLeast: 3 } }, stars: [...star, { protect: { group: 'cv', atLeast: 5 } }, { 'no-hit-tag': { tag: 'civil' } }] },
      // 6 艘；守得住的沉 1 艘，守不住的 300 秒沉到剩 3；這一段自己的收場在 480
      w: (t, ok) => ({ hits: [60], own: t >= 480 ? 'end' : null, have: { protect: [6 - from(t, 250) - (ok ? 0 : from(t, 300, 2)), 6], 'protect-failed': [from(t, 250) + (ok ? 0 : from(t, 300, 2)), 6], hit: [from(t, 60), 1], 'no-hit-tag': [1, 1] } }) },
    不讓走到: { goal: { win: { all: [{ 'deny-arrival': { group: 'bb', holdSec: 10 } }, { hit: { atLeast: 1 } }] }, lose: { reach: { group: 'bb', atLeast: 1 } }, stars: [...star, { hull: { atLeastFrac: 0.5 } }, { not: { 'player-lost': true } }] },
      w: (t, ok) => ({ hits: [60], own: t >= 480 ? 'end' : null, have: { 'deny-arrival': [ok || t < 300 ? 1 : 0, 1], reach: [ok ? 0 : from(t, 300), 1], hit: [from(t, 60), 1], hull: [1, 1] } }) },
    補刀秒數: { afterWin: 30, goal: { win: { doomed: { group: 'bb', atLeast: 1 } }, stars: [...star, { win: { within: 150, after: 'first-hit' } }, { not: { 'player-lost': true } }] },
      // 60 秒第一次命中，200 秒最後一次，205 秒致命傷：離第一次命中 145 秒
      w: t => ({ hits: [60, 200], sinking: () => false, have: { doomed: [from(t, 205), 1] } }) },
  };
  const dry = { 擊沉: 'won 贏 111 410', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 111 235' };   // 什麼事都沒有的那一局
  const all = (a, b = [a, a]) => ({ 擊沉: a, 保住: b, 不讓走到: b, 補刀秒數: a });
  const E = {
    '彈藥打光（哪一種 onDry 都一樣，只給鍵），沒有按': [() => ({}), dry],
    '敵人清光（只給快轉）': [t => ({ enemies: t < 202 }), dry],
    '命中以後離開（返航、結算、結束這一場）': [t => ({ key: t === 201 ? 'leave' : null }), { 擊沉: 'over 贏 111 330', 保住: ['over 輸 000 201', 'over 輸 000 201'], 不讓走到: ['over 輸 000 201', 'over 輸 000 201'], 補刀秒數: 'over 贏 111 205' }],
    '還沒打出致命的就離開': [t => ({ key: t === 100 ? 'leave' : null }), all('over 輸 000 100')],
    '贏了以後離開': [(t, m) => ({ key: t === (m === '擊沉' ? 325 : 210) ? 'leave' : null }), { 擊沉: 'won 贏 111 330', 補刀秒數: 'won 贏 111 210' }],
    '離開，然後那架被打下': [t => ({ key: t === 201 ? 'leave' : null, lost: t >= 203 ? 'end' : null }), all('lost 輸 000 203', ['over 輸 000 201', 'over 輸 000 201'])],
    '按重來，可是船還在沉': [t => ({ key: t === 240 ? 'retry' : null }), { 擊沉: 'won 贏 111 410', 保住: ['failed 輸 000 240', 'failed 輸 000 240'], 不讓走到: ['failed 輸 000 240', 'failed 輸 000 240'], 補刀秒數: 'won 贏 111 235' }],
    '自己的收場到了，船還在沉': [(t, m) => m === '擊沉' || m === '補刀秒數' ? { own: t >= 202 ? 'end' : null } : {}, { 擊沉: 'over 贏 111 330', 補刀秒數: 'over 贏 111 205' }],
    '自己的收場到了，還沒打出致命的': [(t) => ({ own: t >= 150 ? 'end' : null }), { 擊沉: 'over 輸 000 150', 保住: ['over 贏 111 150', 'over 贏 111 150'], 不讓走到: ['over 贏 111 150', 'over 贏 111 150'], 補刀秒數: 'over 輸 000 150' }],
    '電腦接手，最低貢獻有做到': [t => ({ lost: t >= 201 ? 'ai-takeover' : null, needs: true }), { 擊沉: 'won 贏 101 330', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 110 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 110 205' }],
    '電腦接手，最低貢獻沒做到': [t => ({ lost: t >= 201 ? 'ai-takeover' : null, needs: false }), { 擊沉: 'won 贏 100 320', 保住: ['over 贏 100 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 100 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 100 205' }],
    '時間到，還沒贏': [t => ({ timeUp: t >= 202 }), all('timeout 輸 000 202')],
    '時間到，已經贏了': [t => ({ timeUp: t >= 325 }), { 擊沉: 'won 贏 111 410', 補刀秒數: 'won 贏 111 235' }],
    '玩家沒了（end），還沒贏': [t => ({ lost: t >= 202 ? 'end' : null }), all('lost 輸 000 202')],
    '玩家沒了（end），已經贏了': [(t, m) => ({ lost: t >= (m === '擊沉' ? 322 : 210) ? 'end' : null }), { 擊沉: 'lost 贏 101 330', 補刀秒數: 'lost 贏 110 210' }],
    '時間表寫死贏': [t => ({ own: t >= 210 ? 'script-win' : null }), { 擊沉: 'script-win 贏 110 210', 保住: ['script-win 贏 111 210', 'script-win 贏 111 210'], 不讓走到: ['script-win 贏 111 210', 'script-win 贏 111 210'], 補刀秒數: 'script-win 贏 111 210' }],
    '時間表寫死輸': [t => ({ own: t >= 202 ? 'script-lose' : null }), all('script-lose 輸 000 202')],
    '什麼都沒寫，也沒有人收': [() => ({ own: null }), { 擊沉: 'won 贏 111 410', 保住: ['over 贏 111 1800', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 1800', 'failed 輸 000 300'], 補刀秒數: 'won 贏 111 235' }],
  };
  let n = 0;
  for (const [end, [ev, want]] of Object.entries(E)) for (const [m, x] of Object.entries(want)) for (const [i, answer] of [x].flat().entries()) {
    const D = M[m], g = { ...D.goal, hold: guarded(D.goal.win, KINDS) }; must(g.hold === ['保住', '不讓走到'].includes(m), m + ' 該不該守到收場');
    const got = play(g, t => { const b = D.w(t, i === 0), e = ev(t, m), last = b.hits.findLast(h => h <= t); const have = { ...b.have, 'player-lost': [e.lost ? 1 : 0, 1] };
      return { own: b.own, sinking: b.sinking, hitAgo: last === undefined ? undefined : t - last, since: a => a === 'first-hit' && t >= b.hits[0] ? b.hits[0] : null, seen: facts(have), ...e }; }, D).text;
    n += 3; must(got === answer, `${end} × ${m}${Array.isArray(x) ? (i ? '（守不住）' : '（守得住）') : ''}：應該 ${answer}，算出 ${got}`);
  }
  total(`${Object.keys(E).length} 種收場 × ${Object.keys(M).length} 種任務 × 三顆星：${n} 格`);
}

// ── 四、每一條「只有一段」的鏈 × 兵器 × 關、2 倍、3 倍 × 三種難度 × 每一個變化、每一張挑戰卡、每一道題目
let combos = 0, chains = 0, single3 = 0, withOrder = 0, left = 0;
const leavesOf = c => c.all || c.any || Array.isArray(c.of) ? (c.all ?? c.any ?? c.of).flatMap(leavesOf) : c.not ? leavesOf(c.not) : [c], holdsOf = (c, f) => c.all ? c.all.every(x => holdsOf(x, f)) : c.any ? c.any.some(x => holdsOf(x, f)) : Array.isArray(c.of) ? c.of.filter(x => holdsOf(x, f)).length >= c.atLeast : c.not ? !holdsOf(c.not, f) : f(c);
for (const f of files) {
  const B = load(f.slice(0, -5));
  for (const ch of B.chains.filter(isSingle)) { chains++;
    for (const [arms, rampage] of [...ch.arms.map(a => [a, 0]), ...(ch.rampageArms ?? ch.arms).flatMap(a => [[a, 2], [a, 3]])]) for (const role of ch.steps.at(-1).roles) for (const difficulty of ['easy', 'normal', 'hard']) {
      const seg = B.segments.find(s => s.id === ch.steps.at(-1).seg), own = r => typeof seg.roles[r].goal === 'string' ? own(seg.roles[r].goal.slice(1)) : seg.roles[r].goal ?? (seg.roles[r].shareWith && own(seg.roles[r].shareWith));
      const orders = rampage ? [] : (ch.goal ?? own(role))?.[arms]?.orders ?? [];
      for (const extra of [{}, ...(B.variants ?? []).map(v => ({ variants: [v.id] })), ...orders.map(o => ({ pickedOrder: o.id })), ...(arms === 'breakthrough' ? (B.challenges ?? []).filter(c => (c.rampage ?? [0, 2, 3]).includes(rampage)).map(c => ({ challenges: [c.id] })) : [])]) {
        combos++; if (extra.pickedOrder) withOrder++; const r = run(B, ch, { arms, rampage, role, difficulty, ...extra }), p = `${B.id} ${ch.id} ${arms} ×${rampage || 1} ${role} ${difficulty} ${JSON.stringify(extra)}`, D = resolve(r, B), S = D.segments.find(s => s.id === r.path.at(-1).seg);
        const g = goalOf(r, B, swap, KINDS); must(g.stars.length === 3 && !JSON.stringify(g).includes('"@') && !('orders' in g), p + '：任務沒換好');
        // 剛開場：照上面另外寫的開場狀態 → 不可以結束、不可以算贏
        const s0 = tick(begin(), g, { sec: 0, seen: opening }); must(!s0.ended && s0.wonAt === null, p + '：一開場就結束了');
        // 該做的都做到、該守的都守住 → 贏，至少一顆；反過來 → 不會贏
        const pos = new Map(); const sign = (c, up) => { const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null); if (l) l.forEach(x => sign(x, up)); else if (c.not) sign(c.not, !up); else pos.set(JSON.stringify(c), up); }; sign(g.win, true); g.stars.forEach(s => sign(s, true));
        const done = c => pos.get(JSON.stringify(c)) ?? false, w = play(g, t => ({ seen: t < 60 ? opening : done, own: g.hold && t >= 90 ? 'end' : null, since: () => 0 })); must(w.outcome === 'win' && w.total >= 1, p + '：都做到了卻沒贏 ' + w.text); if (w.total === 3) single3++; else must(JSON.stringify(g.stars).includes('"any":[]'), p + '：都做到了，三顆星少一顆');
        must(w.wonAt === (g.hold ? 90 : 60), p + '：贏的時刻不對 ' + w.wonAt);
        must(play(g, t => ({ seen: t < 60 ? opening : c => !(pos.get(JSON.stringify(c)) ?? true), own: t >= 90 ? 'end' : null })).outcome !== 'win', p + '：什麼都沒做到卻贏了');
        must(play(g, t => ({ seen: opening, own: t >= 700 ? 'end' : null })).text !== '收不了場', p + '：收不了場');
        must(tick(begin(), g, { sec: 60, seen: opening, lost: 'end' }).wonAt === null, p + '：早點送死反而贏');
        // 離開：一開場就走不會贏；飛回去的都算到得了，也一樣
        const home = c => leavesOf(c).every(x => AFTER[nameOf(x)] === 'travel'), quit = (at, before) => play(g, t => ({ key: t === at ? 'leave' : null, own: t >= 700 ? 'end' : null, since: () => 0, seen: c => t >= 100 && home(c) ? done(c) : before(c) }));
        must(quit(0, opening).outcome !== 'win', p + '：一開場就離開也贏');
        // 贏的條件裡，少做到任何一條（飛回去的除外）就離開 → 不會贏；要守的不管做到多少，離開都不會贏
        for (const miss of leavesOf(g.win)) if (AFTER[nameOf(miss)] !== 'travel') { const key = JSON.stringify(miss), part = c => JSON.stringify(c) === key ? !done(c) : done(c); if (g.hold || !holdsOf(g.win, part)) { left++; must(quit(50, part).outcome !== 'win' && quit(50, part).sec <= 700, `${p}：少了 ${key} 就離開，也贏`); } }
        if (g.hold) must(quit(50, done).outcome !== 'win', p + '：要守的，提早離開也贏');
        if (g.hold) must(S.endWhen || (S.events ?? []).some(e => [e.do].flat().some(a => a?.end)), p + '：贏要等收場，可是沒有寫什麼時候收');
        if (!orders.length && !rampage && JSON.stringify(g.stars).includes('"any":[]')) must(false, p + '：用了 @order 卻沒有題目');
        const R = rampageOf(r, B, [{ id: 'x.bomb', gun: false }, { id: 'x.gun', gun: true }]); must(!!R === !!rampage, p);
        if (R) { const w2 = g.stars.find(s => s.win?.within)?.win.within; must(R.failAfterSec > (w2 ?? 0) && R.refillSec['x.bomb'] >= 0 && R.refillSec['x.gun'] === 0 && R.respawnSec > 0 && R.comboSec > 0 && R.usedSec === 0, p + '：無雙那一格沒換好'); }
      } } }
}
total(`${files.length} 份樣本，${chains} 條只有一段的鏈，${combos} 種組合（帶題目的 ${withOrder}）；全部做到時三顆星的 ${single3} 種，其他是沒選題目的，兩顆；少做一樣就離開的 ${left} 種，都不會贏`);

// ── 五、點名的情形
const P = load('pearl-harbor-1941'), A = load('alpha-1944'), Mid = load('midway-1942'), Doo = load('doolittle-1942'), Sam = load('samar-1944'), Bri = load('britain-1940'), Nig = load('guadalcanal-night2-1942');
{ // 射完就走，船還在沉
  const g = goal(Mid, 'sub-modern', { arms: 'breakthrough' }), w = (escape, key, x = () => ({})) => t => ({ key: t === key ? 'leave' : null, hitAgo: t >= 200 ? t - 200 : undefined, sinking: () => t >= 210 && t < 320, seen: facts({ sink: [from(t, 320, 2), 4], escape: [escape && t >= escape ? 1 : 0, 1], 'player-lost': [x(t).lost ? 1 : 0, 1], 'sink:player': [0, 4] }), ...x(t) });
  const sub = (...a) => play({ ...g, stars: [g.stars[0], g.stars[0], { sink: { group: 'carriers', atLeast: 3 } }] }, w(...a));   // 第二顆換成「贏了」，只看收場
  say(sub(380).text === 'won 贏 110 380' && sub(380, 205).text === 'over 贏 110 380', '現代潛艦（finish）：200 秒最後命中、320 沉兩艘、380 脫離 → 不按「結算」或 205 秒就按，都是 380 秒贏、2 星');
  say(sub(null, 205).text === 'over 輸 000 1800', '同一局，按了「結算」可是一直沒脫離 → 整段的時間到了收場，不會卡住');
  say(sub(380, null, t => ({ lost: t >= 350 ? 'end' : null })).text === 'lost 部分 1 350' && sub(380, 205, t => ({ lost: t >= 350 ? 'end' : null })).text === 'lost 部分 1 350', '同一局，350 秒自己沉了 → 部分達成 1 顆（檔案寫的「打沉兩艘但沒回來」），先按「結算」也一樣'); }
{ const g = goal(Doo, 'raid-modern', { arms: 'breakthrough' }), w = (key, lost) => t => ({ key: t === key ? 'leave' : null, lost: lost && t >= lost ? 'end' : null, hitAgo: t >= 40 ? t - 40 : undefined, seen: facts({ hit: [from(t, 40), 1], destroy: [from(t, 45, 6), 8], reach: [from(t, 95), 1], 'no-hit-tag': [0, 1] }) });
  say(play(g, w(null)).text === 'won 贏 111 95', '單段轟炸（return）：40 秒炸中、46 秒投完、95 秒飛出海岸 → return 只給鍵，95 秒贏、3 星');
  say(play(g, w(50)).text === 'over 贏 111 95' && play(g, w(20)).outcome === 'lose', '同一局，50 秒按「返航」→ 電腦接著飛出去，一樣 95 秒贏、3 星；還沒炸中就按 → 輸');
  say(play(g, w(50, 80)).text === 'lost 輸 000 80' && play(g, w(null, 80)).text === 'lost 輸 000 80', '80 秒被打下：先按「返航」和自己飛，都是輸'); }
{ // 重來
  const g = goal(A, 'air-modern', { arms: 'breakthrough' }), miss = t => ({ key: t === 160 ? 'retry' : null, seen: facts({}) }), hit = t => ({ ...miss(t), hitAgo: t >= 90 ? t - 90 : undefined, sinking: () => t >= 110 && t < 260, seen: facts({ doomed: [from(t, 170), 1], sink: [from(t, 260), 1], close: [1, 1] }) });
  say(play(g, miss).text === 'failed 輸 000 160' && play(g, t => ({ ...miss(t), key: null })).text === 'over 輸 000 1800', '打光了多給一顆「重來」：沒按就接著打，按了才結束');
  say(play(g, hit, { afterWin: 90 }).text === 'won 贏 111 260', '船正在沉的時候按「重來」不算數（鍵也不出來）→ 照樣贏');
  const st = begin(), idle = { sec: 200, seen: facts({}) }; say(canRetry(g, st, idle) && !canRetry(g, st, { ...idle, inflight: true }), '還有彈在飛，先不給「重來」'); }
{ // 電腦接手
  for (const [B, id, name] of [[A, 'sea', '範例'], [Sam, 'charge', '薩馬島']]) { const g = goal(B, id, { arms: 'historic' });
    const w = failAt => t => ({ lost: t >= 70 ? 'ai-takeover' : null, needs: false, own: t >= 480 ? 'end' : null, seen: facts({ protect: [6 - from(t, failAt, 3), 6], 'protect-failed': [from(t, failAt, 6), 6], 'forced-turn': [from(t, 60), 1], 'time-bought': [from(t, 65, 400), 1e9] }) });
    say(play(g, w(300)).text === 'failed 輸 000 300' && play(g, w(9999)).text === 'over 贏 100 480', `${name}：60 秒逼轉向、70 秒自己沉 → 300 秒守不住是輸；守到 480 秒才判贏，最多一顆`); }
  const g = goal(A, 'air-modern', { arms: 'breakthrough' }), w = (needs, x = () => ({})) => t => ({ lost: t >= 100 ? 'ai-takeover' : null, needs, seen: facts({ doomed: [from(t, 500), 1], sink: [from(t, 500), 1], close: [1, 1] }), ...x(t) });
  say(play(g, w(false)).text === 'won 贏 100 500' && play(g, w(true, t => ({ own: t >= 400 ? 'end' : null }))).text === 'over 輸 000 400', '打得到就贏的：電腦接手，友軍 500 秒打沉 → 贏，沒做到最低貢獻最多一顆；這一段 400 秒就收場的 → 輸'); }
{ // 沒有人會自己收的
  const g = goal(Bri, 'bounce', { arms: 'historic' }), w = x => t => ({ seen: facts({ hull: [1, 1] }), ...x(t) }), gone = t => ({ enemies: t < 400 });
  say(play(g, w(gone)).text === 'over 輸 000 1800' && play(g, w(t => ({ ...gone(t), key: t === 410 ? 'leave' : null }))).text === 'over 輸 000 410', '不列顛史實：敵機都飛走 → 不替玩家收；按「結算」當場收，都不按 1,800 秒保底');
  say(play(g, w(t => ({ key: t === 30 ? 'leave' : null }))).text === 'over 輸 000 30', '一開始就按「返航」→ 輸');
  say(!canFast(begin(), { sec: 1, seen: () => false }) && canFast(begin(), { sec: 1, seen: () => false, enemies: false }) && canFast({ ...begin(), gone: true }, { sec: 1, seen: () => false }) && canFast({ ...begin(), stopAt: 1, why: 'over' }, { sec: 1, seen: () => false }), '「快轉」只在敵人清光、玩家沒了、停手等結果時才給'); }
{ // 第 6 輪審核的 7 列。左邊敵人還在，右邊敵人清光（或打光）：答案一定一樣
  const three = [{ win: true }, { win: true }, { win: true }], G = (win, stars = three) => ({ win, stars, hold: guarded(win, KINDS) }), W = f => t => { const x = f(t); return { ...x, seen: c => !!x.seen[nameOf(c)] }; }, P = (g, f, afterWin = 0) => play(g, W(f), { afterWin }).text;
  const a = G({ all: [{ 'survive-until': 300 }, { protect: { atLeast: 2 } }, { destroy: { by: 'player', atLeast: 2 } }] }), wa = e => t => ({ own: t >= 300 ? 'end' : null, enemies: t < e, seen: { 'survive-until': t >= 300, protect: 1, destroy: t >= 60 } });
  say(P(a, wa(9999)) === 'over 贏 111 300' && P(a, wa(240)) === 'over 贏 111 300', '1a 撐 300 秒＋保住 2 處＋自己打掉 2，240 秒清光 → 300 秒贏、3 星');
  const b = G({ all: [{ 'survive-until': 300 }, { 'shoot-down': { by: 'player', atLeast: 1 } }] }), wb = e => t => ({ own: t >= 300 ? 'end' : null, enemies: t < e, seen: { 'survive-until': t >= 300, 'shoot-down': t >= 60 } });
  say(P(b, wb(9999)) === 'over 贏 111 300' && P(b, wb(240)) === 'over 贏 111 300', '1b 撐 300 秒＋自己擊落 1，240 秒清光或打光 → 300 秒贏、3 星');
  const c = G({ sink: { group: 'bb' } }, [{ win: true }, { close: {} }, { 'sink-class': { group: 'bb', class: 'cap-left' } }]), wc = e => t => ({ enemies: t < e, sinking: () => t >= 225 && t < 326, seen: { sink: t >= 320, 'sink-class': t >= 326, close: t >= 380 } });
  say(P(c, wc(9999), 90) === 'won 贏 111 410' && P(c, wc(320), 90) === 'won 贏 111 410', '1c 主力艦 320 秒沉、380 秒補到第二趟近身 → 補戰果的 90 秒照給，3 星');
  const d = G({ sink: { group: 'bb' } }), wd = e => t => ({ enemies: t < e, hitAgo: t >= 260 ? t - 260 : t >= 200 ? t - 200 : undefined, sinking: () => t >= 270 && t < 340, seen: { sink: t >= 340 } });
  say(P(d, wd(9999), 90) === 'won 贏 111 430' && P(d, wd(200), 90) === 'won 贏 111 430', '1d 護航清光、主力艦被打停，260 秒再命中 → 340 秒沉，贏');
  const e = G({ all: [{ reach: {} }, { cleared: { atLeastFrac: 0.8 } }] }), we = key => t => ({ enemies: t < 300, timeUp: t >= 1200, key: t === key ? 'leave' : null, seen: { reach: t >= 700, cleared: t >= 280 } });
  say(P(e, we(null)) === 'won 贏 111 700' && P(e, we(310)) === 'over 贏 111 700', '1e 300 秒清光，700 秒走到定點 → 贏；清光以後按「結算」，電腦開過去也一樣');
  const f = G({ all: [{ protect: { atLeast: 4 } }, { 'forced-turn': { by: 'player', atLeast: 1 } }] }), wf = x => t => ({ own: t >= 480 ? 'end' : null, needs: false, seen: { protect: 1, 'forced-turn': t >= 60 }, ...x(t) });
  say(P(f, wf(t => ({ lost: t >= 61 ? 'ai-takeover' : null }))) === 'over 贏 100 480' && P(f, wf(t => ({ key: t === 61 ? 'leave' : null, lost: t >= 65 ? 'ai-takeover' : null }))) === 'over 輸 000 61', '2a 61 秒自己沉 → 最多一顆；61 秒自己走 → 沒守到，輸');
  say(P(f, wf(t => ({ lost: t >= 100 ? 'end' : null }))) === 'lost 輸 000 100' && P(f, wf(t => ({ key: t === 99 ? 'leave' : null, lost: t >= 100 ? 'end' : null }))) === 'over 輸 000 99', '2b 100 秒被擊落 → 輸；99 秒先走 → 一樣輸'); }
{ // 要守的：不提早贏
  const only = { win: { 'deny-arrival': { group: 'tanks', holdSec: 20 } }, stars: [{ win: true }, { win: true }, { win: true }] }, both = { win: { all: [only.win, { hit: { by: 'player', atLeast: 1 } }] }, stars: only.stars };
  const w = t => ({ seen: facts({ 'deny-arrival': [1, 1], hit: [from(t, 30), 1] }), own: t >= 300 ? 'end' : null }), H = g => ({ ...g, hold: guarded(g.win, KINDS) });
  say(play(H(only), w).text === 'over 贏 111 300', '只有「不讓敵人走到」→ 第 0 步不贏，守到收場才贏');
  say(play(H(both), w).text === 'over 贏 111 300', '「不讓敵人走到＋打中一發」→ 打中第一發不結束');
  const tag = a => play(H({ win: { all: [{ 'no-hit-tag': a }, { hit: { atLeast: 1 } }] }, stars: only.stars }), t => ({ seen: c => c['no-hit-tag'] ? t < 200 : t >= 30, own: t >= 300 ? 'end' : null })).text;
  say(guarded({ 'no-hit-tag': { tag: 'civil' } }, KINDS) && guarded({ 'no-hit-tag': { tag: 'civil', atMost: 0 } }, KINDS) && tag({ tag: 'civil' }) === 'over 輸 000 300' && tag({ tag: 'civil' }) === tag({ tag: 'civil', atMost: 0 }), '「沒打到不可打的區域」寫不寫 atMost 結果一樣');
  const n = goal(Nig, 'night', { arms: 'historic' }); say(n.hold && play(n, t => ({ seen: facts({ 'deny-arrival': [1, 1], disabled: [from(t, 200), 1], 'hit:player': [from(t, 90), 1], hit: [from(t, 90), 1] }), own: t >= 200 ? 'end' : null })).outcome === 'win', '瓜島第二夜：癱掉霧島那一刻，`endWhen` 收場、判贏'); }
{ // 停手以後等什麼、不等什麼
  const T3 = [{ win: true }, { win: true }, { win: true }], bb = { sink: { group: 'bb' } }, G = (win, third = T3[2], x = {}) => ({ win, stars: [T3[0], T3[1], third], hold: guarded(win, KINDS), ...x }), at = t => c => { const v = t[nameOf(c)]; return typeof v === 'number' ? v : Infinity; };
  const W = (times, x = () => ({})) => t => ({ seen: c => t >= at(times)(c), ...x(t) }), key = n => t => ({ key: t === n ? 'leave' : null }), sinking = (a, b) => t => ({ sinking: g => g === 'bb' && t >= a && t < b }), mix = (...f) => t => Object.assign({}, ...f.map(g => g(t)));
  say(play(G(bb, { cleared: { group: 'dd' } }), W({ sink: 320, cleared: 310 }, mix(key(201), sinking(150, 330)))).text === 'over 贏 110 320', '離開以後友軍才清掉護航 → 那顆星不給：離開那一步拿不到的，之後也拿不到');
  say(play(G({ hit: {} }, T3[2], { partial: [{ when: bb, stars: 1 }] }), W({ hit: 230, sink: 250 }, mix(key(201), sinking(150, 250)))).text === 'over 部分 1 250', '離開以後友軍才做到贏的條件 → 不算贏');
  say(play(G({ hit: {} }, { returned: {} }), W({ hit: 100 }, t => ({ lost: t >= 110 ? 'end' : null })), { afterWin: 90 }).text === 'lost 贏 110 110', '那架沒了 → 不再等它飛回去');
  say(play(G(bb), W({}, mix(key(100), sinking(50, 9999)))).text === 'over 輸 000 400', '一直沉不下去的 → 最多等 300 秒');
  // 第 7 輪審核說沒蓋到的，和 0-5e 補的
  say(play(G(bb), W({ sink: 300 }, mix(key(200), sinking(150, 300), t => ({ timeUp: t >= 250 })))).text === 'timeout 輸 000 250', '停手等的時候，無雙的場長上限到了、還沒贏 → 當場輸');
  say(play(G(bb, T3[2], { lose: { protect: {} } }), W({ sink: 300, protect: 250 }, mix(key(200), sinking(150, 300)))).text === 'failed 輸 000 250', '停手等的時候，輸的條件成立 → 當場輸');
  { const st = { ...begin(), wonAt: 100 }; say(!canRetry(G(bb), st, { sec: 110, seen: () => false }) && play(G(bb), W({ sink: 100 }, t => ({ key: t === 110 ? 'retry' : null })), { afterWin: 90 }).text === 'won 贏 111 190', '贏了以後不給「重來」，按了也不理'); }
  say(goal(Mid, 'sub-modern', { arms: 'breakthrough' }).partial[0].hold === false && (() => { const B = load('midway-1942'); B.segments.find(s => s.id === 'wire-guided').roles.skipper.goal.breakthrough.partial.push({ when: { protect: { group: 'akagi' } }, stars: 2, text: 'x' }); return goal(B, 'sub-modern', { arms: 'breakthrough' }).partial[1].hold; })(), '部分達成每一條要不要守，任務換好時就寫上');
  say(play(G({ all: [bb, { returned: {} }] }), W({ sink: 100 }, mix(key(150), t => ({ key: t === 150 ? 'leave' : t === 200 ? 'now' : null })))).text === 'over 輸 000 200' && play(G({ all: [bb, { returned: {} }] }), W({ sink: 100, returned: 600 }, key(150))).text === 'over 贏 111 600', '飛回去的不另訂上限：等得到就算；不想等，按「現在結算」當場照現在的判');
  say(play(G(bb), W({ sink: 300 }, mix(t => ({ key: t === 200 ? 'leave' : t === 201 ? 'leave' : null }), sinking(150, 300)))).text === 'over 贏 111 300' && play(G(bb), W({}, t => ({ key: t === 50 ? 'now' : null }))).sec === 1800, '「離開」連按兩下只算一次；還沒離開時沒有「現在結算」');
  say(play(G({ hit: {} }, T3[2], { partial: [{ when: bb, stars: 1 }] }), W({ hit: 100, sink: 300 }, sinking(90, 300))).text === 'won 贏 111 100', '已經贏了，不為了用不到的部分達成空等');
  { const part = { partial: [{ when: { all: [bb, { 'player-lost': {} }] }, stars: 1 }] }, lost = (more, t0 = 100) => W({ sink: 160, 'player-lost': t0 }, t => ({ lost: t >= t0 ? 'end' : null, ...more(t) }));
    const wet = t => ({ inflight: t < 120, hitAgo: t >= 120 ? t - 120 : undefined, sinking: () => t >= 130 && t < 160 });
    say(play(G(bb, T3[2], part), lost(wet)).text === 'lost 部分 1 160', '自己先沉，水裡的魚雷 20 秒後中了、她也沉了 → 一顆星，不是贏');
    say(play(G(bb), lost(wet)).text === 'lost 輸 000 100' && play(G(bb, T3[2], part), lost(() => ({}))).text === 'lost 輸 000 100', '同一局，沒寫部分達成、或水裡沒有東西 → 當場結束，不空等'); }
  { // 每一種條件停手以後等什麼，照意思另外寫一份；放錯類就對不上
    const shot = 'breach close dive enemy-withdraw forced-turn hit hit-rate seal straddle strafe-chain streak', harm = 'cleared destroy disabled doomed fire-spread flightdeck-out heel shoot-down sink sink-class tonnage', travel = 'escape reach returned';
    const got = k => Object.keys(AFTER).filter(x => AFTER[x] === k).sort().join(' '); say(got('shot') === shot && got('harm') === harm && got('travel') === travel, '停手以後等什麼：每一種條件都在對的那一類'); }
  { const w = t => ({ sec: t, seen: c => nameOf(c) === 'disabled', sinking: () => true }), seq = { sequence: { steps: [{ disabled: { group: 'bb' } }, { reach: {} }] } }, st = { ...begin(), stopAt: 1, why: 'over', gone: true };
    say(!hope({ win: seq, stars: [], hold: false }, st, w(5), true).win, '有順序的：做到的那一步還有船在沉，不拿它當「還會變」');
    const can = { ...begin(), stopAt: 1, why: 'over', can: { win: true, stars: [true, false, true], part: 0 }, wonAt: 1 }, yes = { sec: 5, seen: () => true }; say(hope({ win: bb, stars: [bb, bb, bb], hold: false }, can, yes, true).stars.join() === 'true,false,true' && !hope({ win: bb, stars: [bb, bb, bb], hold: false }, { ...can, wonAt: null, can: { ...can.can, win: false } }, yes, true).win, '停手那一步拿不到的，之後算「最多拿得到什麼」也不算進去'); }
  say(play(G({ hit: {} }, { straddle: { group: 'bb' } }), W({ hit: 100 }, sinking(50, 300))).text === 'won 贏 110 100' && play(G({ hit: {} }, { 'survive-until': 500 }), W({ hit: 100 }, () => ({ inflight: true }))).text === 'won 贏 110 100', '船在沉，不等「跨射」；彈還在飛，不等「撐時間」');
  say(play(G({ hit: {} }, { sequence: { steps: [{ disabled: { group: 'bb' } }, bb] } }), W({ hit: 100, disabled: 90, sequence: 300, sink: 300 }, sinking(80, 300))).text === 'won 贏 111 300', '有順序的（先打啞、再沉）：船還在沉就等');
  const hold = G({ protect: {} }, bb);
  say(play(hold, W({ protect: 0, sink: 500 }, mix(t => ({ own: t >= 480 ? 'end' : null }), sinking(450, 500)))).text === 'over 贏 110 480', '要守的：自己的收場那一步當場判，不等敵艦沉');
  say(play(G({ all: [{ protect: {} }, bb] }, { 'sink-class': { group: 'bb', class: 'x' } }), W({ protect: 0, sink: 475, 'sink-class': 490 }, mix(key(470), t => ({ own: t >= 480 ? 'end' : null }), sinking(450, 490)))).text === 'over 輸 000 470', '要守的：收場前 10 秒離開，敵艦正在沉 → 一樣算沒守到，不等');
  say(play(hold, W({ protect: 0, sink: 500 }, mix(t => ({ own: t >= 480 ? 'ask' : null, lost: t >= 490 ? 'end' : null }), sinking(450, 500)))).text === 'lost 贏 110 490', '要守的：「看結算」等人按的時候自己沉了 → 還是贏，當場收');
  say(play(G(bb), W({}, () => ({ segSec: 600 }))).sec === 600 && play(G(bb), W({}, () => ({ segSec: 2400 }))).sec === 2400, '這一段自己寫了時間 → 用它，不用 1,800 秒');
  say(play(G(bb), W({ sink: 100 }, t => ({ own: t >= 100 ? 'ask' : null, key: t === 150 ? 'leave' : null }))).sec === 150, '打得到就贏的帶「看結算」：按了才收');
  const part = { ...G(bb), partial: [{ when: { hit: {} }, stars: 1 }, { when: { close: {} }, stars: 2 }] };
  say(settleOne(part, 'over', () => true, { wonAt: null }).partialStars === 2 && settleOne(part, 'over', () => true, { wonAt: null, cap: 1 }).partialStars === 1, '部分達成好幾條成立 → 取星多的，不超過上限'); }
{ // 每一層補丁都套得到
  const add = id => [{ add: 'segments.s.log', item: id }], own = id => [{ add: 'log', item: id }];
  const B = { variants: [{ id: 'v', patch: add('變化') }], challenges: [{ id: 'c', patch: add('挑戰') }], choices: [{ id: 'q', options: [{ id: 'y', effect: add('選擇') }] }], byDifficulty: { hard: { patch: add('難度') } }, chains: [{ id: 'k', steps: [{ choices: 'q' }, { seg: 's' }] }],
    segments: [{ id: 's', log: [], byArms: { historic: own('兵器') }, rampage: { patch: own('無雙'), byArms: { historic: { patch: own('史實無雙') } } }, roles: { p: { goal: { historic: { orders: [{ id: 'o', patch: own('題目') }] } } } } }] };
  const log = (arms, rampage, more = {}) => resolve({ chain: 'k', arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [], ...more }, B).segments[0].log.join('、');
  say(log('historic', 2, { variants: ['v'], challenges: ['c'], difficulty: 'hard', pickedOrder: 'o', path: [{ kind: 'choice', choice: 'q', picked: 'y' }] }) === '兵器、無雙、史實無雙、變化、選擇、題目、難度、挑戰' && log('breakthrough', 3) === '無雙' && log('historic', 0) === '兵器', '補丁八層照順序套，少一層都看得出來'); }
{ // 難度：保住 5 艘
  const of = d => goal(P, 'air-modern', { arms: 'breakthrough', difficulty: d }), at = (g, have) => play(g, t => ({ seen: facts(have), own: t >= 300 ? 'end' : null })), five = { protect: [5, 8], 'shoot-down': [9, 30] };
  say(at(of('easy'), five).outcome === 'win' && at(of('normal'), five).outcome === 'lose', '四波空襲保住 5 艘：簡單（要 5）贏，普通（要 6）輸 → 結算讀得到難度');
  say(at(of('normal'), { protect: [8, 8], 'shoot-down': [1, 30] }).sec === 300, '四波空襲打下第一架 → 不結束，守到收場才判贏');
  const n = of('normal'); say(at(n, { protect: [5, 8], 'protect-failed': [6, 8] }).text.startsWith('failed') && n.lose['protect-failed'].atLeast === 6, '守不住 → 當場輸；輸的那一格沒寫數量，讀贏的那一格，跟著難度走');
  say(at({ ...n, lose: { 'protect-failed': { atLeast: 1 } } }, { protect: [8, 8], 'shoot-down': [1, 30], 'protect-failed': [1, 8] }).ended === 'failed', '要守的：同一步輸贏都成立 → 算輸');
  say(tick(begin(), { win: { sink: { atLeast: 1 } }, lose: { hit: { atLeast: 1 } }, stars: n.stars, hold: false }, { sec: 5, seen: facts({ sink: [1, 1], hit: [1, 1] }) }).wonAt === 5, '打得到就贏的：同一步都成立 → 算贏'); }
{ // 主要目標的致命傷，和擊沉大和同一種寫法
  const g = goal(A, 'air-modern', { arms: 'breakthrough' }), w = x => t => ({ hitAgo: t >= 100 ? t - 100 : undefined, sinking: () => t >= 110 && t < 260, seen: facts({ doomed: [from(t, 110), 1], sink: [from(t, 260), 1], close: [from(t, 150), 1] }), ...x(t) });
  say(play(g, w(() => ({})), { afterWin: 90 }).text === 'won 贏 111 260', '單段打主力艦：110 秒致命傷就贏，90 秒補近身，第三顆星再等船沉（260 秒）才收');
  say(play(g, w(t => ({ key: t === 160 ? 'leave' : null })), { afterWin: 90 }).text === 'won 贏 111 260' && play(g, w(t => ({ key: t === 300 ? 'leave' : null })), { afterWin: 400 }).text === 'won 贏 111 300', '贏了以後按「返航」：船還在沉就快轉到沉，沒有東西要等就立刻結算');
  say(play(g, w(t => ({ lost: t >= 130 ? 'end' : null })), { afterWin: 90 }).outcome === 'win', '致命傷以後自己才被擊落 → 還是贏');
  say(play(g, w(t => ({ lost: t >= 105 ? 'end' : null })), { afterWin: 90 }).text === 'lost 輸 000 105', '還沒成立致命傷就被擊落 → 輸');
  say(play(g, w(t => ({ key: t === 102 ? 'leave' : null, lost: t >= 105 ? 'end' : null })), { afterWin: 90 }).text === 'lost 輸 000 105' && play(g, w(t => ({ key: t === 102 ? 'leave' : null })), { afterWin: 90 }).outcome === 'win', '102 秒按「返航」：沒事 → 船沉了照樣贏；105 秒那架被打下（致命傷還沒成立）→ 輸，和沒按一樣'); }
{ // 收場帶 ask
  const g = goal(Sam, 'charge', { arms: 'historic' }), w = key => t => ({ own: t >= 330 ? 'ask' : null, key: t === key ? 'leave' : null, seen: facts({ protect: [6, 6], 'forced-turn': [1, 1], 'time-bought': [400, 1e9] }) });
  say(play(g, w(340)).text.endsWith('340') && play(g, w(null)).text.endsWith('420') && play(g, w(null)).wonAt === 330, '「看結算」：330 秒定輸贏，按了就收；一直不按，90 秒後自己收'); }
{ // 題目
  const star = (o, extra = {}) => orderIn({ 'sink-class': { group: 'bb1', class: '@order', ...extra } }, o), sink = { 'sink-class': { group: 'bb1', class: 'cap-left' } }, when = { hit: { atLeast: 2 } }, J = JSON.stringify;
  say(J(star({ id: 'a', class: 'cap-left' })) === J(sink), '題目只有沉法 → 換成那一種沉法');
  say(J(star({ id: 'a', when })) === J(when), '題目只有 when → 整條換成題目的 when');
  say(J(star({ id: 'a', class: 'cap-left', when })) === J({ all: [sink, when] }), '兩個都有 → 兩個都要');
  say(J(star(null)) === '{"any":[]}' && !settleOne({ win: when, stars: [{ win: true }, { win: true }, star(null)], hold: false }, 'won', () => true, { wonAt: 5 }).stars[2].ok, '沒選題目 → 第三顆星拿不到');
  say(J(star({ id: 'a', class: 'cap-left', target: 'bb2' })) === J({ 'sink-class': { group: 'bb2', class: 'cap-left' } }), '題目寫了 target → 用題目的');
  const third = o => J(goal(Mid, 'air-modern', { arms: 'breakthrough', pickedOrder: o }).stars[2]);
  say(third('hangar').includes('"class":"hangar"') && third('deck-first').includes('flightdeck-out') && third('one-side').includes('cap-right') && third('rudder-first').includes('rudder') && third(null) === '{"any":[]}', '中途島穿越四道題目與不選，各換成自己的條件');
  const y = goal(A, 'air-modern', { arms: 'breakthrough' }), B = structuredClone(A), R = B.segments.find(s => s.id === 'single-run').roles.pilot.goal.breakthrough; R.stars[2] = { 'sink-class': { class: '@order' } };
  const d = goal(B, 'air-modern', { arms: 'breakthrough', pickedOrder: 'defang' }); say(y.stars.length === 3 && J(d.stars[2]).startsWith('{"sequence"') && J(d.stars[2]).includes('leftAtMost'), '「拔牙」（大和也用的那種寫法）→ 先打啞、再沉'); }
{ // 時間乘數：由 schema/ 乘；看贏的那一刻
  const T = (arms, x) => goal(A, 'air-modern', { arms, rampage: x }).stars[1].win.within;
  say(T('breakthrough', 2) === 300 && T('historic', 2) === 480 && T('breakthrough', 3) === 450 && T('historic', 3) === 540, '目標時間：穿越 2 倍 300、史實 2 倍 300×1.6＝480、穿越 3 倍 300×1.5＝450、史實 3 倍 720 夾到上限 540');
  const g = goal(A, 'air-modern', { arms: 'breakthrough', rampage: 2 }), all = facts({ doomed: [1, 1], cleared: [99, 99] });
  say(settleOne(g, 'won', all, { wonAt: 300 }).stars[1].ok && !settleOne(g, 'won', all, { wonAt: 301 }).stars[1].ok, '第二顆星看贏的那一刻，不看收場的那一刻');
  const D = x => goal(Doo, 'raid-modern', { arms: 'breakthrough', rampage: x }), two = (x, wonAt, first) => settleOne(D(x), 'won', () => true, { wonAt, since: a => a === 'first-hit' ? first : null }).stars[1].ok;
  say(D(2).stars[1].win.within === 150 && two(2, 200, 60) && !two(2, 211, 60) && !two(2, 100, null), '從第一次命中起算 150 秒：60 秒命中、200 秒贏（140）給；211 秒贏（151）不給；沒命中過不給');
  say(D(3).stars[1].win.within === 225 && two(3, 275, 60) && !two(3, 286, 60), '3 倍門檻 225 秒：命中後 215 秒贏給，226 秒不給'); }
{ // 場長上限跨段；補彈、換機、連殺（第 5 輪已審過，沒有動）
  const B = load('tarawa-1943'), c = chainOf(B, 'landing'), base = { ...run(B, { ...c, steps: [c.steps.at(-1)] }, { arms: 'breakthrough', rampage: 2 }), chain: 'landing' }, before = { kind: 'seg', step: 'bombard', seg: 'bombard', role: 'pilot', result: { step: 500 / STEP_SEC } };
  const one = rampageOf(base, B, []), two = rampageOf({ ...base, path: [before, ...base.path] }, B, []);
  say(one?.failAfterSec === 1200 && !timeUp(one, 1000 / STEP_SEC) && two?.usedSec === 500 && !timeUp(two, 699 / STEP_SEC) && timeUp(two, 700 / STEP_SEC), '場長上限 1,200 秒：前段用掉 500，後段 699 秒還沒到、700 秒到；只打後段 1,000 秒沒到');
  const again = rampageOf({ ...base, path: [{ ...before, restarts: 2, result: { step: 300 / STEP_SEC } }, ...base.path] }, B, []); say(again?.usedSec === 300, '前段重來過 → 只算留著的那一次');
  say(rampageOf(run(A, chainOf(A, 'air-modern'), { arms: 'historic', rampage: 2 }), A, [{ id: 'example.torpedo-heavy', gun: false }, { id: 'example.bomb', gun: false }])?.refillSec['example.torpedo-heavy'] === 4, '個別武器的補彈秒數：重魚雷 4 秒，其他 2 秒');
  const X = load('special-1945-b'), x = rampageOf(run(X, chainOf(X, 'sweep'), { arms: 'historic', rampage: 2 }), X, [{ id: 'pacific.special-store', gun: false }]); say(x?.showCombo === false && !('pacific.special-store' in x.refillSec), '任務物件不補；不顯示連殺的那幾場 showCombo 是 false');
  const t = n => { const r = run(Mid, chainOf(Mid, 'air-modern'), { arms: 'breakthrough', rampage: n }); return times(r, resolve(r, Mid), Mid.segments.find(s => s.id === 'four-decks')).failAfter; }; say(t(2) === 720 && t(3) === 960, '上限分倍數寫的：2 倍 720、3 倍 960'); }
{ // 開打前、打完
  let walked = 0;
  for (const f of files) { const B = load(f.slice(0, -5)); for (const ch of B.chains) {
    const r0 = { ...run(B, ch, { arms: 'breakthrough' }), path: [] };
    if (!isSingle(ch)) { let threw = false; try { nextStep(r0, B); } catch { threw = true; } must(threw, `${B.id} ${ch.id}：好幾段的不可以照單段走`); continue; }
    const go = r => { const n = nextStep(r, B); if (n.kind === 'end') { walked++; must(r.path.filter(s => s.kind === 'seg').length === 1, '沒打就結束'); return; }
      if (n.kind === 'choice') for (const picked of n.options) go({ ...r, path: [...r.path, { kind: 'choice', step: n.step, choice: n.choice, picked }] }); else for (const role of n.roles) go({ ...r, path: [...r.path, { kind: 'seg', step: n.step, seg: n.seg, role, restarts: 2, result: { step: 60 } }] }); }; go(r0); } }
  const X = { choices: [{ id: 'a', options: [{ id: 'near' }, { id: 'far', effect: [{ goto: 'night' }] }, { id: 'mid' }] }, { id: 'b', options: [{ id: 'x' }, { id: 'y', showIf: { chose: { choice: 'a', option: 'near' } } }, { id: 'z', showIf: { chose: { choice: 'a', option: 'far' } } }] }], chains: [{ id: 'c', steps: [{ choices: 'a' }, { choices: 'b', when: { chose: { choice: 'a', option: 'near' } } }, { seg: 'night', roles: ['p'] }] }] };
  const at = (...picked) => ({ chain: 'c', path: picked.map(([choice, p]) => ({ kind: 'choice', step: choice, choice, picked: p })) }), S = (r, restarts) => chainState({ chain: 'c', path: [...r.path, { kind: 'seg', step: 'night', seg: 'night', restarts, result: null }] }, X);
  say(walked >= 15 && nextStep(at(), X).step === 'a' && nextStep(at(['a', 'near']), X).options?.length === 2 && nextStep(at(['a', 'far']), X).kind === 'seg' && nextStep(at(['a', 'mid']), X).kind === 'seg', `15 條只有一段的鏈，${walked} 條走法：出擊前選完 → 打 → 結束；選項能跳過下一題；好幾段的一律擋下`);
  say(S(at(['a', 'near']), 2).chose.a === 'near' && S(at(['a', 'near']), 2).restarts.night === 2 && judge(null, at(), X), '選過什麼、重來過幾次，都從整場紀錄讀得到'); }

// ── 六、提早離開不划算。每一種任務 × 每一秒按離開 × 之後每一種壞事。玩家停手以後，後面的命中就不會發生
{
  const three = [{ win: true }, { win: true }, { win: true }], num = (r, i) => r.stars[i].ok ? 1 : 0;
  // 事實照停手的秒數 T 算：`shots`＝[射出, 命中]，T 以後才射的不算。`win`、`stars` 是「T 秒停手，最後拿得到什麼」，**手寫，不從判法推**
  const both = T => T >= 180, TASKS = {
    擊沉: { afterWin: 90, shots: [[50, 60], [180, 200]], goal: { win: { sink: { group: 'bb', atLeast: 1 } }, stars: [three[0], { close: { atLeast: 2 } }, { 'sink-class': { group: 'bb', class: 'cap-left' } }] },
      have: n => t => ({ sink: [n === 2 ? from(t, 320) : 0, 1], close: [n >= 1 ? from(t, 60) + (n === 2 ? from(t, 200) : 0) : 0, 2], 'sink-class': [n === 2 ? from(t, 330) : 0, 1] }), sinking: n => t => n === 2 && t >= 225 && t < 330, best: T => both(T) ? '贏111' : '輸000' },
    炸中再飛回去: { afterWin: 0, shots: [[30, 40]], goal: { win: { all: [{ hit: { atLeast: 1 } }, { reach: { group: 'player', area: 'coast' } }] }, stars: [three[0], { hull: { atLeastFrac: 0.5 } }, { not: { 'player-lost': true } }] },
      have: n => t => ({ hit: [n ? from(t, 40) : 0, 1], reach: [from(t, 95), 1], hull: [1, 1] }), sinking: () => () => false, best: T => T >= 30 ? '贏111' : '輸000' },
    保住加打下: { afterWin: 0, shots: [[50, 60], [465, 490]], own: 480, goal: { win: { all: [{ protect: { atLeast: 4 } }, { 'shoot-down': { atLeast: 1 } }] }, stars: three, partial: [{ when: { protect: { atLeast: 3 } }, stars: 1 }] },
      have: n => t => ({ protect: [6, 6], 'shoot-down': [n ? from(t, 60) : 0, 1] }), sinking: () => () => false, best: T => T >= 480 ? '贏111' : '輸000' },
    撐時間: { afterWin: 0, shots: [[50, 60]], goal: { win: { all: [{ 'survive-until': 300 }, { hit: { atLeast: 1 } }] }, stars: three },
      have: n => t => ({ 'survive-until': [from(t, 300), 1], hit: [n ? from(t, 60) : 0, 1] }), sinking: () => () => false, best: T => T >= 300 ? '贏111' : '輸000' },
  };
  let n = 0;
  for (const [name, D] of Object.entries(TASKS)) { const g = { ...D.goal, hold: guarded(D.goal.win, KINDS), partial: (D.goal.partial ?? []).map(p => ({ ...p, hold: guarded(p.when, KINDS) })) };
    for (let T = 0; T <= 490; T += 3) for (const lostAt of [null, ...[1, 10, 40, 90, 150].map(d => T + d)]) for (const lost of lostAt === null ? ['end'] : ['end', 'ai-takeover']) {
      const k = D.shots.filter(s => s[0] <= T).length, hits = D.shots.slice(0, k).map(s => s[1]);
      const world = go => (t, st) => { const last = hits.findLast(h => h <= t), dead = lostAt !== null && t >= lostAt;
        return { own: t >= (D.own ?? 700) ? 'end' : null, key: go(t, st) ? 'leave' : null, lost: dead ? lost : null, needs: false, inflight: D.shots.slice(0, k).some(s => s[0] <= t && t < s[1]), hitAgo: last === undefined ? undefined : t - last, sinking: () => D.sinking(k)(t), seen: facts({ ...D.have(k)(t), reach: dead ? [from(lostAt, 95), 1] : D.have(k)(t).reach ?? [0, 1], 'player-lost': [dead ? 1 : 0, 1] }) }; };
      const go = play(g, world(t => t === T), D), stay = play(g, world((t, st) => t > T && st.wonAt !== null), D); n++;   // 留下來的那個人：一樣停手，贏了就按結算
      const p = `${name}：${T} 秒離開${lostAt === null ? '' : `，${lostAt} 秒被打下（${lost}）`}`;
      if (go.stopAt === null && go.sec < T) continue;                                                                     // 還沒按就已經結束了
      must(!(go.outcome === 'win' && stay.outcome !== 'win') && [0, 1, 2].every(i => num(go, i) <= num(stay, i)) && go.total <= stay.total, `${p}：離開 ${go.text}，比留下來 ${stay.text} 還好`);
      if (lostAt === null) must(go.text.includes(D.best(T).slice(0, 1)) && go.text.includes(D.best(T).slice(1)), `${p}：應該 ${D.best(T)}，算出 ${go.text}`);
    } }
  total(`提早離開 ${n} 種：沒有一種比留下來好`);
}
total('點名的情形裡，走法與換任務的每一格');

// ── 七、原本另外放在 tools/check/test/single-run.test.js 的六條（每一條都故意改壞過程式，會紅）
{
  const WIN = { win: true }, G = (win, more = {}) => ({ win, stars: [WIN, WIN, WIN], hold: false, ...more }), BB = { sink: { group: 'bb' } };
  const at = (g, when, world = () => ({})) => { const r = play(g, t => ({ seen: c => t >= (when[nameOf(c)] ?? Infinity), ...world(t) }), { max: 2000 }); return r.outcome ? `${r.text.split(' ')[0]} ${r.outcome} ${r.stars.map(s => +s.ok).join('')} ${r.sec}` : r.text; };
  const press = (key, n) => t => ({ key: t === n ? key : null }), mix = (...f) => t => Object.assign({}, ...f.map(g => g(t))), sinking = spans => t => ({ sinking: g => !!spans[g] && t >= spans[g][0] && t < spans[g][1] });
  test('停手等結果的時候：場長上限到了是輸，輸的條件成立也是輸', () => {
    const wait = mix(press('leave', 100), sinking({ bb: [50, 300] }));
    assert.equal(at(G(BB), { sink: 300 }, wait), 'over win 111 300', '沒事的話等到沉');
    assert.equal(at(G(BB), { sink: 300 }, mix(wait, t => ({ timeUp: t >= 200 }))), 'timeout lose 000 200');
    assert.equal(at(G(BB, { lose: { 'protect-failed': {} } }), { sink: 300, 'protect-failed': 200 }, wait), 'failed lose 000 200');
  });
  test('贏了以後不給「重來」，要守的也一樣', () => { const w = { sec: 10, seen: () => false }; for (const hold of [false, true]) { assert.equal(canRetry(G(BB, { hold }), begin(), w), true); assert.equal(canRetry(G(BB, { hold }), { ...begin(), wonAt: 5 }, w), false); } });
  test('換任務時，部分達成每一條也算好要不要守到收場', () => {
    const goals = { historic: { win: BB, stars: [WIN, WIN, WIN], partial: [{ when: { protect: { atLeast: 3 } }, stars: 1 }, { when: { hit: { atLeast: 1 } }, stars: 1 }] } };
    const g = goalOf({ chain: 'k', arms: 'historic', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [{ kind: 'seg', seg: 's', role: 'p' }] }, { chains: [{ id: 'k', steps: [{ seg: 's' }] }], segments: [{ id: 's', roles: { p: { goal: goals } } }] }, x => x, KINDS);
    assert.deepEqual([g.hold, ...g.partial.map(p => p.hold)], [false, true, false]);
  });
  test('離開那一步已經拿不到的，之後不為它多等：贏、星星都一樣', () => {
    const w = mix(press('leave', 100), sinking({ bb: [50, 250], b2: [240, 400] }));   // 離開時只有 bb 在沉；240 秒起友軍又打中 b2，和玩家無關
    assert.equal(at(G(BB, { stars: [WIN, WIN, { cleared: { group: 'b2' } }] }), { sink: 250 }, w), 'over win 110 250', '星星');
    assert.equal(at(G({ cleared: { group: 'b2' } }, { partial: [{ when: BB, stars: 1 }] }), { sink: 250 }, w), 'over partial 000 250', '贏');
  });
  test('有順序的：做過的那幾步不算「還會變」', () => { const steps = [{ disabled: { group: 'bb' } }, { capture: { area: 'a' } }]; assert.equal(at(G({ hit: {} }, { stars: [WIN, WIN, { sequence: { steps } }] }), { hit: 100, disabled: 90 }, sinking({ bb: [80, 300] })), 'won win 110 100'); });
  test('停手以後等不等，四種條件各歸各類', () => {
    // [彈在飛等不等, 船在沉等不等]。佔住要人在場上；護航清掉多少看船沉；近身、敵人退走只看打出去的那幾發
    for (const [name, shot, harm] of [['close', true, false], ['capture', false, false], ['cleared', true, true], ['enemy-withdraw', true, false]]) {
      const g = G({ hit: {} }, { stars: [WIN, WIN, { [name]: { group: 'bb' } }] }), until = w => +at(g, { hit: 100 }, w).split(' ').pop();
      assert.equal(until(t => ({ inflight: t < 130 })), shot ? 130 : 100, `${name}：彈在飛`); assert.equal(until(sinking({ bb: [50, 200] })), harm ? 200 : 100, `${name}：船在沉`);
    }
  });
}
