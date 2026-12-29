// 把經典版的程式人形烘成 source.glb 與 clips.json。人形在經典版沒有模型檔，是程式算出來的。由 npm run import:classic 叫，不必自己跑。
// 讀的檔：tools/crew/p2_body.js（外形、動作、畫臉與衣服的著色器）、vendor/three-r160/three.module.min.js（算矩陣與法線）。
// patch.json 的 from.with 可以寫：colors＝{ 部位: [線性 r, g, b] } 換衣色；drop＝[部位] 整個不要（不戴的鐵帽、救生衣），網格與貼圖都沒有它
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
const PARTS = ['skin', 'jacket', 'trousers', 'boots', 'helmet', 'puttees', 'lifevest', 'cap', 'hair', 'belt']; const OPTIONAL = ['helmet', 'lifevest', 'cap'];

export default async function make({ read, with: opt = {} }) {
  for (const k of Object.keys(opt)) if (!['colors', 'drop'].includes(k)) throw new Error(`crew 的 with 只認 colors、drop，沒有 ${k}`);
  for (const k of [...Object.keys(opt.colors || {}), ...(opt.drop || [])]) if (!PARTS.includes(k)) throw new Error(`人形沒有部位 ${k}；有：${PARTS.join('、')}`);
  for (const k of opt.drop || []) if (!OPTIONAL.includes(k)) throw new Error(`部位 ${k} 不能拿掉，身體會破；可以拿掉的是 ${OPTIONAL.join('、')}`);
  const { chromium } = await import('playwright');
  const code = read('tools/crew/p2_body.js').toString('utf8');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-three-'));
  let THREE;
  try {
    fs.writeFileSync(path.join(tmp, 'three.mjs'), read('vendor/three-r160/three.module.min.js'));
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

  // 經典版近兩層的五官、縫線、口袋、皺褶是片段著色器畫在靜止姿勢座標上的（FR）。這裡把同一段程式在貼圖座標上跑一次，烘成貼圖。
  const FR = /const FR=`([\s\S]*?)`;/.exec(code)[1];
  // 固定成一個人：種子 0、不眨眼、嘴閉著、戴鐵帽（下巴有帽帶）穿救生衣
  const SEED = 0, HELMET_AND_VEST = (opt.drop?.includes('helmet') ? 0 : 1) + (opt.drop?.includes('lifevest') ? 0 : 2);
  COLOR.forEach((c, i) => { COLOR[i] = opt.colors?.[PARTS[i]] || c; }); const gone = new Set((opt.drop || []).map((x) => PARTS.indexOf(x)));
  const blink = FR.replace('bl=step(.965,fract(uT*.27+crh(sd+11.)))', 'bl=0.');
  const paint = blink.replace('vec3 p=vCP;', 'vec3 p=gP;');
  if (blink === FR || !FR.includes('vec3 p=vCP;')) throw new Error('著色器改了：眨眼或座標那一行找不到');

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

  // 攤平：相鄰、同部位、面朝向差不多的三角形併成一塊，投影到那一塊的平面，再一排一排塞進貼圖。臉的密度是身體的 4 倍、鐵帽 2.5 倍
  function unwrap(pos, part, index, size) {
    const n = index.length / 3, P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const normal = [], edges = new Map();
    for (let t = 0; t < n; t++) {
      const v = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
      normal[t] = unit(cross(sub(P(v[1]), P(v[0])), sub(P(v[2]), P(v[0]))));
      for (let k = 0; k < 3; k++) { const e = [v[k], v[(k + 1) % 3]].sort((a, b) => a - b).join(); (edges.get(e) || edges.set(e, []).get(e)).push(t); }
    }
    const near = Array.from({ length: n }, () => []);
    for (const l of edges.values()) for (const a of l) for (const b of l) if (a !== b) near[a].push(b);
    const isHead = (t) => [0, 1, 2].every((k) => { const i = index[t * 3 + k], p = P(i); return (part[i] === 0 || part[i] === 8) && p[1] > 1.43 && Math.abs(p[0]) < 0.1; });
    const chartOf = new Int32Array(n).fill(-1), charts = [];
    for (let s0 = 0; s0 < n; s0++) {
      if (chartOf[s0] >= 0) continue;
      const N = normal[s0], T = unit(Math.abs(N[1]) > 0.95 ? cross([0, 0, -1], N) : cross([0, 1, 0], N)), B = cross(N, T);
      const c = { T, B, tris: [], part: part[index[s0 * 3]], head: isHead(s0) }, id = charts.length, queue = [s0];
      chartOf[s0] = id;
      while (queue.length) {
        const t = queue.pop(); c.tris.push(t);
        for (const u of near[t]) if (chartOf[u] < 0 && part[index[u * 3]] === c.part && isHead(u) === c.head && dot(normal[u], N) > 0.55) { chartOf[u] = id; queue.push(u); }
      }
      charts.push(c);
    }
    for (const c of charts) {
      const q = c.tris.flatMap((t) => [0, 1, 2].map((k) => P(index[t * 3 + k])));
      const u = q.map((p) => dot(p, c.T)), v = q.map((p) => -dot(p, c.B));
      Object.assign(c, { u0: Math.min(...u), v0: Math.min(...v), w: Math.max(...u) - Math.min(...u), h: Math.max(...v) - Math.min(...v) });
      c.weight = c.head ? 4 : c.part === 4 ? 2.5 : 1; // 鐵帽上有錨章
    }
    const PAD = 3, order = [...charts].sort((a, b) => b.h * b.weight - a.h * a.weight);
    const place = (d) => {
      let x = 0, y = 0, row = 0;
      for (const c of order) {
        const w = Math.ceil(c.w * d * c.weight) + PAD * 2, h = Math.ceil(c.h * d * c.weight) + PAD * 2;
        if (x + w > size) { x = 0; y += row; row = 0; }
        if (w > size || y + h > size) return false;
        c.x = x + PAD; c.y = y + PAD; x += w; row = Math.max(row, h);
      }
      return true;
    };
    let lo = 10, hi = 4000;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (place(m)) lo = m; else hi = m; }
    place(lo);
    const from = [], uv = [], T = [], B = [], out = new Array(index.length);
    charts.forEach((c) => {
      const seen = new Map(), d = lo * c.weight;
      for (const t of c.tris) for (let k = 0; k < 3; k++) {
        const i = index[t * 3 + k];
        if (!seen.has(i)) { seen.set(i, from.length); from.push(i); const p = P(i); uv.push((c.x + (dot(p, c.T) - c.u0) * d) / size, (c.y + (-dot(p, c.B) - c.v0) * d) / size); T.push(...c.T); B.push(...c.B); }
        out[t * 3 + k] = seen.get(i);
      }
    });
    return { from, uv: Float32Array.from(uv), T, B, index: out, pxPerM: lo, charts: charts.length };
  }

  // 在瀏覽器裡把 FR 畫到貼圖座標上（2 倍超取樣）。mode 0＝顏色（sRGB）、1＝法線（由高度 H 求斜率）、2＝粗糙度
  async function bake(page, g, size) {
    return page.evaluate(([g, size, FR]) => {
      const S = size * 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
      const vs = `#version 300 es
        in vec2 uv; in vec3 p, t, b, c; in float part; out vec3 vCC; out vec2 vCW; out vec3 vCP, vT, vB; flat out vec4 vCF;
        void main(){ vCP = p; vCC = c; vCW = vec2(0.); vT = t; vB = b; vCF = vec4(part, ${g.seed}., 0., ${g.flags}.); gl_Position = vec4(uv.x * 2. - 1., 1. - uv.y * 2., 0., 1.); }`;
      const fs = `#version 300 es
        precision highp float;
        #define varying in
        vec3 gP; // FR 讀的靜止姿勢座標，換成可以挪動的替身
        ${FR.replace('uniform float uT;', 'const float uT=0.;')}
        uniform int mode; uniform float px; in vec3 vT, vB; out vec4 o;
        vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
        float heightAt(vec3 q){ gP = q; float H, rg; crPaint(vCC, H, rg, px); return H; }
        void main(){
          gP = vCP; float H, rg; vec3 col = crPaint(vCC, H, rg, px);
          if (mode == 0) o = vec4(srgb(col), 1.);
          else if (mode == 2) o = vec4(1., .9 * rg, 0., 1.);
          else { // 高度的斜率：沿貼圖的兩個方向各挪一點再算
            float e = .0007;
            vec2 gr = clamp(vec2(heightAt(vCP + vT * e) - heightAt(vCP - vT * e), heightAt(vCP + vB * e) - heightAt(vCP - vB * e)) / (2. * e), -1.1, 1.1);
            o = vec4(normalize(vec3(-gr, 1.)) * .5 + .5, 1.);
          }
        }`;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
      for (const [name, n] of [['uv', 2], ['p', 3], ['t', 3], ['b', 3], ['c', 3], ['part', 1]]) {
        const loc = gl.getAttribLocation(pr, name); if (loc < 0) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g[name]), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.index), gl.STATIC_DRAW);
      gl.viewport(0, 0, S, S); gl.uniform1f(gl.getUniformLocation(pr, 'px'), 1 / g.pxPerM);
      return [0, 1, 2].map((mode) => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1i(gl.getUniformLocation(pr, 'mode'), mode); gl.drawElements(gl.TRIANGLES, g.index.length, gl.UNSIGNED_INT, 0); return cv.toDataURL('image/png'); });
    }, [g, size, paint]);
  }
  // 空白的地方用鄰近的顏色往外填（縮小版才不會吃到黑邊），再縮回原尺寸
  async function finishImage(url, size, blank) {
    const { data: raw, info } = await sharp(Buffer.from(url.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const S = info.width;
    let todo = []; for (let i = 0; i < S * S; i++) if (raw[i * 4 + 3] < 255) todo.push(i);
    for (let pass = 0; pass < 16 && todo.length; pass++) {
      const got = [], rest = [];
      for (const i of todo) {
        const x = i % S, y = (i - x) / S; const j = [x > 0 && i - 1, x < S - 1 && i + 1, y > 0 && i - S, y < S - 1 && i + S].find((k) => k !== false && raw[k * 4 + 3] === 255);
        if (j === undefined) rest.push(i); else got.push([i, j]);
      }
      for (const [i, j] of got) raw.copy(raw, i * 4, j * 4, j * 4 + 4);
      todo = rest;
    }
    for (const i of todo) raw.set([...blank, 255], i * 4);
    return sharp(raw, { raw: { width: S, height: S, channels: 4 } }).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().png().toBuffer();
  }

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  const acc = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const material = () => doc.createMaterial('suit').setRoughnessFactor(0.9).setMetallicFactor(0);
  const texture = (name, image) => doc.createTexture(name).setImage(new Uint8Array(image)).setMimeType('image/png');
  const flat = material();
  const COAT_SRGB = COLOR[1].map((c) => Math.round(255 * (1.055 * c ** (1 / 2.4) - 0.055)));
  const SIZE = [2048, 1024]; // LOD0、LOD1 的貼圖；中、遠兩層經典版本來就只有底色
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  const tris = [];
  for (let lv = 0; lv < 4; lv++) { // LOD0＝特寫（經典版最多 26 人用）、LOD1 近、LOD2 中、LOD3 遠
    const g = CRB.geo(lv);
    const a = (n) => g.getAttribute(n).array;
    const pos = a('position'), nor = a('normal'), aB = a('aB'), aW = a('aW'), aP = a('aP');
    let index = Array.from(g.index.array).filter((_, i, l) => !gone.has(aP[l[i - (i % 3)]])), from = Array.from({ length: g.getAttribute('position').count }, (_, i) => i), uv = null, mat = flat;
    tris.push(index.length / 3);
    if (lv < 2) {
      const u = unwrap(pos, aP, index, SIZE[lv]);
      ({ index, from, uv } = u);
      const at = (arr, k) => from.flatMap((i) => Array.from(arr.slice(i * k, i * k + k)));
      const [col, nrm, orm] = await bake(page, { seed: SEED, flags: HELMET_AND_VEST, pxPerM: u.pxPerM * 1.5, uv: Array.from(u.uv), p: at(pos, 3), t: u.T, b: u.B, c: from.flatMap((i) => COLOR[aP[i]]), part: at(aP, 1), index }, SIZE[lv]);
      mat = material().setBaseColorTexture(texture(`crew-lod${lv}-col`, await finishImage(col, SIZE[lv], COAT_SRGB)));
      if (lv === 0) { // 凹凸與粗細只有特寫層有
        mat.setNormalTexture(texture('crew-lod0-nrm', await finishImage(nrm, SIZE[0] / 2, [128, 128, 255])));
        mat.setMetallicRoughnessTexture(texture('crew-lod0-orm', await finishImage(orm, SIZE[0] / 4, [255, 230, 0]))).setRoughnessFactor(1).setMetallicFactor(1);
      }
      console.log(`LOD${lv} 貼圖 ${SIZE[lv]}，身體每公尺 ${Math.round(u.pxPerM)} 格、${u.charts} 塊`);
    }
    const pick = (arr, k, T) => T.from(from.flatMap((i) => Array.from(arr.slice(i * k, i * k + k))));
    const count = from.length;
    const color = new Uint16Array(count * 4).fill(65535); // 有貼圖的兩層顏色在貼圖裡，頂點顏色是白的
    if (!uv) from.forEach((i, v) => color.set([...COLOR[aP[i]], 1].map((x) => Math.round(x * 65535)), v * 4));
    const prim = doc.createPrimitive().setMaterial(mat)
      .setIndices(acc('SCALAR', count > 65535 ? Uint32Array.from(index) : Uint16Array.from(index)))
      .setAttribute('POSITION', acc('VEC3', pick(pos, 3, Float32Array)))
      .setAttribute('NORMAL', acc('VEC3', pick(nor, 3, Float32Array)))
      .setAttribute('COLOR_0', acc('VEC4', color, true))
      .setAttribute('_BONE', acc('VEC2', pick(aB, 2, Uint8Array)))
      .setAttribute('_WEIGHT', acc('SCALAR', pick(aW, 1, Float32Array)))
      .setAttribute('_PART', acc('SCALAR', pick(aP, 1, Uint8Array)));
    if (uv) prim.setAttribute('TEXCOORD_0', acc('VEC2', uv));
    const body = doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim));
    // 同一個檔裡節點名稱不能重複：只有 LOD0 底下叫 body，遠層的網格直接掛在 LOD 節點上
    const root = doc.createNode(`LOD${lv}`);
    if (lv === 0) root.addChild(body); else { root.setMesh(body.getMesh()); body.dispose(); }
    scene.addChild(root);
  }
  await browser.close();

  // 動作：每個動作 32 格，照原式取樣。o＝骨盆位移（公尺）、b＝各骨的 [x, y, z] 角度（度，套用順序 YZX）
  const FRAMES = 32;
  const q = (x) => +x.toFixed(6) + 0;
  const clips = CLIPS.map((id, k) => ({ id, frames: Array.from({ length: FRAMES }, (_, f) => { const p = CRB.CL[k](f / FRAMES); return { o: p.o.map(q), b: Object.fromEntries(Object.entries(p.b).map(([n, v]) => [n, v.map(q)])) }; }) }));
  const data = {
    schema: 1,
    note: '人形的骨架、動作與部位顏色。由 tools/models/make/crew.mjs 產生，不手改。算法：每根骨的世界矩陣＝父骨矩陣 × (平移 × 旋轉)，平移是「自己的靜止位置 − 父骨的」（根骨是靜止位置＋o），旋轉是 b 的歐拉角（YZX）；頂點用的蒙皮矩陣＝世界矩陣 × 平移(−靜止位置)。頂點屬性 _BONE 是兩根骨、_WEIGHT 是第二根的比重、_PART 是部位。模型節點帶著壓縮寫的縮放與位移，先乘上節點矩陣得到公尺座標，再套骨。',
    bones: BONES.map((id, i) => ({ id, parent: PAR[i], rest: REST[i] })),
    parts: PARTS.map((id, i) => ({ id, color: COLOR[i] })),
    optional: OPTIONAL.filter((x) => !opt.drop?.includes(x)),
    clips,
  };
  return { doc, clips: data, note: `各層三角形 ${tris.join(' / ')}` };
}
