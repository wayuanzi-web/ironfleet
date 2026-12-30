// 兩段的鏈在真的瀏覽器裡：四種組合、兩個角色都打得到第二段；段間的題目問得出來；四種組合抓的程式檔一模一樣（憲法 10：換兵器、開無雙不靠另一套程式）。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { FOUR, LEGS } from './legs.js';
import { open } from './page.mjs';
let browser; const lists = [];
before(async () => { browser = await launch(); }); after(async () => { await browser?.close(); });
const state = (x, s) => x.page.waitForFunction((s) => window.shell?.flow.state === s, s, { timeout: 60000, polling: 100 });
for (const [i, mix] of FOUR.entries()) for (const role of [i % 2 ? 'wing' : 'pilot']) test(`${mix.arms} ${mix.rampage || '不開'}、${role}：打完第一段、選天氣、進第二段`, { timeout: 120000 }, async () => {
  const x = await open(browser, { plain: true, home: true, legs: true });
  try {
    await x.page.evaluate(([pick, role]) => window.app.play(pick, { role }), [{ ...LEGS, ...mix, difficulty: 'normal' }, role]); await state(x, 'fight'); await x.page.evaluate(() => window.shell.go()); await x.page.waitForTimeout(3400);
    for (let k = 0; k < 20 && await x.page.evaluate(() => window.shell.flow.run.path.length === 1 && window.shell.flow.state === 'fight'); k++) await x.page.evaluate(() => window.frames(1));
    const fog = x.page.getByText('起霧', { exact: true }); await fog.waitFor({ timeout: 20000 }); assert.equal(await x.page.getByText('下一段的天氣').count(), 1); await fog.click();
    await x.page.waitForFunction(() => window.shell.flow.run.path.length === 3 && window.shell.flow.state === 'fight', null, { timeout: 60000, polling: 100 }); await x.page.evaluate(() => window.shell.go()); await x.page.waitForTimeout(3400); await x.run(1);
    const got = await x.page.evaluate(() => { const f = window.shell.flow, s = f.battle.snapshot(), u = s.units.get(s.player.unit); return { path: f.run.path.map((p) => p.seg ?? p.picked), role: f.run.path[2].role, sits: u.group, km: f.place.setup.env.visibilityKm, flag: [...s.units.values()].some((q) => q.group === 'flag'), horde: !!s.rampage, notes: window.shell.notes }; });
    assert.deepEqual(got, { path: ['far', 'haze', 'near'], role, sits: role, km: 12, flag: true, horde: mix.rampage > 0, notes: [] });
    lists.push([...x.code].sort()); assert.deepEqual(x.bad.filter((b) => !/GPU stall|GL Driver|WebGL/.test(b)), []);
  } finally { await x.page.close(); await x.web.close(); }
});
test('四種組合抓的程式檔清單相同', () => { assert.equal(lists.length, 4); assert.ok(lists[0].length > 50, String(lists[0].length)); for (const l of lists) assert.deepEqual(l, lists[0]); });
