// 方塊替身：長寬高是真的，接點照約定命名，分區先切 3 到 6 塊。給還沒有模型、但知道尺寸的東西先用。
// 用法：node tools/new-model.js --proxy --pack pacific --kind sea --id example-1944 --size 100,12,20 --target 5 [--zones 4]
// 尺寸是長、寬、高（公尺）。寫出 spec.json、params.json（放模型資料夾）與 out/proxy/<代號>.glb。
// 座標：前方是 −Z，上是 +Y，單位公尺。船的原點在水線的中央，其他的原點在底部中央。
// params.json 只放替身用得到的幾格；骨架的完整格式由 1-4 定，那時整份換掉。
'use strict';
const { options, needId, write, main } = require('./new-lib.js');
const { modelJoints } = require('./check/joints.js');

const ZONES = {
  sea: { 3: ['bow', 'mid', 'stern'], 4: ['bow', 'fore', 'aft', 'stern'], 5: ['bow', 'fore', 'mid', 'aft', 'stern'], 6: ['bow', 'fore', 'midfore', 'midaft', 'aft', 'stern'] },
  land: { 3: ['front', 'mid', 'rear'], 4: ['front', 'midfront', 'midrear', 'rear'], 5: ['front', 'midfront', 'mid', 'midrear', 'rear'], 6: ['front', 'midfront', 'midleft', 'midright', 'midrear', 'rear'] },
};
// 每一塊的位置與大小，都用長寬高的比例寫：[名稱, 中心 x y z, 大小 x y z]
function zones(kind, n) {
  if (kind === 'air') {
    const five = [['body', 0, 0.375, -0.05, 0.12, 0.75, 0.5], ['wingL', -0.28, 0.5, 0, 0.44, 0.1, 0.25], ['wingR', 0.28, 0.5, 0, 0.44, 0.1, 0.25], ['tail', 0, 0.6, 0.35, 0.3, 0.8, 0.3], ['nose', 0, 0.5, -0.4, 0.1, 0.4, 0.2]];
    if (n !== 5) throw new Error('飛機的替身固定切 5 塊（body wingL wingR tail nose）');
    return five;
  }
  const names = (ZONES[kind] || ZONES.land)[n];
  if (!names) throw new Error('分區要 3 到 6 塊');
  return names.map((name, i) => [name, 0, 0.5, (i + 0.5) / n - 0.5, 1, 1, 1 / n]);
}
// 接點：每一類最少要有的幾個，位置同樣用比例
const POINTS = {
  sea: { mount_1: [0, 1, -0.3], muzzle_1: [0, 1, -0.38], fire_1: [0, 1, 0], smoke_1: [0, 1, 0.05], blast_1: [0, 0.5, -0.2], leak_1: [-0.5, 0.35, 0], eye_bridge: [0, 1, -0.1] },
  air: { station_1: [-0.2, 0.4, 0], station_2: [0.2, 0.4, 0], muzzle_1: [0, 0.5, -0.5], fire_1: [0, 0.5, 0], smoke_1: [0, 0.5, 0.2], eye_pilot: [0, 0.7, -0.2] },
  land: { mount_1: [0, 1, 0], muzzle_1: [0, 0.9, -0.5], fire_1: [0, 0.8, 0.2], smoke_1: [0, 1, 0.2], blast_1: [0, 0.5, 0] },
};

