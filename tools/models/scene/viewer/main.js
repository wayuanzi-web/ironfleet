// 場景展示頁：同一圈地面一次畫完、三種看法、固定路線飛一圈、看接點。只用瀏覽器內建的 WebGL2，不靠別的套件。
// 測試用 window.scenes：set({...}) 指定要看什麼；measure(看法, 畫質) 沿固定路線飛，回傳真的送進顯示卡的三角形與繪製次數。
const S = window.SCENE;
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
if (!gl) { $('name').textContent = '這台裝置不支援 WebGL2'; throw new Error('沒有 WebGL2'); }
const list = await (await fetch('scenes.json')).json();

// ---- 量測：把真正的繪製與貼圖呼叫包起來數，不信自己算的
const meter = { on: false, tris: 0, draws: 0, tex: 0 };
{
  const draw = (name, tris) => { const f = gl[name].bind(gl); gl[name] = (...a) => { if (meter.on) { meter.draws++; meter.tris += tris(a); } f(...a); }; };
  draw('drawElementsInstanced', (a) => (a[1] / 3) * a[4]); draw('drawArraysInstanced', (a) => (a[2] / 3) * a[3]);
  const BYTES = { [gl.R32F]: 4, [gl.RGBA8]: 4 };
  const two = gl.texStorage2D.bind(gl); gl.texStorage2D = (t, l, f, w, h) => { meter.tex += w * h * BYTES[f]; two(t, l, f, w, h); };
  const three = gl.texStorage3D.bind(gl); gl.texStorage3D = (t, l, f, w, h, d) => { meter.tex += w * h * d * BYTES[f]; three(t, l, f, w, h, d); };
}

const LIGHT = 'uniform float uFar;const vec3 SUN=normalize(vec3(-.81,.47,-.36));vec3 lit(vec3 c,vec3 n){return c*(.42+.18*n.y+.72*max(dot(n,SUN),0.));}vec3 haze(vec3 c,float d){return mix(c,vec3(.62,.70,.74),1.-exp(-d/uFar));}';
const program = (vs, fs) => {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, `#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;\n${src}`); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(p, k))) }); return { p, u };
};
// 地面：全部格子共用一片網格，高度從貼圖讀。貼圖一層是一格，35×35（四周多一點，算坡面用）
const PATCH = S.CELLS + 3;
const LAYERS = 1024;
const ground = program(`layout(location=0) in vec3 g;layout(location=1) in vec4 t;uniform mat4 uM;uniform float uHalf;uniform sampler2DArray uH;out vec3 vP;out vec3 vN;
vec3 at(ivec2 q){vec2 p=clamp(t.xy+vec2(q-1)*t.z,-uHalf,uHalf);return vec3(p.x,texelFetch(uH,ivec3(q,int(t.w)),0).r,-p.y);}
void main(){ivec2 q=ivec2(g.xy)+1;vec3 p=at(q);vec3 a=at(q+ivec2(1,0))-at(q-ivec2(1,0));vec3 b=at(q+ivec2(0,1))-at(q-ivec2(0,1));vec3 n=cross(a,b);vN=dot(n,n)>0.?normalize(n):vec3(0,1,0);p.y-=g.z*t.z*2.;vP=p;gl_Position=uM*vec4(p,1.);}`,
`in vec3 vP;in vec3 vN;uniform vec3 uEye;uniform sampler2D uG;uniform float uR,uKind,uIso;uniform vec3 uCover;out vec4 o;${LIGHT}
void main(){float h=vP.y;vec3 c;vec2 k=vec2(vP.x+uR,uR+vP.z)/(2.*uR);bool in1=all(greaterThan(k,vec2(0.)))&&all(lessThan(k,vec2(1.)));
if(uKind>.5)c=in1?texture(uG,k).rgb:(h>0.?uCover:vec3(.23,.38,.43));else c=h>0.?vec3(.66,.65,.60):mix(vec3(.46,.56,.56),vec3(.16,.27,.32),clamp(-h/8.,0.,1.));
float s=h/uIso;float w=fwidth(s);float line=1.-smoothstep(0.,1.4,abs(fract(s-.5)-.5)/max(w,1e-4));if(h>.6&&w<.45)c*=1.-.45*line;
vec3 n=normalize(vN);o=vec4(haze(lit(c,n),distance(vP,uEye)),1.);}`);
const things = program(`layout(location=0) in vec3 g;layout(location=1) in vec4 a;layout(location=2) in vec4 b;uniform mat4 uM;out vec3 vP;out float vY;
void main(){vec3 q=g*b.xyz;float s=sin(b.w),c=cos(b.w);vec3 p=vec3(a.x+q.x*c-q.z*s,a.z+q.y,-a.y+q.x*s+q.z*c);vP=p;vY=g.y;gl_Position=uM*vec4(p,1.);}`,
`in vec3 vP;in float vY;uniform vec3 uEye,uA,uB;out vec4 o;${LIGHT}
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(n,uEye-vP)<0.)n=-n;o=vec4(haze(lit(mix(uA,uB,smoothstep(.55,.95,vY)),n),distance(vP,uEye)),1.);}`);
const flat = program('layout(location=0) in vec3 g;uniform mat4 uM;out vec3 vP;void main(){vP=g;gl_Position=uM*vec4(g,1.);gl_PointSize=7.;}', `in vec3 vP;uniform vec4 uC;uniform vec3 uEye;out vec4 o;${LIGHT}void main(){o=vec4(uC.a<1.?haze(uC.rgb,distance(vP,uEye)):uC.rgb,uC.a);}`);

