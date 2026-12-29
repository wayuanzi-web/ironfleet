// 拿戰役檔把每一條路線走到出星星為止（0-5e）。用法：node docs/plans/07-chain/walk.mjs [08-samples 資料夾] [難度]
// 每一條鏈 × 兵器 × 無雙開不開 × 每一段選哪個角色（沒選的由電腦代打或不出場）× 做到多少 × 玩家怎麼打（打到收場、離開、被擊落、東西還在飛、場長到了…）× 每一個選項。
// 段裡做到多少是照計畫寫死的；**什麼時候收場、怎麼收、誰贏由真的判定程式算**（play.mjs）。損傷、油彈蓋上「第幾步」的章，後面查得出是哪一步帶來的。
import fs from 'node:fs';
import { leaves } from '../../../engine/core/end.js';
import { pile, fitRun, nextStep, settleChain, carryIn, chainState, checkRoutes, watchList, resolved, taskOf, wholeGoal, condKey, unitOf, stepId, outlook, chainOf, combosOf, fresh } from './chain.mjs';
import { fight, byId } from './play.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = x => JSON.parse(JSON.stringify(x));
const must = (ok, m) => { if (!ok) throw Error(m); };
const CONT = ['hull', 'fuel', 'usable'], ofArms = (x, run) => x && (x.historic || x.breakthrough) ? x[run.arms] : x;

/** 玩家怎麼打這一段：打到這一段自己的收場、離開、東西還在飛就離開、等不及按「現在結算」、被擊落、離開以後才被擊落、場長到了 */
function ways(S, role, run) {
  const R = S.roles[unitOf(S, role)], loss = run.rampage ? null : ofArms(R.onPlayerLost, run), out = [{}, { leave: 20 }, { shots: [15, 60], leave: 20 }, { shots: [15, 60], leave: 20, now: 30 }];
  if (run.rampage) out.push({ timeUp: 40 }); else if (loss?.do === 'ai-takeover') out.push({ lost: 20, needs: true }, { lost: 20, needs: false }); else out.push({ lost: 20 }, { lost: 20, shots: [15, 60], foe: [15, 80] }, { leave: 20, shots: [15, 60], lost: 30 });
  return out;
}
/** 做到多少：想成立的第 10 秒成立、其他的一直不成立 */
const plan = want => (c, group, t, size) => {
  const k = Object.keys(c)[0], a = typeof c[k] === 'object' && c[k] ? c[k] : {}; if (k === 'protect-failed') { const x = plan(want)({ protect: { ...a, atLeast: 1 } }, group, t, size); return { have: x.of - x.have, of: x.of }; }
  const up = !('atMost' in a || 'atMostFrac' in a), of = CONT.includes(k) ? 1 : typeof a.atLeast === 'number' && !group ? Math.max(size, a.atLeast) : 'atMost' in a ? Math.max(size, a.atMost + 1) : size, yes = want(c), guard = ['protect', ...CONT, 'undetected', 'escort'].includes(k);
  return { have: (t < 10 ? guard : up === yes) ? of : 0, of };
};
/** 條件是正著問還是反著問（`not` 底下） */
function sign(c, pos = true, m = new Map()) { if (!c) return m; if (c.not) return sign(c.not, !pos, m); const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null); if (l) { for (const x of l) sign(x, pos, m); return m; } m.set(name(c), pos); return m; }
/** 計畫認條件用的：不看哪一隊（一隊一格拆開問，要認回同一條） */
const name = c => { const k = Object.keys(c)[0], a = c[k]; return typeof a === 'object' && a ? condKey({ [k]: { ...a, group: undefined } }) : condKey(c); };

