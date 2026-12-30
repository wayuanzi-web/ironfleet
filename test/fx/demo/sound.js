// 試聽頁：只有聲音與震動。真的用遊戲裡那一套，不是另外錄的。
import { data } from '../stage.js';
import { listen } from '../listen.js';
const $ = id => document.getElementById(id), D = await data(new URL('../../../', import.meta.url));
const WHAT = { 'blast.he': '炸彈、砲彈', 'blast.small': '小口徑砲彈', 'blast.torpedo': '魚雷', 'blast.depth': '深水炸彈', 'blast.flak': '高射砲', 'blast.magazine': '彈藥庫', 'muzzle.main': '主砲開火', 'splash.shell': '砲彈落水', 'collapse.building': '房子倒塌', 'debris.dud': '沒爆的彈' }, MARK = { burst: '打中', pen: '打穿', 'no-pen': '打不穿', dud: '沒爆' };
let dive = false, buzz = true, warn = null, vol = 3, flash = 0, due = null, jolt = 0, felt = 0; const jobs = [];
const L = listen({ ...D, volume: { music: 0, sfx: 3, alert: 3, voice: 3 }, shake: size => { jolt = size; }, buzz: ms => { if (buzz) { felt = ms; navigator.vibrate?.(ms); } } });
$('what').replaceChildren(...Object.entries(WHAT).map(([k, v]) => new Option(v, k)));
const kg = () => 0.02 * (1e5 / 0.02) ** (+$('kg').value / 100), far = () => 10 * 1000 ** (+$('far').value / 100), nice = v => v < 10 ? v.toFixed(v < 1 ? 2 : 1) : Math.round(+v.toPrecision(3)).toLocaleString('zh-TW');
const text = () => { $('kgText').textContent = `${nice(kg())} 公斤`; $('farText').textContent = `${nice(far())} 公尺（聲音 ${(far() / (dive ? D.scale.hear.waterMps : D.scale.soundMps)).toFixed(1)} 秒後到）`; };
/** 炸一顆；`d` 沒寫就照拉桿 */
function boom(d = far(), side = 0, hand = true) {
  L.sound.unlock(); const id = $('what').value, medium = $('where').value, by = D.table[id].drive?.by, v = kg(), dose = { chargeKg: v, massKg: v * 4, fuelKg: v, calMm: 85 * Math.cbrt(v), sizeM: Math.max(2, Math.cbrt(v) * 3), medium, depthM: medium === 'under' ? 30 : 0, mat: { skin: 'steel', surface: 'water', under: 'water', ground: 'soil', air: 'none' }[medium] };
  if (by === 'powder') dose.chargeKg = v; const wait = L.boom(id, d, dose, { wet: dive, side, hand }); flash = Math.min(1, 0.35 + Math.cbrt(v) / 12); if (due === null || L.t + wait > due.at) due = { from: L.t, at: L.t + wait };
}
const later = (sec, run) => jobs.push([L.t + sec, run]);
$('go').onclick = () => boom(); $('string').onclick = () => { L.sound.unlock(); for (let i = 0; i < 6; i++) later(i * 0.22, () => boom(far() + i * 30, i * 0.1)); }; $('barrage').onclick = () => { L.sound.unlock(); for (let i = 0; i < 40; i++) later(i * 0.15, () => boom(3500 + (i * 397) % 2500, (i % 9 - 4) * 0.2, false)); };
$('marks').append(...Object.entries(MARK).map(([k, v]) => { const b = document.createElement('button'); b.textContent = v; b.onclick = () => { L.sound.unlock(); L.ears.mark([k]); }; return b; }));
const show = (id, t, on) => { $(id).textContent = t; $(id).classList.toggle('on', on); };
$('dive').onclick = () => { dive = !dive; show('dive', `我在水下：${dive ? '是' : '否'}`, dive); text(); }; $('buzz').onclick = () => { buzz = !buzz; show('buzz', `手機震動：${buzz ? '開' : '關'}`, false); };
$('warn').onclick = () => { L.sound.unlock(); if (warn) { warn.stop(); warn = null; } else warn = L.sound.play('alert.lock', { bus: 'alert', loop: true }); show('warn', `警告音：${warn ? '開' : '關'}`, !!warn); };
$('vol').onclick = () => { vol = (vol + 3) % 4; L.sound.volume({ music: 0, sfx: vol, alert: 3, voice: 3 }); show('vol', `音效：${['關', '小', '中', '大'][vol]}`, false); };
$('kg').oninput = $('far').oninput = text; text(); addEventListener('visibilitychange', () => L.sound.quiet(document.hidden));
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now; for (let i = jobs.length; i--;) if (jobs[i][0] <= L.t) jobs.splice(i, 1)[0][1](); L.frame(dt, dive); L.warm();
  flash = Math.max(0, flash - dt * 2.5); $('flash').style.opacity = flash; jolt *= Math.exp(-dt * 7); $('sky').style.transform = jolt > 0.01 ? `translate(${Math.sin(now * 0.09) * jolt * 9}px,${Math.cos(now * 0.11) * jolt * 6}px)` : '';
  if (due) { const left = due.at - L.t; $('way').style.width = `${Math.min(100, 100 * (L.t - due.from) / Math.max(0.01, due.at - due.from))}%`; $('say').textContent = left > 0.05 ? `看到光了，聲音 ${left.toFixed(1)} 秒後到` : `聲音到了${felt ? `，手機震 ${felt} 毫秒` : ''}`; if (left < -3) { due = null; felt = 0; } }
}
requestAnimationFrame(frame); window.demo = { L, boom, ready: true };