const buffer = (target, data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
const instances = gl.createBuffer();
const instanced = (count, stride) => { for (let i = 0; i < count; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(i + 1, 1); } };
const tileVao = gl.createVertexArray();
let tileIndex = 0;
{ // 32×32 的方格，四邊往下折一圈裙邊
  const n = S.CELLS + 1; const v = []; const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v.push(i, j, 0);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  const side = (f) => { const base = v.length / 3; for (let i = 0; i < n; i++) { const [x, y] = f(i); v.push(x, y, 0, x, y, 1); } for (let i = 0; i < n - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  side((i) => [i, 0]); side((i) => [i, n - 1]); side((i) => [0, i]); side((i) => [n - 1, i]);
  gl.bindVertexArray(tileVao); buffer(gl.ARRAY_BUFFER, new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx)); gl.bindBuffer(gl.ARRAY_BUFFER, instances); instanced(1, 16); tileIndex = idx.length;
}
const meshVaos = new Map();
function meshVao(key) { if (!meshVaos.has(key)) { const m = S.mesh(...key.split('|')); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl.ARRAY_BUFFER, new Float32Array(m.flat())); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, instances); instanced(2, 32); meshVaos.set(key, { vao, n: m.length }); } return meshVaos.get(key); }
const lineVao = gl.createVertexArray(); const lineBuf = gl.createBuffer(); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
const COLORS = { box: [[0.62, 0.57, 0.5], [0.7, 0.66, 0.6]], palm: [[0.45, 0.4, 0.33], [0.4, 0.5, 0.33]], stump: [[0.4, 0.34, 0.27], [0.5, 0.42, 0.32]], bush: [[0.4, 0.47, 0.32], [0.45, 0.52, 0.36]], rock: [[0.5, 0.49, 0.46], [0.6, 0.58, 0.55]] };

