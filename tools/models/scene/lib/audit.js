// 一個場景交件前要過的全部檢查：格式、重做逐位元相同、分塊的交界、授權登記、六項比對。
// 1、4、5 三項要和主線上那一份比；讀不到主線（內容檢查那個工作只抓最新一筆）時會寫出來，由 tools/models/scene/test/repo.test.js 在完整的 repo 補比。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const B = require('./build.js');
const V = require('./verify.js');
const licenses = require('../../../check/licenses.js');

const SEAM = 1; // 公尺；設計書二第 9 節
// 和分支分出去的那一點比，不是主線最新的那一點：落後主線的分支，主線後來凍結的接點不算它解凍。
// GitHub 檢查的是併進主線以後的樣子，那時分出去的點就是主線最新的一點。找不到分出去的點（歷史不完整）就照舊直接和主線比
function basePoint(root, ref) { try { return execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || ref; } catch { return ref; } }
function atBase(root, ref, file) { try { return execFileSync('git', ['show', `${ref}:${file}`], { cwd: root, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } }
const hasBase = (root, ref) => { try { execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { cwd: root, stdio: 'ignore' }); return true; } catch { return false; } };
// 主線上那一份組成 world；主線還沒有這個場景就回傳 null
function baseWorld(root, ref, { pack, id }) {
  const get = (f) => atBase(root, ref, `packs/${pack}/${f}`);
  const [t, a, h, p] = [get(`terrain/${id}/terrain.json`), get(`terrain/${id}/anchors.json`), get(`terrain/${id}/height.bin`), get(`models/scene/${id}/params.json`)];
  if (!t || !a || !h || !p) return null;
  const params = JSON.parse(p);
  return V.world({ id, params, anchors: JSON.parse(a), terrain: JSON.parse(t), buffer: new Uint8Array(h).buffer, seaM: params.water.seaM });
}
function campaigns(root) {
  const packs = path.join(root, 'packs');
  return fs.readdirSync(packs).flatMap((k) => { const d = path.join(packs, k, 'campaigns'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => ({ file: `packs/${k}/campaigns/${f}`, json: JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) })) : []; });
}
function one(root, s, { ref = 'origin/main', book = licenses.register(root), wars = campaigns(root) } = {}) {
  const src = B.load(root, s.pack, s.id);
  const early = B.check(src);
  if (early.length) return { bad: early, notes: [] };
  const b = B.build(src);
  const { out, src: dir } = B.dirs(root, s.pack, s.id);
  const bad = []; const notes = [];
  for (const [f, v] of Object.entries(b.files)) { const file = path.join(out, f); if (!fs.existsSync(file)) bad.push(`少了 ${f}，跑 cli.js build ${s.id}`); else if (!fs.readFileSync(file).equals(v)) bad.push(`${f} 和來源重做的不一樣，跑 cli.js build ${s.id}（不要手改產物）`); }
  if (b.gap.d > SEAM) bad.push(`兩塊高度的交界差 ${b.gap.d.toFixed(2)} 公尺（在 ${b.gap.at.join('、')}），最多 ${SEAM} 公尺`);
  const assets = [path.join(out, 'height.bin'), path.join(out, 'ground.png'), ...(src.params.sources || []).map((d) => path.join(dir, d.file))];
  for (const f of assets.filter((x) => fs.existsSync(x))) { const e = book.get(licenses.sha(fs.readFileSync(f))); const why = e ? licenses.flaw(e) : '沒有登記'; if (why) bad.push(`${path.basename(f)} 的授權：${why}`); }
  const now = V.world({ id: s.id, params: src.params, anchors: src.anchors, terrain: b.terrain, buffer: b.buffer, seaM: src.params.water.seaM });
  const before = hasBase(root, ref) ? baseWorld(root, basePoint(root, ref), s) : null;
  if (!hasBase(root, ref)) notes.push('讀不到主線，接點前後、高度前後、看不看得到三項這裡沒比');
  for (const [k, r] of Object.entries(V.all(now, { before, campaigns: wars }))) { bad.push(...r.bad.map((x) => `${k}：${x}`)); notes.push(...r.notes.map((x) => `${k}：${x}`)); }
  return { bad, notes };
}
function audit(root, o = {}) {
  const l = B.list(root).filter((s) => !o.ids?.length || o.ids.includes(s.id)); const out = { bad: [], notes: [] };
  if (!l.length) return out;
  const shared = { book: licenses.register(root), wars: campaigns(root), ...o };
  for (const s of l) { const r = one(root, s, shared); for (const k of ['bad', 'notes']) out[k].push(...r[k].map((x) => `場景 ${s.id}：${x}`)); }
  return out;
}
module.exports = { audit, one, baseWorld };
