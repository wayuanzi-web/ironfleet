// 拿戰役檔把每一條路線走到出星星為止（0-5d 第 4 輪）。1-1 改成 test/engine/chain.test.js，然後刪掉。
//
// 用法：node docs/plans/07-chain/walk.mjs <戰役檔.json …>　　樣本在 docs/plans/08-samples/
// 每一條鏈 × 兵器 × 無雙開不開 × 每一段選哪個角色（沒選的由電腦代打或不出場）× 那個角色遇得到的每一種收場 × 做到／只贏／沒做到／部分達成 × 每一個選項。
// 這裡沒有真的打：每一段的結果是假的，收場種類照戰役檔寫的來，數字蓋上「第幾步」的章，後面查得出是哪一步帶來的。
import fs from 'node:fs';
import { pile, judge, fitRun, nextStep, endSegment, settleChain, carryIn, chainState, checkRoutes, watchList, resolve, segGoal, pickGoal, chainOf, moreSegs, leaves, condKey, crew, unitOf, stepId } from './chain.mjs';

const eq = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b), copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const must = (/** @type {any} */ ok, /** @type {string} */ m) => { if (!ok) throw Error(m); };
const ofLoss = (/** @type {any} */ x, /** @type {any} */ run) => x && (x.historic || x.breakthrough) ? x[run.arms] : x;

/** 這個角色在這一段遇得到的收場，照戰役檔寫的來 @param {any} S @param {string} role @param {any} run @param {any} B @returns {any[]} */
export function endings(S, role, run, B) {
  const R = S.roles[S.roles[role].shareWith ?? role], own = segGoal(S, role, run), ch = chainOf(run, B), whole = pickGoal(chainOf(run, resolve(run, B)).goal, run), later = moreSegs(ch, run.path.at(-1).step);
  const goal = own?.win ? own : later ? null : whole, lose = own?.lose ?? whole?.lose, loss = run.rampage ? { do: 'next-unit', when: 'now', lives: null } : ofLoss(R.onPlayerLost, run), dry = run.rampage ? null : ofLoss(R.onDry, run);
  const before = loss?.when === 'next-seg' ? chainState(run, B).livesLeft ?? loss.lives : null; /** @type {any[]} */ const out = [];
  const add = (/** @type {any} */ e) => { const x = { ended: 'over', life: 'ok', lost: 0, cap: 3, left: before, ...e }; if (!out.some(y => eq(x, y))) out.push(x); };
  if (goal) add({ ended: 'won' });
  if (lose) add({ ended: 'failed' });
  if (S.endWhen) add({});
  for (const e of S.events ?? []) for (const a of [e.do].flat()) if ('end' in (a ?? {})) add({ ended: a.end === true ? 'over' : 'script-' + a.end });
  if (run.rampage) add({ ended: 'timeout' });
  const gone = { life: 'gone', lost: 1 };
  if (loss?.do === 'end') { add({ ended: 'lost', ...gone }); }
  else if (loss?.do === 'next-unit' && loss.when === 'now') { if (loss.lives) add({ ended: 'lost', ...gone }); if (goal) add({ ended: 'won', lost: 1 }); if (S.endWhen) add({ lost: 1 }); }
  else if (loss?.do === 'next-unit') add(later && before - 1 > 0 ? { ended: 'trip', ...gone, left: before - 1 } : { ended: 'lost', ...gone, left: before - 1 });
  else if (loss?.do === 'ai-takeover' || loss?.do === 'watch') for (const cap of loss.do === 'watch' ? [3] : [1, 3]) { add({ ...gone, cap }); if (goal) add({ ended: 'won', ...gone, cap }); if (lose) add({ ended: 'failed', ...gone, cap }); }
  for (const d of [dry].flat()) if (d?.do === 'finish') add({}); else if (d?.do === 'return') add({ ended: later ? 'trip' : 'over' }); else if (d?.do === 'retry' || d?.retry) add({ ended: 'failed' });
  return out;
}

