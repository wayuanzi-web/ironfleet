// 說明頁的最小範例真的能用：把那一段程式原樣拿出來跑，接上一個最小的假模擬
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bindsAt, place, spotAt } from '../../engine/padkit/layout.js';
import { binds, expandSeat, press, splitRef } from '../../engine/padkit/seat.js';
import { keyText, subTexts, whyText } from '../../engine/padkit/text.js';
import { loadPad } from './load.mjs';

const pad = loadPad();
const code = /```js\n([^]*?)```/.exec(fs.readFileSync(new URL('../../engine/padkit/README.md', import.meta.url), 'utf8'))[1];
const tools = { bindsAt, place, spotAt, expandSeat, press, keyText, subTexts, whyText };
const screen = { w: 826, h: 378, l: 47, r: 0, b: 21 };

// 開一個座位；tap(位置) 照範例按一下，回傳送出的、印的字、說的原因
function open(name, id, keys, { resolve } = {}) {
  const layout = pad.layouts[id];
  const out = { sent: [], text: '', said: undefined, view: 'main' };
  const env = {
    ...tools, files: pad.seats, name, layout, screen, lang: pad.lang, snap: { player: { keys } }, seat: { resolve },
    draw: (t) => { out.text = t; }, hint: (t) => { out.said = t; },
    api: { get view() { return out.view; }, goto: (v) => { out.view = v; } },
    port: {
      act(a, v) { // 假模擬：連按切換的往下換，正在做的只留一個
        out.sent.push(v === undefined ? a : `${a}=${v}`);
        const values = pad.actions.find((x) => x.id === a).values || [];
        if (keys[a]?.next !== undefined) Object.assign(keys[a], { pick: v, next: values[(values.indexOf(v) + 1) % values.length] });
        for (const r in keys) if (keys[r].on !== undefined) keys[r].on = r === `${a}:${v}` || r === a;
      },
    },
  };
  const run = new Function(...Object.keys(env), 'x', 'y', code);
  const boxes = place(layout, screen, { mover: expandSeat(pad.seats, name).mover });
  out.tap = (spot) => { const b = boxes[spot]; run(...Object.values(env), b.x + b.w / 2, b.y + b.h / 2); return out; };
  return out;
}

test('連按四下：俯衝與拉起、自動與掃射速度、探頭與關窗都在換', () => {
  const four = (name, id, spot, cell = spot) => {
    const keys = Object.fromEntries(binds(expandSeat(pad.seats, name).keys[cell]).map((k) => [k.do, { why: '', on: false }]));
    const o = open(name, id, keys);
    for (let i = 0; i < 4; i++) o.tap(spot);
    return o.sent;
  };
  assert.deepEqual(four('air/dive', 'unified', 'W6'), ['dive=in', 'dive=out', 'dive=in', 'dive=out']);
  assert.deepEqual(four('air/dive', 'classic', 'W4', 'W6'), ['dive=in', 'dive=out', 'dive=in', 'dive=out']);
  assert.deepEqual(four('air/modern', 'unified', 'P3'), ['power.auto', 'power.strafe', 'power.auto', 'power.strafe']);
  assert.deepEqual(four('tank/medium', 'unified', 'S5'), ['special=hatch-open', 'special=hatch-close', 'special=hatch-open', 'special=hatch-close']);
});
test('打哪裡：連按換到船頭，和經典版面按船頭，送出去的一樣', () => {
  const keys = () => ({ 'zone.next': { why: '', pick: 'stern', next: 'bow' } });
  assert.deepEqual(open('air/modern', 'unified', keys()).tap('W7').tap('W7').tap('W7').sent, ['zone.next=bow', 'zone.next=mid', 'zone.next=stern']);
  assert.deepEqual(open('air/modern', 'classic', keys()).tap('K1').tap('K2').tap('K3').sent, ['zone.next=bow', 'zone.next=mid', 'zone.next=stern']);
});
test('現代護航的專用格：不在甲板時送出護航位置，印得出字', () => {
  const o = open('air/escort-modern', 'classic', { 'special:deck': { why: 'none' }, 'special:escort-post': { why: '' } }).tap('S5');
  assert.deepEqual([o.sent, o.text], [['special=escort-post'], '護航位置']);
});
test('保命鍵、主武器印得出字；不能用就說原因、不送；先切畫面才射；座位可以補值', () => {
  const save = open('ship/captain', 'unified', { save: { why: '', pick: 'smoke' } }).tap('W5');
  assert.deepEqual([save.sent, save.text], [['save=smoke'], '煙幕']);
  const gun = open('ship/captain', 'unified', { 'fire.main': { why: 'empty', at: 'gun' } }).tap('W1');
  assert.deepEqual([gun.sent, gun.text, gun.said], [[], '主砲', '打完了，換別的武器']);
  const second = open('ship/captain', 'unified', { 'fire.second': { why: '', at: 'gun' } });
  assert.deepEqual([second.tap('W2').sent.length, second.view], [0, 'secondary']);
  assert.deepEqual(second.tap('W2').sent, ['fire.second']);
  assert.deepEqual(open('ship/captain', 'unified', { 'target.next': { why: '' } }, { resolve: () => 7 }).tap('S4').sent, ['target.next=7']);
  assert.deepEqual(open('ship/captain', 'unified', { 'target.next': { why: '' } }, { resolve: () => null }).tap('S4').sent, []);
  assert.deepEqual(open('ship/captain', 'unified', {}).tap('W3').sent, [], '這艘船沒有魚雷，那一格空著');
});
test('說明頁那張表列的寫法，座位檔裡真的有', () => {
  const all = new Set(Object.keys(pad.seats).flatMap((n) => Object.values(expandSeat(pad.seats, n).keys).flatMap((b) => binds(b).map((k) => k.do))));
  for (const r of ['zone.next', 'aim.hold', 'flap', 'dive:in', 'dive:out', 'special:deck', 'special:stunt', 'save', 'call', 'fire.main']) assert.ok(all.has(r) && splitRef(r).id, r);
});
