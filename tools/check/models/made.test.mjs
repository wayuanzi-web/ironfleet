// 程式算出來的模型（人形）：一行指令換版、骨架與動作對得上網格、展示頁擺得出姿勢
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { git, sand } from './helper.mjs';
import { importClassic } from '../../models/import-classic.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { classify } from '../../models/lib/classify.mjs';
import { validate } from '../../models/lib/format.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ } from '../../models/lib/gallery/shots.mjs';
import { pose, rigErrors } from '../../models/lib/rig.mjs';
import { repoRules } from '../../models/lib/rules.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';

const RIG = { schema: 1, bones: [{ id: 'root', parent: -1, rest: [0, 1, 0] }, { id: 'arm', parent: 0, rest: [0, 2, 0] }], parts: [{ id: 'skin', color: [1, 1, 1] }], clips: [{ id: 'bend', frames: [{ o: [0, 0, 0], b: { arm: [0, 0, 0] } }, { o: [0, 0.5, 0], b: { arm: [0, 0, 90] } }] }] };
const at = (m, p) => [0, 1, 2].map((k) => +(m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]).toFixed(6));
// 假的經典版（只有一個說高度的文字檔）與假的產生程式：一根上下兩段的柱子，上半段跟著 arm
async function fake(t) {
  const s = await sand(t); const from = path.join(s.dir, 'out/classic'); fs.mkdirSync(from, { recursive: true }); git(from, 'init', '-q'); const put = (h) => { fs.writeFileSync(path.join(from, 'body.js'), String(h)); git(from, 'add', '-A'); git(from, 'commit', '-q', '-m', 'x'); return git(from, 'rev-parse', 'HEAD'); }; const first = put(3);
  const prog = path.join(s.dir, 'tools/models/make/post.mjs'); fs.mkdirSync(path.dirname(prog), { recursive: true }); fs.writeFileSync(prog, `import { Document } from ${JSON.stringify(import.meta.resolve('@gltf-transform/core'))};
export default async ({ read, with: w }) => { const h = Number(read('body.js')) * (w.scale || 1); const doc = new Document(); const b = doc.createBuffer(); const P = []; const N = []; const B = []; const W = []; const Q = []; const I = [];
  const quad = (a, c, bone) => { const n = P.length / 3; for (const p of [[-a[0], a[1], a[2]], [a[0], a[1], a[2]], [c[0], c[1], c[2]], [-c[0], c[1], c[2]]]) { P.push(...p); N.push(0, 0, a[2] > 0 ? 1 : -1); B.push(bone, bone); W.push(0); Q.push(0); } I.push(...(a[2] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + n)); };
  for (const z of [0.3, -0.3]) { quad([0.3, 0, z], [0.3, 2, z], 0); quad([0.3, 2, z], [0.3, h, z], 1); }
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(b); const p = doc.createPrimitive().setMaterial(doc.createMaterial('suit')).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('_BONE', acc('VEC2', new Uint8Array(B))).setAttribute('_WEIGHT', acc('SCALAR', new Float32Array(W))).setAttribute('_PART', acc('SCALAR', new Uint8Array(Q)));
  doc.createScene().addChild(doc.createNode('LOD0').addChild(doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(p)))); return { doc, clips: ${JSON.stringify(RIG)}, note: '柱高 ' + h }; };\n`);
  const d = s.at('models/people/post'); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id: 'post', schema: 1, level: 3, origin: 'classic', template: null, flags: { vertexPaint: true } }); writeJson(`${d}/refs.json`, {}); writeJson(`${d}/patch.json`, { schema: 1, from: { file: 'body.js', commit: first, make: 'post' }, type: 'land', steps: [] });
  const model = () => { const R = s.repo(); return [R, R.models.get('_fake.post')]; }; return { s, d, from, put, prog, first, go: (commit) => importClassic(...model(), { from, commit }), build: () => buildAny(...model(), { out: s.out }), rules: () => repoRules(model()[0]).bad.filter((x) => /post/.test(x)) };
}
test('一行指令：讀固定那個提交、產生原檔與動作、記提交編號；經典版改了再跑一次就換版；程式改過沒重跑會擋', async (t) => {
  const f = await fake(t); assert.match(f.rules().join(), /程式後來改過/, '還沒產生過'); const r = await f.go(); assert.deepEqual(r.files, ['source', 'clips.json']); assert.equal(r.log[0], '柱高 3'); assert.deepEqual(f.rules(), []); const a = await f.build(); assert.deepEqual(a.rules.bad, []); assert.equal(a.meta.size.y, 3);
  assert.deepEqual(a.meta.rig.bones.arm, { i: 1, parent: 0, at: [0, 2, 0] }); assert.deepEqual(a.meta.rig.clips, { bend: { frames: 2 } }); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.s.out, 'assets', a.index.clips.file))), RIG);
  const next = f.put(4); await f.go(next); assert.equal(readJson(`${f.d}/patch.json`).from.commit, next); assert.equal(readJson(`${f.d}/refs.json`).source.classic.commit, next); assert.equal((await f.build()).meta.size.y, 4); await f.go(f.first); assert.equal((await f.build()).meta.size.y, 3);
  const p = readJson(`${f.d}/patch.json`); p.from.with = { scale: 2 }; writeJson(`${f.d}/patch.json`, p); await f.go(); assert.equal((await f.build()).meta.size.y, 6); fs.appendFileSync(f.prog, '// 改了\n'); assert.match(f.rules().join(), /post\.mjs 產生的，程式後來改過：跑 npm run import:classic -- post/); fs.rmSync(f.prog); assert.match(f.rules().join(), /沒有 tools\/models\/make\/post\.mjs/); await assert.rejects(f.go(), /沒有產生程式/);
});
test('動作和網格對不上就停；骨、部位、動作的名字與順序是約定，少一個或換位置都抓到', async (t) => {
  const f = await fake(t); await f.go(); const a = await f.build(); const file = `${f.d}/clips.json`; const bend = async (fn, want) => { const c = structuredClone(RIG); fn(c); writeJson(file, c); await assert.rejects(f.build(), want); };
  await bend((c) => { c.bones.pop(); }, /網格用到第 1 根骨，clips\.json 只有 1 根/); await bend((c) => { c.clips[0].frames[1].b = { leg: [0, 0, 0] }; }, /動作 bend 轉了沒有的骨 leg/); await bend((c) => { c.bones[1].parent = 1; }, /父骨要排在它前面/); await bend((c) => { delete c.parts; }, /少了 parts/); await bend((c) => { c.clips.push(c.clips[0]); }, /動作 bend 重複/); fs.rmSync(file); await assert.rejects(f.build(), /網格有骨架（_BONE），資料夾裡要有 clips\.json/);
  assert.match(rigErrors(RIG, null, 'x').join(), /網格卻沒有 _BONE/); const meta = (fn) => { const m = structuredClone(a.meta); fn(m.rig); return m; }; const kinds = (m) => classify({ meta: a.meta }, { meta: m }).items.map((i) => [i.kind, i.text]); assert.deepEqual(kinds(meta((r) => { delete r.clips.bend; })), [['contract', '動作 bend 不見了']]); assert.equal(kinds(meta((r) => { r.bones.arm.i = 2; }))[0][0], 'contract'); assert.equal(kinds(meta((r) => { r.clips.wave = { frames: 3 }; }))[0][0], 'minor');
});
test('擺姿勢：頭尾相接、兩格之間照比例；展示頁真的彎下去，換回站著和原本一樣', async (t) => {
  assert.deepEqual(at(pose(RIG, 'bend', 0)[1], [0, 3, 0]), [0, 3, 0]); assert.deepEqual(at(pose(RIG, 'bend', 0.5)[1], [0, 3, 0]), [-1, 2.5, 0]); assert.deepEqual(at(pose(RIG, 'bend', 0.25)[1], [0, 2, 0]), [0, 2.25, 0]); assert.deepEqual(pose(RIG, 'bend', 1), pose(RIG, 'bend', 0)); assert.throws(() => pose(RIG, 'fly', 0), /沒有動作 fly；有：bend/);
  const f = await fake(t); await f.go(); const g = await buildGallery(f.s.repo(), { out: f.s.out }); const c = await camera(g.dir, { w: 320, h: 200, scale: 1 }); t.after(() => c.close()); const shot = async (o) => (await c.shot({ ref: '_fake.post', az: 0, ...o })).png; const still = await shot({}); assert.ok((await differ(still, await shot({ clip: 'bend', time: 0.5 }))).frac > 0.02); assert.equal((await differ(still, await shot({ clip: 'bend', time: 0 }))).frac, 0); assert.equal((await differ(still, await shot({}))).frac, 0);
});
test('clips.json 的格式：每一格要有骨盆位移與轉角，角度是三個數字', () => {
  assert.deepEqual(validate('clips', RIG), []); const bad = (fn) => { const c = structuredClone(RIG); fn(c); return validate('clips', c).join(); }; assert.match(bad((c) => { delete c.clips[0].frames[0].o; }), /少了 o/); assert.match(bad((c) => { c.clips[0].frames[0].b.arm = [1]; }), /三個數字/); assert.match(bad((c) => { c.fps = 30; }), /不認得的欄位 fps/);
});
