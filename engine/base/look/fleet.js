// 全部的船一起畫的兩樣東西：尾流與水線的白沫（一次繪製）、煙囪煙（一次繪製）。每艘船的位置、速度、外形放在兩張小表裡，幾艘都一樣是兩次。
import { DataTexture, DoubleSide, Float32BufferAttribute, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, RGBAFormat, ShaderMaterial, Vector3 } from 'three';
import { fogGlsl } from '../draw/fog.js';
import { WAVES } from '../../world/draw/glsl.js';
/** 同時最多幾艘、幾種外形；外形取幾段；一艘幾團煙（精緻、標準） */
export const MAX = 64, SHAPES = 32, CUT = 64, PUFFS = [26, 16];
/** 煙跟著風走幾成：照實的風速，煙一下就散了，看不出是一條 */
const DRIFT = .33;

/** 白沫的網格：[左右, 橫的 0–1, 縱的 0–1, 種類]。0 水線 1 艏浪 2 艉流 3 沿船身翻起 4 浪脊 5 水霧 6 艏柱飛沫 */
export function foamGeometry() {
  const P = /** @type {number[]} */ ([]), I = /** @type {number[]} */ ([]); let n = 0;
  const strip = (/** @type {number} */ side, /** @type {number} */ kind, /** @type {number} */ steps, /** @type {number} */ from = 0) => { for (let i = 0; i <= steps; i++) { P.push(side, from, i / steps, kind, side, 1, i / steps, kind); if (i) I.push(n - 2, n - 1, n + 1, n - 2, n + 1, n); n += 2; } };
  for (const s of [-1, 1]) { for (const k of [0, 3, 5]) strip(s, k, 44); for (const k of [1, 4]) strip(s, k, 18); } strip(1, 2, 12, -1);
  const spray = I.length; let sd = 270; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  // 飛沫：四個角的 [左右 × (1 + 種子), 角, 角, 6 + 前後]
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, se = (i + rnd()) / 12, at = rnd() * .9; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) P.push(s * (1 + se), a, b, 6 + at); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
  const g = new InstancedBufferGeometry(); g.setAttribute('aFoam', new Float32BufferAttribute(P, 4)); g.setIndex(I); return { g, spray, all: I.length };
}
function smokeGeometry() {
  const P = [], A = [], I = []; let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let b = 0; b < PUFFS[0]; b++) { const se = rnd(), a0 = (b * .61803399) % 1; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, 0); A.push(a0, se); } I.push(b * 4, b * 4 + 1, b * 4 + 2, b * 4, b * 4 + 2, b * 4 + 3); }
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setAttribute('aPuff', new Float32BufferAttribute(A, 2)); g.setIndex(I); return g;
}
const TABLE = 'uniform sampler2D tShip,tShape;vec4 ship(int k){return texelFetch(tShip,ivec2(k,gl_InstanceID),0);}\n';
const FOG = `varying vec3 vRay;${fogGlsl}`;

