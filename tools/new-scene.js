// 新場景：從一張需求表產生替身地形、替身建物與全部接點，格式和正式的一樣。之後換成正式場景只改來源檔，接點名稱不變。
// 用法：node tools/new-scene.js --id example-1944 --pack pacific --needs needs.json --target 5 [--dem]
//   --dem　另外抓公開高度檔（Copernicus 30 公尺）當底；refs.json 要先有 cop 這一筆與它的授權。要別種資料或好幾塊，在需求表寫 sources（格式同 params.json）
// 已經有 refs.json（史料線查好的）就留著不動；沒有就放一份待填的。已經有場景的檔會停下來，不蓋掉。
'use strict';
const fs = require('fs');
const path = require('path');
const { options, needId, write, main } = require('./new-lib.js');
const B = require('./models/scene/lib/build.js');
const V = require('./models/scene/lib/verify.js');
const { proxy, anchorsText } = require('./models/scene/lib/proxy.js');

function make(root, { id, pack, need, target, dem = false, cut }) {
  const at = B.dirs(root, pack, id);
  const refsFile = path.join(at.src, 'refs.json');
  const has = fs.existsSync(refsFile);
  const refs = has ? JSON.parse(fs.readFileSync(refsFile, 'utf8')) : { schema: 1, id, kind: 'scene', name: id, sources: {}, credits: [], todo: ['出處、當年的圖與授權都還沒查'] };
  // 需求表寫了 sources 就照它抓；沒寫、只加 --dem，用 Copernicus 裁一塊蓋滿全場的
  const r = need.outerRadiusM || need.radiusM; const step = r <= 5000 ? 20 : r <= 20000 ? 40 : 120; const half = Math.ceil(r / step) * step; const n = (2 * half) / step + 1;
  const dems = need.sources || (dem ? [{ id: 'cop', ref: 'cop', file: 'dem-cop.bin', at: [-half, -half], stepM: step, nx: n, ny: n }] : []);
  const D = require('./models/scene/lib/dem.js'); const demFiles = {};
  for (const d of dems) if (!refs.sources?.[d.ref]) throw new Error(`refs.json 還沒有 ${d.ref} 這一筆高度資料的出處與授權，先補再抓`);
  for (const d of dems) demFiles[d.id] = D.pack(D.fetch(need.origin, d, cut));
  const { s, b, guess } = proxy(need, { id, target, refs, dems, demFiles });
  const rel = (d, f) => path.relative(root, path.join(d, f));
  const files = {
    [rel(at.src, 'spec.json')]: B.text(s.spec), [rel(at.src, 'params.json')]: B.text(s.params), [rel(at.src, 'shape.json')]: B.text(s.shape), [rel(at.src, 'layout.json')]: B.text(s.layout), [rel(at.src, 'scatter.json')]: B.text(s.scatter), [rel(at.src, 'licenses.json')]: B.rights({ ...s, refs }, b.files),
    ...(has ? {} : { [rel(at.src, 'refs.json')]: refs }), ...Object.fromEntries(dems.map((d) => [rel(at.src, d.file), demFiles[d.id]])),
    [rel(at.out, 'anchors.json')]: anchorsText(s.anchors), ...Object.fromEntries(Object.entries(b.files).map(([f, v]) => [rel(at.out, f), v])),
  };
  const report = V.all(V.world({ id, params: s.params, anchors: s.anchors, terrain: b.terrain, buffer: b.buffer, seaM: s.params.water.seaM }));
  return { files, guess, bad: Object.entries(report).flatMap(([k, r]) => r.bad.map((x) => `${k}：${x}`)) };
}
module.exports = { make };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { id: '', pack: '', needs: '', target: '', dem: true });
    const id = needId(o.id); const pack = needId(o.pack);
    if (!o.needs) throw new Error('--needs 要寫需求表的檔名');
    const target = Number(o.target);
    if (!(Number.isInteger(target) && target >= 1 && target <= 5)) throw new Error('--target 要寫目標等級 1 到 5');
    const root = process.cwd();
    const r = make(root, { id, pack, need: JSON.parse(fs.readFileSync(o.needs, 'utf8')), target, dem: o.dem });
    console.log(`寫好了：\n${write(root, r.files).join('\n')}`);
    if (r.guess.length) console.log(`\n自動挑位置的接點 ${r.guess.length} 個，待校正：${r.guess.join('、')}`);
    if (r.bad.length) console.log(`\n這幾項比對還沒過，改需求表或來源檔再跑 node tools/models/scene/cli.js build ${id}：\n${r.bad.join('\n')}`);
  });
}
