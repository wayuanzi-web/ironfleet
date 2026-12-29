// 假內容包的場景要的兩個檔：height.bin（一座長 360、寬 240 公尺的小島）與 ground.png。算式就是來源，不手改產物。
// 用法：node tools/check/format/fake-terrain.js　　重新產生 packs/_fake/terrain/*/ 的這兩個檔
'use strict';
const fs = require('fs');
const path = require('path');
const png = require('../../models/scene/lib/png.js');

const DIR = 'packs/_fake/terrain';
const SCALE = 0.05;
/** 公尺，海面是 0。中間 8 公尺高，岸線在東西 180、南北 120，外面最深 30 */
const heightAt = (e, n) => Math.max(-30, 8 * (1 - (e / 180) ** 2 - (n / 120) ** 2));
const PALETTE = { seabed: [40, 70, 90], sand: [214, 196, 150], rock: [120, 116, 110] };
const kindAt = (h) => (h < -1 ? 'seabed' : h < 4 ? 'sand' : 'rock');

function build(info) {
  const blocks = [...info.height, ...(info.outer ? [info.outer.height] : [])];
  const height = Buffer.alloc(blocks.reduce((n, b) => Math.max(n, b.offset + b.bytes), 0));
  for (const b of blocks) for (let j = 0; j < b.ny; j++) for (let i = 0; i < b.nx; i++) height.writeInt16LE(Math.round((heightAt(b.at[0] + i * b.stepM, b.at[1] + j * b.stepM) - (b.baseM ?? 0)) / (b.scaleM ?? SCALE)), b.offset + (j * b.nx + i) * 2);
  // 一格一個號碼，第一列在最北
  const n = (info.radiusM * 2) / info.groundM;
  const ids = info.ground.map((g) => g.id);
  const cells = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells[j * n + i] = ids.indexOf(kindAt(heightAt((i + 0.5) * info.groundM - info.radiusM, info.radiusM - (j + 0.5) * info.groundM)));
  return { 'height.bin': height, 'ground.png': png.write(n, n, cells, ids.map((id) => PALETTE[id])) };
}
/** 每一個假場景要有的檔：[路徑, 內容] */
const files = (root) => fs.readdirSync(path.join(root, DIR)).sort().flatMap((id) => Object.entries(build(JSON.parse(fs.readFileSync(path.join(root, DIR, id, 'terrain.json'), 'utf8')))).map(([f, b]) => [`${DIR}/${id}/${f}`, b]));
module.exports = { files, heightAt };
if (require.main === module) for (const [f, b] of files(process.cwd())) { fs.writeFileSync(f, b); console.log(f, b.length); }
