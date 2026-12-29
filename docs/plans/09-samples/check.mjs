// 核對這個資料夾的樣本：動作清單、格子表、短字、座位檔、版面檔彼此對得上，版面排得下。
// 用法：node docs/plans/09-samples/check.mjs [--types]　--types 另外用 tsc 驗 engine/public.d.ts、example.ts，並把每個樣本檔代進型別；那個檔不在就算沒過。
// 落地時（1-6f）改寫進 tools/check/，這一支就刪掉。
import fs from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const { actions } = read('actions.json');
const { cells, deckMaySwap } = read('cells.json');
const { labels } = read('labels.json');
const { vocab } = read('vocab.json');
const layouts = { unified: read('layout-unified.json'), classic: read('layout-classic.json') };
const act = new Map(actions.map((a) => [a.id, a]));
const bad = [];
const need = (ok, msg) => { if (!ok) bad.push(msg); };
const split = (s) => { const [id, val] = s.split(':'); return { id, val }; };
const cellOf = (c) => c.replace(/\.\d$/, ''); // HELM.1 → HELM

// 1 動作：類別和格子綁死
need(act.size === actions.length, '動作代號重複');
for (const a of actions) for (const c of a.cells) {
  need(cells[c], `${a.id}：沒有 ${c} 這一格`);
  if (a.only === 'phase') need(deckMaySwap.includes(c), `${a.id}：起降類不准放 ${c}`);
  else need(cells[c]?.cats.includes(a.cat), `${a.id}（${a.cat}）和 ${c} 的類別不同`);
  if (a.hold) need(act.get(a.hold)?.input === 'long', `${a.id} 的長按 ${a.hold} 沒登記成 long`);
}

// 2 短字：動作在表上、參數在表上、格子對、字數沒超過
for (const l of labels) {
  const { id, val } = split(l.act), a = act.get(id);
  need(a, `短字「${l.text}」的 ${id} 不在動作清單`);
  if (!a) continue;
  if (val) need(a.values?.includes(val), `短字「${l.text}」：${id} 沒有參數 ${val}`);
  for (const c of l.cell) {
    if (c === 'K1' || c === 'K2') { need([...l.text].length <= 3, `短字「${l.text}」超過 3 字`); continue; }
    need(a.cells.includes(c), `短字「${l.text}」放在 ${c}，但 ${id} 不准放那一格`);
    need([...l.text].length <= cells[c].maxChars, `短字「${l.text}」超過 ${c} 的 ${cells[c].maxChars} 字`);
  }
}

