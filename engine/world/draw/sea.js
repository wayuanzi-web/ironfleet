// 海面：以鏡頭為中心的同心圓網格，近處每個頂點照同一套浪高上下動，遠處只留法線。做法、數字搬自經典版 0.45 的海，改成自己算天空反射（不必另外烘環境貼圖），再加水深的顏色、雲影、雲的倒影、浪越大越多的白浪。
import * as THREE from 'three';
import { FOAM } from './noise.js';
import { AIR, CLOUD, END, SKY, WAVES } from './glsl.js';

/** 四檔細緻度：扇區數、最裡面的間距、每圈放大幾倍、浪起伏畫到波長的幾倍遠、細紋幾層 */
export const FINE = [{ n: 208, g: 1.4, k: 1.025, far: 12, q: 3 }, { n: 144, g: 1.9, k: 1.035, far: 9, q: 2 }, { n: 104, g: 2.4, k: 1.05, far: 6, q: 1 }, { n: 72, g: 3.4, k: 1.08, far: 4, q: 0 }];

/** @param {typeof FINE[number]} o */
function net({ n, g, k }) {
  const R = [0]; let r = 0, s = g; while (r < 1500) { r += s; s *= k; R.push(r); } while (r < 260000) R.push(r *= 1.3);
  const P = new Float32Array(((R.length - 1) * n + 1) * 3), I = [];
  for (let i = 1, o = 3; i < R.length; i++) for (let j = 0; j < n; j++, o += 3) { const a = (j + (i % 2) * .5) / n * 2 * Math.PI; P[o] = R[i] * Math.cos(a); P[o + 2] = R[i] * Math.sin(a); }
  for (let j = 0; j < n; j++) I.push(0, 1 + (j + 1) % n, 1 + j);
  for (let i = 1; i < R.length - 1; i++) { const a = 1 + (i - 1) * n, b = a + n; for (let j = 0; j < n; j++) { const q = (j + 1) % n; if (i % 2) I.push(a + j, a + q, b + q, a + j, b + q, b + j); else I.push(a + j, a + q, b + j, a + q, b + q, b + j); } }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setIndex(I); return out;
}

