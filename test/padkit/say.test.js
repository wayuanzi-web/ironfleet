// 語言檔取字、假語言、樣式表、震動，以及沒有網頁的那幾支的型別
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeSay, pseudo } from '../../engine/padkit/say.js';
import { makeHaptic } from '../../engine/padkit/haptic.js';
import { COLORS, css, MARK, palette } from '../../engine/padkit/style.js';
import { widthOf } from '../../engine/padkit/text.js';
import { loadPad, read } from './load.mjs';
const pad = loadPad(), lang = { ...pad.lang, ...read('packs/common/lang/zh-TW/ui.json') };
const words = { 'x.dist': '離 {dist:left}', 'x.alt': '高 {alt:v}', 'x.spd': '{spd:v}', 'x.dir': '{dir:from}有飛彈，{key:save}', 'x.at': '按{at:drop.main}的{key:drop.main}', 'x.side': '{side}中 {n} 枚，{t} 秒', 'x.many': '{n|one:# one|other:# many}', 'x.plain': '退到 {dist:min}', 'x.plain@plain': '退遠一點', 'x.bad': '{n}' };

test('單位：公制與當年的；兩公里以下寫公尺；整十、不留尾巴的 0', () => {
  const a = makeSay({ lang: { ...lang, ...words } }), b = makeSay({ lang: { ...lang, ...words }, units: 'period' });
  assert.deepEqual([a('x.dist', { left: 1204 }), a('x.dist', { left: 12460 }), a('x.dist', { left: 8000 }), a('x.alt', { v: 612 })], ['離 1200 公尺', '離 12.5 公里', '離 8 公里', '高 610 公尺']);
  assert.deepEqual([b('x.dist', { left: 500 }), b('x.dist', { left: 9260 }), b('x.alt', { v: 1000 }), b('x.spd', { v: 100 })], ['離 550 碼', '離 5 海里', '高 3280 呎', '194 節']);
});
test('鍵名跟著現在印的、位置跟著版面、方位八個、舷側、單複數', () => {
  const s = makeSay({ lang: { ...lang, ...words }, keyName: (id) => (id === 'drop.main' ? '投雷' : undefined), keyPlace: () => 'ui.at.bottom-right' });
  assert.equal(s('x.at'), '按右下的投雷');
  assert.equal(s('x.side', { side: 'port', n: 2, t: 3.2 }), '左舷中 2 枚，4 秒');
  assert.deepEqual([0, 44, 91, -90, 181].map((d) => makeSay({ lang: { ...lang, 'x': '{dir:d}' } })('x', { d })), ['正前方', '右前方', '右方', '左方', '正後方']);
  assert.deepEqual([s('x.many', { n: 1 }), s('x.many', { n: 3 })], ['# one', '# many']);
});
test('缺字顯示代號、缺數字用沒有數字的那一句，都記一筆，不顯示空白', () => {
  const missed = [], s = makeSay({ lang: { ...lang, ...words }, miss: (w) => missed.push(w) });
  assert.deepEqual([s('no.such'), s('x.plain'), s('x.plain', { min: 900 }), s('x.bad')], ['no.such', '退遠一點', '退到 900 公尺', '—']);
  assert.equal(missed.length, 2);
  assert.equal(s.why('drop.main', 'too-close'), '太近了，退遠一點');
});
test('每一種原因：不帶數字也說得出一整句，26 字以內', () => {
  const missed = [], s = makeSay({ lang, miss: (w) => missed.push(w) });
  for (const k of Object.keys(lang).filter((x) => /^why\./.test(x) && !x.includes('@'))) { const t = s(k); assert.ok(t.length >= 5 && t.length <= 26 && !t.includes('—'), `${k} ${t}`); }
  assert.deepEqual(missed, []);
});
test('假語言：每一條長三成左右，要帶入的照樣在', () => {
  const p = pseudo(lang, pad.type);
  for (const [k, s] of Object.entries(lang)) { const w = widthOf(pad.type, s.replace(/\{[^}]*\}/g, ''), 1); if (w > 1) assert.ok(widthOf(pad.type, p[k], 1) - widthOf(pad.type, s, 1) >= w * 0.3 - 0.2, k); }
  assert.ok(p['why.too-close'].includes('{dist:min}'));
});
test('色盲配色只換顏色，四種形狀不變、互不相同；減少閃光不閃', () => {
  assert.equal(new Set(Object.values(MARK)).size, 4);
  const b = palette(true);
  for (const k of ['own', 'danger']) assert.notEqual(b[k], COLORS[k]);
  assert.ok(css(pad.type).includes('infinite') && !/now \.5s/.test(css(pad.type, { calm: true })));
});
test('震動：關掉、不支援都不震；太密的不震', () => {
  const got = [], on = makeHaptic(() => true, { vibrate: (p) => { got.push(p); return true; } });
  assert.deepEqual([on.buzz('hit', 0), on.buzz('hit', 0.01), on.buzz('hurt', 1), got.length], [true, false, true, 2]);
  assert.equal(makeHaptic(() => false, { vibrate: () => true }).buzz('hit', 0), false);
  assert.deepEqual([makeHaptic(() => true, {}).supported, makeHaptic(() => true, {}).buzz('hit', 0)], [false, false]);
});
test('字級表的四種新字級、樣式表沒有第二份顏色', () => {
  for (const r of ['body', 'num', 'hint', 'warn']) assert.ok(pad.type.roles[r].px >= 12);
  const dir = new URL('../../engine/padkit/', import.meta.url);
  for (const f of fs.readdirSync(dir, { recursive: true })) if (/\.js$/.test(f) && f !== 'style.js') assert.ok(!/#[0-9a-f]{6}\b/i.test(fs.readFileSync(new URL(f, dir), 'utf8')), `${f} 自己寫了顏色`);
});
test('型別：全部的檔通過嚴格檢查，和公開的接口對得起來', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const r = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', '--allowJs', '--checkJs', '--strict', '--target', 'es2023', '--lib', 'es2023,dom,dom.iterable', '--module', 'esnext', '--moduleResolution', 'bundler', '--resolveJsonModule', '--skipLibCheck', 'engine/padkit/index.js', 'engine/padkit/score.js'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});
