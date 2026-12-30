// 誘爆一座庫，一路查到沉下去。只給測試用
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { read } from './shots.mjs';
const UNITS = new URL('../../packs/pacific/units/', import.meta.url);
/** 內容包裡每一艘有沉沒資料的船；只差代號、數字全同的（同型的年代版本）只留一艘 */
export function fleet() {
  const seen = new Set();
  return fs.readdirSync(UNITS).filter((id) => fs.existsSync(new URL(`${id}/sink.json`, UNITS))).map((id) => read(`../../packs/pacific/units/${id}/sink.json`)).filter((s) => { const { id: _, from: _f, generated: _g, ...n } = s; const k = JSON.stringify(n); return s.magazines.length && !seen.has(k) && seen.add(k); });
}
const FAST = 40;   // 公尺／秒。最快的是炸飛的小碎塊，約 32
export function blast(sink, magazine, hz) {
  const F = makeFlood({ hz }); const s = F.create(sink); for (let n = 0; n < hz; n++) F.step(s, 5000); for (let i = 0; i < 4; i++) F.strike(s, { by: 'bomb', magazine });
  const say = `${sink.id} ${magazine} 每秒 ${hz} 步`; const at = new Map(); let twin = null; let boom = 0;
  for (let n = 0; n < 900 * hz && !s.under; n++) {
    F.step(s, 5000); boom ||= s.S.magN; if (n === 60 * hz) twin = F.restore(JSON.parse(JSON.stringify(F.save(s))), structuredClone(sink));
    if (twin && n > 60 * hz && n <= 120 * hz) { F.step(twin, 5000); if (n % hz === 0) assert.deepEqual(F.pose(twin), F.pose(s), `${say}：存檔讀回`); }
    for (const b of s.S.B) { const y = b.X[1]; assert.ok(Number.isFinite(y + b.V[1] + b.W[0] + b.W[2] + b.q[3]), `${say}：${s.t.toFixed(1)} 秒壞掉`); const y0 = at.get(b.id); if (b.kind !== 'turret' && y0 !== undefined) assert.ok(Math.abs(y - y0) <= FAST / hz, `${say}：${s.t.toFixed(1)} 秒跳 ${y - y0} 公尺`); at.set(b.id, y); }
  }
  assert.ok(boom, `${say}：沒爆`); assert.equal(F.pose(s).state, 'under', `${say}：沒沉到看不見`); assert.equal(JSON.stringify(F.save(F.restore(JSON.parse(JSON.stringify(F.save(s))), sink))), JSON.stringify(F.save(s)));
}