/** @param {import('./glsl.js').Shared} U @param {(c: THREE.Camera) => void} eye */
export function makeSea(U, eye) {
  const mat = new THREE.ShaderMaterial({
    lights: true, defines: { Q: FINE[0].q }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uTide: { value: 0 }, uFar: { value: FINE[0].far } }]),
    vertexShader: `uniform float uTide,uFar;varying vec3 vP;
      #include <common>
      #include <shadowmap_pars_vertex>
      ${WAVES}
      void main(){vec2 p=position.xz;float r=length(p);vec4 k=1.-smoothstep(vec4(.55),vec4(1.),r/(vec4(74.4,47.3,31.5,19.2)*uFar));
        float y=uTide+(r<900.?waves(p,k).x*shoal(p).x:0.);vP=vec3(p.x,y,p.y);
        vec4 worldPosition=modelMatrix*vec4(p.x,y,p.y,1.);vec3 transformedNormal=vec3(0.,1.,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,y,p.y,1.);gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `uniform float uTide;uniform vec2 uSeaO;uniform sampler2D tRip;varying vec3 vP;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${AIR}${SKY}${CLOUD}${WAVES}
      vec2 rip(vec2 w,vec2 m,vec2 o,out float h){vec4 t=texture2D(tRip,vec2(m.x*w.x-m.y*w.y,m.y*w.x+m.x*w.y)/2048.+o);vec2 g=t.xy*2.-1.;h=t.a;return vec2(m.x*g.x+m.y*g.y,-m.y*g.x+m.x*g.y)/length(m);}
      void main(){
        vec3 E=vec3(-vP.x,uCam.y-vP.y,-vP.z);float sd=length(E);vec3 V=E/sd;vec2 w=vP.xz+uSeaO,wx=dFdx(vP.xz),wy=dFdy(vP.xz);
        float fp=length(abs(wx)+abs(wy)),fa=sqrt(length(wx)*length(wy)),h0,h1,h2,h3;vec2 sh=shoal(vP.xz);
        vec4 big=texture2D(tRip,vec2(3.*w.x-2.*w.y,2.*w.x+3.*w.y)/2048.+uT*vec2(.0028,.0011));vec2 wp=(big.xy-.5)*.9;
        vec3 sw=waves(vP.xz+(big.xy-.5)*(80.*smoothstep(150.,900.,sd)),clamp(1.7-fp*vec4(.0844,.1328,.1998,.3268),0.,1.))*sh.x;
        // 風吹出來的細紋：風浪越大越陡；遠到分不清楚的層淡掉，換成比較粗的反光
        float rough=uSea.y;vec2 gt=rip(w,vec2(19.,-9.),wp*.45+uT*vec2(-.010,.017),h0)*(.55*clamp(1.5-fa*.22,0.,1.)*(1.-smoothstep(900.,2600.,sd)));float kS=0.;
        #if Q>=1
          kS=clamp(1.6-fp*.30,0.,1.)*(1.-smoothstep(160.,620.,sd));gt+=rip(w,vec2(77.,45.),wp+uT*vec2(.050,-.031),h1)*(.48*kS);
        #endif
        #if Q>=2
          gt+=rip(w,vec2(-22.,-45.),-wp.yx*.7+uT*vec2(.031,-.022),h2)*(.36*clamp(1.5-fa*.8,0.,1.));
        #endif
        #if Q>=3
          gt+=rip(w,vec2(-110.,200.),uT*vec2(-.09,.13),h3)*(.30*clamp(1.6-fp*.75,0.,1.));
        #endif
        float pk=smoothstep(.15,.85,big.a);vec2 g=-sw.yz*(.62+.76*pk)+gt*rough*(.75+.5*pk);
        float gz=1.-clamp(V.y,0.,1.);gz*=gz;vec3 n=normalize(vec3(g.x,1.,g.y)+vec3(V.x,0.,V.z)*(gz*gz*.10));
        // 光：太陽被雲和船擋掉的一起算
        float open=min(shade(vP),getShadowMask());vec3 sun=uSunC*open;
        // 水的顏色：深水照天光那一列；淺的看得到底，先青再沙
        vec2 rim=abs(vP.xz+uShoal.zw-.5*(uShoal.x-1.)*uShoal.y)-.5*(uShoal.x-1.)*uShoal.y;sh.y=mix(sh.y,1.,smoothstep(0.,1200.,max(rim.x,rim.y))); // 出了場景的邊就慢慢變成深海
        float deep=sh.y*sh.y*40.;vec3 body=uDeep*(.74+.52*h0);if(uShoal.x>1.&&sh.y<1.){float lum=max(uDeep.y/.014,.3);body=mix(mix(vec3(.30,.27,.19),vec3(.035,.115,.105),1.-exp(-deep*.55)),body/lum,1.-exp(-deep*.13))*lum;}
        // 白浪：浪越大越多，浪峰上多一點。岸邊的碎浪由地面那一邊畫（ground.js），它才知道一格一格真的多深
        // 兩層細紋把一大片切成一絲一絲；門檻由 foamTable 換算，所以白浪占海面幾成就是幾成。太遠看不清楚的地方改成平均的淡白
        float crest=sw.x/max(uSea.x*sh.x,.05),lace=texture2D(tRip,vec2(37.*w.x-11.*w.y,11.*w.x+37.*w.y)/2048.+wp*1.7+uT*.004).a,fine=texture2D(tRip,vec2(-90.*w.x+141.*w.y,-141.*w.x-90.*w.y)/2048.-uT*.006).a;
        float fv=lace*${FOAM.lace}+fine*${FOAM.fine}+big.a*${FOAM.big}+crest*${FOAM.crest},blur=smoothstep(.6,2.6,fp),fm=mix(smoothstep(uSea.z,uSea.z+.13,fv),uSea.w*.55*(.3+1.4*big.a),blur);
        vec3 c=mix(body,vec3(.48),fm)*(sun*max(dot(n,uSunL),0.)+uUp);
        // 天空倒影：斜看才亮，波面互相遮住所以有上限；反射到雲就是雲的顏色
        float nv=clamp(dot(n,V),0.,1.),f1=1.-nv,f2=f1*f1,gH=1.-smoothstep(.004,.035,V.y);vec3 r=reflect(-V,n);r.y=abs(r.y)+.08*(1.-.6*gH);r=normalize(r);
        vec3 sr=skyOf(r,0.);if(uCl.z<1.){float t=(uCl.x+.2*uCl.y-vP.y)/max(r.y,.04);sr=mix(sr,uUp*.62+uSunC*.28*(1.-uNight.w),.85*smoothstep(0.,.5,cloudAt(vP.xz+r.xz*t))*exp(-t/26000.));}
        float m=(.72+.56*big.a)*(1.-fm)*mix(1.,.55,smoothstep(.006,.07,V.y));c+=sr*vec3(.80,.94,1.)*min(.02+.98*f2*f2*f1,.45*(1.+.45*gH))*.62*m;
        // 太陽的反光：近處是碎亮點，遠處是一片柔的亮帶
        float a=mix(.16,.55,max(gz*smoothstep(60.,2500.,sd),.55*smoothstep(60.,1100.,sd)))+.10*(1.-kS)*gz+.05*uSea.x;a*=a;vec3 hv=normalize(uSunL+V);float nh=max(dot(n,hv),0.),q=nh*nh*(a*a-1.)+1.,vh=1.-max(dot(V,hv),0.);
        c+=sun*step(0.,uSunL.y)*(a*a/(q*q)*(.02+.98*vh*vh*vh*vh*vh)*.25/max(.25*(nv+.25)*(uSunL.y+.25)*4.,.05)*uSunL.y)*m*.55;
        c=mix(uFogC,c,airOf(uCam.y,vP.y,sd));gl_FragColor=vec4(c,1.);${END}}`,
  });
  Object.assign(mat.uniforms, U);
  let level = 0; const m = new THREE.Mesh(net(FINE[0]), mat); m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -40; m.name = 'sea';
  m.onBeforeRender = (_r, _s, c) => { eye(c); m.matrixWorld.makeTranslation(U.uCam.value.x, 0, U.uCam.value.z); };
  return { mesh: m, mat, level: () => level, set(/** @type {number} */ l) { level = l; const o = FINE[l]; m.geometry.dispose(); m.geometry = net(o); mat.uniforms.uFar.value = o.far; if (mat.defines.Q !== o.q) { mat.defines.Q = o.q; mat.needsUpdate = true; } } };
}
