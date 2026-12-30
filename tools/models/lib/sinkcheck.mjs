// 沉沒驗收：約定變更動到沉沒資料時，用到這個模型的每一場、每一種兵器、無雙關與開都要重跑，新舊並排寫進 meta.json 的 sinkCheck。
// 打的人是引擎的沉沒物理：run({ hull, sink, campaign, scene, arms, rampage, data }) → { class, sec, tuned, ways }。data＝那一場的戰役檔；ways＝每一種打法各自的沉法與秒數。
// waysOf(同一份) → 這一格該有哪幾種打法；少一種就停
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sinkHash } from './hull.mjs';
import { hasAt, treeAt } from './history.mjs';
import { canon, r, sha } from './util.mjs';
export const RUNNER = 'engine/ship/flood/accept.mjs'; export const SAME_SEC = 15;
const OWN = { campaign: '—', scene: '—', arms: '—', rampage: 0 }; // 還沒有戰役用到的船：用沉沒檔自己的數字跑一格
// was：合併前的物理，那時可能還沒有 waysOf，有才對
const load = async (root, was = false) => { const f = path.join(root, RUNNER); if (!fs.existsSync(f)) return null; const { run, waysOf } = await import(pathToFileURL(f)); for (const [n, x] of [['run', run], ['waysOf', waysOf]]) if (typeof x !== 'function' && !(was && n === 'waysOf')) throw new Error(`${RUNNER} 沒有交出 ${n}`); return Object.assign((q) => run(q), { waysOf }); };
export const runner = (repo) => load(repo.root);
// 沉沒物理是哪一版：驗收檔和它引用到的每一支程式，內容合成一個雜湊。沒有接上就是 null
export function physicsHash(root) {
  const seen = new Map(); const go = (f) => { if (seen.has(f) || !fs.existsSync(f)) return; const t = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); seen.set(f, t); for (const m of t.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g)) go(path.join(path.dirname(f), m[1])); }; go(path.join(root, RUNNER));
  return seen.size ? sha([...seen].map(([f, t]) => `${path.relative(root, f).split(path.sep).join('/')}:${sha(t)}`).sort().join('\n'), 16) : null;
}
// 現在的物理和合併前的物理。改前那一邊用合併前的物理算，只改物理、沒改資料也比得出來。moved＝兩版的內容不同
export async function physics(repo, at, out) {
  const now = physicsHash(repo.root); const run = await load(repo.root); if (!run || !at || !hasAt(repo.root, at, RUNNER)) return { now, run, old: run, moved: false };
  const dir = path.join(out, 'before-engine', at); if (physicsHash(dir) === null) treeAt(repo.root, at, dir, ['engine']); return physicsHash(dir) === now ? { now, run, old: run, moved: false } : { now, run, old: await load(dir, true), moved: true };
}
// 哪幾格要跑：無雙關、2 倍、3 倍（照那一場的 rampage.choices）。一個模型給好幾種船用時，每一種各跑，多一格 unit
export const cells = (repo, e) => cellsOf(repo, repo.unitsOf(e).map((u) => u.ref));
function cellsOf(repo, units) {
  const out = []; for (const u of units) { const had = out.length; for (const c of repo.campaigns) { if (!repo.affected(`unit:${u}`).includes(`campaign:${c.ref}`)) continue; const seen = new Set();
    for (const ch of c.data.chains || []) { const on = [...(ch.arms || []).map((a) => [a, 0]), ...(ch.rampageArms || ch.arms || []).flatMap((a) => (c.data.rampage?.choices || [2, 3]).map((n) => [a, n]))]; for (const [arms, rampage] of on) { const k = `${ch.scene}|${arms}|${rampage}`; if (!seen.has(k)) { seen.add(k); out.push({ campaign: c.data.id, ref: c.ref, scene: ch.scene, arms, rampage, ...(units.length > 1 && { unit: u }) }); } } } } if (out.length === had) out.push({ ...OWN, ...(units.length > 1 && { unit: u }) }); }
  return out.sort((a, b) => (a.campaign + a.scene + a.arms + a.rampage < b.campaign + b.scene + b.arms + b.rampage ? -1 : 1));
}
// 物理算回來的要真的是結果：沉法有字、秒數是有限的數字；打法清單不能是空的，也不能少一種（must＝該有的）。不然兩邊都空的、都是 NaN、都少同一種，比起來「相同」，等於沒查就放行
function real(x, where, must) {
  const ok = (q) => typeof q?.class === 'string' && q.class.trim() && Number.isFinite(q.sec) && q.sec >= 0; const no = (t) => { throw new Error(`${where}沒有算出結果：${t}`); };
  if (!ok(x)) no(`沉法是 ${x?.class}、秒數是 ${x?.sec}`); if (x.ways === undefined && !must) return x; if (must && !(Array.isArray(must) && must.length)) no('waysOf 沒有說該有哪些打法'); if (!Array.isArray(x.ways) || !x.ways.length) no('打法清單是空的');
  for (const w of x.ways) if (!w?.way || !ok(w)) no(`打法 ${w?.way} 的沉法是 ${w?.class}、秒數是 ${w?.sec}`);
  const left = x.ways.map((w) => w.way); const miss = (must || []).filter((k) => { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); return i < 0; }); if (miss.length) no(`少了打法 ${miss.join('、')}`); return x;
}
// 改前那一邊用哪一份戰役檔。用合併前的：同一筆一起改 sinkTuning，改前不會跟著變。合併前沒有這一場（第一場、改了代號）就不交戰役檔，
// 用沉沒檔自己的數字，不可以拿現在的頂替，不然差別看不見；這幾格標 first，不算相同，連現在的結果一起給主控簽。別的包有同代號的，要原來那一份已經不在了才算搬家。每一條路都寫在 docs/howto/models/README.md
const thenOf = (was, repo, from) => from && (was.campaigns.find((k) => k.ref === from.ref) || was.campaigns.find((k) => k.data.id === from.data.id && !repo.campaigns.some((c) => c.ref === k.ref)) || null);
// before、after：一份 { hull, sink }，或每一種船各一份的清單（帶 ref）。was＝合併前的內容包，不寫就是現在這一份（拿同一份內容包比兩份沉沒檔）。old＝合併前的物理，不寫就用現在的。had＝合併前登記的 sinkCheck
// 15 秒跟兩份比：和改前比，也和登記時的那一份（signed）比。每一筆都只慢一點，加起來超過 15 秒一樣要主控看過，不會慢慢漂走
export async function sinkRuns(repo, e, before, after, run, was = null, old = run, had = null) {
  const kept = new Map((had?.runs || []).map((x) => [keyOf(x), x.signed])); const of = (x, u) => (Array.isArray(x) ? x.find((y) => !u || y.ref === u) : x); const runs = []; const met = new Set(); const at = (ref, c, u) => [ref, c.scene, c.arms, c.rampage, u || ''].join('|');
  const shown = (R, { ref, ...q }) => { const from = R.campaigns.find((k) => k.ref === ref); return { ...q, ...(from?.locked && { campaign: R.label(`campaign:${ref}`), scene: '—' }) }; };
  const go = async (by, u, q, on, show, when) => { const ask = { ...q, hull: u.hull, sink: u.sink, ...(on && { data: on.data }) }; return real(await by(ask), `${cellName(show)}的${when}`, by.waysOf && (by.waysOf(ask) ?? [])); };
  // 合併前有哪幾格。場在、可是那一場沒有這艘船、沒有這種兵器的，也是「合併前沒有」
  const olds = was && new Map([before].flat().filter((u) => u?.sink).map((x) => [repo.unitsOf(e).length > 1 ? x.ref : '', cellsOf(was, [x.old ?? x.ref ?? repo.unitsOf(e)[0].ref])])); const was1 = olds && new Set([...olds].flatMap(([u, l]) => l.map((c) => at(c.ref, c, u))));
  for (const c of cells(repo, e)) {
    const { ref, ...q } = c; const x = of(before, c.unit); const y = of(after, c.unit); if (!y?.sink) continue; const from = repo.campaigns.find((k) => k.ref === ref); const show = shown(repo, c); const there = thenOf(was || repo, repo, from); const cell = there && at(there.ref, c, c.unit); const then = there && (!was1 || was1.has(cell)) ? there : null; if (then) met.add(cell);
    const a = x?.sink ? await go(old, x, q, then, show, '改前') : null; const b = await go(run, y, q, from, show, '改後'); const first = Boolean(a && from && !then); const start = kept.get(keyOf(show)); const changed = a ? compare(a, b) : []; const drift = start ? compare(start, b) : []; const sign = changed.length || drift.length || first;
    const signed = sign ? b : start || a || b; const close = sign ? [] : little(signed, b);
    runs.push({ ...show, before: brief(a), after: brief(b), same: Boolean(a) && !changed.length && !drift.length && !first, ...(changed.length && { changed }), ...(drift.length && { drift }), ...(first && { first: all(b), ...(there && { joined: true }) }), ...(close.length && { close }), signed: { class: signed.class, sec: signed.sec, ...(signed.ways && { ways: signed.ways.map(({ way, class: c2, sec }) => ({ way, class: c2, sec })) }) } });
  }
  const gone = []; for (const [k, l] of olds || []) for (const c of l) { // 合併前有、現在不見的場：連那時的結果一起列。改了代號，看得到是從幾秒變幾秒
    const unit = k || undefined; const x = of(before, unit); const from = was.campaigns.find((q) => q.ref === c.ref); if (!from || met.has(at(c.ref, c, unit))) continue; const { ref, ...q } = c; const show = { ...shown(was, c), ...(unit && { unit }) }; gone.push({ ...show, was: all(await go(old, x, q, from, show, '改前')) });
  }
  return { sinkHash: hashOf([after].flat()), physics: physicsHash(repo.root) ?? undefined, runs, ...(gone.length && { gone }) };
}
const brief = (x) => x && { class: x.class, sec: x.sec, ...(x.tuned !== undefined && { tuned: x.tuned }) };
const said = (x) => (x ? `${x.class} ${r(x.sec, 1)} 秒` : '沒有這一組');
const all = (x) => (x.ways ? [...new Set(x.ways.map((w) => `${w.way}：${said(w)}`))].join('；') : said(x));
const keyOf = (x) => [x.campaign, x.scene, x.arms, x.rampage, x.unit || ''].join('|');
const byWay = (l) => { const n = {}; return new Map(l.map((w) => [`${w.way}|${(n[w.way] = (n[w.way] || 0) + 1)}`, w])); };
// 沒超過 15 秒、但秒數不一樣的，寫出差多少
const little = (a, b) => { const by = (x) => (x.ways ? byWay(x.ways) : new Map([['全部|1', x]])); const [A, B] = [by(a), by(b)]; return [...B].filter(([k, y]) => A.get(k) && A.get(k).sec !== y.sec).map(([k, y]) => `${k.split('|')[0]} ${r(A.get(k).sec, 1)} → ${r(y.sec, 1)} 秒`); };
// 一種打法一種打法比：沉法不同，或時間差超過 15 秒，就寫出來。不比加起來的秒數，不然一種變快、一種變慢會抵掉
function compare(a, b) {
  if (!a.ways || !b.ways) return a.class === b.class && Math.abs(a.sec - b.sec) <= SAME_SEC ? [] : [`${said(a)} → ${said(b)}`];
  const [A, B] = [byWay(a.ways), byWay(b.ways)];
  return [...new Set([...new Set([...A.keys(), ...B.keys()])].filter((k) => { const [x, y] = [A.get(k), B.get(k)]; return !x || !y || x.class !== y.class || Math.abs(x.sec - y.sec) > SAME_SEC; }).map((k) => `${k.split('|')[0]}：${said(A.get(k))} → ${said(B.get(k))}`))];
}
const cellName = (x) => [x.campaign, x.scene, x.arms, x.rampage ? `無雙 ${x.rampage} 倍` : '', x.unit || ''].filter((v) => v && v !== '—').join('・') || '沉沒檔自己的數字';
// 重跑的結果用一句話講。沒有改前的不可以說相同；改前沒有用到戰役檔的也講清楚
export const notes = ({ runs, gone = [] }) => [[runs.filter((x) => x.first && !x.joined).length, '合併前沒有這一場，改前用沉沒檔自己的數字'], [runs.filter((x) => x.joined).length, '合併前那一場沒有這艘船或這種兵器，改前用沉沒檔自己的數字'], [gone.length, '合併前有、現在不見了'], [runs.filter((x) => !x.before).length, '沒有改前可比（合併前沒有這艘船的沉沒資料）']].filter(([n]) => n).map(([n, t]) => `；有 ${n} 格${t}`).join('');
// 差一點的一條一條印出來。數字的左邊是登記時的那一份，沒登記過的是改前。幾格一樣的合成一條
export const closeText = ({ runs }) => { const by = new Map(); for (const x of runs) if (x.close) by.set(x.close.join('、'), [...(by.get(x.close.join('、')) || []), cellName(x)]); return [...by].map(([t, l]) => `；差一點、不用簽：${t}（${l[0]}${l.length > 1 ? ` 等 ${l.length} 格` : ''}，左邊是登記時的，沒登記過的是改前）`).join(''); };
export function summary({ runs, gone }) {
  const same = runs.filter((x) => x.same).length; const diff = runs.filter((x) => x.changed).length; const far = runs.filter((x) => x.drift && !x.changed).length; const say = [same && `${same === runs.length ? '' : `${same} 格`}沉法和改前相同、每一種打法的時間差都在 15 秒內`, diff && `${diff} 格和改前不同`, far && `${far} 格和登記時不同`].filter(Boolean).join('；');
  return `沉沒驗收重跑 ${runs.length} 格${say && `，${say}`}${notes({ runs, gone })}${closeText({ runs })}`;
}
// 結果和改前不同的，一條一條寫出來。要進約定變更的代碼：主控簽的是這個結果，結果再變就要重看
// 合併前沒有的場、不見的場也要簽：改代號時，原來那一場調過的參數只看得到這裡
export const changes = (check) => { const group = (list, k, say) => [...Map.groupBy((list || []).filter((x) => x[k]), (x) => x[k])].map(([t, l]) => `沉沒驗收（${[...new Set(l.map(cellName))].join('、')}）${say}${t}`); return [...new Set([...(check?.runs || []).flatMap((x) => [x.changed && `沉沒驗收（${cellName(x)}）和改前不同：${x.changed.join('；')}`, x.drift && `沉沒驗收（${cellName(x)}）和登記時不同：${x.drift.join('；')}`]).filter(Boolean), ...group((check?.runs || []).filter((x) => !x.joined), 'first', '合併前沒有這一場，改前用沉沒檔自己的數字；現在是 '), ...group((check?.runs || []).filter((x) => x.joined), 'first', '合併前那一場沒有這艘船或這種兵器，改前用沉沒檔自己的數字；現在是 '), ...group(check?.gone, 'was', '合併前有、現在不見了；合併前是 ')])]; };
// 登記的結果是不是真的跑出來的：照同一份資料重跑，每一格的每一個字都要一樣（主控看到、簽的就是這些字）；多出來的格子也不行
export function recheck(have, now, { after = false } = {}) { // after：只比改後那一邊。以前登記的，改前是那時候的改前，不能拿來比
  const key = keyOf; const by = (c) => { const m = new Map(); for (const x of c.runs) m.set(key(x), [...(m.get(key(x)) || []), x]); return m; }; const [A, B] = [by(have), by(now)]; const pick = (l) => (l && after ? l.map((x) => x.after) : l || null);
  if (!after && canon(have.gone || []) !== canon(now.gone || [])) return ['登記的沉沒驗收和重跑的不同：合併前有、現在不見的場']; const bad = [...new Set([...B.keys(), ...A.keys()])].filter((k) => canon(pick(A.get(k))) !== canon(pick(B.get(k)))); return bad.length ? [`登記的沉沒驗收和重跑的不同：${bad.slice(0, 4).map((k) => `${cellName((B.get(k) || A.get(k))[0])}${B.has(k) ? '' : '（沒有這一格，不能登記）'}`).join('、')}${bad.length > 4 ? ` 等 ${bad.length} 格` : ''}`] : [];
}
// 同一個模型給好幾種船用時，全部船的沉沒資料合成一個雜湊
export const hashOf = (units) => { const l = units.filter((u) => u.sink).map((u) => sinkHash(u.hull, u.sink)); return l.length > 1 ? sha(l.sort().join(), 16) : l[0] ?? null; };
// 登記的結果還算不算數。沉沒資料或分區（耐久、裝甲也算）和當時不同就是舊的；was＝合併前登記的，拿掉不算數
export function stale(repo, e, meta, units, { must = false, was = null } = {}) {
  const now = hashOf(units); if (!now) return { bad: [], warn: [] }; const c = meta?.sinkCheck; if (!c) return { bad: must || was ? [`沒有沉沒驗收的結果（sinkCheck）${was ? '：合併前有登記，不能拿掉' : ''}`] : [], warn: [] }; if (!Array.isArray(c.runs)) return { bad: ['沉沒驗收的登記壞了：沒有 runs'], warn: [] }; if (c.sinkHash !== now) return { bad: [`沉沒驗收是舊的：當時 ${c.sinkHash}，現在 ${now}（改到沉沒資料、分區、耐久或裝甲都要重跑）`], warn: [] };
  const key = (x) => `${x.campaign}|${x.scene}|${x.arms}|${x.rampage}|${x.unit || ''}`; const have = c.runs.map(key); const want = cells(repo, e).filter((x) => !x.unit || units.find((u) => u.ref === x.unit)?.sink).map((x) => (repo.campaigns.find((y) => y.ref === x.ref)?.locked ? key({ ...x, campaign: repo.label(`campaign:${x.ref}`), scene: '—' }) : key(x))); const miss = want.filter((k) => !have.includes(k)); if (!miss.length) return { bad: [], warn: [] };
  const say = `沉沒驗收少了 ${miss.length} 格：${miss.slice(0, 6).join('、')}`; return must ? { bad: [say], warn: [] } : { bad: [], warn: [`${say}（新加的場不擋，下次重跑時補）`] };
}
