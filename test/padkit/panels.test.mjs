// 面板在真的瀏覽器裡：設定每一項都改得到、字不超出、按得到；暫停、結算、問一題、等結果、教學
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from '../base/serve.mjs';
import { DEFAULTS } from '../../engine/save/settings.js';
let web, browser, page, bad = [];
const HTML = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#2a4a5c}#r{position:absolute;inset:0}</style><div id="r"></div>';
before(async () => {
  web = await serve((p) => (p === '/pad' ? { body: HTML, type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null));
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 667, height: 375 } });
  page.on('pageerror', (e) => bad.push(e.stack)); page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await page.goto(`${web.url}/pad`);
  await page.evaluate(async (DEFAULTS) => {
    const { loadAll, start } = await import('/test/padkit/stage.js'), { openPanels } = await import('/engine/padkit/panels/index.js'), { pseudo } = await import('/engine/padkit/say.js');
    const S = await import('/engine/padkit/panels/settings.js'), P = await import('/engine/padkit/panels/play.js'), lesson = await fetch('/test/padkit/demo/lesson.json').then((r) => r.json()), all = await loadAll(location.origin);
    Object.assign(all.data.lang, lesson.words);
    Object.assign(window, { all, start, S, P, lesson, DEFAULTS, wait: (ms) => new Promise((r) => setTimeout(r, ms)) });
    /** 開一套新的面板；fake＝假語言 */
    window.boot = ({ font = 's', fake = false } = {}) => {
      window.ui?.close(); window.g?.pad.close(); window.g = null; document.getElementById('r').replaceChildren();
      window.now = { ...structuredClone(DEFAULTS), view: { ...DEFAULTS.view, font } }; window.miss = []; window.log = [];
      const data = fake ? { ...all.data, lang: pseudo(all.data.lang, all.data.type) } : all.data;
      window.ui = openPanels({ root: document.getElementById('r'), data, settings: () => window.now, onMiss: (m) => window.miss.push(m) });
      return window.ui;
    };
    window.change = (p) => { const m = (a, b) => (b && typeof b === 'object' ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, m(a?.[k], v)])) } : b); window.log.push(p); window.now = m(window.now, p); return true; };
    window.key = (k) => [...document.querySelectorAll(`[data-key="${k}"]`)].at(-1);
    window.tap = (k) => { const b = window.key(k); if (!b) throw new Error(`沒有這顆：${k}`); b.click(); };
    /** 字超出、太小、掉到畫面外的 */
    window.look = (at) => {
      const out = [], W = innerWidth, H = innerHeight;
      for (const b of document.querySelectorAll('.pp-b')) { const r = b.getBoundingClientRect(); if (r.width < 43.9 || r.height < 43.9) out.push(`${at} ${b.textContent} 太小 ${r.width}×${r.height}`); if (b.scrollWidth > b.clientWidth + 1) out.push(`${at} ${b.textContent} 字超出`); if (r.left < -0.5 || r.right > W + 0.5) out.push(`${at} ${b.textContent} 出界`); }
      for (const e of document.querySelectorAll('.pp-mid,.pp-box,.pp-low')) { if (e.scrollWidth > e.clientWidth + 1) out.push(`${at} ${e.className} 左右要捲`); const r = e.getBoundingClientRect(); if (r.bottom > H + 0.5 || r.top < -0.5) out.push(`${at} ${e.className} 上下出界`); }
      for (const e of document.querySelectorAll('.pp-foot .pp-b')) if (e.getBoundingClientRect().bottom > H + 0.5) out.push(`${at} ${e.textContent} 看不到`);
      return [...out, ...window.miss.splice(0).map((m) => `${at} ${m}`)];
    };
    window.RESULT = { play: { arms: 'historic', rampage: 2, level: 'normal' }, outcome: 'win', because: 'result.win', total: 2, stars: [{ ok: true, text: 'pause.home' }, { ok: false, text: 'result.lost', have: 3, need: 4 }, { ok: true, text: 'report.note' }], cells: { historic: { off: { stars: 3 }, on: { stars: 2, times: 3 } }, breakthrough: { off: { stars: 1 }, on: { stars: 0 }, wip: true }, now: { arms: 'historic', rampage: true } }, sec: 312, score: 84200, best: { score: 9, isNew: true }, ammo: 'result.ammo', combo: 7, waves: [3, 4], boost: 'result.lost', assists: ['pullup.auto', 'flak.friendly'], diff: ['report.note'], saved: false };
    window.NONE = { again() {}, swap() {}, home() {} };
  }, DEFAULTS);
});
after(async () => { await browser?.close(); await web?.close(); });
const run = async (fn, arg) => { bad = []; const out = await page.evaluate(fn, arg); assert.deepEqual(bad, []); return out; };

