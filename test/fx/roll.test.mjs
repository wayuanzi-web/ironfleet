// 火球的貼圖序列：同一份設定重算一樣、圖和說明對得起來、一格接一格不跳、記憶體開場就要好、拿不到圖就用團塊。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { bytesOf, shrinkOf, KNOTS, ROLLS } from '../../engine/fx/draw/sheets.js';
import { KINDS, simulate } from '../../tools/fx/fireball/bake.mjs';
import { DATA, ROOT, rig } from './rig.mjs';
import { open } from './shoot.mjs';
const TEX = join(ROOT, 'packs/common/fx/tex'), rolls = JSON.parse(readFileSync(join(TEX, 'rolls.json'), 'utf8'));

test('同一份設定算兩次一個位元都不差，用幾個執行緒也一樣', async () => {
  const go = async hands => { const r = await simulate({ ...KINDS.he, sec: 0.25 }, { N: 32, hands }), h = createHash('sha256'); for (const s of r.shots) h.update(Buffer.from(s.buffer, s.byteOffset, s.byteLength)); return h.update(JSON.stringify(r.track)).digest('hex'); };
  const [a, b, c] = [await go(1), await go(1), await go(3)]; assert.equal(a, b); assert.equal(a, c);
});
test('三種火球都有圖、有說明；說明和設定是同一份', () => {
  assert.deepEqual(Object.keys(rolls).sort(), [...ROLLS].sort());
  for (const id of ROLLS) { const r = rolls[id], K = KINDS[id]; assert.deepEqual([r.sec, r.warp], [K.sec, K.warp], `${id} 的設定改過，圖要重算`); assert.equal(r.track.length, KNOTS); for (const [h] of r.track) assert.ok(h > 0); assert.ok(r.track.at(-1)[0] >= r.track[0][0]); assert.ok(r.ref > 0 && r.move > 0); }
  assert.deepEqual(DATA.rolls, rolls);
});
test('相鄰兩格差得不多，最後一格是冷的煙，邊上是空的', async () => {
  for (const id of ROLLS) {
    const W = 512, px = await sharp(join(TEX, rolls[id].files.fire)).resize(W, W * 2, { kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer(), S = W / 8, cell = (f, ch) => { const out = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = px[(ch * W + (f >> 3) * S + y) * W + f % 8 * S + x] / 255; return out; };
    const mean = a => a.reduce((s, v) => s + v, 0) / a.length, gap = (a, b) => mean(a.map((v, i) => Math.abs(v - b[i]))); let most = 0; for (let f = 1; f < 64; f++) most = Math.max(most, gap(cell(f - 1, 1), cell(f, 1)) / mean(cell(f, 1)));
    // 上限 0.35：隨便挑兩格（不相鄰的）差 0.5 以上
    assert.ok(most < 0.35, `${id} 相鄰兩格差 ${most.toFixed(2)}`);
    const first = cell(0, 0), last = cell(63, 0), thick = cell(63, 1); assert.ok(mean(first) > 0.15, `${id} 一開始不夠熱`); let hot = 0; for (let i = 0; i < last.length; i++) hot += last[i] * thick[i]; assert.ok(hot / last.length < 0.02, `${id} 最後還在燒 ${hot / last.length}`);
    for (let f = 0; f < 64; f += 9) { const c = cell(f, 1); for (let i = 0; i < S; i++) assert.ok(Math.max(c[i], c[(S - 1) * S + i], c[i * S], c[i * S + S - 1]) < 0.1, `${id} 第 ${f} 格碰到邊`); }
  }
});
test('一檔一種大小，超過手冊的預設值只列出；沒交圖的時候照舊用團塊', () => {
  assert.deepEqual([4, 1.5, 1, 0.6].map(d => Math.round(bytesOf(shrinkOf(d)) / 1e6)), [52, 13, 13, 3]);
  const r = rig(); r.fx.play('blast.he', [0, 0, 0], { seed: 1 }); r.run(0.2); assert.deepEqual(r.fx.stat.rolls, []); assert.ok(r.fx.stat.bits.live > 10);
});

let w; before(async () => { w = await open({ size: [320, 180] }); }); after(async () => { await w?.close(); });
const page = async (run, arg) => { w.bad.length = 0; const out = await w.page.evaluate(run, arg); assert.deepEqual(w.bad, []); return out; };
test('三種都載得進來；開場以後貼圖張數與記憶體不再增加', async () => {
  const r = await page(async () => { await window.open_({}); const S = window.S, look = () => [S.base.stat.textures, S.base.stat.memory, S.fx.stat.bytes], go = (id, seed) => { S.fx.play(id, [0, 20, 0], { seed }); for (let i = 0; i < 45; i++) S.step(1 / 30, [], 1 / 30, i % 15 !== 14); }; S.eye.far = 120; go('blast.he', 1); const one = look(), rolls = S.fx.stat.rolls; for (const id of ['blast.fuel', 'blast.magazine', 'blast.he', 'blast.fuel']) go(id, 2); return { one, many: look(), rolls, notes: S.notes }; });
  assert.deepEqual([...r.rolls].sort(), ['fuel', 'he', 'powder']); assert.deepEqual(r.many, r.one); assert.deepEqual(r.notes, []);
});
test('連續播放看不出跳格：每 1/120 秒拍一張，亮度變化是平的', async () => {
  const r = await page(async () => {
    await window.open_({}); const S = window.S, c = document.getElementById('c'), k = document.createElement('canvas'); k.width = 160; k.height = 90; const g = k.getContext('2d', { willReadFrequently: true }), grab = () => { g.drawImage(c, 0, 0, 160, 90); return g.getImageData(0, 0, 160, 90).data.slice(); };
    S.eye.at = [0, 60, 0]; S.eye.far = 90; S.fx.play('blast.he', [0, 60, 0], { seed: 5, dose: { medium: 'air' } }); for (let i = 0; i < 12; i++) S.step(1 / 30, [], 1 / 30, true); let was = null; const out = []; for (let i = 0; i < 40; i++) { S.step(1 / 120); const d = grab(); if (was) { let s = 0; for (let j = 0; j < d.length; j += 4) s += Math.abs(d[j] - was[j]) + Math.abs(d[j + 1] - was[j + 1]) + Math.abs(d[j + 2] - was[j + 2]); out.push(s / (160 * 90 * 3)); } was = d; } return out;
  });
  const mid = [...r].sort((a, b) => a - b)[r.length >> 1]; assert.ok(mid > 0.01, '畫面沒有在動'); assert.ok(Math.max(...r) < mid * 2.5 + 0.1, `有一格跳了 ${r.map(v => v.toFixed(2))}`);
});
test('連著三發長得不一樣', async () => {
  const r = await page(async () => { await window.open_({}); const S = window.S, c = document.getElementById('c'), k = document.createElement('canvas'); k.width = 64; k.height = 36; const g = k.getContext('2d', { willReadFrequently: true }), out = []; S.eye.at = [0, 60, 0]; S.eye.far = 70; for (const seed of [1, 2, 3]) { S.fx.clear(); S.fx.play('blast.he', [0, 60, 0], { seed, dose: { medium: 'air' } }); for (let i = 0; i < 15; i++) S.step(1 / 30, [], 1 / 30, i < 14); g.drawImage(c, 0, 0, 64, 36); out.push([...g.getImageData(0, 0, 64, 36).data]); } return out; });
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) { let s = 0; for (let i = 0; i < r[a].length; i++) s += Math.abs(r[a][i] - r[b][i]); assert.ok(s / (64 * 36 * 3) > 3, `第 ${a + 1} 發和第 ${b + 1} 發太像 ${s / (64 * 36 * 3)}`); }
});
