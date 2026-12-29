// 把經典版的程式人形烘成 source.glb 與 clips.json。經典版的人形沒有模型檔，是程式算出來的，所以不能用 import:classic 換版，改跑這一支。
//   node docs/from-classic/scripts/24-crew-make-source.mjs <經典版資料夾（repo 以外、唯讀）>
// 讀的檔：tools/crew/p2_body.js（外形與動作）、vendor/three-r160/three.module.min.js（算矩陣與法線）。提交編號記在 patch.json 的 from。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';

// 寫到內容包的模型資料夾（內容包裡不可以放程式，所以這支放在 docs/）
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../packs/common/models/people/crew-sea');
const from = path.resolve(process.argv[2] || '');
const SRC = 'tools/crew/p2_body.js';
const commit = JSON.parse(fs.readFileSync(path.join(here, 'patch.json'), 'utf8')).from.commit;
const code = execFileSync('git', ['show', `${commit}:${SRC}`], { cwd: from, encoding: 'utf8' });
const tmp = fs.mkdtempSync(path.join(here, '..', '.three-'));
let THREE;
try {
  fs.writeFileSync(path.join(tmp, 'three.mjs'), execFileSync('git', ['show', `${commit}:vendor/three-r160/three.module.min.js`], { cwd: from, maxBuffer: 1 << 26 }));
  THREE = await import(pathToFileURL(path.join(tmp, 'three.mjs')));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
// 只用到外形與動作：海面、著色器那些給空的
const CRB = new Function('THREE', 'SEAW', 'OCEAN', 'SEAU', `${code}\n;return CRB;`)(THREE, '', { GLH: '' }, {});

// 動作代號照經典版 crewsim.js 的順序
const CLIPS = ['idle', 'walk', 'run', 'brace', 'sneak', 'crawl', 'slide', 'cling', 'tumble', 'jump', 'under', 'breast', 'tread', 'hold', 'heave', 'wave', 'wave2'];
if (CRB.CL.length !== CLIPS.length) throw new Error(`動作數變了：${CRB.CL.length}`);
const BONES = ['pelvis', 'chest', 'head', 'upperarm-l', 'forearm-l', 'upperarm-r', 'forearm-r', 'thigh-l', 'shin-l', 'thigh-r', 'shin-r', 'foot-l', 'foot-r', 'hand-l', 'hand-r'];
const num = (s) => Function(`return ${s}`)();
const PAR = num(/const PAR=(\[[^\]]*\])/.exec(code)[1]);
const REST = num(/J=(\[\[[\s\S]*?\]\]);/.exec(code)[1]);
if (PAR.length !== BONES.length || REST.length !== BONES.length) throw new Error('骨架數變了');

// 部位：0 皮膚 1 上衣 2 長褲 3 皮靴 4 鐵帽 5 綁腿 6 救生衣 7 略帽 8 頭髮 9 腰帶。顏色（線性）照經典版著色器的日本海軍常服，隨機的取中間值
const mid = (a, b) => a.map((x, i) => +((x + b[i]) / 2).toFixed(4));
const coat = mid([0.075, 0.08, 0.045], [0.12, 0.105, 0.062]);
const COLOR = [mid([0.42, 0.25, 0.163], [0.3, 0.163, 0.1]), coat, coat.map((x) => +(x * 0.88).toFixed(4)), [0.045, 0.032, 0.024], [0.05, 0.058, 0.04], [0.14, 0.12, 0.08], [0.16, 0.145, 0.095], coat.map((x) => +(x * 0.8).toFixed(4)), [0.018, 0.015, 0.013], [0.07, 0.042, 0.022]];