/** @param {{ scene: any, fog: any, shared: any, ledger: import('../../public.d.ts').MemoryLedger }} o `shared`＝`index.js` 的共用參數 */
export function makeFleet({ scene, fog, shared, ledger }) {
  const table = (/** @type {number} */ w, /** @type {number} */ h) => { const t = new DataTexture(new Float32Array(w * h * 4), w, h, RGBAFormat, FloatType); t.magFilter = t.minFilter = NearestFilter; t.needsUpdate = true; return t; };
  const tShip = table(4, MAX), tShape = table(CUT + 1, SHAPES), ships = /** @type {Float32Array} */ (/** @type {any} */ (tShip.image).data), shapes = /** @type {Float32Array} */ (/** @type {any} */ (tShape.image).data), foam = foamGeometry(), off = ledger.add('mesh', foam.g.attributes.aFoam.array.byteLength + tShape.image.width * SHAPES * 16, '尾流');
  const waves = { uPh: { value: [0, 0, 0, 0] }, uSea: { value: [0, 0, 0, 0] }, tShoal: { value: null }, uShoal: { value: [0, 0, 0, 0] } };
  const own = { tShip: { value: tShip }, tShape: { value: tShape }, uFoam: { value: new Vector3() }, uCa: { value: new Vector3() }, uCs: { value: new Vector3() }, uSunD: { value: new Vector3(0, 1, 0) } };
  const wakeMat = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...own, ...waves, ...fog.uniforms, tNoise: shared.tNoise, uTime: shared.uTime },
    vertexShader: `${TABLE}${WAVES}attribute vec4 aFoam;uniform float uTime;varying vec3 vP;varying vec3 vL;varying float vG,vA;varying vec3 vRay;
vec4 S0,S1,S3,H;vec3 row(float z){float f=clamp((z-H.x)/(H.y-H.x),0.,1.)*${CUT - 1}.;int i=int(min(f,${CUT - 2}.)),r=int(S3.w);return mix(texelFetch(tShape,ivec2(i+1,r),0).xyz,texelFetch(tShape,ivec2(i+2,r),0).xyz,f-float(i));}
void main(){S0=ship(0);S1=ship(1);S3=ship(3);H=texelFetch(tShape,ivec2(0,int(S3.w)),0);float z0=H.x,z1=H.y,L=z1-z0,B=H.z,u=aFoam.y,t=aFoam.z,k=aFoam.w,sg=sign(aFoam.x),gq=1.,kk=min(k,6.);vec3 lp;vec3 bb=vec3(0.);
  if(k<.5||k>2.5&&k<3.5||k>4.5&&k<5.5){float z=mix(z0-1.,z1+1.5,t);vec3 r=row(z);float w=max(0.,r.z),fl=max(0.,(r.y-r.z)/max(2.,r.x));
    if(k<.5)lp=vec3(u<.5?max(0.,w-.9):w+1.2+t*B*.13,0.,z);
    else if(k<4.){float hh=(.4+B*.085*exp(-t*9.)+B*.025*smoothstep(.8,1.,t))*smoothstep(0.,.012,t)*S1.w;lp=u<.5?vec3(w+.12,-.3,z):vec3(w+.3+hh*fl,hh,z);}
    else{float hm=(.9+B*.075*exp(-t*5.))*smoothstep(0.,.02,t)*S1.w;lp=u<.5?vec3(w+.25,-.25,z):vec3(w+.7+hm*(fl+.25),hm,z);}}
  else if(k<1.5||k>3.5&&k<4.5){float s=L*1.45*pow(t,1.6),z=z0+1.+s,xc=max(row(z).z+.4,s*.30),hw=1.+s*.07;if(k<2.)lp=vec3(u<.5?max(0.,xc-hw):xc+hw,0.,z);else{float hh=(B*.05*exp(-t*3.2)+.15)*S1.w;lp=u<.5?vec3(xc,-.3,z):vec3(xc+hh*.5,hh,z);}}
  else if(k<2.5){float s=L*1.7*pow(t,1.4);lp=vec3(u*(B*.40+s*.075),0.,z1-L*.07+s);}
  else{float se=abs(aFoam.x)-1.,ph=fract(se*7.31+uTime*.42*(.7+.6*se)),up=4.*ph*(1.-ph),sz=B*(.028+.045*se)*(.5+.9*ph);
    lp=vec3(.3+ph*B*(.04+.07*se),.3+B*(.035+.075*se)*pow(up,.8)*S1.w,z0+.5+(k-6.)*B*.18+ph*B*.16);gq=(1.-ph)*smoothstep(0.,.12,ph);vL=vec3(se*37.,ph,sz);
    bb=(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*(u-.5)+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*(t-.5))*sz;}
  if(k<5.7)vL=vec3(lp.x*sg,lp.y,lp.z);lp.x*=sg;vP=vec3(u,t,k<5.7?k:6.);
  // S1.xy＝船頭朝哪；S0＝船在哪（減掉鏡頭）
  vec2 f=S1.xy;vec3 q=vec3(S0.x-f.x*lp.z-f.y*lp.x,lp.y+.32,S0.z-f.y*lp.z+f.x*lp.x)+bb;
  vec4 wp=modelMatrix*vec4(q.x,0.,q.z,1.);vec2 e=wp.xz-cameraPosition.xz;float r=length(e);if(r<900.&&uSea.x>0.)q.y+=waves(e,1.-smoothstep(vec4(.55),vec4(1.),r/(vec4(74.4,47.3,31.5,19.2)*12.))).x*shoal(e).x;
  wp.y=q.y+S0.y;vec3 tc=cameraPosition-wp.xyz;vG=k>5.7?gq:k>2.5?1.-smoothstep(.12,.55,abs(tc.y)/length(tc)):1.;vA=S0.w;vRay=-tc;
  gl_Position=vA>.004?projectionMatrix*viewMatrix*wp:vec4(0.,0.,-2.,1.);vL.z-=k<5.7?S1.z:0.;}`,
    fragmentShader: `uniform vec3 uFoam;uniform sampler2D tNoise;varying vec3 vP;varying vec3 vL;varying float vG,vA;${FOG}
float no(vec2 p){return clamp((texture2D(tNoise,p).r-.5)*1.6+.53,0.,1.);}
void main(){float u=vP.x,t=vP.y,k=vP.z,a,br=1.,uK=vA;vec3 col;
  if(k>5.5){vec2 c=vec2(u,t)-.5;float n=no(c*.9+vec2(vL.x,vL.x*.37));a=smoothstep(.5,.10,length(c)+(.5-n)*.55)*.55*vG*uK;if(a<.004)discard;col=uFoam*(.78+.3*n);}
  else{vec2 q=vec2(vL.x+vL.y*.7,vL.z);float n1=no(q*.043),n2=no(q.yx*.0147+.37),lace=smoothstep(.36,.66,n1*.65+n2*.4);
    if(k<.5)a=pow(1.-u,1.3)*(.50+.45*smoothstep(0.,.10,t)+.4*smoothstep(.75,1.,t));
    else if(k<1.5){float e=1.-abs(2.*u-1.);a=e*pow(1.-t,1.4)*smoothstep(0.,.02,t)*.62;lace*=smoothstep(.30,.62,n2);br=.8;}
    else if(k<2.5){float e=1.-u*u,st=no(vec2(vL.x*.085,vL.z*.016));a=e*pow(1.-t,1.2)*smoothstep(0.,.04,t)*.66*(.45+.9*st);lace=.5+.5*smoothstep(.30,.70,n1*.5+st*.55);br=.80;}
    else if(k<3.5)a=(1.-u)*(1.-u)*(.42+.9*exp(-t*7.)+.5*smoothstep(.78,1.,t))*(.35+.65*smoothstep(.42,.60,n2*.6+n1*.45));
    else if(k<4.5)a=(1.-u)*pow(1.-t,1.2)*smoothstep(0.,.03,t)*.66;
    else{a=pow(1.-u,1.6)*(.20+.50*exp(-t*5.))*(.55+.75*n2)*smoothstep(0.,.04,u);lace=1.;br=.88;}
    a=clamp(a,0.,1.);a*=mix(lace,1.,a*a*.7)*uK*vG;if(a<.004)discard;col=uFoam*(br*(.62+.38*n1));}
  gl_FragColor=vec4(mix(col,uFogColor,fogAmount(vRay)),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const smokeMat = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...own, ...fog.uniforms, tNoise: shared.tNoise, uTime: shared.uTime },
    vertexShader: `${TABLE}attribute vec2 aPuff;uniform float uTime;uniform vec3 uSunD;varying vec4 vQ;varying vec3 vS;varying vec2 vA;varying float vTp;varying vec3 vRay;