test('設定的每一格都在某一頁裡，每一個選項都按得到、改到對的地方、按完就亮', async () => {
  const out = await run(async () => {
    const { S, DEFAULTS, now } = (window.boot(), window), out = [], items = Object.values(S.ITEMS).flat();
    const leaves = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${at}${k}.`) : [`${at}${k}`]));
    const miss = leaves(DEFAULTS).filter((p) => p !== 'v' && !items.some((i) => i.at === p));
    window.ui.settings({ get: () => window.now, change: window.change, tiltAsk: async () => true, haptic: true });
    for (const [tab, list] of Object.entries(S.ITEMS)) { if (!list.length) continue; window.tap(`tab.${tab}`); for (const it of list) for (const v of [...it.v, it.v[0]]) {
      const b = document.querySelector(`[data-at="${it.at}"] [data-key="${v}"]`); b.click(); await window.wait(0);
      if (S.read(window.now, it.at) !== v) out.push(`${it.at} ${v} 沒改到`);
      if (document.querySelector(`[data-at="${it.at}"] [aria-checked=true]`)?.dataset.key !== String(v)) out.push(`${it.at} ${v} 沒亮`);
    } }
    return { out, miss, n: items.length, lost: window.miss, same: now === window.now };
  });
  assert.deepEqual(out.out, []); assert.deepEqual(out.miss, []); assert.deepEqual(out.lost, []); assert.ok(out.n > 30);
});
test('體感拿不到感應器：說明、留在原來的；不支援震動：說明、改不動；偏好只在自動時亮；存不下來會說；清除要按兩次；輔助照起始值', async () => {
  const out = await run(async () => {
    window.boot(); let wiped = 0; const seen = {}, text = (at) => document.querySelector(`[data-at="${at}"]`).textContent;
    window.ui.settings({ get: () => window.now, change: (p) => { window.change(p); return false; }, tiltAsk: async () => false, haptic: false, assists: [{ id: 'lead.mark', on: true }], deeds: { forget: () => wiped++ } });
    document.querySelector('[data-at="control.airInput"] [data-key=tilt]').click(); await window.wait(0); seen.tilt = [window.now.control.airInput, text('control.airInput').includes('感應器')];
    window.tap('tab.access'); document.querySelector('[data-at="access.haptic"] [data-key=false]').click(); await window.wait(0); seen.haptic = [window.now.access.haptic, text('access.haptic').includes('不支援')];
    window.tap('tab.view'); document.querySelector('[data-at="view.quality"] [data-key=fine]').click(); await window.wait(0); seen.lost = document.querySelector('.pp-bad')?.textContent; document.querySelector('[data-at="view.prefer"] [data-key=smooth]').click(); await window.wait(0); seen.prefer = [window.now.view.prefer, text('view.prefer').includes('自動')];
    window.tap('tab.data'); window.tap('forget'); const once = wiped; window.tap('forget'); seen.forget = [once, wiped];
    window.tap('tab.assist'); document.querySelector('[data-at="assist.lead.mark"] [data-key=false]').click(); await window.wait(0); seen.assist = window.now.assist;
    return seen;
  });
  assert.deepEqual(out, { tilt: ['stick', true], haptic: [true, true], lost: '這支手機沒有存下來，這次照樣有效', prefer: ['quality', true], forget: [0, 1], assist: { 'lead.mark': false } });
});
test('最窄的手機、三種字級、假語言：每一張面板的字不超出、按鈕夠大、下面的鍵都看得到、沒有缺字', async () => {
  const out = await run(async () => {
    const out = [], none = () => {};
    for (const [font, fake] of [['s', false], ['l', false], ['xl', false], ['s', true]]) {
      const at = (n) => `${n} ${font}${fake ? ' 假' : ''}`, fresh = () => window.boot({ font, fake });
      const deeds = { offline: none, backup: none, perf: none, credits: none, forget: none };
      fresh().settings({ get: () => window.now, change: window.change, assists: ['lead.mark', 'fire.friendly', 'sync.auto', 'stall.guard', 'deck.assist', 'correct.auto', 'torpedo.reliable', 'release.hold', 'pullup.auto', 'flak.friendly', 'aim.follow', 'strafe.speed'].map((id) => ({ id, on: true })), deeds, onTry: none, note: 'set.note.memory' });
      for (const t of Object.keys(window.S.ITEMS)) { window.tap(`tab.${t}`); out.push(...window.look(at(`設定 ${t}`))); }
      const g = window.start(window.all, { root: document.createElement('div'), seat: 'ship/captain', settings: window.now }), spec = g.spec; g.pad.close();
      for (const play of [{ arms: 'historic', rampage: 3, level: 'normal', fictional: true }, { arms: 'breakthrough', rampage: 0, level: 'hard' }]) {
        fresh().pause({ play, goal: 'demo.bar', notes: ['set.note.memory'], resume: none, restart: none, redo: none, skip: none, end: none, home: none, settings: none, report: none, seat: [{ name: 'set.control.airInput', options: [{ id: 'a', text: 'set.v.airInput.stick' }, { id: 'b', text: 'set.v.airInput.circle' }], value: 'a', pick: none }], map: (width) => window.ui.keymap({ spec, layout: window.all.data.layouts.unified, width }) }); window.miss.length = 0;
        for (const k of ['restart', 'redo', 'end']) window.tap(k); out.push(...window.look(at('暫停')));
        for (const e of document.querySelectorAll('.pp-map div')) if (e.scrollWidth > e.clientWidth + 3) out.push(at(`按鍵圖 ${e.textContent} 超出`));
      }
      for (const r of [window.RESULT, { ...window.RESULT, outcome: 'lose', play: { arms: 'breakthrough', rampage: 0, level: 'easy' }, total: 0 }]) { fresh().result(r, { ...window.NONE, redo: none, report: none }); out.push(...window.look(at('結算'))); }
      fresh().lost({ redo: none, go: none }); out.push(...window.look(at('贏不了')));
      fresh().loading({ title: 'set.title', brief: ['report.note', 'pause.end.warn'], what: 'set.try.note', fail: 'report.note', retry: none, back: none }); out.push(...window.look(at('載入')));
      fresh().report('x'.repeat(3000)); out.push(...window.look(at('回報')));
      const bar = fresh().leaving(none); bar.set({ closing: null, why: () => 'leaving', left: true, mid: true }); out.push(...window.look(at('等結果')));
    }
    return [...new Set(out)];
  });
  assert.deepEqual(out, []);
});
test('暫停：會丟進度的先說後果、再按一次才算；Esc＝繼續；從設定退回來還在暫停；倒數 3、2、1', async () => {
  const out = await run(async () => {
    const did = [], open = () => window.boot().pause({ play: { arms: 'breakthrough', rampage: 3, level: 'normal' }, resume: () => did.push('resume'), restart: () => did.push('restart'), end: () => did.push('end'), endWarn: 'leave.wait', settings: () => window.ui.settings({ get: () => window.now, change: window.change }) });
    open(); const title = document.querySelector('.pp-top small').textContent; window.tap('restart'); did.push(document.querySelector('.pp-mid .pp-say').textContent); window.tap('end'); window.tap('end');
    open(); window.tap('pause.settings'); const two = document.querySelectorAll('.pp').length; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); const one = document.querySelectorAll('.pp').length; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const t0 = performance.now(), n = []; await new Promise((r) => { const id = setInterval(() => { const s = document.querySelector('.pp-count')?.textContent; if (s && n.at(-1) !== s) n.push(s); }, 40); window.ui.countdown(() => { clearInterval(id); r(); }); });
    return { did, title, two, one, left: document.querySelectorAll('.pp,.pp-count').length, n, sec: Math.round((performance.now() - t0) / 1000) };
  });
  assert.deepEqual(out, { did: ['整場從頭開始，這次打的不算', 'end', 'resume'], title: '穿越無雙 ×3・普通', two: 2, one: 1, left: 0, n: ['3', '2', '1'], sec: 3 });
});
test('結算：無雙開著時彈藥換成連殺、批數、倍數，史實無雙多一行加成；四格只有這一次的亮；三個鍵都回報', async () => {
  const out = await run(async () => {
    const { P, RESULT } = window, names = (play) => P.facts({ ...RESULT, play }).map((f) => f.name), did = [];
    for (const k of ['again', 'swap', 'home']) { window.boot().result(RESULT, { again: () => did.push('again'), swap: () => did.push('swap'), home: () => did.push('home') }); if (k === 'again') did.push([...document.querySelectorAll('.pp-cells span')].map((e) => (e.className ? '·' : '亮')).join('')); window.tap(k); }
    window.boot(); let late = null; window.ui.ask({ title: 'lost.title', options: [{ id: 'a', text: 'lost.redo' }, { id: 'b', text: 'lost.go', best: true }], sec: 1, pick: (id, l) => { late = [id, l]; } }); await window.wait(1100);
    return { a: names({ arms: 'historic', rampage: 2, level: 'easy' }), b: names({ arms: 'breakthrough', rampage: 3, level: 'easy' }), c: names({ arms: 'historic', rampage: 0, level: 'easy' }), did, late };
  });
  assert.deepEqual(out.a, ['time', 'combo', 'waves', 'times', 'boost', 'score', 'best']); assert.deepEqual(out.b, ['time', 'combo', 'waves', 'times', 'score', 'best']); assert.deepEqual(out.c, ['time', 'ammo', 'score', 'best']);
  assert.deepEqual(out.did, ['·亮··', 'again', 'swap', 'home']); assert.deepEqual(out.late, ['b', true]);
});
test('教學在兩種版面、左右對調都走得完：只有亮著的鍵按得動，按別的說「先照亮著的鍵做」，說的位置和畫面上一樣', async () => {
  const out = await run(async () => {
    const out = [];
    for (const airLayout of ['classic', 'unified']) for (const mirror of [false, true]) {
      window.boot(); let end = null, clock = 50;
      const g = (window.g = window.start(window.all, { root: document.getElementById('r'), seat: 'air/dive', settings: { ...window.DEFAULTS, control: { ...window.DEFAULTS.control, stickAt: 'fixed', airLayout, mirror } } })), { pad } = g, input = pad.input;
      const go = (n = 0.2) => { for (let i = 0; i < n * 30; i++) g.frame(1 / 30, (clock += 1 / 30)); }, hint = () => document.querySelector('.pk-h').textContent, at = `${airLayout}${mirror ? ' 對調' : ''}`;
      const press = (b) => { input.down(1, b.x + b.w / 2, b.y + b.h / 2, clock); go(0.1); input.up(1, clock); go(0.1); }, hot = () => [...document.querySelectorAll('.pk-k.hot')];
      const saysSide = (box) => { const mid = box.x + box.w / 2, w = innerWidth, s = hint(); return mid < w / 3 ? s.includes('左') : mid > (w * 2) / 3 ? s.includes('右') : /中間/.test(s); };
      go(); pad.coach({ steps: window.lesson.steps, end: (how, got) => { end = `${how}:${got.join()}`; } }); go();
      if (!saysSide(input.now.boxes.STICK)) out.push(`${at} 搖桿的位置說錯：${hint()}`);
      const n = g.battle.log.length; press(pad.input.now.boxes.W1); if (g.battle.log.length !== n) out.push(`${at} 沒亮的鍵按得動`); if (hint() !== '先照亮著的鍵做') out.push(`${at} 沒說原因：${hint()}`);
      go(4); const s = input.now.boxes.STICK, [x, y] = [s.x + s.w / 2, s.y + s.h / 2]; input.down(2, x, y, clock); input.move(2, x + 60, y, clock); go(0.8); input.up(2, clock); go(1.2);
      for (let i = 0; i < 3; i++) { go(0.3); const k = hot(); if (k.length !== 1) { out.push(`${at} 第 ${i + 2} 步亮了 ${k.length} 顆`); break; } const r = k[0].getBoundingClientRect(); if (i === 0 && !saysSide({ x: r.left, w: r.width })) out.push(`${at} 位置說錯：${hint()}`); press({ x: r.left, y: r.top, w: r.width, h: r.height }); go(1.3); }
      if (end !== 'done:steer,view.sight,dive,drop.main') out.push(`${at} 結束是 ${end}`);
      go(); if (document.querySelector('.pk-k.mute,.pk-k.hot')) out.push(`${at} 收尾沒收乾淨`); if (g.battle.log.some((e) => e.a.startsWith('tmp'))) out.push(`${at} 跳過送進模擬了`);
    }
    return out;
  });
  assert.deepEqual(out, []);
});
