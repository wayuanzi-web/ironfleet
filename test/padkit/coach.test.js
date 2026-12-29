// 教學步進器、離開與重來、回報：純邏輯
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkSteps, lit, makeCoach, rusty } from '../../engine/padkit/coach.js';
import { leaving, makeRetry } from '../../engine/padkit/leave.js';
import { changed, clean, report, reportLog } from '../../engine/padkit/report.js';
import { DEFAULTS } from '../../engine/save/settings.js';
const { steps, words } = JSON.parse(fs.readFileSync(new URL('./demo/lesson.json', import.meta.url), 'utf8'));
const now = (o = {}) => ({ view: 'chase', keys: {}, stat: { alt: 900 }, ...o });
/** 照著做的人：看到新的一步，過 slow 秒才動手 */
function play(slow, o = {}) {
  const log = [], c = makeCoach({ steps, setup: (s) => log.push(`擺:${s.id}`), rate: (r) => log.push(`×${r}`), end: (how, got, tries) => log.push(`${how}:${got.join()}:${tries}`), ...o });
  let t = 0, step = '', since = 0, view = 'chase';
  for (; t < 90 && !c.over; t += 0.1) {
    const v = c.tick(now({ view }), t);
    if (!v) break;
    if (v.step.id !== step) { step = v.step.id; since = t; }
    if (v.phase !== 'do' || t - since < slow) continue;
    if (step === 'turn') c.act('steer', { x: 90, y: 10 }); else if (step === 'sight') { c.act('view.sight'); view = 'cockpit'; } else if (step === 'dive') c.act('dive', 'in'); else c.act('drop.main');
  }
  return { log, t, over: c.over };
}

