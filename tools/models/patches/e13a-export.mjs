// 零式水偵的 source.glb：經典版只把它做在大和模型裡（planes 節點）。這裡只取那一個節點（位置不動），不放第二份整艘大和。
// 用法（在 repo 根目錄）：node tools/models/patches/e13a-export.mjs <經典版資料夾>
// 換經典版版本時跑這一支，不要跑 import:classic。
import path from 'node:path';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { find, io, roots } from '../lib/doc.mjs';

const from = process.argv[2]; if (!from) throw new Error('要給經典版資料夾');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const reader = io(); const d = await reader.read(path.join(from, 'assets/yamato.glb'));
const L0 = find(d, 'LOD0'); const planes = find(d, 'planes'); if (!planes) throw new Error('找不到 planes 節點');
const keep = new Set(); for (let n = planes; n; n = n.getParentNode()) keep.add(n);
const gone = (n) => { n.listChildren().forEach(gone); n.dispose(); };
const trim = (n) => { for (const c of n.listChildren()) if (c === planes) continue; else if (keep.has(c)) trim(c); else gone(c); };
for (const n of [...roots(d)]) if (n !== L0) gone(n);
trim(L0); L0.setExtras({});
await d.transform(prune({ keepExtras: true, keepAttributes: true }));
await reader.write(path.resolve('packs/pacific/models/air/e13a/source.glb'), d);
