// 壓力測試頁：一格一格開真的外殼、自動飛、量完收掉。結果留在這支手機上；跑到一半頁面被手機關掉，重新開會說是哪一格。
import { openShell, SAVE_SCHEMA } from '../../../engine/shell/index.js';
import { limits } from '../../../engine/core/index.js';
import { openCampaign } from '../../../engine/schema/index.js';
import { openSave } from '../../../engine/save/index.js';
import { makeVault } from '../../../engine/save/db.js';
import { loadAll } from '../../padkit/page.js';
import { air } from '../seat-air.js';
import { BEHAVIORS, SENSE, WEAPONS } from './arms.js';
import { blocks } from './blocks.js';
import { CAMPAIGN, FILES, pickOf, reader, SCENES, WORDS } from './field.js';
import { LOW, makePilot } from './pilot.js';
import { COLUMNS, jobs, keyOf, middle, nameOf, pace, textOf } from './report.js';
/** @typedef {import('./report.js').Job} Job */
/** @typedef {import('./report.js').Row} Row */
const BASE = new URL('../../../', import.meta.url), get = async (/** @type {string} */ f) => { const r = await fetch(new URL(f, BASE)); if (!r.ok) throw new Error(`拿不到 ${f}`); return r; }, json = (/** @type {string} */ f) => get(f).then((r) => r.json());
const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id)), wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
const [pads, fx, model, about, ...list] = await Promise.all([loadAll(String(BASE)), json('fx-table.json'), json('model.json'), json('about.json'), ...FILES.map(json)]);
Object.assign(pads.data.lang, WORDS);
const box = blocks(), own = new Map([...box.files].map(([f, b]) => [f, URL.createObjectURL(new Blob([b], { type: 'model/gltf-binary' }))])); // 方塊現做，用頁面自己的位址給底座抓
const rowOf = (/** @type {string} */ id) => box.rows[id] ?? model.rows[id] ?? { ...box.rows[box.small], id };
const campaign = openCampaign(reader(Object.fromEntries(FILES.map((f, i) => [f, list[i]]))), CAMPAIGN), NAMES = Object.fromEntries(SCENES.map((s) => [s.id, s.name]));

// —— 結果留在這支手機上 ——
const KEY = 'ironfleet_stress', kept = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '') ?? {}; } catch { return {}; } })(), rows = /** @type {Row[]} */ (Array.isArray(kept.rows) ? kept.rows : []);
let trying = /** @type {Job | null} */ (kept.trying ?? null);
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ rows, trying })); } catch { /* 存不進去就只留在這一頁 */ } };
const put = (/** @type {Row} */ r) => { const i = rows.findIndex((x) => keyOf(x) === keyOf(r)); if (i >= 0) rows[i] = r; else rows.push(r); };
const blank = { at: '', frames: 0, fps: 0, low: 0, slow: 0, stepMs: 0, stepWorst: 0, paintMs: 0, memoryMB: 0, heapMB: null, draws: 0, tris: 0, textures: 0, units: 0, shots: 0, shotsMax: 0, saveMs: 0, saveWorst: 0, keepMs: 0, saveKB: 0, waited: 0, plan: '' };
/** 上一次跑到一半頁面就沒了：是哪一格 */ const died = trying;
if (died) { put({ ...blank, ...died, at: new Date().toISOString(), error: died.full ? '原尺寸放不下：跑到一半，頁面被手機關掉了' : '跑到一半，頁面被手機關掉了' }); trying = null; keep(); }
addEventListener('pagehide', () => { trying = null; keep(); }); // 自己關掉、自己重新整理的不算