// 3 座位檔
const raw = Object.fromEntries(fs.readdirSync(new URL('seats/', dir)).map((f) => [f.replace('.json', ''), read('seats/' + f)]));
const expand = (name, depth = 0) => { // extends：同一個座位包；物件逐格蓋、清單整個換；null＝拿掉那一格
  const s = raw[name];
  if (!s.extends) return s;
  need(depth < 2 && raw[`${s.seat}.${s.extends}`], `${name}：extends 超過兩層或找不到`);
  const p = expand(`${s.seat}.${s.extends}`, depth + 1), out = { ...p, ...s, keys: { ...p.keys, ...s.keys } };
  for (const k in out.keys) if (out.keys[k] === null) delete out.keys[k];
  return out;
};
const flat = (v) => typeof v === 'string' ? [{ do: v }] : v.do ? [v] : (v.first ?? v.cycle).flatMap(flat);
const usedLabels = new Set(), usedActs = new Set();
const seats = Object.keys(raw).map((n) => [n, expand(n)]);
for (const [name, s] of seats) {
  need(name === `${s.seat}.${s.preset}`, `${name}：檔名和 seat.preset 不同`);
  for (const f of ['mover', 'aimModel', 'ruler', 'bar']) need(vocab[f].includes(s[f]), `${name}：${f} 不在表上`);
  for (const f of ['reticle', 'stat', 'assists', 'auto']) for (const v of s[f]) need(vocab[f].includes(v), `${name}：${f} 的 ${v} 不在表上`);
  need(s.stat.length === 4, `${name}：stat 要剛好 4 個`);
  const views = s.views.map((v) => v.id);
  for (const v of s.views) {
    need(vocab.view.includes(v.id) && vocab.camera.includes(v.camera), `${name}：畫面 ${v.id} 不在表上`);
    if (v.needs) need(vocab.needs.includes(v.needs), `${name}：${v.id} 的 needs 不在表上`);
  }
  for (const v of [...s.sight, s.startView ?? 'main']) need(views.includes(v), `${name}：沒有 ${v} 這個畫面`);
  for (const c of ['W5', 'V2', 'S1', 'S2']) need(s.keys[c], `${name}：少了 ${c}`);
  for (const [phase, keys] of [['main', s.keys], ...Object.entries(s.phases)]) for (const [c, v] of Object.entries(keys)) for (const k of flat(v)) {
    const { id, val } = split(k.do), a = act.get(id), cell = cellOf(c);
    need(a && cells[cell], `${name}：${c} 的 ${k.do} 不在表上`);
    if (!a) continue;
    usedActs.add(id);
    need(a.cells.includes(cell), `${name}：${id} 不准放 ${c}`);
    need((a.only === 'phase') === (phase !== 'main'), `${name}：起降類只准在 phases，${c} 放錯`);
    need(!a.only || a.only === 'phase', `${name}：${id} 只准在提示條`);
    if (val) need(a.values?.includes(val), `${name}：${id} 沒有參數 ${val}`);
    if (k.goto) need(views.includes(k.goto), `${name}：goto ${k.goto} 沒有這個畫面`);
    if (id === 'steer') continue;
    const hit = labels.filter((l) => l.cell.includes(cell) && split(l.act).id === id && (!val || !split(l.act).val || split(l.act).val === val));
    need(hit.length, `${name}：${c} 的 ${k.do} 沒有短字`);
    hit.forEach((l) => usedLabels.add(l));
  }
}
for (const l of labels) if (!/^tmp\./.test(l.act) && !l.cell[0].startsWith('K') && !usedLabels.has(l)) bad.push(`短字「${l.text}」（${l.act}）沒有座位用到`);
for (const a of actions) if (!a.only && a.cat !== 'gesture' && a.input !== 'long' && !usedActs.has(a.id)) bad.push(`動作 ${a.id} 沒有座位用到`);
for (const a of actions) if (a.only === 'hint') need(labels.some((l) => split(l.act).id === a.id), `臨時鍵 ${a.id} 沒有短字`);

// 4 版面：座位用到的每一格，在每一種版面都按得到
const mapOf = (lay, preset) => { let m = lay.maps[preset]; while (typeof m === 'string') m = lay.maps[m]; return m; };
for (const [name, s] of seats) for (const id of s.layouts) {
  const lay = layouts[id], m = mapOf(lay, s.preset);
  need(lay.for.includes(s.seat), `${name}：${id} 版面不給 ${s.seat}`);
  for (const phase of ['main', ...Object.keys(s.phases)]) {
    const keys = { ...s.keys, ...(phase === 'main' ? {} : s.phases[phase]) };
    const swap = { ...m?.main, ...m?.[phase] }, got = new Set();
    for (const spot in lay.spots) [].concat(spot in swap ? swap[spot] : spot).forEach((c) => c && got.add(c.split(':')[0]));
    for (const spot in swap) need(lay.spots[spot], `${id}/${s.preset}：沒有 ${spot} 這個位置`);
    Object.values(lay.always ?? {}).forEach((x) => Object.values(x).forEach((c) => got.add(c)));
    [...Object.keys(lay.gone ?? {}), ...Object.keys(m?.main ? m.gesture ?? {} : {})].forEach((c) => got.add(c));
    for (const c in keys) need(got.has(c), `${name}：${id} 版面的 ${phase} 按不到 ${c}`);
  }
}