// ---- 場景
let now = null; const loaded = new Map();
async function load(id) {
  if (loaded.has(id)) return loaded.get(id);
  const get = (f) => fetch(`data/${id}/${f}`).then((r) => { if (!r.ok) throw new Error(`抓不到 ${f}`); return r; });
  const [terrain, anchors, scatter, buf, png] = await Promise.all([get('terrain.json').then((r) => r.json()), get('anchors.json').then((r) => r.json()), get('places.json').then((r) => r.json()), get('height.bin').then((r) => r.arrayBuffer()), get('ground.png').then((r) => r.blob())]);
  const s = S.scene({ terrain, anchors, buffer: buf, scatter }); const img = await createImageBitmap(png, { colorSpaceConversion: 'none' });
  s.kinds = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.kinds); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, img.width, img.height); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  s.heights = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.heights); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R32F, PATCH, PATCH, LAYERS); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  s.slots = new Map(); s.free = Array.from({ length: LAYERS }, (_, i) => i); s.id = id; loaded.set(id, s); return s;
}
let tick = 0;
function slot(e, n, step) { // 這一格的高度放在貼圖第幾層；滿了就換掉最久沒看到的
  const key = `${e}|${n}|${step}`; let t = now.slots.get(key);
  if (!t) {
    if (!now.free.length) { let old = null; for (const [k, v] of now.slots) if (!old || v.tick < old[1].tick) old = [k, v]; if (old[1].tick === tick) throw new Error('同一刻的地面格子超過 1024'); now.slots.delete(old[0]); now.free.push(old[1].layer); }
    t = { layer: now.free.pop() }; const d = new Float32Array(PATCH * PATCH); const c = (v) => Math.min(now.half, Math.max(-now.half, v));
    for (let j = 0; j < PATCH; j++) for (let i = 0; i < PATCH; i++) d[j * PATCH + i] = now.h(c(e + (i - 1) * step), c(n + (j - 1) * step));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, now.heights); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, t.layer, PATCH, PATCH, 1, gl.RED, gl.FLOAT, d); now.slots.set(key, t);
  }
  t.tick = tick; return t.layer;
}
const ANCHOR = { gun: [1, 0.35, 0.3], spawn: [0.4, 0.8, 1], beach: [1, 0.85, 0.3], lane: [1, 0.75, 0.2], area: [0.5, 1, 0.5], tgt: [1, 0.5, 0.9], depth: [0.5, 0.7, 1], burn: [1, 0.6, 0.1], blast: [1, 0.6, 0.1], smoke: [0.8, 0.8, 0.8] };
const state = { id: list.scenes[0]?.id, look: 'pass', quality: 'auto', kind: false, anchors: false, plants: true, fly: null, shot: false };
const cam = { at: [0, 0], hdg: 300, pitch: -30, dist: 1500 };
let fixed = null; // 固定路線或截圖指定的鏡頭
function camera() { const aspect = canvas.width / canvas.height; if (fixed) return { ...fixed, aspect }; const r = Math.PI / 180; const flatD = cam.dist * Math.cos(cam.pitch * r); const eye = [cam.at[0] - Math.sin(cam.hdg * r) * flatD, cam.at[1] - Math.cos(cam.hdg * r) * flatD, Math.max(0, now.h(...cam.at)) - Math.sin(cam.pitch * r) * cam.dist]; eye[2] = Math.max(eye[2], Math.max(0, now.h(eye[0], eye[1])) + 2); return { eye, hdg: cam.hdg, pitch: cam.pitch, fov: 50, aspect }; }

