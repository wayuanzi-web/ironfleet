'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { check } = require('../pr-body.js');
const { gate } = require('../gate.js');
const { kinds } = require('../changes.js');
const { live } = require('../live.js');
const { summarize, sha } = require('../classic-watch.js');

const cap = '引擎能力：不適用';
test('合併請求內文：少了做法簿那一行會紅', () => {
  assert.strictEqual(check(`做了什麼\n${cap}`, false).length, 1);
  assert.strictEqual(check('', false).length, 2);
  assert.strictEqual(check(`<!-- 做法簿：第 1 號 -->\n${cap}`, false).length, 1);
  assert.strictEqual(check(`做法簿：\n${cap}`, false).length, 1);
  assert.strictEqual(check(`做法簿：有照\n${cap}`, false).length, 1);
  assert.strictEqual(check('做法簿：不適用', false).length, 1);
});
test('合併請求內文：寫了就過；做法簿建立以後不能只寫不適用', () => {
  assert.deepStrictEqual(check(`做法簿：不適用（還沒建立）\r\n${cap}\r\n`, false), []);
  assert.deepStrictEqual(check(`- **做法簿**：不適用\n${cap}`, false), []);
  assert.strictEqual(check(`做法簿：不適用\n${cap}`, true).length, 1);
  assert.strictEqual(check(`做法簿：第 3 號\n${cap}`, true).length, 1);
  assert.deepStrictEqual(check(`做法簿：第 3 號；照了：BP-TEST-001；沒照：無\n引擎能力：用到 CAP-01，都已做好`, true), []);
});
test('前置工作失敗或取消，check 跟著紅；略過不算失敗', () => {
  const r = (changes, models, content) => gate({ changes: { result: changes }, models: { result: models }, content: { result: content } });
  assert.deepStrictEqual(r('success', 'skipped', 'success'), []);
  assert.deepStrictEqual(r('success', 'failure', 'success'), ['models：failure']);
  assert.deepStrictEqual(r('success', 'success', 'cancelled'), ['content：cancelled']);
  assert.strictEqual(r('skipped', 'skipped', 'skipped').length, 1);
  assert.strictEqual(gate({}).length, 1);
});
test('動到哪幾類檔', () => {
  assert.deepStrictEqual(kinds(['docs/a.md']), { models: false, content: false });
  assert.deepStrictEqual(kinds(['packs/pacific/models/sea/x/params.json']), { models: true, content: true });
  assert.deepStrictEqual(kinds(['tools/models/lib/a.py']), { models: true, content: false });
  assert.deepStrictEqual(kinds(['packs/pacific/campaigns/a.json']), { models: true, content: true });
  assert.deepStrictEqual(kinds(['packs/pacific/units/x/zones.src.json']), { models: true, content: true });
  assert.deepStrictEqual(kinds(['packs/pacific/lang/zh-TW/ui.json']), { models: false, content: true });
  for (const f of ['tools/check/models/logic.test.js', 'package.json', 'package-lock.json']) assert.deepStrictEqual(kinds([f]), { models: true, content: false });
  for (const f of ['tools/check/redline.js', 'docs/package.json']) assert.deepStrictEqual(kinds([f]), { models: false, content: false });
});
test('網站更新：看得到新版本字才算；一直是舊的就紅', async () => {
  let t = 0;
  let n = 0;
  const base = { name: 'main', version: 'v2', repo: 'o/p', token: 'x', now: () => t, sleep: async (s) => { t += s * 1000; } };
  let posts = 0;
  const get = (from) => async (u, o) => (o.method === 'POST' ? (posts++, { status: 201 }) : { ok: true, text: async () => (++n >= from ? 'v2' : 'v1') });
  const ok = await live({ ...base, get: get(4) });
  assert.deepStrictEqual([ok.ok, ok.asked, ok.seconds, ok.url, posts], [true, '網站自己重建', 30, 'https://o.github.io/p/preview/main/', 0]);
  n = 0;
  const slow = await live({ ...base, get: get(25) });
  assert.deepStrictEqual([slow.ok, slow.asked, posts], [true, '要求重建 HTTP 201', 1]);
  assert.strictEqual((await live({ ...base, get: get(Infinity) })).ok, false);
  assert.strictEqual(posts, 2);
});
test('經典版：相同、只改文件、改到模型', () => {
  assert.strictEqual(summarize(sha, []).result, 'success');
  assert.strictEqual(summarize('x', ['docs/a.md']).result, 'success');
  assert.strictEqual(summarize('x', ['assets/yamato.glb', 'docs/a.md']).result, 'changed');
});
test('只動沉沒的物理，也要跑模型檢查', () => {
  for (const f of ['engine/ship/flood/phys.js', 'engine/ship/flood/accept.mjs']) assert.deepStrictEqual(kinds([f]), { models: true, content: false });
  assert.deepStrictEqual(kinds(['engine/ship/README.md']), { models: false, content: false });
});
