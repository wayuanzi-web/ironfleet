// 沉沒演出的展示頁：挑一艘船、挑一種打法，照沉沒檔算到它要沉的那一刻，錄好就放。不是遊戲，沒有輸贏。
import { stage } from '../stage.js';
const BASE = new URL('../../../', import.meta.url), $ = id => document.getElementById(id), json = async f => (await fetch(new URL(f, BASE))).json(), q = new URLSearchParams(location.search);
const [ships, limits, words] = await Promise.all([json('sink-ships.json'), json('engine/core/limits.json'), json('test/sink/demo/words.json')]);
const WAYS = { 'cap-left': '左舷四枚魚雷', 'cap-right': '右舷四枚魚雷', stern: '船尾六枚魚雷', bow: '船頭兩舷六枚魚雷', even: '兩舷十枚魚雷', 'capsize-explode': '左舷五枚、右舷一枚', 'magazine-1': '炸彈打中第一座彈藥庫', 'magazine-2': '炸彈打中第二座彈藥庫' };
const KIND = { 'cap-left': '向左翻覆', 'cap-right': '向右翻覆', stern: '船尾先沉', bow: '船頭先沉', even: '平著沉', break: '船身斷裂', 'capsize-explode': '翻覆後爆炸', 'burn-out': '燒毀', hangar: '機庫爆炸' }, EYES = { '': '導演選鏡頭', wide: '遠景', low: '貼海面', cut: '看斷口', stern: '看船尾', deck: '看甲板', keel: '看船底', blast: '看爆炸', slick: '從上面看' };
const OMEN = 7, FIRE = { 0: '沒有火', 1: '冒煙', 2: '小火', 3: '中火', 4: '大火', 5: '全船燒' };
let S = null, ship = ships[q.get('ship')] ? q.get('ship') : Object.keys(ships)[0], way = WAYS[q.get('way')] ? q.get('way') : 'magazine-2', night = q.get('night') === '1', brief = false, paused = false, busy = false, note = '', sound = false;
const fill = (el, list, at) => { el.replaceChildren(...Object.entries(list).map(([k, v]) => new Option(v, k))); el.value = at; };
async function open() {
  $('wait').hidden = false; await new Promise(r => setTimeout(r, 30)); S?.close(); if (S) { const c = document.createElement('canvas'); c.id = 'c'; $('c').replaceWith(c); hand(c); }
  S = await stage({ canvas: $('c'), base: BASE, limits, ships, night, asset: f => new URL(`${q.get('assets') ?? '../../assets/'}${f}`, BASE).href }); if (sound) S.base.sound.unlock(); window.demo = { S, go };
}
/** 換船、重來：先看它好好的樣子 */
async function set() { if (busy) return; busy = true; try { if (!S) await open(); $('wait').hidden = false; S.drop(); note = ''; $('fire').value = '0'; await S.load(ship).catch(e => { note = `模型載不到，用方塊代替（${e.message}）`; }); S.put(1, ship, [0, 0, 0], 0.4); const L = ships[ship].size[2]; S.eye.far = L * 1.3; S.eye.at = [0, L * 0.04, 0]; $('wait').hidden = true; } finally { busy = false; } }
async function go() {
  if (busy) return; await set(); if (way.startsWith('magazine') && !brief && !(await omen())) return; const kind = S.doom(1, way); if (!kind) { note = '這樣打，這艘船不會沉'; return; }
  S.step(1e-4, true); const got = S.sink.show(1, { brief }); note = `沉法：${KIND[kind] ?? kind.replace('magazine-', '彈藥庫爆炸，第 ') + (kind.startsWith('mag') ? ' 座' : '')}${got === 'no' ? '（錄不出來，照模擬的姿態沉）' : ''}`; paused = false; S.sink.pause(false); $('eye').value = ''; ui();
}
/** 要爆之前先冒幾秒煙：看得到「快了」。看到一半換船就不往下演 */
async function omen() {
  const s = S, z = ships[ship].hull?.zones?.find(z => z.zone === way); if (!z) return true; note = '彈藥庫在燒……'; s.fx.onEvents([{ id: 1, step: s.snap.step, tau: 0, class: 'score', kind: 'cookoff-start', target: 1, data: { zone: way, sec: OMEN } }], s.snap); await new Promise(r => setTimeout(r, OMEN * 1000)); return s === S && !busy;
}
/** 把這艘燒到第幾級（0＝滅掉） */
function burn(n) { const zones = S.units.get(1)?.zones ?? {}, F = [0, 0.12, 0.3, 0.55, 0.8, 1][n], names = Object.keys(zones); for (const [i, k] of names.entries()) { const on = n > 0 && (k === 'mid' || (n > 3 && /bow|stern/.test(k)) || (!names.includes('mid') && !i)); zones[k] = { state: on ? n > 2 ? 'destroyed' : 'suppressed' : 'ok', hpFrac: on ? n > 2 ? 0 : 0.5 : 1, fire: on ? F : 0 }; } }
const ui = () => { $('pause').classList.toggle('on', paused); $('brief').textContent = brief ? '精簡版' : '完整版'; $('hour').textContent = night ? '夜' : '白天'; };
fill($('ship'), Object.fromEntries(Object.entries(ships).map(([k, v]) => [k, v.name])), ship); fill($('way'), WAYS, way); fill($('eye'), EYES, ''); fill($('fire'), FIRE, '0'); $('fire').onchange = e => { if (S && S.sink.cine?.state !== 'play') burn(+e.target.value); };
$('ship').onchange = e => { ship = e.target.value; void set(); }; $('way').onchange = e => { way = e.target.value; }; $('go').onclick = go; $('eye').onchange = e => S.sink.eye(e.target.value || null); $('skip').onclick = () => S.sink.skip();
$('pause').onclick = () => { paused = !paused; S.sink.pause(paused); ui(); }; $('brief').onclick = () => { brief = !brief; ui(); }; $('hour').onclick = async () => { night = !night; ui(); await open(); await set(); }; $('seek').oninput = e => { const c = S.sink.cine; if (c?.state === 'play') S.sink.seek(e.target.value * c.dur); };
addEventListener('pointerdown', () => { sound = true; S?.base.sound.unlock(); }, true);
const touch = new Map(); function hand(c) {
  c.addEventListener('pointerdown', e => { touch.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => { const was = touch.get(e.pointerId); if (!was || !S) return; const span = () => { const [a, b] = [...touch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, s0 = touch.size === 2 ? span() : 0; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) S.eye.far = Math.max(20, Math.min(3000, S.eye.far * s0 / Math.max(1, span()))); else { S.eye.yaw -= (e.clientX - was[0]) * 0.006; S.eye.pitch = Math.max(-1.4, Math.min(0.3, S.eye.pitch - (e.clientY - was[1]) * 0.004)); } });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => touch.delete(e.pointerId)); c.addEventListener('wheel', e => { S.eye.far = Math.max(20, Math.min(3000, S.eye.far * Math.exp(e.deltaY * 0.001))); }, { passive: true });
}
hand($('c')); ui(); let last = performance.now(), slow = 16;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (!S || busy) return; slow += (dt * 1000 - slow) * 0.05; S.step(dt || 1e-4); const c = S.sink.cine; document.body.classList.toggle('film', c?.state === 'play');
  $('cap').textContent = c?.say ? words[c.say.key].replace('{n}', c.say.n) : c?.state === 'wait' ? '錄製中…' : ''; if (c?.state === 'play' && !$('seek').matches(':active')) $('seek').value = c.f / c.dur;
  const s = S.sink.stat.take[0]; $('say').textContent = `${note}${c?.state === 'play' ? `　${c.f.toFixed(0)}／${c.dur.toFixed(0)} 秒${c.from === 'script' ? `（腳本版：${s?.why}）` : ''}` : ''}\n每格 ${slow.toFixed(0)} 毫秒，畫 ${S.base.stat.draws} 次`;
}
addEventListener('visibilitychange', () => { last = performance.now(); });
await open(); await set(); requestAnimationFrame(frame); if (q.get('auto') !== '0') await go();
