// 近景測試共用：讀成品、寫一支假的修補程式
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helper.mjs';
import { triangles } from '../../models/lib/doc.mjs';
import { read } from '../../models/lib/process.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
export const open = async (s, l) => read(fs.readFileSync(path.join(s.out, 'assets', l.file)));
const lib = (n) => JSON.stringify(path.join(ROOT, 'tools/models/lib', n));
// 修補程式：在甲板上加一個 2 公尺的方塊，記下拿到的是哪一種近景
export const program = (s, body) => { const f = path.join(s.dir, 'tools/models/patches/big.mjs'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `import { meshOf } from ${lib('mesh.mjs')}; import { shapes } from ${lib('geom.mjs')};\nconst cube = (d, root, at, name) => root.addChild(d.createNode(name).setMesh(meshOf(d, name, [...shapes([{ shape: 'box', mat: 'paint', lib: 'steel-deck', at, size: [2, 2, 2] }]).values()])));\n${body}\n`); };
export const ADD = "export function close(d, { find, from }) { globalThis.closeFrom = from; if (!find(d, 'T1')) throw new Error('沒有 T1'); cube(d, find(d, 'CLOSE'), [0, 9, -95], 'trolley'); cube(d, find(d, 'T1'), [0, 4, 0], 'ladder'); }";
export const own = (n) => triangles(n).length / 9; export const level5 = (d) => writeJson(`${d}/spec.json`, { ...readJson(`${d}/spec.json`), level: 5 });
export const BOX = 16; // 一個方塊的三角形（倒角過）
