// 船體 hull.json 只給畫面用的三格（breaches、drops、look）：填滿的收得下，欄位和用它的那一邊相同。寫錯的在 packs/_fake/bad/files.json。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { json } = require('../lib.js');
const S = require('../../../engine/schema/index.js');
const X = require('../../../engine/schema/tables/index.js');
const ROOT = path.join(__dirname, '../../..');
const box = { at: [0, 6, -10], lo: [-1, 5, -11], hi: [1, 7, -9] };
const MORE = {
  breaches: { hole_1: { zone: 'bow', at: [2, 1, -30], dir: [1, 0, 0], size: [3, 2], look: 'hole', when: 0.5, deepM: 0.6 }, tear_1: { zone: 'bridge', at: [0, 6, -10], dir: [0, 1, 0], size: [1, 1], look: 'tear', when: 1, drop: 'mast' } },
  drops: { mast: { zone: 'bridge', nodes: ['drop_mast'], ...box, when: 0.7, pivot: [0, 5, -10], fall: [1, 0, 0], floats: true, kg: 900 } },
  look: {
    grime: 1, seams: 0, deck: 'linoleum', deckTint: [1, 0.9, 0.8], windows: [[9, 10, -30, -25]], windowPitch: [0.56, 0.045], ports: [{ z: [-48, -24], y: 3, every: 2.4, r: 0.2, at: 1, open: true }],
    steelEnds: [-43, 47], joint: -22, cable: 0.8, soot: { top: 13, half: 2.6, z: [-14, 12] },
  },
};
const bad = (h) => S.checkFile('hull', h).report.list.filter((x) => x.level === 'bad');
test('破口、會掉的零件、材質微調：填滿的收得下，沒寫的也收得下', () => {
  const h = json(ROOT, 'packs/_fake/units/dart/hull.json');
  assert.deepEqual([bad(h), bad({ ...h, ...MORE })], [[], []]);
});
test('材質微調的欄位和畫面那一邊的 LookNotes 相同', () => {
  const src = fs.readFileSync(path.join(ROOT, 'engine/base/look/body.js'), 'utf8').match(/@typedef \{\{ (grime.*?) \}\} LookNotes/)[1];
  const top = src.replace(/\{[^}]*\}/g, '');
  const names = (t) => [...t.matchAll(/(\w+)\??:/g)].map((m) => m[1]).sort();
  assert.deepEqual(Object.keys(X.OBJECTS.材質微調).sort(), names(top));
  assert.deepEqual(Object.keys(MORE.look).sort(), names(top));
  const inner = [...src.matchAll(/\{([^}]*)\}/g)].map((m) => names(m[1]));
  assert.deepEqual([Object.keys(X.OBJECTS.舷窗).sort(), Object.keys(X.OBJECTS.燻黑).sort()], inner);
});
