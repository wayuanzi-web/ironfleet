// 無雙在真的瀏覽器裡：那一條看得到、不擋別的；墜海以後三秒換一架，鏡頭、按鍵、座位照常，存了一份；離開就收乾淨。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { SWARM } from './content.js';
import { open } from './page.mjs';
let browser, x; const ask = (f, a) => x.page.evaluate(f, a);
before(async () => {
  browser = await launch(); x = await open(browser, { plain: true, home: true }); await ask((pick) => window.app.play(pick), SWARM).catch(async (e) => { await x.web.close(); await browser.close(); throw e; });
  await x.page.waitForFunction(() => window.shell?.flow.state === 'fight', null, { timeout: 60000, polling: 200 }).catch((e) => x.bad.push(String(e))); await ask(() => window.shell.go()); await x.page.waitForTimeout(3600);
});
after(async () => { await browser?.close(); await x?.web.close(); });
/** 那一條現在的字與位置 */
const bar = () => ask(() => { const e = [...document.querySelectorAll('[role=status]')].find((d) => d.textContent.includes('剩')); if (!e) return null; const r = e.getBoundingClientRect(), hit = [...document.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((b) => b.dataset.key || b.textContent); return { text: e.innerText.replace(/\s+/g, ' '), hit, right: r.right, bottom: r.bottom }; });

test('那一條：剩幾個；沒連殺、沒下一批的時候不佔位子；不壓到任何一顆鍵', async () => {
  await x.run(0.5); const b = await bar(); assert.equal(b.text.trim(), '剩 25'); assert.deepEqual(b.hit, []);
});
test('墜海：換機的時候沒有單位；三秒後回來，看得到自己、鍵按得到、搖桿有用；存了一份', async () => {
  const got = await ask(async () => {
    const s = window.shell, b = s.flow.battle, saw = [], put = s.flow.keep; let kept = 0; s.flow.keep = (...a) => { kept++; return put(...a); };
    for (let i = 0; i < 400 && b.snapshot().player.unit !== null; i++) { b.act('steer', { as: 'circle', x: 0, y: 0, dir: [0, -0.7, -0.7] }); await window.frames(0.2); } const gone = b.snapshot().player.unit, text = document.querySelector('#r').textContent; const at0 = b.snapshot().t;
    for (let i = 0; i < 60 && b.snapshot().player.unit === null; i++) { s.flow.place.sink.skip?.(); await window.frames(0.1); saw.push(s.flow.state); } await window.frames(0.3); s.frame(0.02);
    const snap = b.snapshot(), u = snap.units.get(snap.player.unit), cam = s.base.view.cam.position, far = Math.hypot(cam.x - u.pos[0], cam.y - u.pos[1], cam.z - u.pos[2]), sec = snap.t - at0; for (let i = 0; i < 10; i++) { b.act('steer', { as: 'stick', x: 127, y: 0 }); await window.frames(0.2); } const v = b.snapshot().units.get(snap.player.unit).vel;
    s.flow.keep = put; return { gone, text, back: snap.player.unit, sec, far, why: b.why('drop.main'), side: Math.abs(v[0]), v: Math.hypot(...v), kept, state: s.flow.state };
  });
  assert.equal(got.gone, null); assert.match(got.text, /換下一架/); assert.ok(got.back > 0); assert.ok(got.sec >= 2.9 && got.sec < 4.5, String(got.sec)); assert.ok(got.far < 60, `鏡頭離自己 ${got.far} 公尺`); assert.equal(got.why, ''); assert.ok(got.side > 5 && got.v > 150, JSON.stringify(got)); assert.equal(got.kept, 1); assert.equal(got.state, 'fight');
});
test('打一陣子：連殺與下一批出得來；離開以後那一條不留', async () => {
  let text = ''; for (let i = 0; i < 40 && !(/下一批/.test(text) && /連殺/.test(text)); i++) { await ask(async () => { const s = window.shell, b = s.flow.battle; b.act('target.next'); b.act('drop.main'); s.flow.place.sink.skip?.(); await window.frames(1); s.frame(0.02); }); const b = await bar(); text += b?.text ?? ''; if (b) assert.deepEqual(b.hit, []); }
  assert.match(text, /連殺 \d/); assert.match(text, /下一批(待命| \d+ 秒)/); await ask(() => window.shell.flow.quit()); await ask(() => { window.shell.frame(0.02); }); assert.equal(await bar(), null);
});
test('整頁沒有紅字', () => assert.deepEqual(x.bad.filter((b) => !/GPU stall|GL Driver|WebGL/.test(b)), []));
