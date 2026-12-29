// 雲層、雨區、煙幕：一條視線一條視線走過去算。先用一半的解析度畫進自己的畫布（每個鏡頭各畫一次），再疊回主畫面。
// 疊回去分兩步：先疊顏色；再把「已經看不穿」的地方寫進深度，後面的船和飛機才會真的被擋住，和查詢的答案一致。所以它要排在海、地面之後，單位之前。
import * as THREE from 'three';
import { AIR, AREAS, CLOUD, END, SKY } from './glsl.js';
import { aim, RAY, rayUniforms, screen } from './sky.js';

/** 四檔：畫布佔幾成、雲最多走幾步 */
export const SOFTNESS = [{ s: .6, n: 96 }, { s: .5, n: 72 }, { s: .38, n: 48 }, { s: .27, n: 32 }];
const KIND = /** @type {Record<string, number>} */ ({ rain: 1, smoke: 2, dust: 3 });

const PAINT = `precision highp sampler3D;
uniform sampler3D tPuff;uniform vec4 uArea[${AREAS}];uniform vec4 uAreaK[${AREAS}];uniform int uAreaN;
varying vec2 vUv;varying vec3 vRay;layout(location=1) out vec4 oFar;
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(k*sqrt(k))*.25;}
// 這一點有多少雲：平底、頂照濃淡起伏，細節只從邊緣往裡咬，裡面照查詢的濃度
float lump=1.;
float puff(vec3 p,float d,float far){vec3 q=vec3(p.x+uClO.x,p.y,p.z+uClO.y);float bend=textureLod(tCloud,q.zx/27307.,0.).r;q.xz+=bend*vec2(1100.,-800.);float n=textureLod(tPuff,q/2300.+vec3(0.,uT*.0004,0.),0.).r,w=clamp(max(uCl.y*.5,250.)/1100.,.25,1.);
  if(far<16000.)n=n*.62+textureLod(tPuff,vec3(.8*q.x+.6*q.z,q.y,.8*q.z-.6*q.x)/613.,0.).r*.38;if(far<5000.)n=mix(n,textureLod(tPuff,vec3(.28*q.x-.96*q.z,q.y,.28*q.z+.96*q.x)/171.,0.).r,.16*(1.-smoothstep(3000.,5000.,far)));
  lump=n;float h=(p.y-uCl.x)/uCl.y,top=crown(d)-(1.-n)*.62*w*(1.-.5*d);if(h<0.||h>top)return 0.;
  return clamp((top-h)*uCl.y/110.,0.,1.)*smoothstep(0.,.05+.05*n,h)*clamp(d*5.-(1.-n)*1.1,0.,1.);}
vec4 clouds(vec3 d,float tEnd,float jit,out float near,out float half_){near=1e6;half_=0.;if(uCl.z>=1.)return vec4(0.);
  float y0=uCam.y-uCl.x,y1=y0-uCl.y,a=0.,b=tEnd;if(abs(d.y)<1e-5){if(y0<0.||y1>0.)return vec4(0.);}else{float p=-y0/d.y,q=-y1/d.y;a=max(0.,min(p,q));b=min(b,max(p,q));}b=min(b,70000.);if(b<=a)return vec4(0.);
  float c=dot(d,uSunL),ph=mix(hg(c,.72),hg(c,-.18),.55)*2.6+.30,T=1.,t=a,wide=max(uCl.y*.10,45.);vec3 L=vec3(0.);
  t+=jit*wide*(a>0.?1.:.4);
  for(int i=0;i<STEPS;i++){if(t>=b||T<.015)break;vec3 p=vec3(0.,uCam.y,0.)+d*t;float m=cloudAt(p.xz),ds=max(max(wide,t*.010),min((b-t)/float(STEPS-i)*.55,wide+(t-a)*.12));
    if(m<=0.){t+=ds*1.4;continue;}float s=puff(p,m,t),nn=lump;
    if(s>0.){if(near>9e5)near=max(t-ds,a);
      vec3 l=p+uSunL*110.;float m1=cloudAt(l.xz),u=puff(l,m1,9e3)*130.;l=p+uSunL*330.;m1=cloudAt(l.xz);u+=clamp((uCl.x+uCl.y*crown(m1)*.85-l.y)/160.,0.,1.)*step(uCl.x,l.y)*min(1.,m1*3.)*300.;l=p+uSunL*800.;m1=cloudAt(l.xz);u+=clamp((uCl.x+uCl.y*crown(m1)*.85-l.y)/220.,0.,1.)*step(uCl.x,l.y)*min(1.,m1*3.)*500.;
      float hh=clamp((p.y-uCl.x)/uCl.y,0.,1.),lit=exp(-u*.012)*.72+exp(-u*.0022)*.30,x=exp(-s*THICK*ds*.66),deep=clamp(m*1.2,0.,1.);
      vec3 col=uSunC*lit*ph*1.02*(1.-uNight.w*.8)+mix(uDn*1.3+uUp*mix(.62,.24,deep),uUp*.80,smoothstep(.0,.9,hh));col*=mix(.62,1.16,smoothstep(.25,.85,nn));
      L+=T*(1.-x)*col;T*=x;if(half_==0.&&T<.45)half_=t;}
    t+=ds*(s>0.?.55:1.);}
  float A=1.-T;if(A<.004)return vec4(0.);A=min(1.,A*1.03);vec3 col=L/max(1.-T,1e-3);float far=1.-exp(-pow(near/max(26000.,3./dot(uFogB,vec2(1.))*1.1),1.6));vec3 air=d.y>-.01?skyOf(d,0.):uFogC;col=mix(col,air,far);A*=1.-.85*far*step(-.01,d.y)*smoothstep(.55,1.,far);
  return vec4(mix(uFogC,col,mix(1.,airOf(uCam.y,uCam.y+d.y*near,near),.45*step(d.y,-.01)+uMist*.55))*A,A);}
// 直圓柱的雨與煙；濃淡和 areas.js 的 dense 同一個算式，煙再往外鼓出一點形狀
vec4 curtain(int i,vec3 d,float tEnd,float jit,out float near,out float half_){near=1e6;half_=0.;vec4 A=uArea[i],K=uAreaK[i];float r=A.z,top=A.w,kind=K.x,pad=kind>1.5?r*.22:r*.22;float R=r+pad,H=top*1.12;
  vec2 o=-A.xy;float a=dot(d.xz,d.xz),b=dot(o,d.xz),c=dot(o,o)-R*R,t0=0.,t1=tEnd;if(a>1e-9){float D=b*b-a*c;if(D<=0.)return vec4(0.);D=sqrt(D);t0=max(0.,(-b-D)/a);t1=min(t1,(-b+D)/a);}else if(c>0.)return vec4(0.);
  if(d.y>1e-6)t1=min(t1,(H-uCam.y)/d.y);else if(d.y<-1e-6)t0=max(t0,(H-uCam.y)/d.y);else if(uCam.y>H)return vec4(0.);if(t1<=t0)return vec4(0.);
  float edge=min(50.,r*.5),mid=clamp(-b/max(a,1e-9),t0,t1);near=t0;
  if(kind<1.5){vec3 e=vec3(0.,uCam.y,0.)+d*max(-b/max(a,1e-9),t0);float deep=r-length(o+d.xz*mid),k=clamp(min(t1-t0,deep)/edge,0.,1.),out_=clamp((deep+pad)/pad,0.,1.);
    float side=1.-length(e.xz-A.xy)/r,wide=((e.x-A.x)*d.z-(e.z-A.y)*d.x)/max(length(d.xz),1e-4),lean=(uCam.y+d.y*t0)*.18,s=textureLod(tPuff,vec3((wide+lean)/1300.,lean/1600.+uT*.003,r/900.),0.).r,s2=textureLod(tPuff,vec3((wide+lean)/420.,lean/940.+uT*.008,.5),0.).r,hh=clamp((uCam.y+d.y*t0)/max(top,1.),0.,1.2);
    float al=max(k*k*(3.-2.*k),out_*out_*.72*(.45+.9*s));if(uCam.y<top)al*=1.-smoothstep(.55+.3*s,1.02,hh)*step(1.,t0);else al*=1.-.6*smoothstep(.85,1.1,hh);if(al<=.003)return vec4(0.);
    vec3 col=mix(uFogC,uUp*.42+uDn*.4+uSunC*.05,.55)*(.86+.22*s+.14*s2)*mix(1.08,.80,smoothstep(0.,.55,side))*(1.+.16*hh)*(1.+.22*d.y);
    half_=k>.55&&al>.55?t0+min(edge*.5,(t1-t0)*.5):0.;return vec4(col*al,al);}
  float n=14.,ds=(t1-t0)/n,T=1.;vec3 L=vec3(0.);float t=t0+ds*jit;vec3 base=kind>2.5?vec3(.62,.50,.36):vec3(.86,.87,.88);near=1e6;
  for(int j=0;j<14;j++){vec3 p=vec3(0.,uCam.y,0.)+d*t;vec2 q=p.xz-A.xy;float f=length(q)/r,h=p.y/top;vec3 u=vec3(p.xz+K.yz,p.y).xzy;
    float w=textureLod(tPuff,u/max(r*1.6,120.)-vec3(0.,uT*.006,0.),0.).r*.65+textureLod(tPuff,u/max(r*.45,36.)-vec3(0.,uT*.02,0.),0.).r*.35;
    float s=clamp((1.04+.10*h*(1.-h)-f+(w-.60)*.75)*4.,0.,1.)*clamp((1.10-.30*f*f-h+(w-.60)*.8)*5.,0.,1.);
    if(s>0.){if(near>9e5)near=t;float x=exp(-s*ds*4.5/edge),dl=clamp(.5+.5*dot(normalize(vec3(q.x/r,(h-.35)*.9,q.y/r)),uSunL),0.,1.);vec3 col=base*(uSunC*(.10+.62*dl*dl*(.45+.55*w))+uUp*(.42+.5*clamp(h,0.,1.))*(.6+.4*w)+uDn*.4);L+=T*(1.-x)*col;T*=x;if(half_==0.&&T<.45)half_=t;}
    t+=ds;}
  float al=1.-T;return vec4(mix(uFogC*al,L,airOf(uCam.y,uCam.y+d.y*near,min(near,9e5))),al);}
void main(){vec3 d=normalize(vRay);float jit=ign(gl_FragCoord.xy),tEnd=d.y<-1e-5?(uCam.y+3.)/-d.y:1e6,cn,ch,far=0.,first=1e6;tEnd=max(tEnd,0.);
  vec4 C=clouds(d,tEnd,jit,cn,ch),O=vec4(0.);bool done=C.a<=0.;
  for(int i=0;i<=uAreaN;i++){vec4 k;float n,h;
    if(i<uAreaN){k=curtain(i,d,tEnd,jit,n,h);if(k.a<=0.)continue;}else{if(done)break;k=vec4(0.);n=2e6;h=0.;}
    if(!done&&cn<n){done=true;O+=C*(1.-O.a);first=min(first,cn);if(far==0.&&O.a>.55)far=ch>0.?ch:cn;}
    if(k.a>0.){O+=k*(1.-O.a);first=min(first,n);if(far==0.&&O.a>.55)far=h>0.?h:n;}}
  float z=dot(d,-uWorldZ);gl_FragColor=O;oFar=vec4(min(first,60000.)*z,min(far,60000.)*z,0.,0.);}`;