void main(){vec4 O=ship(2),D=ship(3);vec3 dr=vec3(D.x,0.,D.y);float se=aPuff.y,ag=fract(aPuff.x+float(gl_InstanceID)*.37+uTime*.021*(.85+.3*se)),tau=50.*pow(ag,1.35),W=D.z;   // 越年輕的越多：煙囪口附近連成一條
  // 六成是煙芯（深、貼著中心）、四成是煙幕（淡、大、偏得遠）；每團照煙齡往旁邊與上下散開
  float r1=fract(se*37.13)-.5,r2=fract(se*91.71)-.5,vl=step(.6,fract(se*5.31)),spr=W*(1.8+.66*pow(tau,.85))*(1.+.7*vl);
  vec3 c=O.xyz+dr*tau,sdv=normalize(vec3(-dr.z,0.,dr.x)+vec3(1e-4,0.,0.));c.y+=W*(20.*(1.-exp(-tau*.08))+tau*.22)+cos(se*23.+tau*.27)*tau*.09+r2*1.2*spr;c+=sdv*(sin(se*40.+tau*.33+uTime*.15)*tau*.15*W+r1*2.*spr);
  float sz=W*(3.2+(1.3+1.4*se)*pow(tau,.62))*(1.+.25*vl),al=O.w*smoothstep(0.,.02,ag)*pow(1.-ag,1.25)*(.48+.3*se)*(1.-.4*vl);
  vec4 mv=modelViewMatrix*vec4(c,1.);vec3 wp=(modelMatrix*vec4(c,1.)).xyz;al*=smoothstep(sz*.8,sz*3.5,-mv.z);vTp=smoothstep(.12,.7,(cameraPosition.y-wp.y)/max(distance(cameraPosition,wp),1.));
  vec2 k=position.xy,dv=(viewMatrix*vec4(dr,0.)).xy;float dl=length(dv)/max(length(dr),.01);dv=dl>.05?normalize(dv):vec2(1.,0.);vec2 pv=vec2(-dv.y,dv.x);al*=.38+.62*dl;
  mv.xy+=(dv*(k.x*(1.+(1.+1.1*ag)*dl))+pv*k.y)*sz;vec3 sv=normalize((viewMatrix*vec4(uSunD,0.)).xyz);vQ=vec4(k,se*7.3,se*3.1+ag*.35);vS=vec3(dot(sv.xy,dv),dot(sv.xy,pv),sv.z);vA=vec2(al,ag+.25*vl);vRay=wp-cameraPosition;
  gl_Position=al>.003?projectionMatrix*mv:vec4(0.,0.,-2.,1.);}`,
    fragmentShader: `uniform sampler2D tNoise;uniform vec3 uCa,uCs;varying vec4 vQ;varying vec3 vS;varying vec2 vA;varying float vTp;${FOG}
