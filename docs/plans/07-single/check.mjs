// 核對「只有一段的戰役怎麼判」與整場無雙那一格（0-5d 第 6 輪）。用法：node docs/plans/07-single/check.mjs [08-samples 資料夾]
// 沒有真的打：單位的狀態是照秒數寫死的，查的是任務有沒有換好、什麼時候結束、判出什麼。1-1、1-2 改成正式測試，然後刪掉。
import fs from 'node:fs';
import { isSingle, resolve, goalOf, orderIn, rampageOf, times, guarded, tick, begin, canRetry, settleOne, nextStep, judge, chainState, timeUp, STEP_SEC } from './single.mjs';
const dir = process.argv[2] ?? 'docs/plans/08-samples', files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(), load = n => JSON.parse(fs.readFileSync(`${dir}/${n}.json`, 'utf8'));
const KINDS = JSON.parse(fs.readFileSync(`${dir}/../08-conditions.json`, 'utf8'));
let bad = 0, said = 0; const say = (ok, m) => { said++; if (!ok) bad++; console.log(ok ? '對' : '✗ 不對', m); }, must = (ok, m) => { if (!ok) { bad++; console.log('✗', m); } };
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
console.log(`${Object.keys(KINDS).length} 種條件 × 寫法 ${forms} 個：開場就成立的都算要守`);

