// 經典版沒有的飛機要有一份空白原檔，修補清單（patch.json）才有東西可以掛接點：LOD0 底下一個 airframe 方塊，大小就是整架的外框。外形跑到一半會整個重做，方塊不會留下來。
// 用法：node tools/models/patches/plane/seed.mjs tools/models/patches/某型/plan.mjs packs/pacific/models/air/某型/source.glb
// 印出來的 expect 貼進 patch.json 的 anchors 步驟；source.glb 要登記在旁邊的 licenses.json（本專案自製）。
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { state } from '../../lib/classic.mjs';
import { mesh, box, Part, smooth } from './kit.mjs';
import { ready } from './form.mjs';

export function seed(plan) {
  const P = ready(plan); const y0 = Math.min(P.gear.axle[1] - P.gear.tyre, P.prop.at[1] - P.prop.r); const lo = [-P.wing.span, y0, P.nose]; const hi = [P.wing.span, P.fin.top, P.tail]; const d = new Document(); d.createBuffer();
  const part = new Part(); part.put(d.createMaterial('skin'), smooth(box(lo.map((v, i) => (v + hi[i]) / 2), lo.map((v, i) => hi[i] - v))));
  const root = d.createNode('LOD0').addChild(d.createNode('airframe').setMesh(mesh(d, 'airframe', part))); d.createScene('Scene').addChild(root); return d;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [from, to] = process.argv.slice(2); if (!to) { console.error('用法：node tools/models/patches/plane/seed.mjs <plan.mjs> <source.glb>'); process.exit(1); } const { PLAN } = await import(pathToFileURL(path.resolve(from)).href); const d = seed(PLAN); await new NodeIO().write(to, d); console.log(`寫好 ${to}\n"expect": ${JSON.stringify(state(d, 'airframe'))}`);
}