const LAY = `uniform sampler2D tCol,tFar;uniform vec2 uPx;uniform mat4 uProj;varying vec2 vUv;varying vec3 vRay;
float deep(float z){return clamp((uProj[2][2]*-z+uProj[3][2])/z*.5+.5,0.,.9999999);}`;

/** @param {import('./glsl.js').Shared} U @param {(c: THREE.Camera) => void} eye */
export function makeVeil(U, eye) {
  const own = { uArea: { value: Array.from({ length: AREAS }, () => new THREE.Vector4()) }, uAreaK: { value: Array.from({ length: AREAS }, () => new THREE.Vector4()) }, uAreaN: { value: 0 }, uWorldZ: { value: new THREE.Vector3() }, ...rayUniforms() };
  const paint = new THREE.ShaderMaterial({ defines: { STEPS: SOFTNESS[0].n }, uniforms: { ...U, ...own }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: RAY, fragmentShader: `uniform vec3 uWorldZ;${AIR}${SKY}${CLOUD}${PAINT}` });
  const inner = new THREE.Scene(), flat = new THREE.Camera(), tri = screen(), full = new THREE.Mesh(tri, paint); full.frustumCulled = false; inner.add(full);
  const out = new THREE.WebGLMultipleRenderTargets(4, 4, 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false });
  out.texture[0].minFilter = out.texture[0].magFilter = THREE.LinearFilter; out.texture[1].minFilter = out.texture[1].magFilter = THREE.NearestFilter;
  const lay = { tCol: { value: out.texture[0] }, tFar: { value: out.texture[1] }, uPx: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, ...rayUniforms() };
  // 第一步：顏色。畫布比主畫面粗，取四點平均，走路的雜點也一起抹掉
  const color = new THREE.ShaderMaterial({
    uniforms: lay, vertexShader: RAY, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    fragmentShader: `${LAY}void main(){vec4 c=.25*(texture2D(tCol,vUv+uPx*vec2(.6,.25))+texture2D(tCol,vUv+uPx*vec2(-.25,.6))+texture2D(tCol,vUv+uPx*vec2(-.6,-.25))+texture2D(tCol,vUv+uPx*vec2(.25,-.6)));if(c.a<.003)discard;
      vec2 o=uPx*.75;float z=min(min(texture2D(tFar,vUv+o).r,texture2D(tFar,vUv-o).r),min(texture2D(tFar,vUv+vec2(o.x,-o.y)).r,texture2D(tFar,vUv+vec2(-o.x,o.y)).r));gl_FragDepth=deep(max(z,.5));gl_FragColor=vec4(c.rgb/c.a,1.);${END}gl_FragColor*=c.a;}`,
  });
  // 第二步：深度。只有已經看不穿的地方
  const depth = new THREE.ShaderMaterial({ uniforms: lay, vertexShader: RAY, colorWrite: false, fragmentShader: `${LAY}void main(){float z=texture2D(tFar,vUv).g;if(z<=0.)discard;gl_FragDepth=deep(max(z,.5));gl_FragColor=vec4(0.);}` });
  const object = new THREE.Group(), A = new THREE.Mesh(tri, color), B = new THREE.Mesh(tri, depth), view = new THREE.Vector4(); object.name = 'veil'; object.add(A, B);
  A.frustumCulled = B.frustumCulled = false; A.renderOrder = -20; B.renderOrder = -19; let level = 0, list = /** @type {{ a: any, d: number }[]} */ ([]);
  /** 離這個鏡頭近的排前面，只畫前幾塊 */
  function place(/** @type {THREE.Vector3} */ at) {
    for (const x of list) x.d = Math.hypot(x.a.at[0] - at.x, x.a.at[2] - at.z) - x.a.radiusM; list.sort((p, q) => p.d - q.d); const n = own.uAreaN.value = Math.min(AREAS, list.length);
    for (let i = 0; i < n; i++) { const a = list[i].a; own.uArea.value[i].set(a.at[0] - at.x, a.at[2] - at.z, a.radiusM, a.topM); own.uAreaK.value[i].set(KIND[a.kind], at.x - a.at[0] + a.at[0] % 4096, at.z - a.at[2] + a.at[2] % 4096, 0); }
  }
  A.onBeforeRender = (r, _s, c) => {
    eye(c); place(U.uCam.value); aim(own, c); aim(lay, c); lay.uProj.value.copy(c.projectionMatrix); own.uWorldZ.value.setFromMatrixColumn(c.matrixWorld, 2);
    r.getCurrentViewport(view); const w = Math.max(8, Math.round(view.z * SOFTNESS[level].s)), h = Math.max(8, Math.round(view.w * SOFTNESS[level].s)); if (out.width !== w || out.height !== h) out.setSize(w, h); lay.uPx.value.set(1 / w, 1 / h);
    const to = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), sh = r.shadowMap.autoUpdate, info = r.info.autoReset; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    r.setRenderTarget(/** @type {any} */ (out)); r.render(inner, flat); r.setRenderTarget(to, face, mip); r.shadowMap.autoUpdate = sh; r.info.autoReset = info;
  };
  return {
    object, level: () => level, set(/** @type {number} */ l) { level = l; paint.defines.STEPS = SOFTNESS[l].n; paint.needsUpdate = true; },
    /** 這一刻的遮蔽區 @param {readonly any[]} areas */
    areas(areas) { list = areas.filter(a => KIND[a.kind]).map(a => ({ a, d: 0 })); object.visible = list.length > 0 || U.uCl.value.z < 1; },
    bytes: () => out.width * out.height * 16, dispose() { out.dispose(); paint.dispose(); color.dispose(); depth.dispose(); tri.dispose(); },
  };
}