// ── 二、照秒數演一遍。`w` 給一秒的樣子；每秒判一次
function play(g, w, { afterWin = 0, max = 4000 } = {}) {
  let st = begin(), sec = 0, x; for (; sec <= max; sec++) { x = { sec, ...w(sec, st) }; st = tick(st, g, x, afterWin); if (st.ended) break; }
  if (!st.ended) return { text: '收不了場' };
  const r = settleOne(g, st.ended, x.seen, { wonAt: st.wonAt, cap: st.cap, since: x.since }), s = r.stars.map(v => v.ok ? 1 : 0).join('');
  return { ...r, sec, wonAt: st.wonAt, text: `${st.ended} ${{ win: '贏', lose: '輸', partial: '部分' }[r.outcome]} ${r.outcome === 'partial' ? r.partialStars : s} ${sec}` };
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
  const E = {
    '打完了（finish）': [t => ({ dry: t >= 200 ? 'finish' : null }), { 擊沉: 'over 贏 111 330', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 480', 'failed 輸 000 300'], 補刀秒數: 'over 贏 111 205' }],
    '換機也用完又打光': [t => ({ dry: t >= 200 ? 'none' : null }), { 擊沉: 'over 贏 111 330', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 480', 'failed 輸 000 300'], 補刀秒數: 'over 贏 111 205' }],
    '射完就走（按返航）': [t => ({ key: t === 201 ? 'return' : null }), { 擊沉: 'over 贏 111 330', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 480', 'failed 輸 000 300'], 補刀秒數: 'over 贏 111 205' }],
    '打光只給返航鍵，沒按': [t => ({ dry: t >= 200 ? 'return' : null }), { 擊沉: 'won 贏 111 410', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 111 235' }],
    '按重來，可是船還在沉': [t => ({ dry: t >= 200 ? 'retry' : null, key: t === 240 ? 'retry' : null }), { 擊沉: 'won 贏 111 410', 補刀秒數: 'won 贏 111 235' }],
    '電腦接手，最低貢獻有做到': [t => ({ lost: t >= 201 ? 'ai-takeover' : null, needs: true }), { 擊沉: 'won 贏 101 330', 保住: ['over 贏 111 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 110 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 110 205' }],
    '電腦接手，最低貢獻沒做到': [t => ({ lost: t >= 201 ? 'ai-takeover' : null, needs: false }), { 擊沉: 'won 贏 100 320', 保住: ['over 贏 100 480', 'failed 輸 000 300'], 不讓走到: ['over 贏 100 480', 'failed 輸 000 300'], 補刀秒數: 'won 贏 100 205' }],
    '時間到，還沒贏': [t => ({ timeUp: t >= 202 }), { 擊沉: 'timeout 輸 000 202', 保住: ['timeout 輸 000 202', 'timeout 輸 000 202'], 不讓走到: ['timeout 輸 000 202', 'timeout 輸 000 202'], 補刀秒數: 'timeout 輸 000 202' }],
    '時間到，已經贏了': [t => ({ timeUp: t >= 325 }), { 擊沉: 'won 贏 111 410', 補刀秒數: 'won 贏 111 235' }],
    '玩家沒了（end），還沒贏': [t => ({ lost: t >= 202 ? 'end' : null }), { 擊沉: 'lost 輸 000 202', 保住: ['lost 輸 000 202', 'lost 輸 000 202'], 不讓走到: ['lost 輸 000 202', 'lost 輸 000 202'], 補刀秒數: 'lost 輸 000 202' }],
    '玩家沒了（end），已經贏了': [(t, m) => ({ lost: t >= (m === '擊沉' ? 322 : 210) ? 'end' : null }), { 擊沉: 'lost 贏 101 330', 補刀秒數: 'lost 贏 110 210' }],
    '時間表寫死贏': [t => ({ own: t >= 210 ? 'script-win' : null }), { 擊沉: 'script-win 贏 110 210', 保住: ['script-win 贏 111 210', 'script-win 贏 111 210'], 不讓走到: ['script-win 贏 111 210', 'script-win 贏 111 210'], 補刀秒數: 'script-win 贏 111 210' }],
    '時間表寫死輸': [t => ({ own: t >= 202 ? 'script-lose' : null }), { 擊沉: 'script-lose 輸 000 202', 保住: ['script-lose 輸 000 202', 'script-lose 輸 000 202'], 不讓走到: ['script-lose 輸 000 202', 'script-lose 輸 000 202'], 補刀秒數: 'script-lose 輸 000 202' }],
    '敵人都走了': [t => ({ enemies: t < 202 }), { 擊沉: 'over 贏 111 330', 保住: ['over 贏 111 202', 'over 贏 111 202'], 不讓走到: ['over 贏 111 202', 'over 贏 111 202'], 補刀秒數: 'over 贏 111 205' }],
    '什麼都沒寫，也沒有人收': [() => ({ own: null }), { 擊沉: 'won 贏 111 410', 保住: ['over 贏 111 1800', 'failed 輸 000 300'], 不讓走到: ['over 贏 111 1800', 'failed 輸 000 300'], 補刀秒數: 'won 贏 111 235' }],
  };
  let n = 0;
  for (const [end, [ev, want]] of Object.entries(E)) for (const [m, x] of Object.entries(want)) for (const [i, answer] of [x].flat().entries()) {
    const D = M[m], g = { ...D.goal, hold: guarded(D.goal.win, KINDS) }; must(g.hold === ['保住', '不讓走到'].includes(m), m + ' 該不該守到收場');
    const got = play(g, t => { const b = D.w(t, i === 0), e = ev(t, m), last = b.hits.findLast(h => h <= t); const have = { ...b.have, 'player-lost': [e.lost ? 1 : 0, 1] };
      return { own: b.own, sinking: b.sinking, hitAgo: last === undefined ? undefined : t - last, since: a => a === 'first-hit' && t >= b.hits[0] ? b.hits[0] : null, seen: facts(have), alive: !e.lost, ...e }; }, D).text;
    n += 3; must(got === answer, `${end} × ${m}${Array.isArray(x) ? (i ? '（守不住）' : '（守得住）') : ''}：應該 ${answer}，算出 ${got}`);
  }
  console.log(`${Object.keys(E).length} 種收場 × ${Object.keys(M).length} 種任務 × 三顆星：${n} 格`);
}

// ── 四、每一條「只有一段」的鏈 × 兵器 × 關、2 倍、3 倍 × 三種難度 × 每一個變化、每一張挑戰卡、每一道題目
let combos = 0, chains = 0, single3 = 0, withOrder = 0;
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
        must(play(g, t => ({ seen: t < 60 ? opening : c => !(pos.get(JSON.stringify(c)) ?? true), own: t >= 90 ? 'end' : null, alive: false })).outcome !== 'win', p + '：什麼都沒做到卻贏了');
        must(play(g, t => ({ seen: opening, dry: t > 60 ? 'none' : null, own: t >= 700 ? 'end' : null, alive: t < 200 })).text !== '收不了場', p + '：收不了場');
        must(tick(begin(), g, { sec: 60, seen: opening, lost: 'end' }).wonAt === null, p + '：早點送死反而贏');
        if (g.hold) must(S.endWhen || (S.events ?? []).some(e => [e.do].flat().some(a => a?.end)), p + '：贏要等收場，可是沒有寫什麼時候收');
        if (!orders.length && !rampage && JSON.stringify(g.stars).includes('"any":[]')) must(false, p + '：用了 @order 卻沒有題目');
        const R = rampageOf(r, B, [{ id: 'x.bomb', gun: false }, { id: 'x.gun', gun: true }]); must(!!R === !!rampage, p);
        if (R) { const w2 = g.stars.find(s => s.win?.within)?.win.within; must(R.failAfterSec > (w2 ?? 0) && R.refillSec['x.bomb'] >= 0 && R.refillSec['x.gun'] === 0 && R.respawnSec > 0 && R.comboSec > 0 && R.usedSec === 0, p + '：無雙那一格沒換好'); }
      } } }
}
console.log(`${files.length} 份樣本，${chains} 條只有一段的鏈，${combos} 種組合（帶題目的 ${withOrder}）；全部做到時三顆星的 ${single3} 種，其他是沒選題目的，兩顆`);

// ── 五、點名的情形
const P = load('pearl-harbor-1941'), A = load('alpha-1944'), Mid = load('midway-1942'), Doo = load('doolittle-1942'), Sam = load('samar-1944'), Bri = load('britain-1940'), Nig = load('guadalcanal-night2-1942');
{ // 射完就走，船還在沉
  const g = goal(Mid, 'sub-modern', { arms: 'breakthrough' }), w = (escape, x = () => ({})) => t => ({ dry: t >= 200 ? 'finish' : null, hitAgo: t >= 200 ? t - 200 : undefined, sinking: () => t >= 210 && t < 320, seen: facts({ sink: [from(t, 320, 2), 4], escape: [escape && t >= escape ? 1 : 0, 1], 'player-lost': [x(t).lost ? 1 : 0, 1], 'sink:player': [0, 4] }), ...x(t) });
  const sub = (escape, x) => play({ ...g, stars: [g.stars[0], g.stars[0], { sink: { group: 'carriers', atLeast: 3 } }] }, w(escape, x));   // 第二顆換成「贏了」，只看收場
  say(sub(380).text === 'over 贏 110 380', '現代潛艦（finish）：200 秒最後命中、320 沉兩艘、380 脫離 → 等到 380 秒才收，贏、2 星');
  say(sub(null).text === 'over 輸 000 500', '同一局，可是一直沒脫離 → 等滿 300 秒收場，輸，不會卡住');
  say(sub(380, t => ({ lost: t >= 350 ? 'end' : null, alive: t < 350 })).text === 'lost 部分 1 350', '同一局，350 秒自己沉了 → 部分達成 1 顆（檔案寫的「打沉兩艘但沒回來」）'); }
{ const g = goal(Doo, 'raid-modern', { arms: 'breakthrough' }), w = key => t => ({ dry: t >= 46 ? 'return' : null, key: t === key ? 'return' : null, hitAgo: t >= 40 ? t - 40 : undefined, seen: facts({ hit: [from(t, 40), 1], destroy: [from(t, 45, 6), 8], reach: [from(t, 95), 1], 'no-hit-tag': [0, 1] }) });
  say(play(g, w(null)).text === 'won 贏 111 95', '單段轟炸（return）：40 秒炸中、46 秒投完、95 秒飛出海岸 → return 只給鍵，95 秒贏、3 星');
  say(play(g, w(50)).text === 'over 贏 111 95', '同一局，50 秒按「返航」→ 電腦接著飛出去，一樣 95 秒贏、3 星'); }
{ // 兩種 retry
  const g = goal(A, 'air-modern', { arms: 'breakthrough' }), miss = t => ({ dry: t >= 100 ? 'other-weapon' : null, key: t === 160 ? 'retry' : null, seen: facts({}) }), hit = t => ({ ...miss(t), hitAgo: t >= 90 ? t - 90 : undefined, sinking: () => t >= 110 && t < 260, seen: facts({ doomed: [from(t, 170), 1], sink: [from(t, 260), 1], close: [1, 1] }) });
  say(play(g, miss).text === 'failed 輸 000 160' && play(g, t => ({ ...miss(t), key: null })).text === 'over 輸 000 1800', '換武器、多給一顆「重來」：沒按就接著打，按了才結束');
  say(play(g, hit, { afterWin: 90 }).text === 'won 贏 111 260', '船正在沉的時候按「重來」不算數（鍵也不出來）→ 照樣贏');
  const st = begin(), idle = { sec: 200, seen: facts({}), dry: 'retry' }; say(tick(st, g, idle).ended === null && canRetry(g, st, idle) && !canRetry(g, st, { ...idle, inflight: true }), 'do: "retry" 本身不結束，只給鍵；還有彈在飛就先不給'); }
{ // 電腦接手，要守的
  for (const [B, id, name] of [[A, 'sea', '範例'], [Sam, 'charge', '薩馬島']]) { const g = goal(B, id, { arms: 'historic' });
    const w = failAt => t => ({ lost: t >= 70 ? 'ai-takeover' : null, needs: false, own: t >= 480 ? 'end' : null, seen: facts({ protect: [6 - from(t, failAt, 3), 6], 'protect-failed': [from(t, failAt, 6), 6], 'forced-turn': [from(t, 60), 1] }) });
    say(play(g, w(300)).text === 'failed 輸 000 300' && play(g, w(9999)).text === 'over 贏 100 480', `${name}：60 秒逼轉向、70 秒自己沉 → 300 秒守不住是輸；守到 480 秒才判贏，最多一顆`); }
  const g = goal(A, 'air-modern', { arms: 'breakthrough' }); say(play(g, t => ({ lost: t >= 100 ? 'ai-takeover' : null, needs: true, seen: facts({}) })).text === 'over 輸 000 280', '打得到就贏的：電腦接手 180 秒還沒贏 → 收場，輸'); }
{ // 收不了場的
  const g = goal(Bri, 'bounce', { arms: 'historic' }), w = x => t => ({ seen: facts({ hull: [1, 1] }), ...x(t) });
  say(play(g, w(t => ({ dry: t >= 240 ? 'none' : null }))).text === 'over 輸 000 240', '不列顛史實：兩架的機槍都打光 → 收場，輸');
  say(play(g, w(t => ({ enemies: t < 400 }))).text === 'over 輸 000 400' && play(g, w(() => ({}))).text === 'over 輸 000 1800', '敵機都飛走 → 收場；什麼都不做 → 1,800 秒保底');
  say(play(g, w(t => ({ key: t === 30 ? 'return' : null }))).text === 'over 輸 000 30', '一開始就按「返航」→ 輸'); }
{ const g = goal(A, 'sea', { arms: 'historic' }), w = lose => t => ({ enemies: t < 200, sinking: () => t < 260, seen: facts({ protect: [t >= 260 && lose ? 3 : 4, 6], 'protect-failed': [t >= 260 && lose ? 4 : 2, 6], 'forced-turn': [1, 1] }) });
  say(play(g, w(true)).text.startsWith('failed 輸') && play(g, w(false)).text.startsWith('over 贏'), '要守的：敵人都走了，可是航母還在沉 → 等它有結果才判'); }
{ // 要守的：不提早贏
  const only = { win: { 'deny-arrival': { group: 'tanks', holdSec: 20 } }, stars: [{ win: true }, { win: true }, { win: true }] }, both = { win: { all: [only.win, { hit: { by: 'player', atLeast: 1 } }] }, stars: only.stars };
  const w = t => ({ seen: facts({ 'deny-arrival': [1, 1], hit: [from(t, 30), 1] }), own: t >= 300 ? 'end' : null }), H = g => ({ ...g, hold: guarded(g.win, KINDS) });
  say(play(H(only), w).text === 'over 贏 111 300', '只有「不讓敵人走到」→ 第 0 步不贏，守到收場才贏');
  say(play(H(both), w).text === 'over 贏 111 300', '「不讓敵人走到＋打中一發」→ 打中第一發不結束');
  const tag = a => play(H({ win: { all: [{ 'no-hit-tag': a }, { hit: { atLeast: 1 } }] }, stars: only.stars }), t => ({ seen: c => c['no-hit-tag'] ? t < 200 : t >= 30, own: t >= 300 ? 'end' : null })).text;
  say(guarded({ 'no-hit-tag': { tag: 'civil' } }, KINDS) && guarded({ 'no-hit-tag': { tag: 'civil', atMost: 0 } }, KINDS) && tag({ tag: 'civil' }) === 'over 輸 000 300' && tag({ tag: 'civil' }) === tag({ tag: 'civil', atMost: 0 }), '「沒打到不可打的區域」寫不寫 atMost 結果一樣');
  const n = goal(Nig, 'night', { arms: 'historic' }); say(n.hold && play(n, t => ({ seen: facts({ 'deny-arrival': [1, 1], disabled: [from(t, 200), 1], 'hit:player': [from(t, 90), 1], hit: [from(t, 90), 1] }), own: t >= 200 ? 'end' : null })).outcome === 'win', '瓜島第二夜：癱掉霧島那一刻，`endWhen` 收場、判贏'); }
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
  say(play(g, w(t => ({ key: t === 160 ? 'result' : null })), { afterWin: 90 }).text === 'won 贏 111 260' && play(g, w(t => ({ key: t === 300 ? 'result' : null })), { afterWin: 400 }).text === 'won 贏 111 300', '贏了以後按「返航」：船還在沉就快轉到沉，沒有東西要等就立刻結算');
  say(play(g, w(t => ({ lost: t >= 130 ? 'end' : null })), { afterWin: 90 }).outcome === 'win', '致命傷以後自己才被擊落 → 還是贏');
  say(play(g, w(t => ({ lost: t >= 105 ? 'end' : null })), { afterWin: 90 }).text === 'lost 輸 000 105', '還沒成立致命傷就被擊落 → 輸');
  say(play(g, w(t => ({ key: t === 102 ? 'return' : null, lost: t >= 105 ? 'end' : null })), { afterWin: 90 }).outcome === 'win', '按過「返航」以後那架才被打下來 → 不算玩家沒了，船沉了照樣贏'); }
{ // 收場帶 ask
  const g = goal(Sam, 'charge', { arms: 'historic' }), w = key => t => ({ own: t >= 330 ? 'ask' : null, key: t === key ? 'result' : null, seen: facts({ protect: [6, 6], 'forced-turn': [1, 1] }) });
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
  const X = { choices: [{ id: 'a', options: [{ id: 'near' }, { id: 'far', effect: [{ goto: 'night' }] }] }, { id: 'b', options: [{ id: 'x' }, { id: 'y', showIf: { chose: { choice: 'a', option: 'near' } } }] }], chains: [{ id: 'c', steps: [{ choices: 'a' }, { choices: 'b', when: { chose: { choice: 'a', option: 'near' } } }, { seg: 'night', roles: ['p'] }] }] };
  const at = (...picked) => ({ chain: 'c', path: picked.map(([choice, p]) => ({ kind: 'choice', step: choice, choice, picked: p })) }), S = (r, restarts) => chainState({ chain: 'c', path: [...r.path, { kind: 'seg', step: 'night', seg: 'night', restarts, result: null }] }, X);
  say(walked >= 15 && nextStep(at(), X).step === 'a' && nextStep(at(['a', 'near']), X).options?.length === 2 && nextStep(at(['a', 'far']), X).kind === 'seg', `15 條只有一段的鏈，${walked} 條走法：出擊前選完 → 打 → 結束；選項能跳過下一題；好幾段的一律擋下`);
  say(S(at(['a', 'near']), 2).chose.a === 'near' && S(at(['a', 'near']), 2).restarts.night === 2 && judge(null, at(), X), '選過什麼、重來過幾次，都從整場紀錄讀得到'); }
console.log(`點名的情形 ${said} 個`); console.log(bad ? `不對 ${bad}` : '全部對'); process.exit(bad ? 1 : 0);
