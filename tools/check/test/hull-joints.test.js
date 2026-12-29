'use strict';
// 設計書二附錄 A〔關節〕那張表，和模型管線真的產生的 hull.json 對得上。1-2 的 engine/schema/ 接手以前先用這一條，接手就刪
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../../..');
const BOOK = path.join(ROOT, 'docs/plans/08-content-format.md');
const skip = !fs.existsSync(BOOK) && '設計書已經搬走';

/** 表 → 格名：{ type, must } */
function table(name) {
  const part = fs.readFileSync(BOOK, 'utf8').split(`**〔${name}〕**`)[1].split('\n**〔')[0];
  return new Map([...part.matchAll(/^\| `(\w+)` \| ([^|]+) \| (必|選)[^|]*\|/gm)].map((m) => [m[1], { type: m[2].replace(/`/g, '').trim(), must: m[3] === '必' }]));
}
const num = Number.isFinite;
const fits = (type, v) => (type === '真假' ? typeof v === 'boolean' : type === '字串' ? typeof v === 'string' : type.startsWith('[') ? Array.isArray(v) && v.length === 3 && v.every(num) : type.startsWith('弧度') && num(v));
function odd(joints) {
  const T = table('關節');
  return Object.entries(joints).flatMap(([id, j]) => [
    ...Object.entries(j).filter(([k, v]) => !T.has(k) || !fits(T.get(k).type, v)).map(([k]) => `${id}.${k}`),
    ...[...T].filter(([k, f]) => f.must && !(k in j)).map(([k]) => `${id} 少 ${k}`),
  ]);
}
const turn = { at: [0, 1, 0], axis: [0, 1, 0], min: -1.5, max: 1.5, rate: 0.05 };

test('關節：會轉的、會滑的都收；slide 只能是真假，表裡沒有的格不收', { skip }, () => {
  assert.deepStrictEqual(odd({ T1: turn, canopy: { at: [0, 1, 0], axis: [0, 0, 1], min: 0, max: 0.9, rate: 0.6, slide: true } }), []);
  assert.deepStrictEqual(odd({ a: { ...turn, slide: 'yes' }, b: { ...turn, slid: true }, c: { at: [0, 0, 0], axis: [0, 1, 0], max: 1 } }), ['a.slide', 'b.slid', 'c 少 min']);
});
test('關節：主線上每一份 hull.json 都對得上這張表', { skip }, () => {
  const files = execFileSync('git', ['ls-files', 'packs/*/hull.json'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of files) assert.deepStrictEqual(odd(JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).joints ?? {}), [], f);
});
