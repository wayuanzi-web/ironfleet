// 天、海、雲、雨共用的著色器片段與參數。浪和雲的常數由查詢那一半的檔產生，兩邊不會各寫一份。
// 著色器裡的位置一律是「減掉鏡頭（東、南兩軸）」的，高度是真的；離原點四十公里外也不會抖。
import * as THREE from 'three';
import { CELL, HOLES, N, SOFT, THICK } from '../clouds.js';
import { SWELL } from '../waves.js';

const f = (/** @type {number} */ x) => { const s = String(x); return /[.e]/.test(s) ? s : s + '.'; };
const vec = (/** @type {readonly number[]} */ a) => `vec${a.length}(${a.map(f).join(',')})`;
/** 一場最多畫幾塊遮蔽區（近的優先） */
export const AREAS = 8;

/** 全部材質共用同一份，每一格改值就好 */
export const uniforms = () => ({
  uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uDn: { value: new THREE.Vector3() },
  uZen: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uNight: { value: new THREE.Vector4() },
  uFogC: { value: new THREE.Vector3() }, uFogB: { value: new THREE.Vector2() }, uFogH: { value: new THREE.Vector2(1, 1) }, uMist: { value: 0 },
  uPh: { value: new THREE.Vector4() }, uSea: { value: new THREE.Vector4() }, uSeaO: { value: new THREE.Vector2() }, tShoal: { value: /** @type {any} */ (null) }, uShoal: { value: new THREE.Vector4() }, tRip: { value: /** @type {any} */ (null) },
  tCloud: { value: /** @type {any} */ (null) }, tPuff: { value: /** @type {any} */ (null) }, uCl: { value: new THREE.Vector4(0, 1, 2, 0) }, uClO: { value: new THREE.Vector2() }, uHoles: { value: Array.from({ length: HOLES + AREAS }, () => new THREE.Vector3()) }, uHoleN: { value: 0 },
});
/** @typedef {ReturnType<typeof uniforms>} Shared */

/** 光與霧 */
export const AIR = `
uniform vec3 uCam,uSunL,uSunC,uUp,uDn,uZen,uMid,uHor,uDeep,uSun,uMoon,uFogC;uniform vec4 uNight;uniform vec2 uFogB,uFogH;uniform float uMist,uT;
float airOf(float y0,float y1,float d){vec2 a=exp(-max(y0,0.)/uFogH),s=(max(y1,0.)-max(y0,0.))/uFogH;s+=step(abs(s),vec2(.01))*.02;return exp(-d*dot(uFogB,a*(1.-exp(-s))/s));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
/** 沒有雲的天空。`disk` 是 1 才畫太陽月亮和星星 */
export const SKY = `
float star(vec3 d){vec3 p=d*170.,c=floor(p);vec3 h=fract(sin(vec3(dot(c,vec3(127.1,311.7,74.7)),dot(c,vec3(269.5,183.3,246.1)),dot(c,vec3(113.5,271.9,124.6))))*43758.5453);vec3 o=p-c-.25-.5*h;return step(.989,h.x)*smoothstep(.20,.0,length(o))*(.2+1.6*h.y*h.y*h.y);}
vec3 skyOf(vec3 d,float disk){float up=clamp(d.y,0.,1.),q=1.-up;vec3 c=mix(uZen,uMid,q*q*q);c=mix(c,uHor,exp(-up*(6.5+min(uCam.y,12000.)*.0010)));
  float s=max(dot(d,uSun),0.),s2=s*s,s6=s2*s2*s2,low=smoothstep(-.14,.05,uSun.y);vec3 sc=uSunC/max(max(uSunC.x,uSunC.y),1e-4)*(1.-uNight.w)*low;
  c+=sc*(pow(s6,6.)*.22+s6*.06)*(1.-uNight.x)*(.35+.65*exp(-up*3.));
  float m=max(dot(d,uMoon),0.);c+=vec3(.62,.8,1.)*uNight.y*uNight.x*(pow(m,900.)*.10+pow(m,60.)*.012);
  if(disk>0.){
    c+=sc*smoothstep(.99995,.999975,s)*7.*(1.-uNight.x);
    float r=acos(clamp(m,-1.,1.))/.0075;if(r<1.&&uMoon.y>-.02){vec3 e=normalize(cross(uMoon,vec3(0.,1.,.001))),u=cross(e,uMoon);vec2 p=vec2(dot(d,e),dot(d,u))/.0075;vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));vec3 l=vec3(dot(uSun,e),dot(uSun,u),-dot(uSun,uMoon));float lum=smoothstep(-.03,.12,dot(n,l))*(.75+.25*ign(floor(p*7.)));c=mix(c,c+vec3(1.,.96,.86)*1.1*lum,smoothstep(1.,.93,r)*(1.-uNight.w));}
    c+=vec3(.8,.9,1.)*star(d)*1.1*uNight.x*(1.-uNight.w)*smoothstep(.02,.2,d.y)*(1.-.6*uNight.y);
  }
  return mix(c,uFogC,uMist*exp(-up*4.));}
`;
/** 雲多濃：和 `clouds.js` 的 `cloudAt` 同一個算式、同一張圖 */
export const CLOUD = `
uniform sampler2D tCloud;uniform vec4 uCl;uniform vec2 uClO;uniform vec3 uHoles[${HOLES + AREAS}];uniform int uHoleN;
float cloudAt(vec2 p){if(uCl.z>=1.)return 0.;float d=clamp((textureLod(tCloud,((p+uClO)/${f(CELL)}+.5)/${f(N)},0.).r-uCl.z)/${f(SOFT)},0.,1.);
  if(d>0.)for(int i=0;i<uHoleN;i++){vec2 q=p-uHoles[i].xy;d*=smoothstep(.85,1.,length(q)/uHoles[i].z);}return d;}
float crown(float d){return .1+.9*d*(2.-d);}
const float THICK=${f(THICK)};
float shade(vec3 p){if(uCl.z>=1.||uSunL.y<.02)return 1.;float h=uCl.x+.3*uCl.y-p.y;if(h<=0.)return 1.;float t=min(h/max(uSunL.y,.12),12000.);return mix(1.,.18,smoothstep(0.,.45,cloudAt(p.xz+uSunL.xz*t))*(1.-uNight.w));}
`;
/** 浪：和 `waves.js` 的 `lift` 同一個算式。回傳（高, 往東的斜率, 往南的斜率）；`k` 讓太細的浪在遠處淡掉 */
export const WAVES = `
uniform vec4 uPh,uSea;uniform sampler2D tShoal;uniform vec4 uShoal;
vec3 waves(vec2 p,vec4 k){vec4 dx=${vec(SWELL.d.map(d => d[0]))},dz=${vec(SWELL.d.map(d => d[1]))},th=(p.x*dx+p.y*dz)*${f(SWELL.k)}+uPh,a=${vec(SWELL.a)}*k*uSea.x,c=cos(th)*a*${f(SWELL.k)};return vec3(dot(a,sin(th)),dot(c,dx),dot(c,dz));}
vec2 shoal(vec2 p){if(uShoal.x<1.)return vec2(1.);vec2 u=clamp((p+uShoal.zw)/uShoal.y,0.,uShoal.x-1.),i=min(floor(u),uShoal.x-2.),q=u-i;ivec2 k=ivec2(i);
  return mix(mix(texelFetch(tShoal,k,0).rg,texelFetch(tShoal,k+ivec2(1,0),0).rg,q.x),mix(texelFetch(tShoal,k+ivec2(0,1),0).rg,texelFetch(tShoal,k+ivec2(1,1),0).rg,q.x),q.y);}
`;
export const END = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
