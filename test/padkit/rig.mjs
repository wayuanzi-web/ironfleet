// 測試用：開一個座位接上收手指的那一支，配一個最小的假模擬；用「哪一格、推多少」指手指，換成這個版面的座標
import { createHash } from 'node:crypto';
import { makeInput } from '../../engine/padkit/input.js';
import { bindsAt, SCREENS } from '../../engine/padkit/layout.js';
import { binds, expandSeat, splitRef } from '../../engine/padkit/seat.js';
import { KINDS } from '../../engine/padkit/stick.js';
import { DEFAULTS } from '../../engine/save/settings.js';
import { loadPad } from './load.mjs';

export const pad = loadPad();
export const CONTROL = { ...DEFAULTS.control, stickAt: 'fixed' };
/** 這個座位用到的每一種寫法都給一筆能用的狀態 */
export function openKeys(spec) {
  const all = [spec.keys, ...Object.values(spec.phases), ...spec.views.map((v) => v.keys || {})];
  const keys = {};
  for (const k of all) for (const b of Object.values(k)) for (const { do: ref } of binds(b)) {
    const { id } = splitRef(ref), d = pad.actions.find((x) => x.id === id);
    const v = d.values || [];
    keys[ref] = { why: '', ...(d.text === 'at' && { at: pad.labels.find((l) => l.act === id && l.at)?.at }), ...(d.text === 'pick' && { pick: v[0] }), ...(d.input === 'toggle' && !ref.includes(':') && { on: false, next: v[0] }), ...(id === 'zone.next' && { pick: 'stern', next: 'bow' }) };
    if (d.hold) keys[d.hold] = { why: '', next: d.hold === 'zone.side' ? 'port' : undefined };
  }
  return keys;
}

export function rig(name, layoutId, { control = {}, screen = SCREENS[2], keys, host = {} } = {}) {
  const spec = expandSeat(pad.seats, name), layout = pad.layouts[layoutId];
  const out = { log: [], hints: [], looks: [], t: 0, spec, layout, power: 0.5, goto: [], paused: 0, keys: keys ?? openKeys(spec) };
  const c = { ...CONTROL, ...control };
  const input = makeInput({
    spec, layout, screen, actions: pad.actions, cells: pad.cells, control: c,
    host: {
      keys: () => out.keys,
      port: {
        act(a, v, up) { out.log.push({ step: Math.round(out.t * 60), a, ...(v !== undefined && { v }), ...(up && { up }) }); if (a.startsWith('power.') && typeof v === 'number') out.power = v; return ''; },
        why: (ref) => (out.keys[ref] ?? out.keys[splitRef(ref).id])?.why ?? (['steer', 'target.pick', 'course.set', 'look', 'power.up', 'power.down'].includes(splitRef(ref).id) ? '' : 'none'),
      },
      throttle: () => out.power,
      hint: (code, a) => out.hints.push(`${a}:${code}`),
      look: (yaw, pitch, end) => { if (!end) out.looks.push([yaw, pitch]); },
      goto: (v) => { out.goto.push(v); input.view(v); },
      pause: () => { out.paused++; },
      ...host,
    },
  });
  out.input = input;
  /** 時間往前走，每格 1/60 秒 */
  out.run = (sec) => { for (let i = Math.round(sec * 60); i > 0; i--) { out.t += 1 / 60; input.tick(out.t); } return out; };
  out.mid = (spot) => { const b = input.now.boxes[spot]; return [b.x + b.w / 2, b.y + b.h / 2]; };
  /** 這一格在這個版面的哪裡（參數要對：`W7:bow`） */
  out.where = (cell, param) => {
    const s = input.now.slots.filter((x) => x.cell === cell && x.how === 'press');
    return (s.find((x) => typeof x.bind === 'string' && x.bind.endsWith(`:${param}`)) ?? s[0])?.spot;
  };
  out.down = (id, spot, dx = 0, dy = 0) => { const [x, y] = out.mid(spot); input.down(id, x + dx, y + dy, out.t); return out; };
  out.move = (id, spot, dx, dy) => { const [x, y] = out.mid(spot); input.move(id, x + dx, y + dy, out.t); return out; };
  out.up = (id) => { input.up(id, out.t); return out; };
  out.tap = (cell, param) => out.down(cell, out.where(cell, param)).run(0.05).up(cell).run(0.05);
  /** 搖桿要推到多少（−1–1，x 右、y 抬頭），換成離中心幾像素 */
  out.push = (x, y) => {
    const { dead, pow, up } = KINDS.simple, r = input.now.boxes.STICK.w / 2;
    const inv = (v) => (v ? Math.sign(v) * (dead + (1 - dead) * Math.abs(v) ** (1 / pow)) : 0);
    return [inv(x) * r, inv(y) * r * up];
  };
  out.acts = () => out.log.map((e) => `${e.a}${e.v === undefined ? '' : `=${typeof e.v === 'object' ? JSON.stringify(e.v) : e.v}`}${e.up ? '↑' : ''}`);
  out.only = (a) => out.log.filter((e) => e.a === a);
  return out;
}
/** 拿紀錄重播一個假模擬，回傳結果的雜湊。它只吃紀錄，不知道版面 */
export function replay(log, steps) {
  const s = { yaw: 0, pitch: 0, x: 0, y: 0, z: 0, power: 0.5, shots: 0, firing: false, picks: [], stick: { x: 0, y: 0 } };
  let i = 0;
  for (let n = 0; n <= steps; n++) {
    for (; i < log.length && log[i].step <= n; i++) {
      const e = log[i];
      if (e.a === 'steer') s.stick = e.up ? { x: 0, y: 0 } : e.v;
      else if (e.a === 'fire.main') s.firing = !e.up;
      else if (e.a.startsWith('power.') && typeof e.v === 'number') s.power = e.v;
      else if (!e.a.startsWith('view.')) s.picks.push([n, e.a, e.v ?? null]);
    }
    s.yaw += (s.stick.x / 127) * 0.01; s.pitch += (s.stick.y / 127) * 0.008;
    s.x += Math.sin(s.yaw) * s.power; s.z -= Math.cos(s.yaw) * s.power; s.y += Math.sin(s.pitch) * s.power;
    if (s.firing) s.shots++;
  }
  return createHash('sha256').update(JSON.stringify(s)).digest('hex');
}
