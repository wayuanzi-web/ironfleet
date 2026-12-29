// 畫面：平的海、天空、雲、飛機、靶機、曳光彈、水花、追尾鏡頭。只讀模擬，不寫回。
import * as THREE from 'three';
import {GLTFLoader} from './../vendor/addons/loaders/GLTFLoader.js';
import {P,M,V3,clamp,lerp,sstep,fwd,up,right} from './flight.js';
import {T,bullets} from './range.js';
import {VIEW} from './pads.js';
const SUN=V3(-.52,.56,-.64).normalize();
export let renderer,scene,cam;export const info={model:'載入中'};
// 天空顏色函式：天空、海面反射、霧共用同一份，海天線才接得起來
const SKYF=`uniform vec3 uSun;
vec3 skyC(vec3 d){float h=max(d.y,0.);vec3 z=vec3(.075,.21,.52),m=vec3(.25,.48,.80),l=vec3(.66,.79,.90);vec3 c=mix(l,m,smoothstep(0.,.22,h));c=mix(c,z,smoothstep(.12,.8,h));
 float s=max(dot(d,uSun),0.);c+=vec3(1.,.82,.55)*(pow(s,6.)*.10+pow(s,40.)*.18);return c;}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+17.1;a*=.5;}return s;}`;
const U={uSun:{value:SUN},uT:{value:0}},TAIL='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
function sky(){const m=new THREE.Mesh(new THREE.SphereGeometry(60000,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:U,vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:SKYF+`uniform float uT;varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyC(d);float s=dot(d,uSun);
   if(d.y>.015){vec2 q=d.xz/(d.y+.06);float a=fbm(q*.55+uT*.002),b=fbm(q*vec2(.5,2.2)+4.);float k=smoothstep(.56,.85,a)*.55+smoothstep(.55,.9,b)*.28;k*=smoothstep(.015,.2,d.y);c=mix(c,vec3(1.,.985,.96)*(.92+.25*pow(max(s,0.),8.)),k);}
   c+=vec3(1.,.9,.7)*(smoothstep(.99965,.99985,s)*14.+pow(max(s,0.),900.)*1.6);gl_FragColor=vec4(c,1.);`+TAIL+'}'}));m.frustumCulled=false;m.renderOrder=-10;return m}
function sea(){const g=new THREE.CircleGeometry(58000,96);g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:SKYF+`uniform float uT;varying vec3 vW;
   vec2 gr(vec2 p,float e){float a=n2(p);return vec2(n2(p+vec2(e,0.))-a,n2(p+vec2(0.,e))-a)/e;}
   void main(){vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec2 p=vW.xz;vec2 w=vec2(.8,.6);float px=D*.0016/max(V.y,.03);   // px＝一個像素蓋住的公尺數：比它小的浪先淡掉，遠處不閃
    vec2 n=vec2(0.);n+=gr(p/46.+w*uT*.16,.2)*.34*(1.-smoothstep(12.,60.,px));n+=gr(mat2(.8,-.6,.6,.8)*p/13.+w*uT*.35,.2)*.34*(1.-smoothstep(3.,16.,px));n+=gr(mat2(.6,.8,-.8,.6)*p/3.6-w*uT*.6,.2)*.26*(1.-smoothstep(.8,4.5,px));
    vec3 N=normalize(vec3(-n.x*.42,1.,-n.y*.42));float sl=.02+.0009*min(D,30000.)*.02;
    float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);F=min(F,.72);vec3 R=reflect(-V,N);R.y=abs(R.y)+.02;R=normalize(R);
    float big=fbm(p/900.+uT*.004),gust=fbm(p*mat2(.8,-.6,.6,.8)/vec2(2600.,420.));
    vec3 deep=mix(vec3(.010,.052,.095),vec3(.016,.092,.135),big);deep*=.82+.45*gust;
    vec3 c=mix(deep*(.55+.6*uSun.y),skyC(R)*.92,F);
    float sp=pow(max(dot(R,uSun),0.),mix(420.,60.,smoothstep(200.,12000.,D)));c+=vec3(1.,.86,.62)*sp*mix(5.,1.1,smoothstep(100.,9000.,D));
    float cr=n2(p/5.5+w*uT*.5)*.6+n2(p/1.7-w*uT*.3)*.4,cap=smoothstep(.735,.86,cr+.16*(gust-.5)+.12*(fbm(p/60.+uT*.03)-.5));c=mix(c,vec3(.80,.87,.90),cap*.6*(1.-smoothstep(.5,2.6,px)));
    c+=vec3(.05,.065,.07)*smoothstep(.55,.8,gust)*smoothstep(2.,9.,px)*.5;
    vec3 hz=skyC(normalize(vec3(-V.x,.012,-V.z)));c=mix(c,hz,1.-exp(-pow(D/26000.,1.6)));gl_FragColor=vec4(c,1.);`+TAIL+'}'}));m.frustumCulled=false;m.renderOrder=-9;return m}
