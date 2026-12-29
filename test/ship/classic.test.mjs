// 照原樣搬：用經典版自己的數字、每秒 60 次，錄出來的位元組要和經典版一樣。基準是經典版在同一個提交上算出來的，不可以為了變綠改。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makePhysics } from '../../engine/ship/flood/phys.js';
import { record } from '../../engine/ship/flood/record.js';
import { toPhys } from '../../engine/ship/flood/data.js';
import { classic } from './shots.mjs';

const BASE = {
  bb: { hist: 'a94af1fd808fc906', bow2: '6a2a862176e5499e', stern2: 'a6ad7a95c03155d5', one: '6dd8ee0523488f89', keel1: '6d6d09efaf3626cd', keel2: '57d80438770ef420', light: '44a7137ce92ef5e9', mag2: '6326447e48321af9' },
  cv: { cvs: '03efc4229e884461', cvz: 'be9e78034b34a459', cvbow: 'a8861acf6cf8b204', cvside: 'a5bc9ef96ab2ce2d', cvkeel: '8f17b59b2bc510e0', cvgas: 'be8e8aaedefc8c3e', cvlight: '381aedf844b1d82c' },
  dd: { ddh: '90f85360a73b07d3', ddkeel: 'd774b3dc32686695', ddbow: '7466941f0df74beb', ddmag: '3902cd3e7b665585', ddtt: '5cf86c2932c64f68', ddside: '2b7e0ead0062b85e', ddlight: '0ed0314b181cec44' },
};
const hash = (r) => { const h = createHash('sha256'); for (const k of 'PKWG') h.update(Buffer.from(r[k].buffer, r[k].byteOffset, r[k].byteLength)); return h.digest('hex').slice(0, 16); };
for (const [id, list] of Object.entries(BASE)) test(`${id}：每一種情境錄出來和經典版逐位元相同`, () => {
  const s = classic(id); const P = makePhysics(toPhys(s), { hz: 60 }); assert.deepEqual(Object.keys(list).sort(), Object.keys(s.cases).sort());
  for (const [name, want] of Object.entries(list)) { const c = s.cases[name]; assert.equal(hash(record(P, { ...c.o, sweep: 8 }, c.hits, null, 20, 340)), want, name); }   // 經典版的海一律 340 公尺深、觸底 8 秒把船拿掉
});