const HAIR = [0.02, 0.016, 0.014];
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene();
const material = doc.createMaterial('suit').setRoughnessFactor(0.9).setMetallicFactor(0);
const acc = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
const tris = [];
for (let lv = 0; lv < 4; lv++) { // LOD0＝特寫（經典版最多 26 人用）、LOD1 近、LOD2 中、LOD3 遠
  const g = CRB.geo(lv);
  const a = (n) => g.getAttribute(n).array;
  const count = g.getAttribute('position').count;
  const part = Uint8Array.from(a('aP'));
  const color = new Uint16Array(count * 4);
  const pos = a('position');
  part.forEach((p, i) => {
    let c = COLOR[p];
    // 特寫層的頭髮是經典版著色器畫上去的（網格整顆是皮膚）：照同一條髮際線寫進頂點顏色
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (lv === 0 && p === 0 && y > 1.43 && Math.abs(x) < 0.1) {
      let hl = lerp(1.612 + 0.012 * Math.exp(-((x / 0.03) ** 2)), 1.565, smooth(0.045, 0.07, Math.abs(x)));
      hl = lerp(hl, 1.5, smooth(0.015, 0.05, z));
      const h = smooth(hl - 0.004, hl + 0.006, y);
      c = c.map((v, k) => lerp(v, HAIR[k], h * 0.93));
      if (h > 0.5) part[i] = 8;
    }
    color.set([...c, 1].map((v) => Math.round(v * 65535)), i * 4);
  });
  const index = g.index.array;
  tris.push(index.length / 3);
  const prim = doc.createPrimitive().setMaterial(material)
    .setIndices(acc('SCALAR', count > 65535 ? Uint32Array.from(index) : Uint16Array.from(index)))
    .setAttribute('POSITION', acc('VEC3', Float32Array.from(a('position'))))
    .setAttribute('NORMAL', acc('VEC3', Float32Array.from(a('normal'))))
    .setAttribute('COLOR_0', acc('VEC4', color, true))
    .setAttribute('_BONE', acc('VEC2', Uint8Array.from(a('aB'))))
    .setAttribute('_WEIGHT', acc('SCALAR', Float32Array.from(a('aW'))))
    .setAttribute('_PART', acc('SCALAR', part));
  const body = doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim));
  // 同一個檔裡節點名稱不能重複：只有 LOD0 底下叫 body，遠層的網格直接掛在 LOD 節點上
  const root = doc.createNode(`LOD${lv}`);
  if (lv === 0) root.addChild(body); else { root.setMesh(body.getMesh()); body.dispose(); }
  scene.addChild(root);
}
await new NodeIO().write(path.join(here, 'source.glb'), doc);

// 動作：每個動作 32 格，照原式取樣。o＝骨盆位移（公尺）、b＝各骨的 [x, y, z] 角度（度，套用順序 YZX）
const FRAMES = 32;
const q = (x) => +x.toFixed(6) + 0;
const clips = CLIPS.map((id, k) => ({ id, frames: Array.from({ length: FRAMES }, (_, f) => { const p = CRB.CL[k](f / FRAMES); return { o: p.o.map(q), b: Object.fromEntries(Object.entries(p.b).map(([n, v]) => [n, v.map(q)])) }; }) }));
const data = {
  schema: 1,
  note: '人形的骨架、動作與部位顏色。由 make-source.mjs 產生，不手改。算法：每根骨的世界矩陣＝父骨矩陣 × (平移 × 旋轉)，平移是「自己的靜止位置 − 父骨的」（根骨是靜止位置＋o），旋轉是 b 的歐拉角（YZX）；頂點用的蒙皮矩陣＝世界矩陣 × 平移(−靜止位置)。頂點屬性 _BONE 是兩根骨、_WEIGHT 是第二根的比重、_PART 是部位。模型節點帶著壓縮寫的縮放與位移，先乘上節點矩陣得到公尺座標，再套骨。',
  bones: BONES.map((id, i) => ({ id, parent: PAR[i], rest: REST[i] })),
  parts: ['skin', 'jacket', 'trousers', 'boots', 'helmet', 'puttees', 'lifevest', 'cap', 'hair', 'belt'].map((id, i) => ({ id, color: COLOR[i] })),
  optional: ['helmet', 'lifevest', 'cap'],
  clips,
};
fs.writeFileSync(path.join(here, 'clips.json'), `${JSON.stringify(data)}\n`);
console.log('各層三角形', tris.join(' / '));