// 積雲：給速度感。以 24 公里為一塊重複，跟著玩家換位置
let CL;function clouds(){let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647;const off=[],sz=[],sh=[];
  for(let k=0;k<34;k++){const cx=r()*24000,cz=r()*24000,cy=2100+r()*500,R=300+r()*650;const n=12+(r()*8|0);for(let i=0;i<n;i++){const a=r()*6.283,q=Math.sqrt(r())*R,h=(1-q/R)*R*.42*r();off.push(cx+Math.cos(a)*q,cy+h,cz+Math.sin(a)*q*.8);sz.push((230+r()*240)*(1-.4*q/R));sh.push(.78+.22*Math.min(1,h/(R*.3)),r()*50)}}
  const g=new THREE.InstancedBufferGeometry(),pl=new THREE.PlaneGeometry(2,2);g.index=pl.index;g.setAttribute('position',pl.attributes.position);g.setAttribute('off',new THREE.InstancedBufferAttribute(new Float32Array(off),3));g.setAttribute('sz',new THREE.InstancedBufferAttribute(new Float32Array(sz),1));g.setAttribute('sh',new THREE.InstancedBufferAttribute(new Float32Array(sh),2));g.instanceCount=sz.length;
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,vertexShader:`attribute vec3 off;attribute float sz;attribute vec2 sh;varying vec2 vU;varying vec2 vS;varying float vA;varying vec3 vD;
   void main(){vec3 c=off;c.xz=mod(off.xz-cameraPosition.xz+12000.,24000.)-12000.+cameraPosition.xz;vec4 v=viewMatrix*vec4(c,1.);float d=length(v.xyz);v.xy+=position.xy*sz;vU=position.xy;vS=sh;vD=c-cameraPosition;vA=smoothstep(sz*.25,sz*1.3,d)*(1.-smoothstep(8500.,11800.,d));gl_Position=projectionMatrix*v;}`,
   fragmentShader:SKYF+`varying vec2 vU;varying vec2 vS;varying float vA;varying vec3 vD;void main(){float r=length(vU);if(r>1.||vA<.01)discard;float n=fbm(vU*2.1+vS.y);float a=smoothstep(1.,.25,r+(n-.5)*.9)*vA*.5;if(a<.01)discard;
    float l=.72+.28*smoothstep(-.7,.7,vU.y+(n-.5)*.8);float s=pow(max(dot(normalize(vD),uSun),0.),6.);vec3 c=vec3(1.,.985,.965)*l*vS.x+vec3(.25,.2,.12)*s;c=mix(c,skyC(normalize(vec3(vD.x,abs(vD.y)*.2+1.,vD.z))),smoothstep(4000.,11800.,length(vD))*.55);gl_FragColor=vec4(c,a);`+TAIL+'}'}));m.frustumCulled=false;m.renderOrder=5;CL=m;return m}
