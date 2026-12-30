// 真的瀏覽器裡：首頁 → 戰役頁 → 選進場 → 開打 → 回時間線 → 接著打；三種螢幕、三種字級都按得到
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { LANG, openPage, pack } from './front-page.mjs';
import { open } from './page.mjs';
/** @type {import('playwright').Browser} */ let browser;
before(async () => { browser = await launch(); }); after(async () => { await browser?.close(); for (const w of web) await w.close(); });
/** 假戰役沒有寫的幾句 */ const WORDS = { ...LANG, 'alpha-1944.title': '假的場', 'challenge.low-cloud': '低雲' }, TASK = { text: { text: 'ui.as-is', args: { s: '任務設定' } }, note: { text: 'ui.as-is', args: { s: '低雲・白天' } } };
/** 壞在半路也要關，不然測試停不下來 */ const web = [], page = async (/** @type {any} */ o) => { const x = await openPage(browser, { campaigns: { [Y]: pack(Y), [A]: pack(A) }, list: LIST, lang: WORDS, ...o }); web.push(x.web); return x; };
const Y = 'pacific.yamato-1945', A = '_fake.alpha-1944', clean = (bad) => bad.filter((b) => !/GPU stall|GL Driver|WebGL/.test(b));
const LIST = { chapters: [{ id: 'x', scenes: [{ campaign: Y, scene: '10甲', text: 'yamato-1945', card: 'yamato-1945', date: '1945-04-07', arms: ['historic', 'breakthrough'], making: ['historic'] }, { campaign: A, scene: '1甲', text: 'alpha-1944', date: '1944-01-01', arms: ['historic', 'breakthrough'], fictional: true }, { campaign: 'x.y', scene: '1', text: 'alpha-1944', date: '1944-10-25', arms: ['breakthrough'], wip: true }] }] };
/** 看得到的鈕：太小的、被別的蓋住的、超出畫面的、字被切掉的 */
const faults = () => {
  const out = [], top = [...document.querySelectorAll('#r [role=dialog]')].at(-1) ?? document.querySelector('#r'), all = [...top.querySelectorAll('button')].filter((b) => b.offsetParent && b.getClientRects().length), W = innerWidth, H = innerHeight;
  for (const b of all) {
    const r = b.getBoundingClientRect(), name = b.dataset.key ?? b.textContent, line = b.closest('.pf-line'); if (r.width < 43.5 || r.height < 43.5) out.push(`太小 ${name} ${r.width}×${r.height}`);
    if (line && r.right > W) continue; if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(`超出 ${name}`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !b.contains(hit)) out.push(`蓋住 ${name}`); if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push(`字切掉 ${name}`);
  }
  return out;
};

for (const [width, height] of [[667, 375], [844, 390], [1180, 820]]) test(`${width}×${height}：三種字級，首頁、戰役頁、掛載都按得到、不重疊、字不切掉`, async () => {
  for (const font of ['s', 'l', 'xl']) {
    const x = await page({ size: { width, height }, set: { view: { font } }, task: TASK }); const at = `${font} `;
    assert.deepEqual(await x.page.evaluate(faults), [], `${at}首頁`); await x.tap(`${A}/1甲`); await x.page.waitForSelector('.pf-two'); assert.deepEqual(await x.page.evaluate(faults), [], `${at}戰役頁`);
    await x.tap('load'); assert.deepEqual(await x.page.evaluate(faults), [], `${at}掛載`); await x.tap('close'); await x.tap('rampage:3'); await x.tap('level:hard'); assert.deepEqual(await x.page.evaluate(faults), [], `${at}選了無雙`); await x.tap('go'); const [order] = await x.page.evaluate(() => window.orders); assert.deepEqual([order.pick.rampage, order.pick.difficulty, order.crew.role], [3, 'hard', 'pilot']);
    assert.deepEqual(await x.page.evaluate(() => window.missed), [], at); assert.deepEqual(clean(x.bad), []); await x.page.close();
  }
});

test('不能按的說原因；選過的下次還在', async () => {
  const x = await page({}); const said = () => x.page.locator('.pf-say').textContent();
  await x.tap('x.y/1', true); assert.equal(await said(), LANG['ui.front.wip.scene']); await x.tap('now'); await x.page.waitForSelector('.pf-two'); await x.tap('arms:historic', true); assert.equal(await said(), LANG['ui.front.wip.why']);
  await x.tap('back'); await x.tap(`${A}/1甲`); await x.page.waitForSelector('.pf-two'); await x.tap('arms:historic'); await x.tap('level:easy'); await x.tap('back'); await x.tap(`${A}/1甲`); await x.page.waitForSelector('.pf-two');
  assert.deepEqual(await x.page.evaluate(() => { const p = window.save.progress().picks['_fake.alpha-1944']; return [p.arms, p.level]; }), ['historic', 'easy']); assert.deepEqual(clean(x.bad), []);
});

test('一整圈：選好、出擊、選進場、打、回時間線、接著打、結算、換武器再打', async () => {
  const x = await open(browser, { plain: true, home: true, size: { width: 667, height: 375 } }); web.push(x.web); const p = x.page, tap = (k) => p.locator(`#r [data-key="${k}"]`).last().click({ timeout: 5000 }), fight = () => p.waitForFunction(() => shell.flow.state === 'fight', null, { timeout: 40000, polling: 100 });
  await tap('now'); await p.waitForSelector('.pf-two'); await tap('role:wing'); await tap('level:easy'); await tap('go'); await p.waitForSelector('[data-key="high"]'); await tap('high'); await fight();
  const run = await p.evaluate(() => shell.flow.run); assert.equal(run.path[0].picked, 'high'); assert.equal(run.path[1].role, 'wing'); assert.deepEqual(run.path[1].assists, ['pullup.auto', 'deck.assist', 'flak.friendly']); assert.equal(await p.evaluate(() => app.front.el.offsetParent), null, '打的時候首頁藏起來');
  await p.waitForTimeout(3500); await p.evaluate(() => window.frames(2)); const step = await p.evaluate(() => shell.flow.battle.snapshot().step); await p.evaluate(() => shell.pause()); await tap('home'); await p.waitForSelector('[data-key="resume"]'); assert.equal(await p.evaluate(() => shell.flow.state), 'idle');
  await tap('resume'); await fight(); assert.equal(await p.evaluate(() => shell.flow.battle.snapshot().step), step); assert.equal(await p.evaluate(() => shell.flow.run.path[1].role), 'wing');
  await p.waitForTimeout(3500); await p.evaluate(async () => { shell.flow.leave(); for (let i = 0; i < 40 && shell.flow.state !== 'result'; i++) await window.frames(1); }); await p.waitForFunction(() => shell.flow.state === 'result', null, { timeout: 20000, polling: 100 });
  await p.getByRole('button', { name: LANG['result.swap'] ?? '換武器再打' }).click(); await p.waitForSelector('.pf-two'); assert.equal(await p.evaluate(() => app.save.progress().picks['_trial.first'].role), 'wing', '角色不變'); await tap('back'); await p.waitForSelector('[data-key="now"]'); assert.equal(await p.locator('[data-key="resume"]').count(), 0, '打完的不出「接著打」');
  assert.deepEqual(clean(x.bad), []); assert.deepEqual(await p.evaluate(() => shell.notes), []);
});
