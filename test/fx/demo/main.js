// 爆炸與特效的展示頁：真的海、真的島，一個一個演。不是遊戲，沒有輸贏。
import { json, stage } from '../stage.js';
import { under } from '../../../engine/fx/director/size.js';
const BASE = new URL('../../../', import.meta.url), $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const names = await json(new URL('test/fx/demo/names.json', BASE)), limits = await json(new URL('engine/core/limits.json', BASE));
const ids = Object.entries(names).flatMap(([f, l]) => Object.keys(l).filter(k => k !== '_').map(k => `${f}.${k}`)), name = id => { const i = id.indexOf('.'); return names[id.slice(0, i)][id.slice(i + 1)]; };
/** 會動的：掛在飛機、船，或看不見的一點上，拖尾才看得出來 */
const MOVE = { 'trail.wake': ['ship', 9], 'smoke.funnel': ['ship', 9], 'splash.deck': ['ship', 9], 'trail.torpedo': ['', 20], 'trail.rocket': ['', 90], 'trail.tracer': ['', 260], 'trail.flare': ['', 40], 'trail.wingtip': ['plane', 70], 'smoke.aircraft': ['plane', 70], 'fire.aircraft': ['plane', 70], 'leak.fluid': ['plane', 70], 'smoke.cough': ['plane', 70], 'break.aircraft': ['plane', 70], 'dust.track': ['', 9] };
const SHIP = /^(blast\.(turret|mount|hangar|magazine|ordnance)|fire\.(ship|precook|flash)|muzzle\.(main|naval)|leak\.steam|break\.hull|debris\.(spark|steel|ricochet|through|wood)|smoke\.(light|after-blast)|trail\.chain)$/, LAND = /^(blast\.(small|gunpos|cookoff|ammo|bunker|breach|rocket)|dust|collapse|fire\.(building|vehicle|area|jet)|muzzle\.(cannon|gun)|smoke\.knocked|leak\.fumarole)/, AIR = /^(blast\.(flak|beehive|cluster)|break\.balloon|trail\.(chaff|parachute)|glow\.star|smoke\.high-cloud)/;
let S = null, id = ids.includes(q.get('fx')) ? q.get('fx') : 'blast.he', place = 'auto', size = 0, slow = false, calm = false, still = false, mute = q.get('mute') === '1', hour = ['day', 'dusk', 'night'].includes(q.get('hour')) ? q.get('hour') : q.get('night') === '1' ? 'night' : 'day', side = q.get('wind') === '-1' ? -1 : 1, tour = 0, now = '', held = [], mover = null, shown = 0, many = false;
const where = () => place !== 'auto' ? place : MOVE[id] ? (id === 'dust.track' ? 'land' : 'sea') : SHIP.test(id) ? 'ship' : LAND.test(id) ? 'land' : AIR.test(id) ? 'air' : 'sea';