// 5 版面：排得下（17 種畫面 × 左下三種 × 左右對調）
const screens = [[667, 375, 0, 0, 0]];
for (const [w, h] of [[826, 378], [844, 390], [932, 430], [1024, 768]]) for (const [l, r] of [[0, 0], [47, 47], [47, 0], [0, 47]]) screens.push([w, h, l, r, l || r ? 21 : 0]);
const hud = Object.keys(cells).filter((c) => cells[c].hud).concat('MAP', 'TAPE', 'HINT');
let sets = 0, minGap = 1e9, minKey = 1e9, over = 0;
function solve(lay, sw, sh, il, ir, ib, mover) {
  const names = Object.keys(lay.spots).filter((n) => !lay.spots[n].mover || lay.spots[n].mover === mover);
  const box = {}, v = { sw, sh, il, ir, ib, aw: sw - il - ir, ah: sh - ib, min: Math.min, max: Math.max };
  const val = (x) => typeof x === 'number' ? x : Function('v', 'box', `with(v){return ${x.replace(/([A-Z]\w*)\.([lrtbwh])/g, (_, n, f) => `box(${JSON.stringify(n)}).${f}`)}}`)(v, get);
  function get(n) { // 全部換成離安全區左、上的距離
    if (box[n]) return box[n];
    const s = lay.spots[n], b = box[n] = {};
    Object.defineProperty(b, 'r', { get: () => v.aw - b.l - b.w });
    if ('l' in s) b.l = val(s.l);
    b.w = val(s.w); b.h = val(s.h);
    if ('r' in s) b.l = v.aw - val(s.r) - b.w;
    if ('cx' in s) b.l = sw / 2 - il + s.cx - b.w / 2;
    b.t = 't' in s ? val(s.t) : 'b' in s ? v.ah - val(s.b) - b.h : 'st' in s ? val(s.st) : 'sb' in s ? sh - val(s.sb) - b.h : sh / 2 + s.cy - b.h / 2;
    return b;
  }
  return names.map((n) => { const b = get(n); return { n, x: b.l + il, y: b.t, w: b.w, h: b.h, s: lay.spots[n] }; });
}
for (const [id, lay] of Object.entries(layouts)) for (const [sw, sh, il, ir, ib] of screens) for (const mover of id === 'classic' ? [undefined] : ['stick', 'helm', 'helm2']) for (const flip of [false, true]) {
  sets++;
  // 對調：先把左右內縮交換著算，再整張鏡射，所以安全區仍照手機實際的左右
  const [a, b] = flip ? [ir, il] : [il, ir];
  const boxes = solve(lay, sw, sh, a, b, ib, mover).map((o) => flip ? { ...o, x: sw - o.x - o.w } : o);
  const at = `${id} ${sw}×${sh} 內縮${il}/${ir}${flip ? ' 對調' : ''} ${mover ?? ''}`;
  for (const p of boxes) {
    if (p.n === 'AIM') continue;
    need(p.w > 0 && p.h > 0 && p.x >= il - .01 && p.x + p.w <= sw - ir + .01 && p.y >= 0 && p.y + p.h <= sh - ib + .01, `${at}：${p.n} 出界`);
    const isKey = !hud.includes(p.n);
    if (isKey) {
      const side = p.n === 'SLIDER' ? 44 : Math.min(p.w, p.h); // 直條細，但手指只需落在 44 寬的帶子上
      minKey = Math.min(minKey, side);
      need(side >= 44, `${at}：${p.n} 小於 44`);
      if (id === 'unified' && cells[cellOf(p.n)]?.common) need(side >= 60, `${at}：常用格 ${p.n} 小於 60`);
    }
    for (const q of boxes) {
      if (q.n !== 'AIM' && q.n <= p.n) continue;
      const gx = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w)), gy = Math.max(q.y - (p.y + p.h), p.y - (q.y + q.h));
      const gap = Math.max(gx, gy);
      if (q.n === 'AIM') {
        const o = p;
        if (gap < -.01 && o.s.over === 'aim') { over = Math.max(over, -gy); need(-gy <= 24.01, `${at}：${o.n} 伸進準星區 ${-gy}`); } else need(gap >= -.01, `${at}：${o.n} 蓋到準星區`);
      } else {
        need(gap >= -.01, `${at}：${p.n} 和 ${q.n} 重疊`);
        if (isKey && !hud.includes(q.n)) { minGap = Math.min(minGap, gap); need(gap >= 7.99, `${at}：${p.n} 和 ${q.n} 只隔 ${gap.toFixed(1)}`); }
      }
    }
  }
}

