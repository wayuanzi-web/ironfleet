// drop-sink 開頭的測試共用的：真的模型資料的複本、比對用的函式。從 drop-sink.test.mjs 逐字搬來（00-check-time）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { classify } from '../../models/lib/classify.mjs';
import { find, triangles } from '../../models/lib/doc.mjs';
import { inspect } from '../../models/lib/inspect/checks.mjs';
import { read } from '../../models/lib/process.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
export const BIG = 'pacific.yamato-1945'; export const SHO = 'pacific.shokaku-1944-06'; export const ZUI = 'pacific.zuikaku-1944-10'; export const ZERO = 'pacific.a6m5'; export const KAGE = 'pacific.kagero-1945'; export const YAHA = 'pacific.yahagi-1945';
export const FUNNEL = { zone: 'mid', pick: [{ x: [-5, 5], y: [16.4, 31.5], z: [14, 31] }], pivot: [0, 17, 22], fall: [1, 0, 0] }; export const TOP = { zone: 'bridge', pick: [{ x: [-8, 8], y: [35.1, 46], z: [-3, 12] }] };
export const ISLAND = { island: { zone: 'bridge', pick: [{ x: [9, 17], y: [15.3, 40], z: [-50, -32] }] } }; export const LAMP = [{ id: 'radar-x', part: 'jp-radar-22', at: [0, 31.35, 22], why: '測試', src: '測試', conf: '低' }];
export const PLANE = { tank: { zone: 'body', pick: [{ x: [-0.5, 0.5], y: [-1.4, -0.4], z: [-2.5, 1] }], floats: true } };
export function real(t) { // 整份模型資料的複本，隨便改
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'real-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.cpSync(path.join(ROOT, 'packs'), path.join(dir, 'packs'), { recursive: true }); fs.cpSync(path.join(ROOT, 'tools/models'), path.join(dir, 'tools/models'), { recursive: true }); fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  // 比的是「本來沒寫、加上去」：複本裡先把模型自己已經寫好的破口、會掉的零件、近景分段拿掉（切口會多出三角形，圈走的零件不切，數量就對不起來）
  for (const e of new Repo(dir).models.values()) for (const n of ['patch.json', 'params.json']) { const f = path.join(e.dir, n); if (!fs.existsSync(f)) continue; const p = readJson(f); for (const x of [p, ...(Array.isArray(p.steps) ? p.steps : [])]) { delete x.breaches; delete x.drops; } delete p.closeCuts; writeJson(f, p); }
  const at = (ref) => { const e = new Repo(dir).models.get(ref); return e.dir; }; const build = async (ref, opt = {}) => { const R = new Repo(dir); return buildAny(R, R.models.get(ref), { out: path.join(dir, 'out'), force: true, ...opt }); };
  const drops = (ref, D) => { const f = path.join(at(ref), 'patch.json'); const p = readJson(f); p.steps.find((s) => s.do === 'anchors').drops = D; writeJson(f, p); }; return { dir, at, build, drops, look: async (ref, r) => { const R = new Repo(dir); return inspect(R, R.models.get(ref), r, { out: path.join(dir, 'out') }); } };
}
export const layer = (r, l) => read(r.files.get(l.file)); export const near = (r) => layer(r, r.index.layers.near); export const text = (x) => JSON.stringify(x, null, 1);
// 沉沒資料與分區資料逐字相同，只准差 from（記的是來源寫法）和多出來的 drops
export function still(a, b, what) {
  const [x, y] = [a, b].map((r) => structuredClone(r.units[0])); for (const u of [x, y]) { delete u.sink?.from; delete u.hull.from; } assert.ok(Object.keys(y.hull.drops).length); delete x.hull.drops; delete y.hull.drops;
  assert.equal(text(y.sink), text(x.sink), `${what}：沉沒資料變了`); assert.equal(text(y.hull.outline), text(x.hull.outline), `${what}：船形變了`); assert.equal(text(y.hull), text(x.hull), `${what}：分區資料變了`); assert.deepEqual(b.meta.size, a.meta.size); assert.equal(b.meta.tris.LOD0, a.meta.tris.LOD0); assert.deepEqual(b.rules.bad, a.rules.bad);
}
export function same(a, b, what) { // 本來沒寫、加上去：比對只列「多了一件」
  still(a, b, what); const c = classify({ ...a.units[0], meta: a.meta }, { ...b.units[0], meta: b.meta }); assert.deepEqual([...new Set(c.items.map((i) => i.text.replace(/多了 .*/, '多了')))], ['會掉的零件 多了'], what); assert.equal(c.kind, 'minor');
}
// 細節零件平常在擺放表裡，不算進船形、大小、塗裝座標；寫進 items 搬出來以後也不可以算進去
export const PIPE = [{ x: [-1.6, 1.6], y: [4.3, 13], z: [0.4, 5.3] }]; export const put = (w, ref, level, list) => { fs.mkdirSync(path.join(w.at(ref), 'detail'), { recursive: true }); writeJson(path.join(w.at(ref), `detail/${level}.json`), list.map((x) => ({ why: '測試', src: '測試', conf: '低', ...x }))); const s = path.join(w.at(ref), 'spec.json'); writeJson(s, { ...readJson(s), level: Math.max(level, readJson(s).level) }); };