test('反應 1 秒、4 秒都走得完；做到之後停 1 秒說做得好；交回學會的動作', () => {
  for (const slow of [1, 4]) { const r = play(slow); assert.ok(r.over); assert.equal(r.log.at(-1), 'done:steer,view.sight,dive,drop.main:0'); assert.ok(r.t > 4 * (slow + 1) - 1); }
  assert.deepEqual(play(1).log.slice(0, 5), ['擺:turn', '×1', '×0', '擺:sight', '×1']); assert.ok(play(1).log.includes('×0.35'));
});
test('完全不照做走不完；按沒亮著的鍵不算；整段、每一步都跳得過', () => {
  const c = makeCoach({ steps });
  for (let t = 0; t < 300; t += 0.5) { assert.ok(c.tick(now(), t)); c.act('fire.main'); c.act('fire.main', undefined, true); }
  assert.equal(c.tick(now(), 300).step.id, 'turn');
  assert.ok(c.allows('steer') && c.allows('sys.pause') && !c.allows('fire.main') && !c.allows('dive:in'));
  c.skip(); assert.equal(c.tick(now(), 301).step.id, 'sight'); c.skip(); c.tick(now(), 302); assert.ok(c.allows('dive:in') && c.allows('dive'));
  let how = ''; const d = makeCoach({ steps, end: (h) => { how = h; } }); d.tick(now(), 0); d.quit(); assert.equal(how, 'skipped'); assert.equal(d.tick(now(), 1), null); assert.ok(d.allows('fire.main'));
});
test('照動作學過沒有算：學過的那幾步不再教；全部學過就直接結束', () => {
  assert.equal(play(1, { learned: ['steer', 'view.sight', 'dive'] }).log.at(-1), 'done:drop.main:0');
  assert.equal(play(1, { learned: ['steer', 'view.sight', 'dive', 'drop.main'] }).log.at(-1), 'done::0');
});
test('太低：說原因、狀況擺回去再來一次，不會死', () => {
  const log = [], c = makeCoach({ steps: [steps[2]], setup: (s) => log.push(s.id) });
  c.tick(now(), 0); const v = c.tick(now({ stat: { alt: 100 } }), 1);
  assert.equal(v.text, 'demo.coach.low'); assert.equal(v.tries, 1); assert.deepEqual(log, ['dive', 'dive']);
  assert.equal(c.tick(now(), 2).phase, 'again'); assert.equal(c.tick(now(), 3.1).phase, 'do');
});
test('每一種條件：按住幾秒、看了多少、開關、狀態維持幾秒、事件、全部、任一', () => {
  const run = (done, feed) => { const c = makeCoach({ steps: [{ id: 'a', text: 'x', light: [], done }] }); c.tick(now(), 0); let v; for (let t = 0; t <= 3; t += 0.25) { feed(c, t); v = c.tick(now(feed.now?.(t)), t); if (!v || v.phase === 'well') return t; } return null; };
  assert.equal(run({ hold: 'fire.main', sec: 1 }, (c, t) => t === 0.5 && c.act('fire.main')), 1.5);
  assert.equal(run({ hold: 'fire.main', sec: 1 }, (c, t) => { if (t === 0.5) c.act('fire.main'); if (t === 1) c.act('fire.main', undefined, true); }), null);
  assert.equal(run({ view: 'cockpit' }, Object.assign(() => {}, { now: (t) => ({ view: t < 1 ? 'chase' : 'cockpit' }) })), 1);
  assert.equal(run({ look: 1 }, (c) => c.look(0.3, 0)), 0.75);
  assert.equal(run({ event: 'hit', where: { by: 1 }, n: 2 }, (c, t) => { c.event({ kind: 'hit', by: t % 1 ? 1 : 2, data: { zone: 'a' } }); }), 0.5);
  assert.equal(run({ event: 'hit', where: { zone: 'a' } }, (c) => { c.event({ kind: 'hit', data: { zone: 'a' } }); }), 0);
  assert.equal(run({ event: 'hit', where: { zone: 'b' } }, (c) => { c.event({ kind: 'hit', data: { zone: 'a' } }); }), null);
  assert.equal(run({ key: 'gear', on: true }, Object.assign(() => {}, { now: (t) => ({ keys: { gear: { why: '', on: t >= 1 } } }) })), 1);
  assert.equal(run({ stat: 'alt', min: 500, max: 600, sec: 0.5 }, Object.assign(() => {}, { now: (t) => ({ stat: { alt: t < 1 ? 900 : 550 } }) })), 1.5);
  const both = [{ act: 'a' }, { act: 'b' }], feed = (c, t) => { if (t === 0.5) c.act('a'); if (t === 1) c.act('b'); };
  assert.equal(run({ all: both }, feed), 1); assert.equal(run({ any: both }, feed), 0.5);
});
test('步驟資料寫錯，檢查會說是哪一步', () => {
  assert.deepEqual(checkSteps(steps, words), []);
  const bad = (o, words2 = words) => checkSteps([{ ...steps[3], ...o }], words2);
  assert.match(bad({ light: ['fire.main'] })[0], /沒有亮著/); assert.match(bad({ done: {} })[0], /剛好寫一種/); assert.match(bad({ text: 'nope' })[0], /缺字/);
  assert.match(bad({}, { ...words, 'demo.coach.drop': '很'.repeat(23) })[0], /22/); assert.match(checkSteps([...steps, ...steps], words).join(), /1–6 步.*代號重複/);
  assert.ok(lit(['dive'], 'dive:in') && !lit(['dive:in'], 'dive:out')); assert.ok(rusty(0, 31 * 864e5) && !rusty(0, 29 * 864e5) && !rusty(null, 1e15));
});
test('離開以後給哪幾顆鍵：等結果＝現在結算；中間段＝快轉、跳過；中間段「看結算」出來就給；還沒離開不出', () => {
  const at = (result, closing, left, mid) => { const v = leaving({ closing: closing ? { why: 'over', since: 1 } : null, why: (a) => (a === 'tmp.result' ? result : 'leaving'), left, mid }); return v && [v.text, ...v.keys.map((k) => k.do)]; };
  assert.equal(at('', true, false, false), null); assert.equal(at('none', false, false, true), null);
  assert.deepEqual(at('', true, true, false), ['leave.wait', 'now']); assert.deepEqual(at('leaving', false, true, true), ['leave.mid', 'fast', 'skip']);
  assert.deepEqual(at('', false, true, true), ['leave.see', 'now']); assert.deepEqual(at('leaving', true, true, true), ['leave.wait']); assert.deepEqual(at('leaving', true, true, false), ['leave.wait']); assert.deepEqual(at('ended', true, false, false), ['leave.ended']);
});
test('同一段連著失敗兩次才給跳過，而且那一段要准跳過；過了就重算', () => {
  const r = makeRetry(); r.fail('a'); assert.equal(r.offer('a', true), 'redo'); r.fail('a'); assert.equal(r.offer('a', true), 'skip'); assert.equal(r.offer('a'), 'redo'); assert.equal(r.offer('b', true), 'redo'); r.pass('a'); assert.equal(r.offer('a', true), 'redo');
});
test('回報：只寫和預設不同的設定，輸入紀錄拿得回來，網址與路徑會拿掉', async () => {
  const log = { head: { engine: 'x' }, entries: [...Array(500)].map((_, i) => ({ step: i, kind: 'action', a: 'steer', v: { as: 'stick', x: i % 127, y: 0 } })) }, settings = { ...DEFAULTS, control: { ...DEFAULTS.control, mirror: true } };
  const slash = '/', text = await report({ version: '0.1', seat: 'air/dive', layout: 'classic', screen: [844, 390], settings, defaults: DEFAULTS, log, errors: [`Error: boom at https:${slash}${slash}example.org${slash}a${slash}b.js?x=1:3:4\n at ${slash}home${slash}who${slash}c.js:9`] });
  assert.match(text, /^set control\.mirror=true$/m); assert.match(text, /b\.js:3:4 \| at c\.js:9/); assert.ok(!/example|home|who/.test(text)); assert.deepEqual(await reportLog(text), log); assert.ok(text.length < 4000, String(text.length));
  assert.equal(await reportLog(await report({ version: '1', seat: 's', layout: 'l', screen: [1, 2], settings: DEFAULTS })), null); assert.deepEqual(changed(DEFAULTS, DEFAULTS), []); assert.equal(clean('plain text'), 'plain text');
});
