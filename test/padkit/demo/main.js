// 展示頁：一場假的仗，選座位、按鍵、看抬頭顯示、開每一種面板。不是遊戲，敵人只會飄，沒有輸贏。
import { loadAll, SEATS, start } from '../stage.js';
import { openPanels } from '../../../engine/padkit/panels/index.js';
import { report } from '../../../engine/padkit/report.js';
import { DEFAULTS, mend } from '../../../engine/save/settings.js';
const BASE = new URL('../../../', import.meta.url), root = document.getElementById('r'), sky = document.getElementById('sky');
const KEY = 'ironfleet_preview_padkit';
const all = await loadAll(BASE), lesson = await fetch(new URL('test/padkit/demo/lesson.json', BASE)).then((r) => r.json()), words = await fetch(new URL('test/padkit/demo/page.json', BASE)).then((r) => r.json());
Object.assign(all.data.lang, lesson.words, words);
let settings = DEFAULTS;
try { settings = mend(DEFAULTS, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* 存檔壞了就用預設 */ }
const q = new URLSearchParams(location.search);
let seat = SEATS.includes(q.get('seat')) ? q.get('seat') : 'air/modern', times = 0, foes = 14, g = null, stop = null, paused = true, teach = null;
const ui = openPanels({ root, data: all.data, settings: () => settings });
const kit = ui.kit;

function boot() {
  g?.pad.close(); teach = null;
  g = start(all, { root, seat, settings, fake: { foes: foes * (times || 1), rampage: times > 0 }, onPause: pause });
  const { pad } = g;
  if (g.spec.seat === 'air') { pad.widget('tag', { which: 'fictional' }); }
  pad.prompt({ text: 'demo.hint.sunk', priority: 4 });
  window.demo = { g, ui, settings, pause, pick }; // 給截圖與測試用
}
function hold() { paused = true; g.pad.active(false); stop?.(); stop = null; }
/** 倒數 3、2、1 再繼續 */
function go() { stop?.(); stop = ui.countdown(() => { stop = null; paused = false; g.pad.active(true); }); }
const change = (patch) => { const merge = (a, b) => (b && typeof b === 'object' && !Array.isArray(b) ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, merge(a?.[k], v)])) } : b); settings = merge(settings, patch); g.pad.settings(settings); try { localStorage.setItem(KEY, JSON.stringify(settings)); return true; } catch { return false; } };
const play = () => ({ arms: /modern/.test(seat) ? 'breakthrough' : 'historic', rampage: times, level: 'normal' });
const goal = { text: 'demo.goal' };
const openSettings = () => ui.settings({ get: () => settings, change, assists: (g.spec.assists ?? []).map((id) => ({ id, on: true })), tiltAsk: () => g.pad.tilt.ask(), haptic: g.pad.haptic.supported, deeds: { forget: () => {} } });
const layout = () => all.data.layouts[g.spec.layouts.includes(settings.control.airLayout) && g.spec.seat === 'air' ? settings.control.airLayout : g.spec.defaultLayout];
function pause() {
  hold();
  ui.pause({ play: play(), goal, map: (width) => ui.keymap({ spec: g.spec, layout: layout(), mirror: settings.control.mirror, keys: g.battle.snapshot().player.keys, width }), resume: go, restart: () => { boot(); go(); }, redo: () => { boot(); go(); }, settings: openSettings, home: pick, end: result, report: async () => ui.report(await report({ version: 'preview', seat, layout: layout().id ?? '', screen: [root.clientWidth, root.clientHeight], settings, defaults: DEFAULTS, log: g.battle.log })) });
}
const cell = (stars, t) => (t ? { stars, times: t } : { stars });
function result() {
  hold();
  const pic = document.createElement('canvas'); pic.width = 560; pic.height = 200; pic.style.cssText = 'display:block;width:100%';
  const c = pic.getContext('2d'); c.fillStyle = '#12303f'; c.fillRect(0, 0, 560, 200); c.strokeStyle = '#c9de86'; c.lineWidth = 3; c.beginPath(); c.moveTo(60, 100); c.lineTo(120, 70); c.lineTo(440, 70); c.lineTo(510, 100); c.lineTo(440, 130); c.lineTo(120, 130); c.closePath(); c.stroke(); c.fillStyle = '#ff5a46'; for (const [x, y] of [[180, 92], [300, 110], [330, 84]]) { c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); }
  ui.result({ play: play(), outcome: 'win', because: { text: 'demo.because', args: { n: 3 } }, total: 2, stars: [{ ok: true, text: { text: 'demo.star.1' } }, { ok: true, text: { text: 'demo.star.2' } }, { ok: false, text: { text: 'demo.star.3' }, have: 3, need: 4 }], cells: { historic: { off: cell(1), on: cell(1, 2) }, breakthrough: { off: cell(3), on: cell(2, 3) }, now: { arms: play().arms, rampage: times > 0 } }, picture: pic, sec: 312, score: 8420, best: { score: 9100, isNew: false }, ammo: { text: 'demo.ammo' }, combo: 7, waves: [3, 4], boost: { text: 'demo.boost' }, assists: ['pullup.auto'] }, { again: () => { boot(); go(); }, swap: pick, home: pick });
}
/** 選座位、假無雙、開哪一種畫面 */
function pick() {
  hold();
  const draw = () => {
    s.mid.replaceChildren(
      kit.el('p', 'pp-dim', [kit.word('demo.about')]),
      kit.row('demo.pick.seat', ui.choiceRow({ options: SEATS.filter((x) => x !== 'air/escort-modern').map((id) => ({ id, text: `demo.seat.${id}` })), value: seat, pick: (id) => { seat = id; draw(); } })),
      kit.row('demo.pick.times', ui.choiceRow({ options: [0, 2, 3].map((n) => ({ id: String(n), text: `demo.times.${n}` })), value: String(times), pick: (id) => { times = Number(id); draw(); } })),
      kit.row('demo.pick.show', kit.el('div', 'pp-pick', [kit.btn({ text: 'set.title', tap: openSettings }), kit.btn({ text: 'demo.show.result', tap: () => { s.close(); result(); } }), kit.btn({ text: 'demo.show.lost', tap: () => ui.lost({ redo() {}, go() {} }) }), kit.btn({ text: 'demo.show.load', tap: loading }), kit.btn({ text: 'demo.show.coach', tap: () => { s.close(); seat = 'air/dive'; boot(); teach = g.pad.coach({ steps: lesson.steps, end: () => { teach = null; } }); go(); } })])),
    );
  };
  const s = kit.open({ title: 'demo.title', mid: [], foot: [{ text: 'demo.go', best: true, tap: () => { s.close(); boot(); go(); } }] });
  draw();
}
function loading() {
  let n = 0;
  const l = ui.loading({ title: 'demo.title', brief: ['demo.brief.1', 'demo.brief.2'], what: 'demo.loading', progress: 0, retry: () => { l.close(); }, back: () => { l.close(); } });
  const id = setInterval(() => { n += 0.1; if (n < 0.7) l.set({ progress: n }); else { clearInterval(id); l.set({ fail: 'demo.load.fail' }); } }, 150);
}
/** 天與海：只有一條會歪的水平線，讓人知道自己在轉 */
function paint() {
  const w = (sky.width = root.clientWidth), h = (sky.height = root.clientHeight), c = sky.getContext('2d'), m = g.battle.me;
  c.save(); c.translate(w / 2, h / 2 + m.pitch * h * 0.5); if (['air', 'bomber'].includes(g.spec.seat)) c.rotate(-m.roll * 0.5);
  const sea = c.createLinearGradient(0, 0, 0, h); sea.addColorStop(0, '#2d5a72'); sea.addColorStop(1, '#122c3b'); const air = c.createLinearGradient(0, -h, 0, 0); air.addColorStop(0, '#5c8aa6'); air.addColorStop(1, '#c9d6d8');
  c.fillStyle = air; c.fillRect(-w, -h * 2, w * 2, h * 2); c.fillStyle = sea; c.fillRect(-w, 0, w * 2, h * 2); c.restore();
}
boot(); pick();
let last = performance.now();
requestAnimationFrame(function loop(t) { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; paint(); g.frame(paused ? 0 : dt, performance.now() / 1000); requestAnimationFrame(loop); });