/* ---------- 飛機 ---------- */
export const plane=new THREE.Group();let PARTS=null,abL,abR,MODEL=null;const SURF={lef:0,flap:0,ail:0,stab:0,stabR:0,rud:0,hook:0},NOZ={L:[],s:1,sv:-1};
function mkAB(){const g=new THREE.Group(),L=6.5,mk=(r0,r1,len,core)=>{const geo=new THREE.CylinderGeometry(r1,r0,len,20,32,true);geo.rotateX(Math.PI/2);geo.translate(0,0,len/2);
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{uT:U.uT,uK:{value:1},uL:{value:len},uC:{value:core}},
      vertexShader:'varying float vZ;varying float vF;void main(){vZ=position.z;vec4 mv=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);vF=abs(dot(n,normalize(-mv.xyz)));gl_Position=projectionMatrix*mv;}',
      fragmentShader:`uniform float uT,uK,uL,uC;varying float vZ;varying float vF;void main(){float z=clamp(vZ/(uL*max(.15,uK)),0.,1.);if(vZ>uL*max(.15,uK))discard;float fl=.85+.15*sin(uT*47.+vZ*3.)*sin(uT*31.);float ring=pow(max(0.,sin(z*28.-uT*2.)),6.)*exp(-z*3.5)*(1.-uC);
       vec3 hot=mix(vec3(.55,.7,1.),vec3(1.,.95,.85),uC),warm=vec3(1.,.55,.18);vec3 c=mix(hot,warm,smoothstep(.05,.6,z));float a=pow(vF,1.6)*(1.-z)*(1.-z)*fl*uK;gl_FragColor=vec4(c*(a*(1.2+uC)+ring*1.4*uK),1.);}`});
    const me=new THREE.Mesh(geo,m);me.frustumCulled=false;me.renderOrder=3;return me};const o=mk(.46,.12,L,0),c=mk(.3,.02,L*.42,1);g.add(o,c);g.userData.set=k=>{o.material.uniforms.uK.value=k;c.material.uniforms.uK.value=k};return g}
const MC={};function skin(m){if(MC[m.uuid])return MC[m.uuid];const b={color:m.color,map:m.map,transparent:m.transparent,opacity:m.opacity,side:THREE.DoubleSide,name:m.name},n=m.name,Ph=THREE.MeshPhysicalMaterial,St=THREE.MeshStandardMaterial;let o;
  if(n==='skin')o=new Ph({...b,roughness:.52,metalness:.12,clearcoat:.35,clearcoatRoughness:.38});
  else if(n==='nozzle')o=new St({...b,color:new THREE.Color(.42,.39,.35),roughness:.34,metalness:.92});else if(n==='strut')o=new St({...b,roughness:.3,metalness:.85});
  else if(n==='glass')o=new Ph({...b,color:new THREE.Color(.17,.19,.17),opacity:.38,roughness:.03,metalness:.1,clearcoat:1,clearcoatRoughness:.02,depthWrite:false,transparent:true});
  else if(n==='white'||n==='store'||n==='bomb'||n==='agm')o=new Ph({...b,roughness:.5,metalness:.08,clearcoat:.25,clearcoatRoughness:.4});else o=new St({...b,roughness:m.roughness,metalness:m.metalness});return MC[m.uuid]=o}