float no(vec2 p){return clamp((texture2D(tNoise,p).r-.5)*1.6+.53,0.,1.);}
void main(){vec2 c=vQ.xy;float r=length(c);if(r>1.)discard;float n=no(c*.19+vQ.zw)*.62+no(c*.55+vQ.wz)*.38,a=smoothstep(1.,.12,r+(.5-n)*(1.05+.5*vA.y))*smoothstep(1.,.62,r)*vA.x;if(a<.004)discard;
  float l=.5+.5*dot(vec3(c,sqrt(max(0.,1.-r*r))),vS);gl_FragColor=vec4(mix((uCa*(.6+.7*n)+uCs*(l*l))*vec3(1.,.93,.85)*(1.+vA.y*1.1)*(1.+1.6*vTp),uFogColor,fogAmount(vRay)),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = (/** @type {any} */ g, /** @type {any} */ m, /** @type {number} */ order, /** @type {string} */ name) => { const o = new Mesh(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = order; o.visible = false; g.instanceCount = 0; scene.add(o); return o; };
  const wake = mesh(foam.g, wakeMat, 1, 'look-wake'), smoke = mesh(smokeGeometry(), smokeMat, 2, 'look-smoke');
  /** @type {Map<string, number>} */ const rowOf = new Map(); /** @type {Map<number, { run: number, at: number }>} */ const run = new Map();
  /** 外形表的第幾列；滿了就用第一列 @param {string} unit @param {number[][]} rows */
  function shape(unit, rows) {
    let r = rowOf.get(unit); if (r !== undefined) return r; r = rowOf.size; if (r >= SHAPES) return 0; rowOf.set(unit, r);
    const z0 = rows[0][0], z1 = rows[rows.length - 1][0], o = r * (CUT + 1) * 4; let j = 0; shapes.set([z0, z1, 2 * Math.max(...rows.map(q => q[3])), 0], o);
    for (let i = 0; i < CUT; i++) { const z = z0 + (z1 - z0) * i / (CUT - 1); while (j < rows.length - 2 && rows[j + 1][0] < z) j++; const a = rows[j], b = rows[j + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); for (let c = 0; c < 3; c++) shapes[o + 4 + i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t; }
    tShape.needsUpdate = true; return r;
  }
  const V = new Vector3(), F = new Vector3();
  return {
    parts: { wake: true, smoke: true }, wake, smoke,
    /** 接上海面的浪，沒有就當平的 @param {any} s `world.shared` */
    sea(s) { for (const k of Object.keys(waves)) wakeMat.uniforms[k] = s?.[k] || /** @type {any} */ (waves)[k]; },
    /** @param {{ sunDir: Vector3, sun: Vector3, up: Vector3, dn: Vector3 }} l */
    light(l) { const A = .34, s = l.sun, k = Math.max(0, l.sunDir.y) * A; own.uFoam.value.set(s.x * k + l.up.x * A, s.y * k + l.up.y * A, s.z * k + l.up.z * A); own.uCa.value.set(l.up.x * .7 + l.dn.x * .3, l.up.y * .7 + l.dn.y * .3, l.up.z * .7 + l.dn.z * .3).multiplyScalar(.05); own.uCs.value.copy(s).multiplyScalar(.05); own.uSunD.value.copy(l.sunDir); },
    /**
     * @param {{ id: number, unit: string, pose: import('../draw/pose.js').Pose, view: any, sheet: import('./body.js').Sheet, funnel: number }[]} list 在場的船，近的在前 @param {Vector3} eye 主鏡頭 @param {{ x: number, y: number, z: number }} wind 風，公尺／秒 @param {number} t 秒 @param {number} q 畫質 0–2
     */
    frame(list, eye, wind, t, q) {
      let n = 0, any = false;
      for (const s of list) {
        if (n >= MAX) break; const rows = /** @type {number[][]} */ (s.sheet.rows), p = s.pose.pos, v = s.view.vel, speed = Math.hypot(v[0], v[2]), alive = s.view.life !== 'dying' && s.view.life !== 'gone' && !s.view.sink?.under;
        let r = run.get(s.id); if (!r) run.set(s.id, r = { run: 0, at: t }); r.run = (r.run + speed * Math.min(1, Math.max(0, t - r.at))) % 1e5; r.at = t; if (!alive || speed < .3) continue;
        F.set(0, 0, -1).applyQuaternion(s.pose.rot); const len = Math.hypot(F.x, F.z) || 1, k = Math.min(1, speed / 11), row = shape(s.unit, rows), beam = shapes[row * (CUT + 1) * 4 + 2], big = Math.min(1, beam / 38.9), o = n * 16;
        const mid = s.sheet.body?.layout?.funnel, out = s.sheet.body?.points?.smoke_funnel?.at || (Array.isArray(mid) ? [mid[0], mid[1] * 1.2, mid[2]] : null), foul = 1 + .5 * s.funnel;
        ships[o] = p.x - eye.x; ships[o + 1] = 0; ships[o + 2] = p.z - eye.z; ships[o + 3] = this.parts.wake && speed > 1.5 ? .9 * k : 0; ships[o + 4] = F.x / len; ships[o + 5] = F.z / len; ships[o + 6] = r.run; ships[o + 7] = .35 + .65 * k;
        if (Array.isArray(out) && q >= 1 && speed > 1) { V.fromArray(out).applyQuaternion(s.pose.rot).add(p).sub(eye); ships[o + 8] = V.x; ships[o + 9] = V.y; ships[o + 10] = V.z; ships[o + 11] = (.34 + .65 * big) * foul * Math.min(1, Math.max(.4, speed / 6)); any = true; } else ships[o + 11] = 0;
        ships[o + 12] = wind.x * DRIFT - v[0]; ships[o + 13] = wind.z * DRIFT - v[2]; ships[o + 14] = big ** .5; ships[o + 15] = row; n++;
      }
      if (run.size > 512) for (const [id, r] of run) if (t - r.at > 10) run.delete(id);
      if (n) tShip.needsUpdate = true; foam.g.instanceCount = smoke.geometry.instanceCount = n; foam.g.setDrawRange(0, q >= 1 ? foam.all : foam.spray); smoke.geometry.setDrawRange(0, PUFFS[q >= 2 ? 0 : 1] * 6);
      wake.visible = n > 0 && this.parts.wake; smoke.visible = any && this.parts.smoke; wake.position.set(eye.x, 0, eye.z); smoke.position.copy(eye); wake.updateMatrixWorld(); smoke.updateMatrixWorld();
    },
    /** 換一段 */ clear() { run.clear(); wake.visible = smoke.visible = false; },
    lost() { tShip.needsUpdate = tShape.needsUpdate = true; },
    close() { off(); scene.remove(wake, smoke); foam.g.dispose(); smoke.geometry.dispose(); wakeMat.dispose(); smokeMat.dispose(); tShip.dispose(); tShape.dispose(); },
  };
}