// —— 這支手機 ——
const device = (() => {
  const gl = document.createElement('canvas').getContext('webgl2'), about2 = gl?.getExtension('WEBGL_debug_renderer_info'), has = gl?.getSupportedExtensions() ?? [], kinds = /** @type {[string, string][]} */ ([['astc', 'ASTC'], ['etc1', 'ETC1'], ['compressed_texture_etc', 'ETC2'], ['s3tc', 'S3TC'], ['pvrtc', 'PVRTC'], ['bptc', 'BPTC'], ['rgtc', 'RGTC']]).filter(([k]) => has.some((e) => e.toLowerCase().endsWith(k) || e.includes(`texture_${k}`))).map(([, v]) => v);
  const out = [`壓力測試 ${about.engine} ${about.content}`, '兵器的行為、武器、偵察是替身，外形與畫面是真的；不是整場驗過', `瀏覽器：${navigator.userAgent}`, `畫面：${screen.width}×${screen.height}，每點 ${devicePixelRatio}`, `顯示晶片：${about2 && gl ? gl.getParameter(about2.UNMASKED_RENDERER_WEBGL) : '問不到'}`, `貼圖壓縮格式：${[...new Set(kinds)].join('、') || '都沒有'}`, `處理器核心：${navigator.hardwareConcurrency ?? '問不到'}`];
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); return out;
})();