async function ready() {
  const want = `${where() === 'land'}${hour}${side}`; if (S && now === want) return; $('wait').hidden = false; await new Promise(r => setTimeout(r, 30)); const eye = S?.eye; S?.close(); S = null; if (now) { const c = document.createElement('canvas'); c.id = 'c'; $('c').replaceWith(c); hand(c); }
  S = await stage({ canvas: $('c'), base: BASE, limits, land: where() === 'land', night: hour === 'night', env: { ...(hour === 'dusk' ? { time: '17:45' } : {}), ...(side < 0 ? { wind: [[0, 1.2 + Math.PI, 7]] } : {}) }, still: () => still, calm: () => calm, shake: () => still }); if (eye) Object.assign(S.eye, { yaw: eye.yaw, pitch: eye.pitch }); now = want; if (sound) S.base.sound.unlock(); loud(); window.demo = { S, play, ids, set }; $('wait').hidden = true;
}
/** 這個效果照什麼算大小，乘上倍數 */
function dose() { const d = S.D.table[id].drive ?? {}, k = d.by === 'powder' ? 'chargeKg' : d.by, v = (d.def ?? 1) * 4 ** size; return k && k !== 'fixed' ? { [k]: Math.min(d.max ?? 1e9, Math.max(d.min ?? 0, v)) } : {}; }
/** 水下的爆炸分五段深度，一段一個樣子；同一段的深度跟著炸藥量變，所以每次重新找那一段的正中間 */
const DEEP = ['照原樣', '很淺', '淺', '中', '深', '很深']; let deep = Math.max(0, Math.min(5, Math.floor(+(q.get('depth') ?? 0)) || 0));
function depth(kg) { if (!deep) return {}; const k = S.D.scale, name = k.water.bands[deep - 1].name, hit = []; for (let d = 0; d < 400; d = d * 1.06 + 0.02) if (under(kg, d, k).band.name === name) hit.push(d); return { depthM: hit[Math.floor(hit.length * (deep === 5 ? 0.15 : 0.5))] ?? 0 }; }
const UNIT = { chargeKg: ['炸藥', '公斤'], fuelKg: ['燃料', '公斤'], massKg: ['重', '公斤'], calMm: ['口徑', '公釐'], sizeM: ['寬', '公尺'] };
async function play() {
  await ready(); for (const h of held) h.stop(); held = []; S.fx.clear(); for (const u of [...S.units.keys()]) S.drop(u); mover = null; many = false; const w = where(), spec = S.D.table[id], x = w === 'land' ? 150 : 0, z = w === 'land' ? -120 : 0, y = w === 'land' ? S.ground(x, z) : 0, q0 = dose(), m = MOVE[id];
  const at = [x, y, z], L = (spec.lenM ?? (spec.lenS ?? 18) * Math.cbrt(q0.chargeKg ?? spec.drive?.def ?? 100)) * 1.6; let far = Math.max(45, Math.min(1100, L));
  if (m) { const kind = m[0], fly = kind === 'plane' || /rocket|tracer|flare/.test(id); at[1] = y + (fly ? 45 : id === 'smoke.funnel' ? 26 : id === 'trail.torpedo' ? -1 : 1); if (kind) mover = S.put(1, kind, [0, kind === 'plane' ? 45 : 0, 0], 0, [0, 0, -m[1]]); else { mover = { id: 1, unit: 'demo.none', pos: [...at], prevPos: [...at], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, -m[1]], zones: {}, life: 'ok', rest: null, parts: {}, aux: {} }; S.units.set(1, mover); } if (kind === 'ship') { far = 210; if (id === 'trail.wake') at[2] = 95; if (id === 'splash.deck') at[2] = -92; } else far = kind ? 45 : 60; }
  else if (w === 'ship') { S.put(1, 'ship', [0, 0, 0]); at[1] = /muzzle|turret/.test(id) ? 12 : /hull/.test(id) ? 0 : 9; at[2] = /muzzle|turret|magazine/.test(id) ? -50 : 12; far = Math.max(150, far); }
  else if (w === 'air') at[1] = y + 60; else if (/^(fire|smoke|leak\.steam|muzzle)/.test(id)) at[1] += 2;
  S.eye.at = [at[0], Math.max(at[1], y + far * 0.12), at[2]]; S.eye.far = far * zoom; base = far; dial();
  const medium = w === 'land' ? 'ground' : w === 'ship' ? 'skin' : w === 'air' || (m && at[1] > 20) ? 'air' : 'surface', mat = w === 'land' ? 'soil' : w === 'ship' ? 'steel' : w === 'air' ? 'none' : 'water', normal = /^muzzle/.test(id) ? [0, 0.12, -1] : undefined;
  held.push(S.fx.play(id, at, { seed: Math.floor(Math.random() * 1e9), unit: m || w === 'ship' ? 1 : undefined, ...(m && !spec.drive?.hold ? { sec: 60 } : {}), dose: { ...q0, ...(medium === 'surface' ? depth(q0.chargeKg ?? spec.drive?.def ?? 100) : {}), medium, mat, ...(normal ? { normal } : {}) } })); shown = S.snap.t;
}
/** 三十個一起：看手機跟不跟得上 */
async function crowd() { await play(); many = true; const list = ['blast.he', 'splash.shell', 'blast.torpedo', 'fire.oil', 'blast.flak', 'blast.fuel'], x0 = S.eye.at[0], z0 = S.eye.at[2]; S.eye.far = base = 420; for (let i = 0; i < 30; i++) { const k = list[i % 6], x = x0 + (i % 10) * 50 - 225, z = z0 - Math.floor(i / 10) * 70, wet = where() !== 'land', y = wet ? 0 : S.ground(x, z); held.push(S.fx.play(k, [x, y + (k === 'blast.flak' ? 70 : 1), z], { seed: i, dose: k === 'blast.flak' ? { medium: 'air' } : wet ? undefined : { medium: 'ground', mat: 'soil' } })); } }
function set(next) { id = next; const f = id.slice(0, id.indexOf('.')); $('family').value = f; $('which').replaceChildren(...ids.filter(i => i.startsWith(`${f}.`)).map(i => new Option(name(i), i))); $('which').value = id; size = 0; return play(); }
const step = d => set(ids[(ids.indexOf(id) + d + ids.length) % ids.length]);