const _q=new THREE.Quaternion(),_v=V3();function part(n,a){const p=PARTS&&PARTS[n];if(!p)return;_q.setFromAxisAngle(p.ax,a);_v.copy(p.p0).sub(p.pv).applyQuaternion(_q).add(p.pv);p.o.position.copy(_v);p.o.quaternion.copy(_q).multiply(p.q0)}
// 噴嘴開合（照經典版 setupNoz／updNoz）
function setupNoz(m){m.updateWorldMatrix(true,true);const iw=new THREE.Matrix4().copy(m.matrixWorld).invert();for(const n of ['nozPetL','nozPetR']){const o=m.getObjectByName(n);if(!o)continue;let me=null;o.traverse(x=>{if(!me&&x.isMesh)me=x});const ex=o.userData.noz||(me&&me.userData.noz);if(!me||!ex)continue;
    const rel=new THREE.Matrix4().multiplyMatrices(iw,me.matrixWorld),nm=new THREE.Matrix3().getNormalMatrix(rel),g0=me.geometry,pa=g0.attributes.position,na=g0.attributes.normal,c=pa.count,pos=new Float32Array(c*3),nor=new Float32Array(c*3),t=new Float32Array(c),v=V3();
    for(let i=0;i<c;i++){v.fromBufferAttribute(pa,i).applyMatrix4(rel);pos.set([v.x,v.y,v.z],i*3);t[i]=clamp((v.z-ex[2])/(ex[3]-ex[2]),0,1);if(na){v.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();nor.set([v.x,v.y,v.z],i*3)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos.slice(),3));if(na)g.setAttribute('normal',new THREE.BufferAttribute(nor,3));for(const k in g0.attributes)if(k!=='position'&&k!=='normal')g.setAttribute(k,g0.attributes[k]);if(g0.index)g.setIndex(g0.index);
    me.geometry=g;new THREE.Matrix4().multiplyMatrices(iw,me.parent.matrixWorld).invert().decompose(me.position,me.quaternion,me.scale);NOZ.L.push({me,B:pos,T:t,cx:ex[0],cy:ex[1]})}}
function anim(dt){const c=P.cmd||{pitch:0,roll:0},k=Math.min(1,dt*6),t=(n,v,kk=k)=>SURF[n]+=(v-SURF[n])*kk;
  t('lef',P.flaps?.21:clamp(P.alpha*.9,0,.42));t('flap',P.flaps?.52:0,Math.min(1,dt*1.5));t('ail',clamp(c.roll,-1,1)*.38);t('stab',c.aCmd!==undefined?-clamp((P.g-1)/7+(c.aCmd-P.alpha)*2,-.4,1)*.3:-clamp(c.pitch,-1,1)*.3);t('stabR',clamp(c.roll,-1,1)*.12);t('rud',P.brake?.55:0,Math.min(1,dt*2));t('hook',P.hook?.66:0,Math.min(1,dt*2));
  for(const s of ['I','O']){part('lef'+s+'L',-SURF.lef);part('lef'+s+'R',-SURF.lef)}part('flapL',SURF.flap+SURF.ail);part('flapR',SURF.flap-SURF.ail);part('ailL',SURF.flap*.6+SURF.ail);part('ailR',SURF.flap*.6-SURF.ail);
  part('stabL',SURF.stab+SURF.stabR);part('stabR',SURF.stab-SURF.stabR);part('rudL',-SURF.rud);part('rudR',SURF.rud);part('lexSpL',-SURF.rud*1.5);part('lexSpR',-SURF.rud*1.5);part('hook',SURF.hook);
  P.gearT=clamp((P.gearT||0)+(P.gear?1:-1)*dt/4,0,1);const gp=clamp((P.gearT-.15)/.85,0,1),dop=clamp(P.gearT*4,0,1),ge=x=>x*x*(3-2*x),f=1-ge(gp),d=1-ge(dop);part('gearN',f*1.75);part('gearML',f*1.55);part('gearMR',-f*1.55);part('doorNL',d*1.5);part('doorNR',-d*1.5);part('doorML',d*1.45);part('doorMR',-d*1.45);if(PARTS)for(const n of ['gearN','gearML','gearMR'])if(PARTS[n])PARTS[n].o.visible=gp>0;
  const ab=clamp(((P.thrEff??P.thrAct)-.85)/.15,0,1);P.abK=lerp(P.abK||0,ab,Math.min(1,dt*6));abL.visible=abR.visible=P.abK>.02;abL.userData.set(P.abK);abR.userData.set(P.abK);
  const want=ab>.02?1+.15*P.abK:.85+.15*clamp(P.thrAct/.85,0,1);NOZ.s+=(want-NOZ.s)*Math.min(1,dt*2.5);if(Math.abs(NOZ.s-NOZ.sv)>.002){NOZ.sv=NOZ.s;for(const N of NOZ.L){const a=N.me.geometry.attributes.position,A=a.array;for(let i=0;i<N.T.length;i++){const f=1+(NOZ.s-1)*N.T[i],o=i*3;A[o]=N.cx+(N.B[o]-N.cx)*f;A[o+1]=N.cy+(N.B[o+1]-N.cy)*f}a.needsUpdate=true}}}