// —— 跑一格 ——
/** 上限檔照這一格改：平常用一半尺寸的貼圖；「原尺寸」那一格不收也不擋，就是要看放不放得下 @param {Job} j */
function limitsOf(j) {
  const L = structuredClone(/** @type {any} */ (limits)); for (const t of Object.values(L.view.tiers)) { t.tex = j.full ? 'full' : 'half'; if (j.load !== 'fx') t.fx = { detail: 0, particles: 4, tris: 0, draws: 0, voices: 0 }; }
  if (j.full) { L.view.tiers.fine.texMB = null; L.guard.memoryMB = 1e5; } return L;
}
let stop = false, shell = /** @type {ReturnType<typeof openShell> | null} */ (null);
/** 每一格畫面叫一次，回傳 false 就停 @param {(ms: number) => boolean} f */
const frames = (f) => new Promise((done) => { let last = 0; const go = (/** @type {number} */ t) => { const ms = last ? t - last : 0; last = t; if (ms && !f(ms)) done(undefined); else requestAnimationFrame(go); }; requestAnimationFrame(go); });
/** @param {Job} j @param {(what: string) => void} say @returns {Promise<Row>} */
async function one(j, say) {
  const plain = j.load === 'sim', vault = makeVault(`${KEY}_battle`, globalThis.indexedDB), save = openSave({ preview: true, engine: about.engine, schema: SAVE_SCHEMA, content: () => about.content, shelf: null, vault }), bad = /** @type {string[]} */ ([]);
  save.setSettings({ view: { quality: j.tier } }); await save.clearBattle();
  const s = shell = openShell({
    root: $('r'), canvas: /** @type {HTMLCanvasElement} */ ($('c')), campaign, engine: about.engine, content: about.content, save, pads, limits: limitsOf(j), fx: { ...fx, sheet: (f) => get(`packs/common/fx/tex/${f}`).then((r) => r.arrayBuffer()) },
    models: { row: (id) => (plain ? { ...box.rows[box.small], id } : rowOf(id)), asset: (f) => own.get(f) ?? new URL(model.assets + f, BASE).href }, terrain: (id, f) => new URL(`packs/pacific/terrain/${id}/${f}`, BASE).href,
    behaviors: /** @type {any} */ (BEHAVIORS), weapons: /** @type {any} */ (WEAPONS), sense: SENSE, seats: { air }, title: () => ({ title: 'stress.title', brief: ['stress.brief'], goal: 'stress.goal' }), home: () => {}, note: (w, d) => { if (/broken|sim|fx|stage/.test(w)) bad.push(`${w} ${/** @type {any} */ (d)?.message ?? d}`); },
  });
  try {
    const t0 = performance.now(); void s.start(pickOf(j.scene)); while (s.flow.state !== 'fight') { await wait(100); if (stop) throw new Error('停下來了'); if (performance.now() - t0 > 180000) throw new Error('三分鐘還沒載好'); }
    const b = /** @type {any} */ (s.flow.battle), advance = b.advance, paint = s.base.paint, pilot = makePilot({ low: LOW[j.scene] }); let sim = 0, draw = 0, worst = 0, step = 0, turn = 0;
    b.advance = (/** @type {number} */ dt) => { const n = b.snapshot().step, t = performance.now(); advance.call(b, dt); const ms = performance.now() - t, k = b.snapshot().step - n; sim += ms; step += k; if (k) worst = Math.max(worst, ms / k); };
    s.base.paint = plain ? () => {} : (/** @type {any} */ f) => { const t = performance.now(); paint.call(s.base, f); draw += performance.now() - t; };
    const move = (/** @type {number} */ ms) => { s.frame(Math.min(0.1, ms / 1000)); if ((turn += ms) > 250) { turn = 0; pilot.turn(b); } if (s.flow.state !== 'fight') throw new Error(`提早收場：${s.flow.state} ${bad.at(-1) ?? ''}`); };
    // 倒數完、背景下載停了才開始量，最多等 20 秒
    let quiet = 0, waited = 0, halt = /** @type {unknown} */ (null); const guard = (/** @type {(ms: number) => boolean} */ f) => (/** @type {number} */ ms) => { try { return !stop && f(ms); } catch (e) { halt = e; return false; } };
    await frames(guard((ms) => { move(ms); waited += ms; if (innerHeight > innerWidth) { say('把手機橫過來'); waited = 0; return true; } if (b.snapshot().step > 180) quiet = s.base.stat.download.running || s.base.stat.download.waiting ? 0 : quiet + ms; say('準備'); return quiet < 1000 && waited < (j.wait ?? 20) * 1000; }));
    if (halt) throw halt; if (stop) throw new Error('停下來了');
    sim = draw = worst = step = 0; const gaps = /** @type {number[]} */ ([]); let ran = 0, units = 0, shots = 0, most = 0, draws = 0, tris = 0, top = 0, count = 0, heap = 0;
    await frames(guard((ms) => {
      move(ms); gaps.push(ms); ran += ms; const st = s.base.stat; draws += st.draws; tris += st.tris; top = Math.max(top, st.memory); most = Math.max(most, b.snapshot().shots.size);
      if (gaps.length % 30 === 1) { const snap = b.snapshot(); let n = 0; for (const u of snap.units.values()) if (u.life === 'ok' || u.life === 'doomed') n++; units += n; count++; shots += snap.shots.size; heap = Math.max(heap, /** @type {any} */ (performance).memory?.usedJSHeapSize ?? 0); say(`${Math.ceil(j.sec - ran / 1000)} 秒`); }
      return ran < j.sec * 1000;
    }));
    if (halt) throw halt; if (stop) throw new Error('停下來了');
    // 存一次要多久：場面還是滿的時候連存九次。`saveMs`＝畫面會停的那一段；`keepMs`＝連壓縮、寫進資料庫
    const hold = /** @type {number[]} */ ([]), whole = /** @type {number[]} */ ([]); let bytes = 0; for (let i = 0; i < 9; i++) { b.step(1); const t = performance.now(), state = b.save(); hold.push(performance.now() - t); bytes = state.bytes.length; await save.putBattle(i % 2 ? 'auto-a' : 'auto-b', state); whole.push(performance.now() - t); }
    const st = s.base.stat, k = gaps.length || 1;
    return { ...j, ...pace(gaps), at: new Date().toISOString(), stepMs: sim / Math.max(1, step), stepWorst: worst, paintMs: draw / k, memoryMB: top / 1048576, heapMB: heap ? heap / 1048576 : null, draws: draws / k, tris: tris / k, textures: st.textures, units: units / count, shots: shots / count, shotsMax: most, saveMs: middle(hold), saveWorst: Math.max(...hold), keepMs: middle(whole), saveKB: bytes / 1024, waited: waited / 1000, plan: String(st.plan ?? ''), ...(bad.length && { error: bad[0] }) };
  } finally { shell = null; s.close(); await save.clearBattle(); }
}