/** 走到這裡以後會不會一模一樣：走過哪幾步、誰開、玩家的機子還在不在、數到多少。一樣的只往下走一次，條數照乘 */
function sameAs(run, P, watch) {
  const segs = run.path.filter(s => s.kind === 'seg'), last = run.path.at(-1), lr = segs.at(-1)?.result, cut = t => t && [Math.min(t.have, t.of), t.of], st = chainState(run, P);
  return JSON.stringify([run.path.map(s => [s.step, s.picked, s.role, s.result && [s.result.units.find(u => u.life === 'gone')?.group, P.file.result?.stars === 'average' && [s.result.stars, s.result.outcome]]]), last?.result?.chain, lr && [lr.ended, lr.outcome, lr.stars, lr.partialStars, lr.text, lr.units.map(u => u.fuel)], last?.out?.units?.[0]?.fuel, st.livesLeft, Math.min(3, ...segs.map(s => s.result.starCap)),
    watch.map(c => { const k = condKey(c), a = c[Object.keys(c)[0]], by = segs.map(s => cut(s.result.tally[k])); return a?.segment || a?.eachSegment || a?.group ? segs.map(s => Object.entries(s.result.tally).filter(([x]) => x.startsWith(`{"${Object.keys(c)[0]}"`)).map(([x, t]) => [x, cut(t)])) : by.length ? cut(pile(c, segs.map(s => s.result.tally[k]))) : null; })]);
}
export function walk(file, P, difficulty = 'normal') {
  const rows = [], wrong = checkRoutes(P), B = P.file; must(!wrong.length, `${file}：${wrong[0]}`);
  for (const ch of B.chains) {
    const R = { name: file, chain: ch.id, combos: 0, routes: 0, states: 0, fights: 0, ai: 0, carried: 0, renewed: 0, steps: 0, swaps: 0, gone: 0, longest: 0, hopeless: 0, ends: {}, outcomes: { win: 0, partial: 0, lose: 0 }, stars: new Set() };
    for (const [arms, rampage] of combosOf(ch)) if (rampage !== 3) {
      R.combos++; const seen = { win: 0, partial: 0, lose: 0 }, memo = new Map(), run0 = fresh(B, ch, arms, rampage, { difficulty }), whole = !!chainOf(run0, resolved(run0, P)).goal;
      /** 回傳從這裡往下有幾條路線：[贏, 部分, 輸] */
      const go = run => {
        const id = sameAs(run, P, run.path.length ? watchList(run, P) : []), old = memo.get(id); if (old) return old;
        const sum = [0, 0, 0], plus = x => x.forEach((n, i) => { sum[i] += n; }); memo.set(id, sum); R.states++;
        const ns = nextStep(run, P), push = s => ({ ...run, path: [...run.path, s] }), n = run.path.length, tag = n + ':' + ns.step; must(n <= ch.steps.length, '走太多步'); must(eq(nextStep(copy(run), P), ns), '存了再讀回來，下一步不同');
        if (ns.kind === 'end') {
          const r = settleChain(run, P), last = run.path.filter(s => s.kind === 'seg').at(-1);
          must(eq(settleChain(copy(run), P), r), '同一份紀錄判出兩種結果'); must(['win', 'lose', 'partial'].includes(r.outcome) && r.because.text && r.at === last.step, '沒有輸贏或沒有原因');
          must(r.outcome === 'win' ? r.total >= 1 && r.stars[0].ok : r.outcome === 'partial' ? r.total >= 1 && r.total <= 2 : r.total === 0, '星數和輸贏對不上'); must(r.total <= Math.min(...run.path.map(s => s.result?.starCap ?? 3)), '超過最多幾顆');
          if (['failed', 'script-lose', 'timeout'].includes(last.result.ended)) must(r.outcome !== 'win', '輸的條件成立還判贏');
          seen[r.outcome]++; R.stars.add(r.total); R.steps = Math.max(R.steps, n); sum[['win', 'partial', 'lose'].indexOf(r.outcome)] = 1; return sum;
        }
        const gaveUp = whole && run.path.at(-1)?.kind === 'seg' && outlook(run, P) === 'lost';
        if (ns.kind === 'choice') { must(ns.options.length, '沒有選項可以選'); for (const o of ns.options) plus(go(push({ kind: 'choice', step: ns.step, choice: ns.choice, picked: o }))); }
        else if (ns.kind === 'transit') {
          const me = run.path.findLast(s => s.kind === 'seg'), q = byId(B.transits, ns.transit).options;
          for (const picked of q ? byId(B.choices, q).options.map(o => o.id) : [null]) for (const fuel of [0.9, 0.05]) plus(go(push({ kind: 'transit', step: ns.step, transit: ns.transit, in: {}, out: { units: me ? [{ group: unitOf(byId(B.segments, me.seg), me.role), fuel, zones: { at: tag } }] : [] }, picked })));
        } else for (const role of ns.roles) {
          const open = push({ kind: 'seg', step: ns.step, seg: ns.seg, role, loadout: null, assists: [], seed: 1, slots: null, restarts: 0, result: null }), into = carryIn(open, P); R.fights++;
          must(!into.miss.length, `${file} ${ch.id} ${ns.step}：${into.miss[0]}`);
          // 打到一半離開：沒有結果、判不了輸贏；存了再讀、重來一次，開場都一樣
          for (const f of [nextStep, settleChain]) { let threw = false; try { f(open, P); } catch { threw = true; } must(threw, '還沒打完就往下走'); }
          must(eq(carryIn(copy(open), P), into) && eq(carryIn({ ...open, path: [...run.path, { ...open.path.at(-1), restarts: 1 }] }, P).init, into.init), '重開的開場不同');
          // 換版：更早走過的一步在新版拿掉了，照樣組得出來；現在這一步、段、角色、整條鏈拿掉了，回到該場開頭
          const same = fitRun(copy(open), B), edit = f => { const N = copy(B); f(N, byId(N.chains, ch.id)); return N; }; must(same.run && !same.dropped.length, '同一版卻掉了東西');
          for (const s of run.path) { const N = edit((_, c) => { c.steps = c.steps.filter(x => stepId(x) !== s.step); }), g = fitRun(copy(open), N); must(g.run && eq(g.dropped, [s.step]) && !carryIn(g.run, { ...P, file: N }).miss.length, '少了更早的一步就接不回來 ' + s.step); R.swaps++; }
          for (const f of [(N, c) => { c.steps = c.steps.filter(x => stepId(x) !== ns.step); }, N => { N.segments = N.segments.filter(x => x.id !== ns.seg); }, N => { delete byId(N.segments, ns.seg).roles[role]; }, N => { N.chains = N.chains.filter(x => x.id !== ch.id); }]) { must(!fitRun(copy(open), edit(f)).run, '該回到開頭卻接著打'); R.gone++; }
          const S = byId(resolved(open, P).segments, ns.seg), who = into.crew;
          // 帶來的每一格，章都要是「有它、又寫了要帶的最後一步」；電腦開的角色和玩家開的一樣
          for (const k in into.from) { if (k[0] === '=' || k.startsWith('世界')) continue; const [g, f] = k.split('.'); if (f === '新的') { R.renewed++; continue; } const s = run.path[into.from[k]]; if (s.kind !== 'seg') continue; R.carried++; if (f === 'zones') must(into.init[g].zones.every(z => z.at === s.step && z.n === into.from[k] + 1), '帶錯步 ' + k); }
          for (const c of S.carry ?? []) if (c.group && who[unitOf(S, c.group)] && who[unitOf(S, c.group)] !== 'absent') {
            const g = unitOf(S, c.group), i = run.path.findLastIndex(s => s.kind === 'seg' && (s.step === c.from || s.seg === c.from) && s.result.units.some(u => u.group === g)); if (i < 0) continue;
            must(c.fields.every(f => into.from[g + '.' + f] >= i) || into.from[g + '.新的'] >= i, `${ns.step} 的 ${g} 變回全新的`); if (who[g] === 'ai') R.ai++;
          }
          // 每一種打法 × 做到多少
          const goal = taskOf(open, P), G = goal.mid ? whole ? wholeGoal(open, P) : null : goal, m = new Map(), done = new Set(); for (const c of [G?.win, ...(G?.stars ?? [])]) sign(c, true, m); if (G) sign(G.win, true, m);
          const wins = new Set(leaves(G?.win).map(name)), pos = c => m.get(name(c)) ?? true, plans = [pos, c => wins.has(name(c)) === pos(c), c => !pos(c), ...(G?.partial ?? []).map(p => { const k = new Set(leaves(p.when).map(name)); return c => k.has(name(c)); })];
          for (const act of ways(S, role, open)) for (const want of plans) {
            const x = fight(open, P, { ...act, dt: 5, live: plan(want) }), r2 = { ...open, path: [...run.path, { ...open.path.at(-1), result: x.result }] };
            must(x.sec > 0, `${ns.step} 一開場就結束`); must(goal.mid === true === (x.result.outcome === 'done'), '中間段判了輸贏，或最後一段沒判'); must(!(goal.mid && ['won', 'failed'].includes(x.result.ended)), '中間段沒有輸贏');
            R.longest = Math.max(R.longest, x.sec); const key = JSON.stringify([x.result, x.sec > 0]); if (done.has(key)) continue; done.add(key); R.ends[x.result.ended] = (R.ends[x.result.ended] ?? 0) + 1; plus(go(r2));
          }
        }
        if (gaveUp) { R.hopeless++; must(!sum[0], `${file} ${ch.id}：說了不可能贏，後面卻贏得了（${run.path.map(s => s.step + (s.picked ? '=' + s.picked : '')).join(' → ')}）`); }
        return sum;
      };
      const all = go(run0); R.outcomes.win += all[0]; R.outcomes.partial += all[1]; R.outcomes.lose += all[2]; R.routes += all[0] + all[1] + all[2];
      must(seen.win && seen.lose, `${file} ${ch.id} ${arms} ${rampage}：走遍了也${seen.win ? '輸' : '贏'}不了`);
      const g = ch.goal?.[rampage ? 'rampage' : arms]; if (g?.partial?.some(p => p.stars)) must(seen.partial, `${file} ${ch.id}：部分達成走不到`);
    }
    rows.push(R);
  }
  return rows;
}