function draw() {
  if (!now) return null;
  const k = Math.min(2, devicePixelRatio); const [w, h] = [Math.round(canvas.clientWidth * k), Math.round(canvas.clientHeight * k)];
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  tick++; const c = camera(); const m = S.matrix(c, Math.min(100, Math.max(1, c.eye[2] / 8)), 150000); const look = state.look; const f = S.frame(now, c, look, state.quality); const eye = [c.eye[0], c.eye[2], -c.eye[1]];
  gl.viewport(0, 0, w, h); gl.clearColor(0.62, 0.7, 0.74, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const use = (p) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uM, false, m); gl.uniform3fv(p.u.uEye, eye); gl.uniform1f(p.u.uFar, Math.max(14000, c.eye[2] * 8)); return p.u; }; // 越高看得越遠，俯視大場景才不會整片灰
  // 比 8 公尺深的整格不送進顯示卡（海面底下看不到），這裡墊一片深海的顏色
  const x = use(flat); const lines = (pts, mode, color) => { gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts.flat()), gl.DYNAMIC_DRAW); gl.uniform4f(x.uC, ...color); gl.drawArrays(mode, 0, pts.length); };
  const q = 60000; const sheet = (y) => [[-q, y, -q], [q, y, -q], [q, y, q], [-q, y, -q], [q, y, q], [-q, y, q]];
  lines(sheet(-8), gl.TRIANGLES, [...(state.kind ? [0.23, 0.38, 0.43] : [0.16, 0.27, 0.32]).map((v) => v * 0.937), 0.999]);
  meter.tris = 0; meter.draws = 0; meter.on = true;
  const u = use(ground); gl.uniform1f(u.uIso, now.terrain.radiusM > 5000 ? 20 : 5); gl.uniform1f(u.uHalf, now.half); gl.uniform1f(u.uR, now.terrain.radiusM); gl.uniform1f(u.uKind, state.kind ? 1 : 0); gl.uniform3f(u.uCover, ...(now.terrain.outer?.cover === 'grass' ? [0.41, 0.5, 0.27] : [0.23, 0.35, 0.19])); gl.uniform1i(u.uH, 0); gl.uniform1i(u.uG, 1);
  const rows = Object.values(f.tiles).map((l) => l.map(([e, n, step]) => [e, n, step, slot(e, n, step)]));
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, now.heights); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, now.kinds); gl.bindVertexArray(tileVao);
  for (const l of rows) if (l.length) { gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l.flat()), gl.DYNAMIC_DRAW); gl.drawElementsInstanced(gl.TRIANGLES, tileIndex, gl.UNSIGNED_SHORT, 0, l.length); }
  const v = use(things);
  for (const { key, list: items } of f.things) {
    const shape = key.split('|')[0]; if (!state.plants && shape !== 'box') continue; const mesh = meshVao(key); gl.uniform3fv(v.uA, COLORS[shape][0]); gl.uniform3fv(v.uB, COLORS[shape][1]);
    const d = new Float32Array(items.length * 8); items.forEach((t, i) => d.set([t.at[0], t.at[1], t.y, 0, ...(shape === 'palm' || shape === 'stump' ? [t.size[2], t.size[2], t.size[2]] : [t.size[0], t.size[2], t.size[1]]), (t.hdg * Math.PI) / 180], i * 8));
    gl.bindVertexArray(mesh.vao); gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.n, items.length);
  }
  meter.on = false; const got = { tris: meter.tris, draws: meter.draws };
  // 海面由引擎負責，這裡只墊一片平的，不算進場景
  use(flat);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 6); lines(sheet(0), gl.TRIANGLES, [0.24, 0.41, 0.48, 0.62]); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
  $('tags').replaceChildren();
  if (state.anchors) {
    gl.disable(gl.DEPTH_TEST);
    for (const [name, a] of Object.entries(now.anchors.anchors)) {
      const up = (p) => [p[0], (p[2] ?? (a.snap === 'water' ? 0 : Math.max(0, now.h(p[0], p[1]))) + (a.up ?? 0)) + 1, -p[1]]; const color = [...(ANCHOR[name.split('_')[0]] || [1, 1, 1]), 1]; let pts = (a.at ? [a.at] : a.line || a.poly).map(up);
      const tag = pts[Math.floor(pts.length / 2)]; if (a.r && !name.startsWith('smoke')) pts = Array.from({ length: 25 }, (_, i) => up([a.at[0] + Math.sin((i * Math.PI) / 12) * a.r, a.at[1] + Math.cos((i * Math.PI) / 12) * a.r])); if (a.poly) pts.push(pts[0]);
      lines(pts, pts.length > 1 ? gl.LINE_STRIP : gl.POINTS, color); if (a.hdg !== undefined && a.at) { const r = (a.hdg * Math.PI) / 180; lines([up(a.at), up([a.at[0] + Math.sin(r) * 14, a.at[1] + Math.cos(r) * 14])], gl.LINES, color); }
      const o = [0, 1, 2, 3].map((i) => tag[0] * m[i] + tag[1] * m[4 + i] + tag[2] * m[8 + i] + m[12 + i]); if (o[3] <= 0 || Math.abs(o[0]) > o[3] || Math.abs(o[1]) > o[3]) continue;
      const e = document.createElement('span'); e.textContent = name; e.style.left = `${((o[0] / o[3] + 1) / 2) * canvas.clientWidth}px`; e.style.top = `${((1 - o[1] / o[3]) / 2) * canvas.clientHeight}px`; $('tags').append(e);
    }
  }
  return got;
}
const kb = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1000)} KB`); const wan = (n) => `${(n / 10000).toFixed(1)} 萬`;
function ui() {
  const info = list.scenes.find((s) => s.id === state.id); $('name').textContent = info.name; $('sub').textContent = `${info.proxy ? '替身' : `${info.level} 級`}，目標 ${info.targetLevel} 級。接點 ${Object.keys(now.anchors.anchors).length} 個${now.anchors.frozen ? '，已凍結' : '，還沒凍結'}`;
  const row = (id, items) => $(id).replaceChildren(...items.map(([t, on, f]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', String(on)); b.onclick = f; return b; }));
  row('look', [...Object.entries(S.RINGS.looks).map(([k, v]) => [v.name, state.look === k && !state.fly, () => set({ look: k, fly: null })]), ['飛一圈', Boolean(state.fly), () => (state.fly ? set({ fly: null }) : fly())]]);
  row('show', [['地面種類', state.kind, () => set({ kind: !state.kind }, false)], ['接點', state.anchors, () => set({ anchors: !state.anchors }, false)], ['植被', state.plants, () => set({ plants: !state.plants }, false)]]);
  $('scene').replaceChildren(...list.scenes.map((s) => new Option(s.name, s.id, false, s.id === state.id))); $('quality').replaceChildren(...Object.entries(S.QUALITY).map(([k, q]) => new Option(`畫質：${q.name}`, k, false, k === state.quality)));
  const head = ['看法', '三角形', '繪製', '預算']; const body = Object.entries(S.RINGS.looks).map(([k, v]) => { const c = info.budget.looks[k][state.quality]; const free = S.QUALITY[state.quality].free; return [v.name, wan(c.tris), `${c.draws} 次`, free ? '不限' : `${wan(c.limit.tris)}、${c.limit.draws} 次`, !free && (c.tris > c.limit.tris || c.draws > c.limit.draws)]; });
  $('cost').replaceChildren(...[head, ...body, ['檔案', kb(info.budget.files.gz), '貼圖', kb(info.budget.textures)]].map((r, i) => { const t = document.createElement('tr'); if (r[4]) t.className = 'over'; for (const c of r.slice(0, 4)) { const d = document.createElement(i ? 'td' : 'th'); d.textContent = c; t.append(d); } return t; }));
  $('credit').textContent = info.credits.join('　'); document.body.classList.toggle('shot', state.shot);
}
const VIEW = { ground: (R) => ({ at: [-90, 303], hdg: 262, pitch: -4, dist: Math.min(160, R / 5) }), pass: (R) => ({ at: [0, 0], hdg: 300, pitch: -28, dist: Math.max(900, R * 1.9) }), high: (R) => ({ at: [0, 0], hdg: 0, pitch: -75, dist: Math.max(5000, R) }) };
async function set(o = {}, move = true) {
  Object.assign(state, o); if (!now || now.id !== state.id) { now = await load(state.id); move = true; }
  if (o.cam) { fixed = o.cam; } else if (move && !state.fly) { fixed = null; const v = VIEW[state.look](now.terrain.radiusM); if (state.look === 'ground') { const b = Object.entries(now.anchors.anchors).find(([n]) => n.startsWith('beach_'))?.[1]; if (b) { v.at = b.at; v.hdg = b.hdg; } } Object.assign(cam, v); }
  ui(); return draw();
}
let run = 0;
async function fly() { // 沿固定路線飛一圈，中間補平
  const cams = S.route(now, state.look, canvas.width / canvas.height); const id = ++run; state.fly = id; ui(); const t0 = performance.now(); const each = state.look === 'ground' ? 900 : 700;
  const step = () => { if (state.fly !== id) return; const t = (performance.now() - t0) / each; const i = Math.floor(t); if (i >= cams.length - 1) { set({ fly: null }); return; } const [a, b] = [cams[i], cams[i + 1]]; const u = t - i; const turn = ((((b.hdg - a.hdg) % 360) + 540) % 360) - 180; fixed = Math.hypot(b.eye[0] - a.eye[0], b.eye[1] - a.eye[1]) > 800 && state.look === 'ground' ? a : { ...a, eye: a.eye.map((v, k) => v + (b.eye[k] - v) * u), hdg: a.hdg + turn * u, pitch: a.pitch + (b.pitch - a.pitch) * u }; draw(); requestAnimationFrame(step); }; requestAnimationFrame(step);
}
// ---- 手指與滑鼠
const held = new Map(); let gap = 0;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (state.fly) { state.fly = null; ui(); } if (fixed) { cam.at = [fixed.eye[0], fixed.eye[1]]; cam.hdg = fixed.hdg; cam.dist = 400; cam.pitch = -20; fixed = null; } });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { held.delete(e.pointerId); gap = 0; });
canvas.addEventListener('pointermove', (e) => {
  const p = held.get(e.pointerId); if (!p) return; const [dx, dy] = [e.clientX - p[0], e.clientY - p[1]]; held.set(e.pointerId, [e.clientX, e.clientY]); const r = (cam.hdg * Math.PI) / 180;
  if (held.size > 1 || e.buttons === 2) { const k = (cam.dist / canvas.clientHeight) * (held.size > 1 ? 0.5 : 1); cam.at[0] += (-dx * Math.cos(r) + dy * Math.sin(r)) * k; cam.at[1] += (dx * Math.sin(r) + dy * Math.cos(r)) * k; cam.at = cam.at.map((v) => Math.min(now.half, Math.max(-now.half, v))); if (held.size > 1) { const [a, b] = [...held.values()]; const g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / g); gap = g; } } else { cam.hdg = (cam.hdg + dx * 0.3 + 360) % 360; cam.pitch = Math.max(-89, Math.min(10, cam.pitch - dy * 0.25)); }
  moved();
});
const zoom = (k) => { cam.dist = Math.min(20000, Math.max(8, cam.dist * k)); };
function moved() { const l = S.lookAt(camera().eye[2]); if (l !== state.look) { state.look = l; ui(); } draw(); }
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); moved(); }, { passive: false }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
$('scene').onchange = (e) => set({ id: e.target.value, fly: null }); $('quality').onchange = (e) => set({ quality: e.target.value }, false); $('hide').onclick = () => { $('hide').textContent = document.body.classList.toggle('bare') ? '展開' : '收起'; }; addEventListener('resize', draw);
if (innerWidth < 700 || innerHeight < 500) $('hide').click();
await set();
window.scenes = {
  set, S, list,
  // 沿固定路線一格一格畫，量真的數字
  async measure(id, look, quality) { await set({ id, look, quality, plants: true, fly: null }); const out = []; for (const c of S.route(now, look, canvas.width / canvas.height)) { fixed = c; out.push(draw()); } fixed = null; return out; },
  files: (id) => performance.getEntriesByType('resource').filter((r) => r.name.includes(`/data/${id}/`)).map((r) => [r.name.split('/').pop(), r.encodedBodySize, r.decodedBodySize]),
  textures: () => meter.tex, height: (e, n) => now.h(e, n), error: () => gl.getError(),
};