function glb(nodes) {
  const chunks = [];
  const json = { asset: { version: '2.0', generator: 'tools/new-model --proxy' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'root', children: [] }], meshes: [], accessors: [], bufferViews: [], buffers: [], materials: [{ name: 'proxy', pbrMetallicRoughness: { baseColorFactor: [0.55, 0.58, 0.6, 1], metallicFactor: 0, roughnessFactor: 0.9 } }] };
  let at = 0;
  const view = (arr, target) => { const b = Buffer.from(arr.buffer); json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length, target }); const pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; return json.bufferViews.length - 1; };
  for (const { name, at: p, size } of nodes) {
    const node = { name, translation: p };
    if (size) {
      const [x, y, z] = size.map((v) => v / 2);
      const pos = [];
      const nor = [];
      const idx = [];
      for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
        const [u, v] = [(a + 1) % 3, (a + 2) % 3];
        const base = pos.length / 3;
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = [0, 0, 0]; c[a] = s; c[u] = i * s; c[v] = j; pos.push(c[0] * x, c[1] * y, c[2] * z); const n = [0, 0, 0]; n[a] = s; nor.push(...n); }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const acc = (o) => json.accessors.push(o) - 1;
      const P = acc({ bufferView: view(new Float32Array(pos), 34962), componentType: 5126, count: 24, type: 'VEC3', min: [-x, -y, -z].map(Math.fround), max: [x, y, z].map(Math.fround) });
      const N = acc({ bufferView: view(new Float32Array(nor), 34962), componentType: 5126, count: 24, type: 'VEC3' });
      const I = acc({ bufferView: view(new Uint16Array(idx), 34963), componentType: 5123, count: 36, type: 'SCALAR' });
      node.mesh = json.meshes.push({ name, primitives: [{ attributes: { POSITION: P, NORMAL: N }, indices: I, material: 0 }] }) - 1;
    }
    json.nodes[0].children.push(json.nodes.push(node) - 1);
  }
  json.buffers.push({ byteLength: at });
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + at, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(at); mid.write('BIN\0', 4);
  return Buffer.concat([head, j, mid, ...chunks]);
}
function proxy({ kind, id, size, target, zones: n }) {
  const [l, w, h] = size;
  const low = kind === 'sea' ? -0.35 * h : 0; // 船的水面以下先抓三成五〔推估〕
  const place = ([x, y, z]) => [x * w, y * h + low, z * l].map((v) => Math.round(v * 1000) / 1000 + 0);
  const boxes = zones(kind, n).map(([name, x, y, z, sx, sy, sz]) => ({ name: `zone_${name}`, at: place([x, y, z]), size: [sx * w, sy * h, sz * l] }));
  const points = Object.entries(POINTS[kind] || POINTS.land).map(([name, p]) => ({ name, at: place(p) }));
  const nodes = [...boxes, ...points];
  const bad = modelJoints(nodes.map((x) => x.name), { proxy: true });
  if (bad.length) throw new Error(bad.join('\n'));
  return {
    glb: glb(nodes),
    spec: { id, schema: 1, level: 1, targetLevel: target, flags: { proxy: true } },
    params: { schema: 1, note: '方塊替身：只有長寬高是真的，接點位置是照比例抓的，耐久先標暫用', sizeM: { length: l, width: w, height: h }, joints: Object.fromEntries(nodes.map((x) => [x.name, x.at])) },
  };
}
module.exports = { proxy };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { proxy: true, pack: '', kind: '', id: '', size: '', target: '', zones: '' });
    if (!o.proxy) throw new Error('現在只會做方塊替身，要加 --proxy；正式模型的樣板由 1-4 加');
    if (!['sea', 'air', 'land', 'props', 'guns'].includes(o.kind)) throw new Error('--kind 要是 sea、air、land、props、guns');
    const size = (o.size || '').split(',').map(Number);
    if (size.length !== 3 || size.some((v) => !(v > 0))) throw new Error('--size 要寫 長,寬,高（公尺）');
    const target = Number(o.target);
    if (!(Number.isInteger(target) && target >= 1 && target <= 5)) throw new Error('--target 要寫目標等級 1 到 5');
    const id = needId(o.id);
    const pack = needId(o.pack);
    const r = proxy({ kind: o.kind, id, size, target, zones: Number(o.zones || (o.kind === 'air' ? 5 : 4)) });
    const dir = `packs/${pack}/models/${o.kind}/${id}`;
    console.log(`寫好了：\n${write(process.cwd(), { [`${dir}/spec.json`]: r.spec, [`${dir}/params.json`]: r.params, [`out/proxy/${id}.glb`]: r.glb }).join('\n')}`);
  });
}