if (process.argv[1]?.endsWith('walk.mjs')) {
  const dir = process.argv[2] ?? 'docs/plans/08-samples', difficulty = process.argv[3] ?? 'normal', kinds = JSON.parse(fs.readFileSync(`${dir}/../08-conditions.json`, 'utf8'));
  must(['easy', 'normal', 'hard'].includes(difficulty), `沒有這種難度：${difficulty}`);
  const rows = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().flatMap(f => { const t = Date.now(), r = walk(f.slice(0, -5), { file: JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')), swap: n => n, kinds }, difficulty); console.error(f, Date.now() - t, 'ms'); return r; });
  console.log('| 檔、鏈 | 組合 | 走到出星星的路線 | 不重複的局面 | 開打次數 | 最多幾步 | 一段最長幾秒 | 贏／部分／輸 | 出現過的星數 | 遇到的收場 |\n|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| \`${r.name}\` ${r.chain} | ${r.combos} | ${r.routes} | ${r.states} | ${r.fights} | ${r.steps} | ${r.longest} | ${r.outcomes.win}／${r.outcomes.partial}／${r.outcomes.lose} | ${[...r.stars].sort().join('、')} | ${Object.keys(r.ends).map(k => `\`${k}\``).join(' ')} |`);
  const sum = k => rows.reduce((n, r) => n + r[k], 0);
  console.log(`合計：${rows.length} 條鏈、${sum('combos')} 種兵器與無雙組合、${sum('routes')} 條路線都走到出星星，開打 ${sum('fights')} 次；帶入 ${sum('carried')} 格都對得上，其中電腦開的角色 ${sum('ai')} 次；換版：拿掉更早的一步 ${sum('swaps')} 次都接得回來，拿掉現在這一步、段、角色或鏈 ${sum('gone')} 次都回到該場開頭；說了「不可能贏」的 ${sum('hopeless')} 個局面，後面真的沒有一條贏。停在半路、沒有輸贏、一開場就結束、悄悄變回全新：0。`);
}