// —— 跑一輪 ——
/** @param {Job[]} list */
async function run(list) {
  stop = false; $('p').hidden = true; const bar = $('go'), text = document.createElement('span'), quit = document.createElement('button'); quit.textContent = '停'; quit.dataset.key = 'stop'; quit.onclick = () => { stop = true; }; bar.replaceChildren(text, quit); bar.hidden = false;
  const lock = await navigator.wakeLock?.request('screen').catch(() => null); // 螢幕不要自己暗掉
  for (const [i, j] of list.entries()) {
    if (stop) break; const say = (/** @type {string} */ w) => { const t = `${i + 1}／${list.length}　${nameOf(j, NAMES)}　${w}`; if (text.textContent !== t) text.textContent = t; }; say('載入'); trying = j; keep();
    try { put(await one(j, say)); } catch (e) { if (!stop) put({ ...blank, ...j, at: new Date().toISOString(), error: /** @type {any} */ (e)?.message ?? String(e) }); }
    trying = null; keep(); await wait(300);
  }
  void lock?.release(); bar.hidden = true; $('p').hidden = false; show();
}
const el = (/** @type {string} */ tag, /** @type {string} */ text = '', /** @type {Record<string, any>} */ more = {}) => Object.assign(document.createElement(tag), { textContent: text, ...more });
const button = (/** @type {string} */ key, /** @type {string} */ text, /** @type {() => void} */ onclick, cls = '') => { const b = el('button', text, { onclick, className: cls }); b.dataset.key = key; return b; };
const FAST = { sec: 8, long: false }, WHOLE = { sec: 20, long: true };
function show() {
  const p = $('p'), order = new Map(jobs(SCENES, FAST).map((j, i) => [keyOf(j), i])), sorted = [...rows].sort((a, b) => (order.get(keyOf(a)) ?? 99) - (order.get(keyOf(b)) ?? 99)), box = el('div', '', { className: 'wrap' }), table = el('table'), out = /** @type {HTMLTextAreaElement} */ (el('textarea', '', { readOnly: true, value: textOf(sorted, device, NAMES), hidden: true }));
  const said = el('span'); const copy = async () => { try { await navigator.clipboard.writeText(out.value); said.textContent = '複製好了，貼到對話裡就可以'; } catch { out.hidden = false; out.select(); said.textContent = '這個瀏覽器不給複製，請自己選起來'; } };
  p.replaceChildren(el('h1', '壓力測試'), el('p', '手機橫著拿，按一顆就好，它自己開、自己飛、自己量。跑的時候不要切到別的程式。跑完按「複製結果」。'));
  if (died) p.append(el('div', died.full ? '原尺寸放不下：上次跑到「精緻＋原尺寸貼圖」時，頁面被手機關掉了。前面的結果都還在。' : `上次跑到「${nameOf(died, NAMES)}」時，頁面被手機關掉了。前面的結果都還在。`, { className: 'note' }));
  const left = jobs(SCENES, FAST).filter((j) => !rows.some((r) => keyOf(r) === keyOf(j)));
  p.append(button('fast', '快跑，約 6 分鐘', () => void run(jobs(SCENES, FAST)), 'main'), button('whole', '全部跑，約 25 分鐘', () => void run(jobs(SCENES, WHOLE))));
  if (rows.length && left.length) p.append(button('rest', `只跑還沒量的 ${left.length} 格`, () => void run(left)));
  p.append(el('br'), ...SCENES.map((s) => button(`scene-${s.id}`, `只跑：${s.name}`, () => void run(jobs([s], FAST)))));
  if (rows.length) {
    const head = el('tr'); head.append(el('th', ''), ...COLUMNS.map(([k]) => el('th', k))); table.append(head);
    for (const r of sorted) { const tr = el('tr'); tr.append(el('td', nameOf(r, NAMES))); if (r.error) tr.append(el('td', r.error, { colSpan: COLUMNS.length, style: 'text-align:left' })); else tr.append(...COLUMNS.map(([, f]) => el('td', f(r)))); table.append(tr); }
    box.append(table); p.append(el('br'), button('copy', '複製結果', () => void copy(), 'main'), button('clear', '清掉結果', () => { rows.length = 0; keep(); show(); }), said, box);
  }
  p.append(el('p', device.join('　｜　')), out);
}
show(); Object.assign(window, { stress: { run, jobs, one, rows, SCENES, device, get shell() { return shell; } } });