const CONT = ['hull', 'fuel', 'usable'];
/** 假的計數：讓想成立的成立、其他的不成立 @param {any[]} list @param {(c: any) => boolean} want */
function count(list, want) {
  /** @type {Record<string, any>} */ const t = {};
  for (const c of list) {
    const k = Object.keys(c)[0], a = typeof c[k] === 'object' && c[k] ? c[k] : {}, key = condKey(c), up = !('atMost' in a || 'atMostFrac' in a), yes = want(c);
    const of = CONT.includes(k) ? 1 : 'atLeastFrac' in a || a.atLeast === 'all' ? 20 : Math.max(20, a.atLeast ?? 1, (a.atMost ?? 0) + 1), have = up === yes ? of : 0;
    const old = t[key]; t[key] = old && up ? { of, have: Math.max(old.have, have) } : { of, have };
  }
  return t;
}
/** 條件是正著問還是反著問（`not` 底下） @param {any} c @param {boolean} [pos] @param {Map<string, boolean>} [m] */
function sign(c, pos = true, m = new Map()) { if (!c) return m; if (c.not) return sign(c.not, !pos, m); const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null); if (l) { for (const x of l) sign(x, pos, m); return m; } m.set(condKey(c), pos); return m; }

/** 兩條路線走到這裡，後面會不會一模一樣：走過哪幾步、誰開、玩家的機子還在不在、數到多少。一樣的只往下走一次，條數照乘 @param {any} run @param {any} B @param {any[]} watch */
function sameAs(run, B, watch) {
  const segs = run.path.filter((/** @type {any} */ s) => s.kind === 'seg'), last = run.path.at(-1), lr = segs.at(-1)?.result, tail = run.path.at(-1)?.out?.units?.[0]?.fuel;
  const cut = (/** @type {any} */ t) => t && Math.min(t.have, t.of) / t.of, st = chainState(run, B);
  return JSON.stringify([run.path.map((/** @type {any} */ s) => [s.step, s.picked, s.role, s.result && [s.result.units.find((/** @type {any} */ u) => u.life === 'gone')?.group, B.result?.stars === 'average' && s.result.stars]]), last?.result && [last.result.chain], lr && [lr.ended, lr.outcome, lr.stars, lr.partialStars, lr.units.map((/** @type {any} */ u) => u.fuel)], tail, st.livesLeft, Math.min(3, ...segs.map((/** @type {any} */ s) => s.result.starCap)),
    watch.map(c => { const k = condKey(c), a = c[Object.keys(c)[0]]; return [cut(st.counts[k]), [...new Set(segs.map((/** @type {any} */ s) => s.seg))].map(id => cut(pile(Object.keys(c)[0], segs.filter((/** @type {any} */ s) => s.seg === id).map((/** @type {any} */ s) => s.result.tally[k])))), a?.eachSegment && segs.every((/** @type {any} */ s) => cut(s.result.tally[k]) === 1)]; })]);
}
/** @param {string} name @param {any} B @returns {any[]} */
export function walk(name, B) {
  const rows = [], wrong = checkRoutes(B); must(!wrong.length, `${name}：${wrong[0]}`);
  for (const ch of B.chains) {
    const R = { name, chain: ch.id, combos: 0, routes: 0, states: 0, fights: 0, ai: 0, carried: 0, renewed: 0, steps: 0, swaps: 0, gone: 0, ends: /** @type {Record<string, number>} */ ({}), outcomes: { win: 0, partial: 0, lose: 0 }, stars: new Set() };
    for (const [arms, rampage] of [...ch.arms.map((/** @type {string} */ a) => [a, 0]), ...(ch.rampageArms ?? ch.arms).map((/** @type {string} */ a) => [a, 2])]) {
      R.combos++; const seen = { win: 0, partial: 0, lose: 0 };
      const memo = new Map();
      /** 回傳從這裡往下有幾條路線：[贏, 部分, 輸] @returns {number[]} */
      const go = (/** @type {any} */ run) => {
        const id = sameAs(run, B, run.path.length ? watchList(run, B) : []), old = memo.get(id); if (old) return old;
        const sum = [0, 0, 0], plus = (/** @type {number[]} */ x) => x.forEach((n, i) => { sum[i] += n; }); memo.set(id, sum); R.states++;
        const ns = nextStep(run, B); must(run.path.length <= ch.steps.length, '走太多步'); must(eq(nextStep(copy(run), B), ns), '存了再讀回來，下一步不同');
        const push = (/** @type {any} */ s) => ({ ...run, path: [...run.path, s] });
        if (ns.kind === 'end') {
          const r = settleChain(run, B), last = run.path.filter((/** @type {any} */ s) => s.kind === 'seg').at(-1);
          must(eq(settleChain(copy(run), B), r), '同一份紀錄判出兩種結果'); must(['win', 'lose', 'partial'].includes(r.outcome) && r.because.text && r.at === last.step, '沒有輸贏或沒有原因');
          must(r.outcome === 'win' ? r.total >= 1 && r.stars[0].ok : r.outcome === 'partial' ? r.total >= 1 && r.total <= 2 : r.total === 0, '星數和輸贏對不上'); must(r.total <= Math.min(...run.path.map((/** @type {any} */ s) => s.result?.starCap ?? 3)), '超過最多幾顆');
          if (last.result.ended === 'failed' || last.result.ended === 'script-lose') must(r.outcome !== 'win', '輸的條件成立還判贏');
          seen[r.outcome]++; R.stars.add(r.total); R.steps = Math.max(R.steps, run.path.length); sum[['win', 'partial', 'lose'].indexOf(r.outcome)] = 1; return sum;
        }
        if (ns.kind === 'choice') { must(ns.options.length, '沒有選項可以選'); for (const o of ns.options) plus(go(push({ kind: 'choice', step: ns.step, choice: ns.choice, picked: o }))); return sum; }
        const n = run.path.length, tag = n + ':' + ns.step, watchAll = watchList(run, B), useFuel = watchAll.some(c => c.fuel);
        if (ns.kind === 'transit') {
          const last = run.path.filter((/** @type {any} */ s) => s.kind === 'seg').at(-1), q = B.transits.find((/** @type {any} */ t) => t.id === ns.transit).options, opts = q ? B.choices.find((/** @type {any} */ c) => c.id === q).options.map((/** @type {any} */ o) => o.id) : [null];
          for (const picked of opts) for (const fuel of useFuel ? [0.9, 0.05] : [0.9]) plus(go(push({ kind: 'transit', step: ns.step, transit: ns.transit, in: {}, out: { units: last ? [{ group: unitOf(B.segments.find((/** @type {any} */ s) => s.id === last.seg), last.role), fuel, zones: { at: tag } }] : [] }, picked }))); return sum;
        }
        for (const role of ns.roles) {
          const open = push({ kind: 'seg', step: ns.step, seg: ns.seg, role, loadout: null, assists: [], seed: 1, slots: null, restarts: 0, result: null }), into = carryIn(open, B); R.fights++;
          must(!into.miss.length, `${name} ${ch.id} ${ns.step}：${into.miss[0]}`);
          // 打到一半離開：沒有結果、判不了輸贏；存了再讀、重來一次，開場都一樣
          for (const f of [nextStep, settleChain]) { let threw = false; try { f(open, B); } catch { threw = true; } must(threw, '還沒打完就往下走'); }
          must(eq(carryIn(copy(open), B), into) && eq(carryIn({ ...open, path: [...run.path, { ...open.path.at(-1), restarts: 1 }] }, B).init, into.init), '重開的開場不同');
          // 換版：更早走過的一步在新版拿掉了，照樣組得出來；現在這一步、段、角色、整條鏈拿掉了，回到該場開頭
          const same = fitRun(copy(open), B); must(same.run && !same.dropped.length, '同一版卻掉了東西');
          for (const s of run.path) { const N = copy(B), c = N.chains.find((/** @type {any} */ x) => x.id === ch.id); c.steps = c.steps.filter((/** @type {any} */ x) => stepId(x) !== s.step); const g = fitRun(copy(open), N); must(g.run && eq(g.dropped, [s.step]) && !carryIn(g.run, N).miss.length, '少了更早的一步就接不回來 ' + s.step); R.swaps++; }
          for (const f of [(/** @type {any} */ N, /** @type {any} */ c) => { c.steps = c.steps.filter((/** @type {any} */ x) => stepId(x) !== ns.step); }, (/** @type {any} */ N) => { N.segments = N.segments.filter((/** @type {any} */ x) => x.id !== ns.seg); }, (/** @type {any} */ N) => { delete N.segments.find((/** @type {any} */ x) => x.id === ns.seg).roles[role]; }, (/** @type {any} */ N) => { N.chains = N.chains.filter((/** @type {any} */ x) => x.id !== ch.id); }]) { const N = copy(B); f(N, N.chains.find((/** @type {any} */ x) => x.id === ch.id)); must(!fitRun(copy(open), N).run, '該回到開頭卻接著打'); R.gone++; }
          const D = resolve(open, B), S = D.segments.find((/** @type {any} */ s) => s.id === ns.seg), who = into.crew;
          // 帶來的每一格，章都要是「有它、又寫了要帶的最後一步」；電腦開的角色和玩家開的一樣
          for (const k in into.from) { if (k[0] === '=' || k.startsWith('世界')) continue; const [g, f] = k.split('.'); if (f === '新的') { R.renewed++; continue; } const s = run.path[into.from[k]]; if (s.kind !== 'seg') continue; R.carried++; if (f === 'zones') must(into.init[g].zones.every((/** @type {any} */ z) => z.at === into.from[k] + ':' + s.step), '帶錯步 ' + k); }
          for (const c of S.carry ?? []) if (c.group && who[unitOf(S, c.group)] && who[unitOf(S, c.group)] !== 'absent') {
            const g = unitOf(S, c.group), i = run.path.findLastIndex((/** @type {any} */ s) => s.kind === 'seg' && (s.step === c.from || s.seg === c.from) && s.result.units.some((/** @type {any} */ u) => u.group === g)); if (i < 0) continue;
            must(c.fields.every((/** @type {string} */ f) => into.from[g + '.' + f] >= i) || into.from[g + '.新的'] >= i, `${ns.step} 的 ${g} 變回全新的`); if (who[g] === 'ai') R.ai++;
          }
          // 每一種收場 × 做到多少
          const goal = segGoal(S, role, open), whole = pickGoal(chainOf(open, D).goal, open), watch = watchList(open, B), G = goal?.win ? goal : whole, m = new Map(); for (const c of [G?.win, ...(G?.stars ?? []), ...(whole?.stars ?? []), whole?.win]) sign(c, true, m);
          const winKeys = new Set([G?.win, whole?.win].flatMap(c => leaves(c)).map(condKey)), done = new Set();
          /** @type {((c: any) => boolean)[]} */ const plans = [c => m.get(condKey(c)) ?? true, c => winKeys.has(condKey(c)) === (m.get(condKey(c)) ?? true), c => !(m.get(condKey(c)) ?? true), ...[...(G?.partial ?? [])].map(p => { const k = new Set(leaves(p.when).map(condKey)); return (/** @type {any} */ c) => k.has(condKey(c)); })];
          for (const e of endings(S, role, open, B)) for (const plan of plans) for (const fuel of useFuel ? [0.9, 0.05] : [0.9]) {
            const tally = count(watch, plan);
            for (const c of watch) { const k = condKey(c), a = c[Object.keys(c)[0]]; if (a?.segment && a.segment !== ns.seg && a.segment !== ns.step) { delete tally[k]; continue; } if (c['player-lost']) tally[k] = { have: e.lost, of: 1 }; if (c.survive) tally[k] = { have: +(e.life !== 'gone'), of: 1 }; if (c.returned) tally[k] = { have: 0, of: 1 }; if (c.fuel) tally[k] = { have: fuel, of: 1 }; }
            const units = [...S.groups.map((/** @type {any} */ g) => g.id), ...Object.keys(who).filter(r => who[r] !== 'absent')].map((g, i) => ({ id: i + 1, group: g, life: who[g] === 'player' ? e.life : 'ok', rest: null, left: null, zones: { at: tag }, flood: tag, heel: tag, fires: tag, ammo: tag, cause: null, speed: 0, fuel: who[g] === 'player' ? fuel : 0.5 }));
            const got = /** @type {any} */ ({ tally, chose: {}, units, livesLeft: e.left, starCap: e.cap }), end = endSegment(e.ended, got, open, B);
            if (e.ended === 'won' && (goal?.win ? end.outcome !== 'win' : false)) throw Error('達成了卻沒贏');
            const key = JSON.stringify([end, tally, fuel, e]); if (done.has(key)) continue; done.add(key);
            // 鏈的任務在最後一段達成才會 won；數字沒讓它成立的那一組不可能發生
            const r2 = { ...open, path: [...run.path, { ...open.path.at(-1), result: { ...got, ...end, worldState: { marks: tag, fires: tag, props: tag, slicks: tag, wrecks: tag, grids: tag, networks: tag } } }] };
            if (e.ended === 'won' && !endsWon(r2, G, B)) continue;
            R.ends[e.ended] = (R.ends[e.ended] ?? 0) + 1; plus(go(r2));
          }
        }
        return sum;
      };
      const all = go({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [] }); R.outcomes.win += all[0]; R.outcomes.partial += all[1]; R.outcomes.lose += all[2]; R.routes += all[0] + all[1] + all[2];
      must(seen.win && seen.lose, `${name} ${ch.id} ${arms} ${rampage}：走遍了也${seen.win ? '輸' : '贏'}不了`);
      const g = pickGoal(ch.goal, /** @type {any} */ ({ arms, rampage })); if (g?.partial) must(seen.partial, `${name} ${ch.id}：部分達成走不到`);
    }
    rows.push(R);
  }
  return rows;
}
/** `won` 是核心看到贏的條件成立才發的，所以判出來也要是贏 @param {any} run @param {any} goal @param {any} B */
function endsWon(run, goal, B) { const probe = { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: { ...run.path.at(-1).result, ended: 'over' } }] }; return judge(goal.win, probe, B); }

