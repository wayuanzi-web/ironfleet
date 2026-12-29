// 要真的瀏覽器才驗得到的：著色器編得過、同種子同一張圖、水白地棕、同時演很多個不會多畫幾次。畫面用軟體算，速度不代表手機。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './shoot.mjs';
let w;
before(async () => { w = await open({ size: [320, 180] }); await w.page.evaluate(SETUP); });
after(async () => { await w?.close(); });
const page = async (run, arg) => { w.bad.length = 0; const out = await w.page.evaluate(run, arg); assert.deepEqual(w.bad, []); return out; };
/** 在頁面裡讀一塊的平均顏色（0–255）：剛畫完就讀，畫布還沒被清掉 */
const SETUP = async () => {
  window.read = (S, x, y, r) => { const c = document.getElementById('c'), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); S.step(1e-4); g.drawImage(c, 0, 0); const d = g.getImageData(Math.round(c.width * x - r), Math.round(c.height * y - r), r * 2, r * 2).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] * 4 / d.length; return s; };
  window.shot = S => { S.step(1e-4); return document.getElementById('c').toDataURL(); };
  window.go = (S, sec) => { for (let i = 0, n = Math.round(sec * 30); i < n; i++) S.step(1 / 30, [], 1 / 30, i < n - 1); };
};

test('95 個在海上各畫一次：著色器編得過，沒有任何錯誤或警告', async () => {
  const out = await page(async () => { await window.open_({}); const S = window.S, dead = []; S.eye.far = 120; for (const id of Object.keys(S.D.table)) { S.fx.clear(); S.fx.play(id, [0, 20, 0], { seed: 3 }); let most = 0; for (let i = 0; i < 40; i++) { S.step(1 / 30, [], 1 / 30, i !== 4 && i !== 39); most = Math.max(most, S.fx.cost.draws); } if (!most) dead.push(id); } return { dead, notes: S.notes }; });
  assert.deepEqual(out, { dead: [], notes: [] });
});
test('同一個種子，兩次重開，畫面一個像素都不差；換種子就不同', async () => {
  const [a, b, c] = await page(async () => { const out = []; for (const seed of [7, 7, 8]) { await window.open_({}); const S = window.S; S.eye.far = 100; S.fx.play('blast.torpedo', [0, 0, 0], { seed }); window.go(S, 1); out.push(window.shot(S)); } return out; });
  assert.ok(a.length > 5000); assert.ok(a === b, '兩次不一樣'); assert.ok(a !== c, '換了種子還是一樣');
});
test('同一顆炸彈：打在海裡是白的水，打在地上是棕的土', async () => {
  const go = (land, medium, mat) => page(async ({ land, medium, mat }) => { await window.open_({ land }); const S = window.S, x = land ? 150 : 0, z = land ? -120 : 0, y = land ? S.ground(x, z) : 0; S.eye.at = [x, y + 12, z]; S.eye.far = 110; const before = window.read(S, 0.5, 0.5, 4); S.fx.play('blast.he', [x, y, z], { seed: 7, dose: { medium, mat } }); window.go(S, 1.6); return { before, now: window.read(S, 0.5, 0.5, 4) }; }, { land, medium, mat });
  const sea = await go(false, 'surface', 'water'), soil = await go(true, 'ground', 'soil');
  assert.ok(Math.min(...sea.now) > 150, `水柱不夠白 ${sea.now}`); assert.ok(Math.max(...sea.now) - Math.min(...sea.now) < 25, `水柱有顏色 ${sea.now}`); assert.ok(sea.now[0] > sea.before[0] + 60);
  assert.ok(soil.now[0] > soil.now[1] * 1.1 && soil.now[1] > soil.now[2] * 1.05, `土不是棕的 ${soil.now}`); assert.ok(soil.now[2] < 150, `土太亮 ${soil.now}`);
});
test('同時演 60 個：多畫幾次在那一檔的預算裡，圖形與貼圖的數量不再增加；收掉以後回到原來', async () => {
  const r = await page(async () => {
    await window.open_({}); const S = window.S; S.eye.far = 600; const look = () => { const { draws, geometries, textures } = S.base.stat; return { draws, geometries, textures }; }; S.step(1 / 60); const none = look(), ids = ['blast.he', 'fire.ship', 'blast.torpedo', 'trail.rocket', 'splash.shell', 'blast.flak'];
    S.fx.play('blast.he', [0, 0, 0], { dose: { medium: 'skin', mat: 'steel' } }); window.go(S, 0.2); const one = look(); for (let i = 0; i < 60; i++) S.fx.play(ids[i % 6], [(i % 10) * 60 - 300, 5, -Math.floor(i / 10) * 80], { seed: i }); window.go(S, 0.5); const many = look(), stat = S.fx.stat; S.fx.clear(); S.step(1 / 60); return { none, one, many, off: look(), stat, budget: S.tier.draws };
  });
  assert.ok(r.many.draws <= r.none.draws + r.budget, JSON.stringify(r)); assert.deepEqual([r.many.geometries, r.many.textures], [r.one.geometries, r.one.textures], JSON.stringify(r)); assert.equal(r.off.draws, r.none.draws, JSON.stringify(r)); assert.ok(r.stat.live >= 25, JSON.stringify(r.stat));
});
test('關掉再開三次，顯示卡記憶體不會越來越多', async () => { const n = await page(async () => { const out = []; for (let i = 0; i < 3; i++) { await window.open_({}); window.S.fx.play('blast.he', [0, 0, 0]); window.go(window.S, 0.2); out.push([window.S.base.stat.geometries, window.S.base.stat.textures, window.S.base.stat.memory]); } return out; }); assert.deepEqual(n[1], n[0]); assert.deepEqual(n[2], n[0]); });
for (const [tier, budget] of [['unlimited', 26], ['fine', 22], ['standard', 18], ['low', 9]]) test(`${tier} 檔：最多多畫 ${budget} 次；60 個和 240 個畫的次數相同`, async () => {
  const r = await page(async tier => {
    await window.open_({ tier }); const S = window.S; S.eye.far = 600; S.step(1 / 60); const none = S.base.stat.draws, ids = ['blast.he', 'fire.ship', 'blast.torpedo', 'trail.rocket', 'splash.shell', 'blast.flak', 'debris.steel', 'smoke.column'], out = { none, budget: S.tier.draws };
    for (const n of [60, 240]) { S.fx.clear(); for (let i = 0; i < n; i++) S.fx.play(ids[i % ids.length], [(i % 20) * 30 - 300, 5, -Math.floor(i / 20) * 40], { seed: i }); window.go(S, 0.5); out[n] = S.base.stat.draws; out[`live${n}`] = S.fx.stat.live; }
    return out;
  }, tier);
  assert.equal(r.budget, budget); assert.ok(r[60] > r.none && r[60] <= r.none + budget, JSON.stringify(r)); assert.equal(r[240], r[60], JSON.stringify(r)); assert.ok(r.live240 > r.live60 * 2, JSON.stringify(r));
});