/* ---------- 靶機：橘色無人機，方便看見 ---------- */
export const drone=new THREE.Group();let droneMat;
function mkDrone(){const o=droneMat=new THREE.MeshStandardMaterial({color:0xff5a14,roughness:.5,metalness:.05,side:THREE.DoubleSide}),w=new THREE.MeshStandardMaterial({color:0xf2f2ee,roughness:.6}),d=new THREE.MeshStandardMaterial({color:0x26282b,roughness:.6});
  const pr=[[0,-6.2],[.28,-5.6],[.52,-4.4],[.62,-2.5],[.62,2.6],[.5,4.6],[.3,5.6]].map(q=>new THREE.Vector2(q[0],q[1]));const b=new THREE.Mesh(new THREE.LatheGeometry(pr,24),o);b.rotation.x=Math.PI/2;drone.add(b);
  const flat=(pts,th,m)=>{const s=new THREE.Shape(pts.map(q=>new THREE.Vector2(q[0],q[1])));const g=new THREE.ExtrudeGeometry(s,{depth:th,bevelEnabled:false});g.rotateX(Math.PI/2);return new THREE.Mesh(g,m)};
  for(const s of [1,-1]){drone.add(flat([[.4*s,-1.6],[4.6*s,1.1],[4.6*s,2.1],[.4*s,1.4]],.14,o));const t=flat([[.3*s,3.6],[1.9*s,4.8],[1.9*s,5.5],[.3*s,5.1]],.1,w);drone.add(t);const tip=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,1.7,10),w);tip.rotation.x=Math.PI/2;tip.position.set(4.65*s,-.05,1.6);drone.add(tip)}
  const fs=new THREE.Shape([[3.2,.4],[5.4,.4],[6,2.3],[5,2.3]].map(q=>new THREE.Vector2(q[0],q[1])));const fg=new THREE.ExtrudeGeometry(fs,{depth:.12,bevelEnabled:false});fg.rotateY(-Math.PI/2);const fin=new THREE.Mesh(fg,w);fin.position.x=.06;drone.add(fin);
  const ring=new THREE.Mesh(new THREE.CylinderGeometry(.625,.625,.7,24,1,true),w);ring.rotation.x=Math.PI/2;ring.position.z=-1.8;drone.add(ring);const noz=new THREE.Mesh(new THREE.CylinderGeometry(.34,.28,.8,16,1,true),d);noz.rotation.x=Math.PI/2;noz.position.z=5.8;drone.add(noz);drone.scale.setScalar(1.35)}
