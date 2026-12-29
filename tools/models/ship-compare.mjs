#!/usr/bin/env node
// 用 Blender 腳本重建一艘船的三個檔（平常版、近景、殘骸），和存好的基準比。改建模腳本時用，說明在 docs/howto/models/ship-script.md。
//   node tools/models/ship-compare.mjs <模型資料夾> <輸出資料夾> [game close wreck]   重建並比對；差在哪一片網格會列出來
//     --save     把這一次的結果存成新的基準（外形真的要改時才用，改前改後的圖一起附）
//     --shots <另一份輸出資料夾>   兩份各拍 8 個角度，列出差多少
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { textureCompress, meshopt } from '@gltf-transform/functions';
import { Logger } from '@gltf-transform/core';
import sharp from 'sharp';
import { io, jsonOf, MeshoptEncoder } from './lib/doc.mjs';
import { canon, readJson, sha, writeJson } from './lib/util.mjs';
const HERE = new URL('.', import.meta.url).pathname; export const KINDS = ['game', 'close', 'wreck'];

// 結束時 Blender 會當掉（代碼 139）是正常的：只看檔案有沒有出來
export function build(dir, out, kind) {
  const py = process.env.MODELS_PYTHON; if (!py) throw new Error('先跑 tools/models/lib/setup-blender.sh，再把 MODELS_PYTHON 指到它印出來的路徑');
  const to = path.join(out, kind); fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true }); const file = path.join(to, 'ship.glb');
  return new Promise((ok, no) => { const p = spawn(py, ['-I', path.join(HERE, 'lib/ship.py'), dir, file, kind]); let log = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log += d; }); p.on('error', no); p.on('close', () => { fs.writeFileSync(path.join(to, 'log.txt'), log); if (fs.existsSync(file)) ok(file); else no(new Error(`${kind} 沒有做出來：\n${log.slice(-1500)}`)); }); });
}
// 一個 .glb 的樣子：每一片網格的三角形數、外框、內容雜湊；每個節點的位置與附加資料；材質
export function look(glb) {
  const j = jsonOf(glb); const bin = glb.subarray(28 + glb.readUInt32LE(12)); const view = (a) => { const v = j.bufferViews[j.accessors[a].bufferView]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
  const box = (list, f, k) => [0, 1, 2].map((i) => Number(f(...list.map((a) => j.accessors[a][k][i])).toFixed(3))); const up = {}; (j.nodes || []).forEach((n) => (n.children || []).forEach((c) => { up[c] = n.name; }));
  const meshes = Object.fromEntries(j.meshes.map((m) => { const pos = m.primitives.map((p) => p.attributes.POSITION); const all = m.primitives.flatMap((p) => [...Object.values(p.attributes), ...(p.targets || []).flatMap((t) => Object.values(t)), p.indices]); return [m.name, { tris: m.primitives.reduce((t, p) => t + j.accessors[p.indices].count / 3, 0), lo: box(pos, Math.min, 'min'), hi: box(pos, Math.max, 'max'), mats: m.primitives.map((p) => j.materials[p.material].name), hash: sha(Buffer.concat(all.map(view)), 16) }]; }));
  const nodes = Object.fromEntries(j.nodes.map((n, i) => [n.name, { parent: up[i] || null, at: (n.translation || [0, 0, 0]).map((x) => Number(x.toFixed(4))), ...(n.rotation && { rot: n.rotation.map((x) => Number(x.toFixed(4))) }), ...(n.extras && { extras: sha(canon(n.extras), 16), pivot: n.extras.pivot }) }]));
  return { sha: sha(glb), tris: Object.values(meshes).reduce((t, m) => t + m.tris, 0), meshes, nodes, materials: j.materials.map((m) => [m.name, sha(canon(m), 12)]), images: (j.images || []).map((m) => [m.name, sha(bin.subarray(j.bufferViews[m.bufferView].byteOffset || 0, (j.bufferViews[m.bufferView].byteOffset || 0) + j.bufferViews[m.bufferView].byteLength), 16)]) };
}
// 比兩份樣子。soft＝這幾片每次重建本來就略有不同（殘骸的斷口碎片），只比三角形數與材質
export function differ(a, b, soft = []) {
  const bad = []; const fuzzy = (n) => soft.some((s) => new RegExp(s).test(n));
  for (const n of new Set([...Object.keys(a.meshes), ...Object.keys(b.meshes)])) { const [p, q] = [a.meshes[n], b.meshes[n]]; if (!p || !q) { bad.push(`網格 ${n} ${p ? '不見了' : '是多出來的'}`); continue; } if (p.tris !== q.tris) bad.push(`${n} 的三角形 ${p.tris} → ${q.tris}`); else if (p.mats.join() !== q.mats.join()) bad.push(`${n} 的材質 ${p.mats} → ${q.mats}`); else if (p.hash !== q.hash && !fuzzy(n)) bad.push(`${n} 的三角形數一樣，內容不同（外框 ${[...p.lo, ...p.hi]} → ${[...q.lo, ...q.hi]}）`); }
  for (const n of new Set([...Object.keys(a.nodes), ...Object.keys(b.nodes)])) if (canon(a.nodes[n] || null) !== canon(b.nodes[n] || null)) bad.push(`節點 ${n} 不同：${JSON.stringify(a.nodes[n])} → ${JSON.stringify(b.nodes[n])}`);
  if (canon(a.materials) !== canon(b.materials)) bad.push(`材質不同：${a.materials.map((m) => m[0])} → ${b.materials.map((m) => m[0])}`); if (canon(a.images) !== canon(b.images)) bad.push(`貼圖不同：${a.images.filter((x, i) => canon(x) !== canon(b.images[i])).map((x) => x[0]).join('、')}`);
  return bad;
}
// 壓成經典版那種檔（貼圖轉 webp，再壓網格）：平常版、近景和經典版的 .glb 逐位元相同
export async function classic(glb) { const quiet = new Logger(Logger.Verbosity.SILENT); let d = (await io().readBinary(new Uint8Array(glb))).setLogger(quiet); await d.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80 })); d = (await io().readBinary(await io().writeBinary(d))).setLogger(quiet); await d.transform(meshopt({ encoder: MeshoptEncoder })); return Buffer.from(await io().writeBinary(d)); }

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const a = process.argv.slice(2); const cut = (n, take) => { const i = a.indexOf(n); return i < 0 ? null : a.splice(i, take)[take - 1]; }; const other = cut('--shots', 2); const save = cut('--save', 1); const [dir, out, ...only] = a; const kinds = only.length ? only : KINDS;
  if (!dir || !out || kinds.some((k) => !KINDS.includes(k))) { console.error('用法：node tools/models/ship-compare.mjs <模型資料夾> <輸出資料夾> [game close wreck] [--save] [--shots <另一份>]'); process.exit(1); }
  const book = path.join(HERE, 'baseline', `${path.basename(path.resolve(dir))}.json`); const base = readJson(book, { soft: [], files: {} }); let red = 0;
  if (os.cpus().length < kinds.length) console.log('核心比檔案少，會慢一點');
  await Promise.all(kinds.map(async (k) => {
    const glb = fs.readFileSync(await build(path.resolve(dir), path.resolve(out), k)); const now = look(glb); if (k !== 'wreck') now.classic = sha(await classic(glb));
    if (save) { base.files[k] = now; return; } const was = base.files[k]; if (!was) throw new Error(`基準裡沒有 ${k}`); const bad = differ(was, now, base.soft); const same = was.sha === now.sha; red += bad.length;
    console.log(`${k}：${same ? '逐位元相同' : bad.length ? '不同' : '三角形、節點、材質與內容相同（只有本來就會變的那幾片不同）'}　${now.tris} 個三角形${now.classic && now.classic === was.classic ? '，壓縮後等於經典版的檔' : ''}${bad.length ? `\n  ${bad.slice(0, 40).join('\n  ')}${bad.length > 40 ? `\n  …共 ${bad.length} 項` : ''}` : ''}`);
  }));
  if (save) { base.files = Object.fromEntries(KINDS.filter((k) => base.files[k]).map((k) => [k, base.files[k]])); fs.mkdirSync(path.dirname(book), { recursive: true }); writeJson(book, base); console.log(`存好了：${path.relative(process.cwd(), book)}`); }
  if (other) { const { shots } = await import('./ship-shots.mjs'); for (const two of [kinds.slice(0, 2), kinds.slice(2)]) await Promise.all(two.map(async (k) => console.log(`${k} 8 個角度最多差 ${((await shots(path.join(other, k, 'ship.glb'), path.join(out, k, 'ship.glb'), path.join(out, `${k}-angles.webp`))) * 100).toFixed(3)}%`))); }
  if (red) process.exitCode = 1;
}
