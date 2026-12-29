#!/usr/bin/env node
// 產生 source.glb（現代航空彈藥的「原檔」）。經典版的飛彈是網頁程式畫出來的，沒有模型檔，
// 所以照固定版本把那一段程式原樣搬進瀏覽器跑一次、匯出；炸彈從 assets/fa18e.glb 的 bomb0 拿。外形與貼圖都不手改。
// 用法（在 repo 根目錄）：node tools/models/patches/ord-modern-export.mjs <經典版資料夾> [提交編號]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { copyToDocument, createDefaultPropertyResolver, dequantize, prune, weld } from '@gltf-transform/functions';
import { io, nodes } from '../lib/doc.mjs';
import { open } from '../lib/classic.mjs';

const [repo, at = '3c6898f7f90b3d157f15098b6219c9a53b3dcd20'] = process.argv.slice(2);
if (!repo) { console.error('要寫經典版資料夾'); process.exit(1); }
const git = (f) => execFileSync('git', ['show', `${at}:${f}`], { cwd: repo, maxBuffer: 1 << 28 });
const html = git('index.html').toString();
const from = html.indexOf('const MSLM=(()=>{'); const to = html.indexOf('const GLOWT=', from);
if (from < 0 || to < 0) throw new Error('經典版找不到飛彈模型那一段，版本變了');
const block = html.slice(from, to);
// 只要美軍的四型（R-73、R-77、地對空是敵方的，不在這一列）。名稱：零件代號 → 經典版的代號
const PICK = { 'part_aim9x': 'aim9', 'part_aim120c': 'aim120', 'part_agm65': 'agm65', 'part_agm84': 'hpn' };
const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z); const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
${block}
const scene = new THREE.Scene(); const root = new THREE.Group(); root.name = 'LOD0'; scene.add(root);
const mat = MSLM.mat; mat.name = 'agm'; mat.envMapIntensity = 1;
for (const [name, k] of Object.entries(${JSON.stringify(PICK)})) {
  const g = MSLM.TY[k].hi.clone(); g.rotateY(Math.PI); // 經典版機頭朝 +Z，這裡統一朝 -Z
  g.deleteAttribute('aL'); const m = new THREE.Mesh(mergeVertices(g, 1e-5), mat); m.name = name; scene.add(m);
}
new GLTFExporter().parse(scene, (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); window.GLB = btoa(s); }, (e) => { window.ERR = String(e); }, { binary: true });
</script>`;
const three = path.resolve('node_modules/three');
const server = http.createServer((q, r) => { if (q.url === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(page); } const f = path.join(three, q.url.replace(/^\/three\//, '')); if (!q.url.startsWith('/three/') || !f.startsWith(three) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f)); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch(); const p = await browser.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.GLB || window.ERR, null, { timeout: 60000 }).catch(() => { throw new Error(`匯出失敗：${errors.join('；')}`); });
const data = await p.evaluate(() => ({ glb: window.GLB, err: window.ERR })); await browser.close(); server.close(); if (data.err) throw new Error(data.err);
const doc = await io().readBinary(Buffer.from(data.glb, 'base64'));
// 炸彈：fa18e.glb 的 bomb0，原樣搬過來
const tmp = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), 'ord-')); const f = path.join(tmp, 'fa18e.glb'); fs.writeFileSync(f, git('assets/fa18e.glb'));
const src = await open(f); const bomb = [...nodes(src)].find((n) => n.name === 'bomb0').node; fs.rmSync(tmp, { recursive: true, force: true });
const map = copyToDocument(doc, src, [bomb], createDefaultPropertyResolver(doc, src)); const part = map.get(bomb); part.setName('part_bomb'); part.setExtras({}); doc.getRoot().listScenes()[0].addChild(part);
const [keep, ...more] = doc.getRoot().listBuffers(); for (const a of doc.getRoot().listAccessors()) a.setBuffer(keep); more.forEach((b) => b.dispose());
// 全部零件移到自己的中心當原點（掛上去的人只要給位置）
const boxOf = (node) => { const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const pr of node.getMesh().listPrimitives()) { const A = pr.getAttribute('POSITION'); const v = []; for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); v.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); } } return { lo, hi }; };
const root = doc.getRoot().listScenes()[0].listChildren().find((n) => n.getName() === 'LOD0');
const parts = doc.getRoot().listScenes()[0].listChildren().filter((n) => n.getName().startsWith('part_'));
for (const n of parts) { const { lo, hi } = boxOf(n); const c = lo.map((x, i) => (x + hi[i]) / 2); const seen = new Set(); for (const pr of n.getMesh().listPrimitives()) { const A = pr.getAttribute('POSITION'); if (seen.has(A)) continue; seen.add(A); const v = []; for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); A.setElement(i, v.map((x, k) => x - c[k])); } } n.setTranslation([0, 0, 0]); }
// LOD0 是一排陳列（量尺寸、展示頁用）；遊戲用的是各個 part_*
const rack = doc.createMesh('intact'); let x = -2;
for (const n of parts) { for (const pr of n.getMesh().listPrimitives()) { const q = doc.createPrimitive().setMaterial(pr.getMaterial()).setIndices(pr.getIndices()); for (const s of pr.listSemantics()) { const A = pr.getAttribute(s); if (s !== 'POSITION') { q.setAttribute(s, A); continue; } const v = []; const o = new Float32Array(A.getCount() * 3); for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); o.set([v[0] + x, v[1], v[2]], i * 3); } q.setAttribute(s, doc.createAccessor().setType('VEC3').setArray(o).setBuffer(keep)); } rack.addPrimitive(q); } x += 1; }
root.addChild(doc.createNode('intact').setMesh(rack));
await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), dequantize({ pattern: /.*/ }));
const out = new URL('../../../packs/common/models/air/ord-modern/source.glb', import.meta.url).pathname;
fs.writeFileSync(out, await io().writeBinary(doc)); console.log(`寫好 ${path.relative(process.cwd(), out)}（經典版 ${at.slice(0, 7)}）`);