/* ---------- 曳光彈、火花與水花 ---------- */
let TR,FX;const fx=[];
export function spark(p){for(let i=0;i<7;i++)fx.push({p:p.clone(),v:T.vel.clone().add(V3(Math.random()-.5,Math.random()-.4,Math.random()-.5).multiplyScalar(70)),t:0,T:.35+Math.random()*.25,c:0,s:1.7});droneHit=.12}
let droneHit=0;export function splash(p){if(p.distanceTo(cam.position)>6000)return;for(let i=0;i<4;i++)fx.push({p:V3(p.x,.5,p.z),v:V3((Math.random()-.5)*5,14+Math.random()*12,(Math.random()-.5)*5),t:0,T:.9+Math.random()*.4,c:1,s:5})}
export function bigSplash(p){for(let i=0;i<90;i++){const a=Math.random()*6.283,r=Math.random();fx.push({p:V3(p.x,1,p.z),v:V3(Math.cos(a)*26*r,30+Math.random()*60*(1-r*.6),Math.sin(a)*26*r),t:0,T:2+Math.random()*1.6,c:1,s:18})}}
function mkFX(){const n=900,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('d',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));
  FX=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uH:{value:400}},vertexShader:'attribute vec3 d;uniform float uH;varying vec3 vD;void main(){vD=d;vec4 v=modelViewMatrix*vec4(position,1.);gl_PointSize=min(180.,d.x*uH/-v.z);gl_Position=projectionMatrix*v;}',
   fragmentShader:'varying vec3 vD;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=(1.-r*r)*vD.y;gl_FragColor=vD.z<.5?vec4(vec3(4.,2.2,.7),a):vec4(.93,.96,.98,a*.55);'+TAIL+'}'}));FX.frustumCulled=false;FX.renderOrder=6;scene.add(FX);
  const N=160,tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*18),3).setUsage(THREE.DynamicDrawUsage));tg.setAttribute('a',new THREE.BufferAttribute(new Float32Array(N*6),1).setUsage(THREE.DynamicDrawUsage));
  TR=new THREE.Mesh(tg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,vertexShader:'attribute float a;varying float vA;void main(){vA=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:'varying float vA;void main(){gl_FragColor=vec4(vec3(3.2,1.7,.55)*vA,vA);'+TAIL+'}'}));TR.frustumCulled=false;TR.renderOrder=7;scene.add(TR)}
const _a=V3(),_b=V3(),_c=V3(),_d=V3();
function updFX(dt){for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.t+=dt;if(f.t>=f.T){fx.splice(i,1);continue}f.v.y-=(f.c?22:9.8)*dt;f.p.addScaledVector(f.v,dt)}
  const pa=FX.geometry.attributes.position,d=FX.geometry.attributes.d,n=Math.min(900,fx.length);for(let i=0;i<n;i++){const f=fx[i],k=1-f.t/f.T;pa.setXYZ(i,f.p.x,f.p.y,f.p.z);d.setXYZ(i,f.s*(f.c?1.6-k*.9:.4+k),k,f.c)}pa.needsUpdate=d.needsUpdate=true;FX.geometry.setDrawRange(0,n);FX.material.uniforms.uH.value=renderer.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));
  const tp=TR.geometry.attributes.position,ta=TR.geometry.attributes.a;let k=0;for(const b of bullets){if(k>=160)break;if(b.n%2)continue;_a.copy(b.p);_d.copy(b.v).sub(P.vel);const l=Math.min(26,_d.length()*(1.7-b.t));_b.copy(_d).normalize().multiplyScalar(-l).add(_a);_c.copy(_a).sub(cam.position);const w=Math.max(.09,_c.length()*.0011);_c.cross(_d).normalize().multiplyScalar(w);
    const o=k*6,s=(i,p,g,al)=>{tp.setXYZ(o+i,p.x+_c.x*g,p.y+_c.y*g,p.z+_c.z*g);ta.setX(o+i,al)};s(0,_a,1,1);s(1,_a,-1,1);s(2,_b,1,.05);s(3,_b,1,.05);s(4,_a,-1,1);s(5,_b,-1,.05);k++}tp.needsUpdate=ta.needsUpdate=true;TR.geometry.setDrawRange(0,k*6)}