if (process.argv[1]?.endsWith('walk.mjs')) {
  const files = process.argv.slice(2), rows = files.flatMap(f => { const t = Date.now(), r = walk(f.split('/').at(-1)?.replace('.json', '') ?? f, JSON.parse(fs.readFileSync(f, 'utf8'))); console.error(f.split('/').at(-1), Date.now() - t, 'ms'); return r; });
  console.log('| 檔、鏈 | 組合 | 走到出星星的路線 | 不重複的局面 | 開打次數 | 最多幾步 | 贏／部分／輸 | 出現過的星數 | 遇到的收場 |\n|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| \`${r.name}\` ${r.chain} | ${r.combos} | ${r.routes} | ${r.states} | ${r.fights} | ${r.steps} | ${r.outcomes.win}／${r.outcomes.partial}／${r.outcomes.lose} | ${[...r.stars].sort().join('、')} | ${Object.keys(r.ends).map(k => `\`${k}\``).join(' ')} |`);
  const sum = (/** @type {string} */ k) => rows.reduce((n, r) => n + r[k], 0);
  console.log(`合計：${rows.length} 條鏈、${sum('combos')} 種兵器與無雙組合、${sum('routes')} 條路線都走到出星星，開打 ${sum('fights')} 次；帶入 ${sum('carried')} 格都對得上，其中電腦開的角色 ${sum('ai')} 次；換版：拿掉更早的一步 ${sum('swaps')} 次都接得回來，拿掉現在這一步、段、角色或鏈 ${sum('gone')} 次都回到該場開頭。停在半路、沒有輸贏、悄悄變回全新的：0。`);
}
