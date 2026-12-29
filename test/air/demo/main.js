// 試飛頁：真的戰場核心＋飛行模組＋按鍵＋底座＋海與天。不是正式的一場：沒有敵人、沒有武器，圈是這一頁自己畫、自己數的。
import * as T from 'three';
import { crossed, DEG, R, RINGS } from './course.js';
import { battle, load, ME, pad as openMine, seen } from '../stage.js';
import { openBase } from '../../../engine/base/index.js';
import { makeLook } from '../../../engine/base/look/index.js';
import { makeWorldView } from '../../../engine/world/draw/index.js';
import { openPanels } from '../../../engine/padkit/panels/index.js';
import { DEFAULTS, mend } from '../../../engine/save/settings.js';
const BASE = new URL('../../../', import.meta.url), get = (f) => fetch(new URL(f, BASE)).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const KEY = 'ironfleet_pv_flight', root = document.getElementById('r'), canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
const [all, words, model, hull, limits] = await Promise.all([load(BASE), get('test/air/demo/page.json'), get('model.json'), get('packs/common/units/fa18e/hull.json'), get('limits.json')]);
Object.assign(all.pads.data.lang, words);
let settings = DEFAULTS; try { settings = mend(DEFAULTS, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* 存檔壞了就用預設 */ }
const ui = openPanels({ root, data: all.pads.data, settings: () => settings }), kit = ui.kit;
const base = openBase({
  canvas, limits, tier: settings.view.quality, volume: settings.volume, catalog: { row: () => model.row, size: () => [13.5, 4.9, 18.3] }, asset: (f) => new URL(model.assets + f, BASE).href,
  look: makeLook({ body: () => hull, wind: () => ({ x: 0, y: 0, z: 0 }) }), sounds: { jet: { kind: 'jet', size: 0.7, gain: 0.45, near: 80 } }, life: { hold: () => { hold(); return () => {}; }, save: () => {}, say: (s) => { if (s === 'wait') pause(); } },
});
const seg = base.scope.open('chain').open('seg'); void seg.model('jet', 'near');
const steel = (color) => base.view.fog.patch(new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.6 })), NEXT = steel(0xffa63d), REST = steel(0x3f9ac8), torus = new T.TorusGeometry(R, 9, 10, 48);
const rings = RINGS.map(([x, y, z, h]) => { const m = new T.Mesh(torus, REST); m.position.set(x, y, z); m.rotation.y = -h * DEG; m.renderOrder = 0; base.scene.add(m); return m; });
let b, pad, view, bar, tape, next = 0, t0 = 0, paused = true, stop = null, pitch = 0, look = { yaw: 0, pitch: 0, on: false }, was = null, sound = null;
function start() {
  pad?.close(); if (view) { base.world(null); view.dispose(); }
  b = battle(all, { at: [0, 900, 0], env: { cloud: { cover: 0.35, baseM: 1700, topM: 2600, holes: 0 } }, assists: settings.assist?.['pullup.auto'] === false ? [] : ['pullup.auto'], feel: settings.control.turnFeel });
  view = makeWorldView({ kit: b.kit, setup: b.setup }); base.world(view, { surface: () => 0, ground: () => -1e4 }); b.step(90);
  pad = openMine(all, b, { root, settings, project: (p) => base.project(p), attitude: () => face(b.snapshot().units.get(ME)), viewYaw: () => look.yaw, onPause: pause, onLook: (yaw, pitch, end) => { look = end ? { yaw: 0, pitch: 0, on: false } : { yaw, pitch, on: true }; } });
  next = 0; t0 = b.snapshot().t; was = null; rings.forEach((m, i) => { m.material = i ? REST : NEXT; m.visible = true; }); bar = pad.widget('bar', count()); tape = pad.widget('tape', { marks: [] }); base.phase('seg', 'fight'); pad.prompt({ text: 'fly.stunt', priority: 3 });
  sound?.stop?.(); sound = base.sound.play('jet', { follow: ME, loop: true }); window.fly = { b, base, pad, go, hold, rings, get next() { return next; } };
}
const count = () => ({ text: 'fly.bar', args: { n: next, all: RINGS.length }, have: next, need: RINGS.length });
/** 機頭朝哪 */
function face(u) { const [x, y, z, w] = u.rot, fx = -2 * (x * z + w * y), fy = -2 * (y * z - w * x), fz = -(1 - 2 * (x * x + y * y)); return { yaw: Math.atan2(fx, -fz), pitch: Math.asin(Math.max(-1, Math.min(1, fy))) }; }
/** 穿過下一個圈就換下一個 */
function through(p) {
  if (!crossed(next, was, p)) return;
  rings[next].visible = false; next++; base.sound.play('ui.ok', { bus: 'sfx' });
  if (next === RINGS.length) { pad.prompt({ text: 'fly.done', args: { t: Math.round(b.snapshot().t - t0) }, priority: 3 }); next = 0; t0 = b.snapshot().t; rings.forEach((m) => { m.visible = true; m.material = REST; }); } rings[next].material = NEXT; bar.set(count());
}
function hold() { paused = true; pad?.active(false); stop?.(); stop = null; base.sound.quiet(true); }
function go() { stop?.(); stop = ui.countdown(() => { stop = null; paused = false; base.sound.quiet(false); pad.active(true); }); }
const change = (patch) => { const merge = (a, c) => (c && typeof c === 'object' && !Array.isArray(c) ? { ...a, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, merge(a?.[k], v)])) } : c); settings = merge(settings, patch); pad.settings(settings); try { localStorage.setItem(KEY, JSON.stringify(settings)); return true; } catch { return false; } };
const openSettings = () => ui.settings({ get: () => settings, change, assists: [{ id: 'pullup.auto', on: true }], tiltAsk: () => pad.tilt.ask(), haptic: pad.haptic.supported, deeds: { forget: () => {} } });
function pause() { hold(); ui.pause({ play: { arms: 'breakthrough', rampage: 0, level: 'normal' }, goal: { text: 'fly.about' }, resume: go, restart: () => { start(); go(); }, settings: openSettings }); }
start(); hold(); base.look({ snap: b.snapshot(), dt: 0, alpha: 1 }, camera(b.snapshot(), 0));
const s0 = kit.open({ title: 'fly.title', mid: [kit.el('p', 'pp-dim', [kit.word('fly.about')])], foot: [{ text: 'fly.go', best: true, tap: () => { s0.close(); go(); } }] });
/** 後上方跟著，照飛的方向；拖著看就轉過去，放手回正 */
function camera(snap, dt) {
  const u = snap.units.get(ME); if (!u) return { mode: 'orbit', on: { at: was ?? [0, 100, 0] }, offset: [0, 6, 60], look: { yaw: 0, pitch: -0.2 }, up: 'world', fovDeg: 90, lagSec: 0 };
  const v = u.vel, V = Math.hypot(...v) || 1; pitch += (Math.asin(v[1] / V) - pitch) * (1 - Math.exp(-4 * dt)); const D = 26 + 3 * Math.min(1, Math.max(0, (V - 150) / 250));
  return { mode: 'chase', on: { unit: ME }, offset: [0, 5.2, D], look: { yaw: look.yaw, pitch: Math.max(-1.3, Math.min(1.3, look.on ? look.pitch : pitch)) }, up: 'world', fovDeg: 92 + 6 * Math.min(1, Math.max(0, (V - 200) / 200)), lagSec: 0.35 };
}
let last = performance.now();
requestAnimationFrame(function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (!paused) b.advance(dt); const snap = b.snapshot(), f = { snap, dt, alpha: b.clock.alpha }, u = snap.units.get(ME);
  if (!paused) { const p = u?.pos; if (p && u.life === 'ok') { through(p); was = [...p]; const [x, , z] = RINGS[next]; tape.set({ marks: [{ deg: (Math.atan2(x - p[0], p[2] - z) / DEG + 360) % 360, kind: 'target', blink: false }] }); } if (!u || u.life === 'gone' || snap.closing) { start(); pad.prompt({ text: 'fly.crash', priority: 1 }); pad.active(true); base.sound.quiet(false); } }
  pad.frame({ ...f, snap: seen(b) }, now / 1000); base.look(f, camera(snap, dt)); base.paint(f); requestAnimationFrame(loop);
});