// 6 上限檔：畫質四檔只增不減、八步齊全、倍率來源和型別同一份
const lim = read('limits.view.json'), T = ['low', 'standard', 'fine', 'unlimited'].map((t) => lim.view.tiers[t]);
const up = (a, b) => b === null || (a !== null && (Array.isArray(a) ? a.every((x, i) => x <= b[i]) : typeof a === 'number' ? a <= b : true));
for (let i = 1; i < 4; i++) for (const k in T[0]) need(k === 'fx' ? Object.keys(T[0].fx).every((f) => up(T[i - 1].fx[f], T[i].fx[f])) : up(T[i - 1][k], T[i][k]), `畫質檔 ${i}：${k} 比上一檔少`);
need(lim.view.steps.map((s) => s.step).join() === '1,2,3,4,5,6,7,8', '八步不齊');
// 戰役檔 budget 的 item（0-5b 附錄 A〔放寬〕）每一個都對得到一格和已登記的旋鈕；slots、attackers、inflight 屬於模擬，不在這裡
const items = 'tris draws close closeSegs scene particles textures downloadStart downloadHold downloadTotal';
need(Object.keys(lim.view.budget).join(' ') === items, `budget 對照表要剛好是 ${items}`);
const knobs = new Set(lim.view.steps.flatMap((s) => s.knobs)), dig = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
for (const [item, b] of Object.entries(lim.view.budget)) {
  for (const k of b.knobs) need(knobs.has(k), `budget ${item}：沒有 ${k} 這個旋鈕`);
  if (!b.owner) for (const t of b.at.includes('*') ? ['low', 'standard', 'fine'] : ['']) need(typeof dig(lim.view, b.at.replace('*', t)) === 'number', `budget ${item}：${b.at.replace('*', t)} 沒有數字`);
}

// 7 型別：接口初稿自己過、範例過、每個樣本檔都符合宣告
const pub = new URL('../../../engine/public.d.ts', dir);
if (process.argv.includes('--types') && !fs.existsSync(pub)) bad.push('型別：沒有驗。這個分支沒有 engine/public.d.ts（正本在那裡，由 0-5d 放進主線）；先取得那個檔再跑，或拿掉 --types 只核對資料');
else if (process.argv.includes('--types')) {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const tmp = new URL('_types.tmp.ts', dir), j = JSON.stringify;
  const rows = [`import type { ActionDef, ActionId, LayoutFile, Limits, SeatFile, SeatSpec } from '../../../engine/public';`,
    `const ids = ${j(actions.map((a) => a.id))} as const;`,
    `type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;`,
    `export const same: Same<ActionId, (typeof ids)[number]> = true;`,
    `export const defs: ActionDef[] = ${j(actions)};`,
    ...Object.entries(raw).map(([, s], i) => `export const f${i}: SeatFile = ${j(s)};`),
    ...seats.map(([, { extends: _, ...s }], i) => `export const s${i}: SeatSpec = ${j(s)};`),
    `export const lim: Pick<Limits['guard'], 'memoryMB' | 'rate'> = ${j({ memoryMB: lim.guard.memoryMB, rate: lim.guard.rate })};`,
    `export const lu: LayoutFile = ${j(layouts.unified)};`, `export const lc: LayoutFile = ${j(layouts.classic)};`];
  fs.writeFileSync(tmp, rows.join('\n'));
  try {
    execFileSync('tsc', ['--noEmit', '--strict', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', ...[pub, new URL('example.ts', dir), tmp].map((u) => fileURLToPath(u))], { encoding: 'utf8' });
  } catch (e) { bad.push('型別：\n' + (e.stdout || e.message)); } finally { fs.unlinkSync(tmp); }
}

if (bad.length) { console.error([...new Set(bad)].slice(0, 60).join('\n') + `\n沒過：${new Set(bad).size} 項`); process.exit(1); }
console.log(`通過${process.argv.includes('--types') ? '（含型別）' : ''}：動作 ${actions.length}、短字 ${labels.length}（補 ${labels.filter((l) => l.added).length}）、座位檔 ${seats.length}、版面 ${sets} 組；鍵距最小 ${minGap.toFixed(1)}、最窄的鍵 ${minKey.toFixed(1)}、底盤伸進準星區最多 ${over.toFixed(0)}`);