/* ---------- 建立 ---------- */
export function init(canvas,done){renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(58,2,.4,90000);const S=sky();
  {const s2=new THREE.Scene();s2.add(S);const lo=new THREE.Mesh(new THREE.CircleGeometry(50000,32).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x123048}));lo.position.y=-900;s2.add(lo);const pm=new THREE.PMREMGenerator(renderer);renderer.toneMapping=THREE.NoToneMapping;scene.environment=pm.fromScene(s2,0,1,80000).texture;renderer.toneMapping=THREE.ACESFilmicToneMapping}
  scene.add(S);view.sky=S;scene.add(view.sea=sea());scene.add(clouds());const sun=new THREE.DirectionalLight(0xfff0d8,3.1);sun.position.copy(SUN).multiplyScalar(100);scene.add(sun);scene.add(new THREE.HemisphereLight(0xbfd8ff,0x1b3a4e,.55));
  abL=mkAB();abR=mkAB();abL.position.set(-.6,-.02,9.12);abR.position.set(.6,-.02,9.12);plane.add(abL,abR);scene.add(plane);mkDrone();scene.add(drone);mkFX();
  new GLTFLoader().load('assets/fa18e.glb',g=>{const m=g.scene.getObjectByName('LOD0');MODEL=m;plane.add(m);PARTS={};m.traverse(o=>{const u=o.userData;if(u&&u.pivot&&u.axis)PARTS[o.name]={o,p0:o.position.clone(),q0:o.quaternion.clone(),pv:new THREE.Vector3(...u.pivot),ax:new THREE.Vector3(...u.axis).normalize()};if(o.isMesh)o.material=skin(o.material)});setupNoz(m);info.model='fa18e.glb';done&&done()},undefined,e=>{info.model='載入失敗';console.warn('model',e);done&&done()})}
