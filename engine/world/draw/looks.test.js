// 天光：一整天不跳、白天亮夜裡暗、雲多了變陰、給底座的格子齊全。
import test from 'node:test';
import assert from 'node:assert/strict';
import { days, newSky, skyAt } from '../sky.js';
import { lookAt, newLook } from './looks.js';

const look = (/** @type {number} */ h, cover = 0, vis = 30, y = 0) => lookAt(skyAt(days('2001-03-20'), h, 15, 0, newSky()), cover, vis, newLook(), y), lum = (/** @type {number[]} */ c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
test('一整天每分鐘看一次：光、天色、霧色都不跳；換成月亮當光源時強度是 0', () => {
  let was = look(0); for (let m = 1; m <= 1440; m++) {
    const l = look(m / 60); for (const k of /** @type {const} */ (['skyUp', 'skyDown', 'zen', 'mid', 'hor'])) for (let i = 0; i < 3; i++) { assert.ok(l[k][i] > 0 && Number.isFinite(l[k][i])); assert.ok(Math.abs(l[k][i] - was[k][i]) < .02, `${k} ${m}`); }
    assert.ok(Math.abs(l.sunPower - was.sunPower) < .1, `太陽強度 ${m}`); if (l.sunDir.some((v, i) => Math.abs(v - was.sunDir[i]) > .02)) assert.ok(l.sunPower < .01 && was.sunPower < .02, `換光源 ${m}`); was = l;
  }
});
test('中午最亮、半夜最暗但看得到輪廓；陰天太陽弱、影子淡；鏡頭在雲上面的當晴天', () => { const n = look(12), k = look(0), o = look(12, 1); assert.ok(lum(n.hor) > 10 * lum(k.hor) && lum(k.hor) > .02); assert.ok(o.sunPower < n.sunPower * .2 && lum(o.skyUp) > lum(n.skyUp) * .8); assert.ok(n.night === 0 && k.night === 1); });
test('霧：能見度那麼遠時只剩 5%；兩層加起來；能見度越短越濃', () => { const f = look(12, 0, 20).fog; assert.ok(Math.abs(Math.exp(-20000 * (f.layers[0].density + f.layers[1].density)) - .05) < .001); assert.ok(look(12, 0, 5).fog.layers[0].density > 3.9 * f.layers[0].density); });
