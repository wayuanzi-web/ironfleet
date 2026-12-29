// 核心保證：任何一段、任何一刻按離開，都不比留下來好。小場把每一種條件輪一遍，樣本裡好幾段的鏈隨機開局。
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStep, settleChain, stepId, fresh, taskOf, combosOf } from './route-kit.mjs';
import { play, open, byId } from './route-play.mjs';
import { load, chain, from, groupsOf, two, hit } from './route-lab.mjs';
/** 一句一個測試 */ const say = (ok, m) => { test(m, () => assert.ok(ok)); };

const [PH, MW, T, X, D, A] = ['pearl-harbor-1941', 'midway-1942', 'tarawa-1943', 'special-1945-b', 'doolittle-1942', 'alpha-1944'].map(n => load(n));
// 通用保證：同一局、同樣的壞事，早走不比留下來好。
//   中間段：每一刻離開，和留下來什麼都不做，整條鏈走一樣多段、輸贏與每一顆星都相同。最後一段：不比「留在座位上，晚一點（或打到收場）才當場結算」最好的那一次好；「保住誰」的星，留到收場拿不到的，早走也拿不到
{ const rank = e => ({ win: 200, partial: 100, lose: 0 })[e.outcome] + e.total, same = e => JSON.stringify([e.outcome, e.stars, e.partialStars, e.at]); let n = 0, worse = 0; const say1 = []; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  /** 走一條鏈：每一段照 `world` 那一局，在第 k 段第 T 秒離開（k 是 null＝不離開） */
  const trip = (P, run0, world, k, T, act = {}) => { let r = run0, i = 0, last = false; for (let q = nextStep(r, P); q.kind !== 'end'; q = nextStep(r, P)) { if (q.kind === 'choice') { r = play(P, r, [q.options[world.pick % q.options.length]]).run; continue; } if (q.kind === 'transit') { r = play(P, r, [{ transit: 0.6, picked: byId(P.file.transits, q.transit).options ? byId(P.file.choices, byId(P.file.transits, q.transit).options).options[0].id : null }]).run; continue; }
      const w = world.segs[i % world.segs.length], x = play(P, r, [{ ...w, dt: 5, ...(i === k ? { leave: T, ...act } : {}) }]); r = x.run; if (i === k) { last = !!taskOf({ ...r, path: [...r.path.slice(0, -1), { ...r.path.at(-1), result: null }] }, P).mid !== true; } i++; } return { end: settleChain(r, P), last, n: i }; };
  const every = (P, run0, world, name) => { const stay = trip(P, run0, world, null, 0); for (let k = 0; k < stay.n; k++) for (const T of [5, 25, 45, 60, 90, 150]) { const go1 = trip(P, run0, world, k, T); n++; let ok;
        if (!go1.last) ok = go1.n === stay.n && same(go1.end) === same(stay.end); else { ok = rank(go1.end) <= rank(stay.end); for (let t = T; !ok && t <= 400; t += 5) ok = rank(go1.end) <= rank(trip(P, run0, world, k, t, { now: t + 5 }).end); const g = taskOf(open(run0, { step: stepId(chain(P, run0.chain).steps.at(-1)), seg: chain(P, run0.chain).steps.at(-1).seg, roles: ['me'] }), P); if (go1.n === stay.n) g.keep?.forEach((x, i) => { if (x && go1.end.stars[i].ok && !stay.end.stars[i].ok) ok = false; }); }
        if (!ok) { worse++; if (say1.length < 3) say1.push(`${name} 第 ${k + 1} 段第 ${T} 秒：離開 ${JSON.stringify(go1.end.stars.map(s => +s.ok))} ${go1.end.outcome}，留下 ${JSON.stringify(stay.end.stars.map(s => +s.ok))} ${stay.end.outcome}`); } } };
  // 小場：一顆星問一種條件，在第幾秒破掉；贏法、被打沉、幾條命各換一次
  const bad1 = { hull: [{ atLeastFrac: 0.5 }, from(50, 0, 1)], fuel: [{ atLeast: 0.2 }, from(50, 0, 1)], undetected: [{ until: 'end' }, from(50, 0, 1)], survive: [{}, undefined], 'damage-taken': [{}, from(50, 1)], 'state-time': [{ state: 'exposed', atMost: 5 }, from(50, 9)], 'no-hit-tag': [{}, from(50, 1)], 'no-friendly-fire': [{}, from(50, 1)], 'cease-fire': [{ group: 'cv' }, from(50, 0, 1)], protect: [{ group: 'cv', atLeast: 2 }, from(50, 1, 2)], 'protect-failed': [{ group: 'cv', atLeast: 2 }, undefined], escort: [{ group: 'cv', atLeast: 2 }, from(50, 0, 2)], usable: [{ target: 'cv', atLeastFrac: 0.5 }, from(50, 0, 1)], 'deny-arrival': [{ group: 'foe' }, from(50, 0, 1)], hold: [{ area: 'x' }, from(50, 0, 1)], escape: [{ sec: 25 }, from(50, 0, 30)] };
  const wins = [hit(1), { all: [hit(1), { protect: { group: 'cv', atLeast: 1 } }] }, { all: [hit(1), { escape: { sec: 25 } }] }, { sink: { group: 'cv', atLeast: 1 } }];
  for (const [k, [a, b]] of Object.entries(bad1)) for (const [w, win] of wins.entries()) for (const own of ['end', 'next-seg']) for (const lost of [undefined, 50]) for (const when of [0, 1]) for (const got of [0, 1]) {
    const loss = own === 'end' ? { do: 'end' } : { do: 'next-unit', when: 'next-seg', lives: 3 }, c = { [k]: a }, P = two({ win, stars: [{ win: true }, c, { win: { within: 160 } }], partial: [{ when: hit(1), stars: 1, text: 'p' }] }, { role: { onPlayerLost: loss } }, {}, { groups: groupsOf({ cv: 2, foe: 3 }), fresh: ['me', 'cv', 'foe'] }), good = { live: { hit: from(30, 1), 'sink:cv': from(40, 1) }, shots: [20, 30] };
    const segs = [0, 1].map(i => ({ ...(i === got ? good : { live: {} }), ...(i === when && lost ? { lost } : {}) })); segs[when] = { ...segs[when], live: { ...segs[when].live, ...(b ? { [k]: b } : {}) } }; every(P, fresh(P.file, chain(P, 'c'), 'historic', 0), { pick: 0, segs }, `${k}／贏法 ${w}`);
  }
  const small = n; say(!worse, `通用：小場 16 種條件 × 4 種贏法 × 兩種命 × 有沒有被打沉，${small} 次離開，沒有一次比留下來好${say1.length ? '：' + say1.join('；') : ''}`);
  // 樣本：好幾段的鏈，每一條隨機開 24 局（條件在隨機的時刻成立或破掉）
  worse = 0; say1.length = 0; const LOW = ['protect', 'hull', 'fuel', 'usable', 'survive', 'undetected', 'escort', 'cease-fire', 'deny-arrival'];
  for (const P of [PH, MW, T, X, D, A, load('britain-1940')]) for (const ch of P.file.chains) if (ch.steps.filter(s => s.seg).length > 1) for (const [arms, ramp] of combosOf(ch)) if (ramp !== 3) for (let q = 0; q < (P === D ? 6 : 24); q++) {
    const world = { pick: Math.floor(rnd() * 3), segs: [0, 1, 2, 3].map(() => { const seen = new Map(); return { live: (c, g, t, size) => { const k = Object.keys(c)[0], id = JSON.stringify(c) + g; if (!seen.has(id)) seen.set(id, [rnd() < 0.6 ? 10 + rnd() * 120 : 1e9, rnd()]); const [when, r] = seen.get(id), low = LOW.includes(k), on = t >= when; if (k === 'protect-failed') return { have: on ? Math.ceil(r * size) : 0, of: size }; if (typeof c[k]?.sec === 'number') return { have: +on, of: 1 }; return low ? { have: on ? Math.floor(r * size) : size, of: size } : { have: on ? k === 'tonnage' ? 9e4 * r : Math.ceil(r * Math.max(size, 3)) : 0, of: Math.max(size, 3) }; }, ...(rnd() < 0.3 && !ramp ? { lost: 20 + rnd() * 80, needs: rnd() < 0.5 } : {}), ...(rnd() < 0.5 ? { shots: [10, 30 + rnd() * 40] } : {}) }; }) };
    every(P, fresh(P.file, ch, arms, ramp), world, `${P.file.id} ${ch.id}`);
  }
  say(!worse, `通用：樣本裡好幾段的鏈（整條一份任務的、每段各自有任務的都算），隨機的局 ${n - small} 次離開，沒有一次比留下來好${say1.length ? '：' + say1.join('；') : ''}`); }