export const view={sky:null,sea:null};
/* ---------- 鏡頭：照經典版 updCam 的機外與座艙（重量感、慣性、震動），另加轉頭看、看目標、看後方 ---------- */
const camDir=V3(0,0,-1),CS={off:V3(),init:false,roll:0,lag:V3(),n1:0,n2:0,n3:0,base:V3(),vh:V3(),w:V3(),ax:V3(),up:V3(0,1,0)},t1=V3(),t2=V3(),t3=V3();
export function resetCam(){camDir.copy(P.aim);CS.init=false;CS.roll=0;CS.lag.set(0,0,0);CS.up.set(0,1,0);CL.visible=true}
function updCam(dt,inp){fwd.set(0,0,-1).applyQuaternion(P.q);up.set(0,1,0).applyQuaternion(P.q);right.set(1,0,0).applyQuaternion(P.q);const V=P.vel.length(),vhc=CS.vh.copy(V>30?P.vel:fwd).normalize(),base=CS.base.copy(vhc).lerp(fwd,.3).normalize(),want=CS.w.copy(inp.stickOn?fwd:P.aim);
  {const c=clamp(base.dot(want),-1,1),a=Math.acos(c),MX=.44;if(a>MX)want.copy(base)}
  {const c=clamp(camDir.dot(want),-1,1),a=Math.acos(c),step=Math.min(a*(1-Math.exp(-3.2*dt)),1.6*dt);if(a>1e-5){CS.ax.crossVectors(camDir,want).normalize();if(CS.ax.lengthSq()>.5)camDir.applyAxisAngle(CS.ax,step)}}
  let ft;const look=Math.abs(VIEW.yaw)>.01||Math.abs(VIEW.pitch)>.01;
  if(VIEW.cockpit){cam.position.copy(P.pos).addScaledVector(fwd,4.36).addScaledVector(up,1.14);cam.quaternion.copy(P.q);if(VIEW.back)cam.rotateY(Math.PI);else if(VIEW.target){t1.copy(T.pos);cam.up.copy(up);cam.lookAt(t1)}else if(look){cam.rotateY(VIEW.yaw);cam.rotateX(VIEW.pitch)}ft=62}
  else{const D=26+3*clamp((V-150)/250,0,1),H=5.2;t3.copy(camDir).multiplyScalar(-D);t3.y+=H;if(!CS.init){CS.off.copy(t3);CS.init=true}CS.off.lerp(t3,1-Math.exp(-5*dt));
    const along=P.acc.dot(vhc),gn=P.g-1;CS.lag.lerp(t1.set(0,0,0).addScaledVector(vhc,-clamp(along,-15,35)*.2).addScaledVector(up,-clamp(gn,-3,8)*.2),1-Math.exp(-3*dt));
    if(VIEW.target||VIEW.back||look){t2.copy(camDir);if(VIEW.target)t2.copy(T.pos).sub(P.pos).normalize();else if(VIEW.back)t2.negate();else{t2.applyAxisAngle(t3.set(0,1,0),VIEW.yaw);t3.crossVectors(t2,t1.set(0,1,0)).normalize();t2.applyAxisAngle(t3,VIEW.pitch)}
      cam.position.copy(P.pos).addScaledVector(t2,-D);cam.position.y=Math.max(2,cam.position.y+H);cam.up.set(0,1,0);t1.copy(P.pos).addScaledVector(t2,160);t1.y+=H;cam.lookAt(t1)}
    else{cam.position.copy(P.pos).add(CS.off).add(CS.lag);if(cam.position.y<2)cam.position.y=2;
      const cu=CS.up,d=camDir;t2.set(0,1,0).addScaledVector(d,-d.y);const wl=t2.length();cu.addScaledVector(d,-cu.dot(d));if(cu.lengthSq()<1e-6)cu.copy(t2);cu.normalize();if(wl>1e-4){t2.multiplyScalar(1/wl);const ang=Math.atan2(d.dot(t1.crossVectors(cu,t2)),cu.dot(t2)),k=sstep(.08,.35,wl),st=clamp(ang,-2.2*dt,2.2*dt)*k;cu.applyAxisAngle(d,wl>.35&&Math.abs(ang)<.02?ang:st)}cam.up.copy(cu);
      t1.copy(P.pos).addScaledVector(camDir,160);t1.y+=H;cam.lookAt(t1);const bank=Math.atan2(-right.y,up.y),ab=Math.abs(bank),bk=ab<=1.4?ab*.33:.46*Math.max(0,(Math.PI-ab)/(Math.PI-1.4)),rT=Math.sign(bank)*bk*sstep(.05,.3,Math.hypot(up.y,right.y));CS.roll+=(rT-CS.roll)*(1-Math.exp(-dt/.3));
      const qd=.5*1.225*Math.exp(-P.pos.y/8500)*V*V,amp=.0006+.0035*sstep(25000,70000,qd)+.006*sstep(.30,.45,P.alpha)*sstep(60,120,V)+.0015*clamp((P.thrAct-.85)/.15,0,1),r=()=>Math.random()*2-1;CS.n1+=(r()-CS.n1)*Math.min(1,dt*25);CS.n2+=(r()-CS.n2)*Math.min(1,dt*25);CS.n3+=(r()-CS.n3)*Math.min(1,dt*18);cam.rotateZ(-CS.roll+CS.n3*amp*.6);cam.rotateX(CS.n1*amp);cam.rotateY(CS.n2*amp)}
    ft=58+clamp((P.V-150)/250,0,1)*8+3*clamp((P.thrAct-.85)/.15,0,1)}
  cam.fov+=(ft-cam.fov)*Math.min(1,dt*3);cam.updateProjectionMatrix()}
export function resize(q=1){const W=innerWidth,H=innerHeight;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2)*q);renderer.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix()}
export function draw(dt,now,inp){U.uT.value=now/1000%3600;plane.position.copy(P.pos);plane.quaternion.copy(P.q);plane.visible=P.state!=='dead';if(MODEL){const c=MODEL.getObjectByName('cockpit');if(c)c.visible=!VIEW.cockpit}
  anim(dt);drone.position.copy(T.pos);_a.copy(T.pos).add(T.vel);drone.up.set(0,1,0);drone.lookAt(_a);drone.rotateY(Math.PI);drone.rotateZ(T.bank);droneHit=Math.max(0,droneHit-dt);droneMat.emissive.setRGB(droneHit*8,droneHit*6,droneHit*3);
  updCam(dt,inp);view.sky.position.copy(cam.position);view.sea.position.set(cam.position.x,0,cam.position.z);updFX(dt);if(MODEL)plane.visible=plane.visible&&!VIEW.cockpit;renderer.render(scene,cam)}