let zoom = 1, base = 100, sound = false; const touch = new Map();
function hand(c) {
  c.addEventListener('pointerdown', e => { touch.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => { const was = touch.get(e.pointerId); if (!was || !S) return; const span = () => { const [a, b] = [...touch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, s0 = touch.size === 2 ? span() : 0; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) pull(s0 / Math.max(1, span())); else { S.eye.yaw -= (e.clientX - was[0]) * 0.006; S.eye.pitch = Math.max(-1.4, Math.min(0.5, S.eye.pitch - (e.clientY - was[1]) * 0.004)); } });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => touch.delete(e.pointerId)); c.addEventListener('wheel', e => pull(Math.exp(e.deltaY * 0.001)), { passive: true });
}
function pull(k) { zoom = Math.max(0.25, Math.min(5, zoom * k)); S.eye.far = base * zoom; dial(); }
/** 距離拉桿：30 到 6,000 公尺，越右邊一格跨越多 */
const AWAY = [30, 6000], metre = v => AWAY[0] * (AWAY[1] / AWAY[0]) ** (v / 100), dial = () => { if (S) $('range').value = String(Math.round(100 * Math.log(S.eye.far / AWAY[0]) / Math.log(AWAY[1] / AWAY[0]))); };
const loud = () => S?.base.sound.volume({ music: 0, sfx: mute ? 0 : 3, alert: 3, voice: 3 });
addEventListener('pointerdown', () => { sound = true; S?.base.sound.unlock(); }, true);
$('family').replaceChildren(...Object.entries(names).map(([k, l]) => new Option(l._, k))); $('family').onchange = e => set(ids.find(i => i.startsWith(`${e.target.value}.`))); $('which').onchange = e => set(e.target.value); $('place').onchange = e => { place = e.target.value; void play(); };
$('again').onclick = play; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('small').onclick = () => { size = Math.max(-3, size - 1); void play(); }; $('big').onclick = () => { size = Math.min(3, size + 1); void play(); }; $('many').onclick = crowd;
const sky = () => { $('hour').textContent = { day: '白天', dusk: '黃昏', night: '夜' }[hour]; $('wind').textContent = side > 0 ? '風 →' : '風 ←'; $('depth').textContent = `深度：${DEEP[deep]}`; };
const flip = (b, on) => $(b).classList.toggle('on', on); $('hour').onclick = () => { hour = { day: 'dusk', dusk: 'night', night: 'day' }[hour]; sky(); void play(); }; $('wind').onclick = () => { side = -side; sky(); void play(); }; $('depth').onclick = () => { deep = (deep + 1) % 6; sky(); void play(); }; $('slow').onclick = () => { slow = !slow; flip('slow', slow); }; $('calm').onclick = () => { calm = !calm; flip('calm', calm); }; $('still').onclick = () => { still = !still; flip('still', still); };
$('mute').onclick = () => { mute = !mute; $('mute').textContent = `聲音：${mute ? '關' : '開'}`; loud(); }; $('range').oninput = e => { if (S) { S.eye.far = metre(+e.target.value); zoom = S.eye.far / base; } }; $('range').onchange = () => { const keep = zoom; void play().then(() => { zoom = keep; S.eye.far = base * zoom; dial(); }); }; $('tour').onclick = () => { tour = tour ? 0 : 1; flip('tour', !!tour); if (tour) void step(1); };
sky(); hand($('c'));

/** 聲音走到哪了 */
const wave = () => { const left = shown + S.eye.far / S.D.scale.soundMps - S.snap.t; return S.D.table[id].sound ? left > 0 ? `，聲音 ${left.toFixed(1)} 秒後到` : '，聲音到了' : '，這一種沒有聲音'; };
let last = performance.now(), slowMs = 16, said = 0;
function frame(t) {
  requestAnimationFrame(frame); const real = Math.min(0.1, (t - last) / 1000); last = t; if (!S || !$('wait').hidden) return; slowMs += (real * 1000 - slowMs) * 0.05;
  if (mover) S.eye.at = [mover.pos[0], Math.max(mover.pos[1], 4), mover.pos[2]]; S.step(real * (slow ? 0.2 : 1), [], real);
  if (tour && S.snap.t - shown > 7) { shown = 1e9; void step(1); }
  if (t - said > 400) { said = t; const c = S.fx.cost, d = S.D.table[id].drive ?? {}, k = d.by === 'powder' ? 'chargeKg' : d.by, u = UNIT[k]; $('say').textContent = `${id}${u ? `　${u[0]} ${+dose()[k].toPrecision(3)} ${u[1]}` : ''}\n${c.particles} 片，多畫 ${c.draws} 次，每格 ${slowMs.toFixed(0)} 毫秒${many ? '（30 個一起）' : ''}\n${Math.round(S.eye.far)} 公尺外${wave()}`; }
}
addEventListener('visibilitychange', () => { last = performance.now(); });
await set(id); requestAnimationFrame(frame);
