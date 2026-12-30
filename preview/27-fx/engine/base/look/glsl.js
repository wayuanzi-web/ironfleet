// 表面細節的著色器片段。全部用「靜止時模型座標（公尺）」畫，不需要另外的貼圖；砲塔怎麼轉，鏽痕都跟著它走。
// 變數：p 位置、n 法線（都是模型座標）、c 顏色、dG 要把法線往哪推、dR 粗糙度加減、dPx 一個像素幾公尺、near 近處 1 遠處 0。
import { ShaderChunk } from 'three';

/** 受損圖集：一台一格，格子上半是（前後, 上下）、下半是（前後, 左右） */
export const TILE = { w: 48, h: 16, cols: 8, rows: 16 };
const C = /** @type {any} */ (ShaderChunk);

/** 頂點那一邊的宣告。`aBody` 三列是「頂點 → 模型公尺座標」，`aMark`＝[圖集第幾格（−1 沒有）, 速度 m/s, 整台受損, 整台火勢] */
export const VERT = `
attribute vec4 aBodyX,aBodyY,aBodyZ,aMark;varying vec3 vMP;varying vec4 vMark,vBQ;
vec4 quatOf(mat3 m){float t=m[0][0]+m[1][1]+m[2][2];vec4 q;
  if(t>0.)q=vec4(m[1][2]-m[2][1],m[2][0]-m[0][2],m[0][1]-m[1][0],1.+t);
  else if(m[0][0]>m[1][1]&&m[0][0]>m[2][2])q=vec4(1.+m[0][0]-m[1][1]-m[2][2],m[1][0]+m[0][1],m[2][0]+m[0][2],m[1][2]-m[2][1]);
  else if(m[1][1]>m[2][2])q=vec4(m[1][0]+m[0][1],1.+m[1][1]-m[0][0]-m[2][2],m[2][1]+m[1][2],m[2][0]-m[0][2]);
  else q=vec4(m[2][0]+m[0][2],m[2][1]+m[1][2],1.+m[2][2]-m[0][0]-m[1][1],m[0][1]-m[1][0]);return normalize(q);}
`;
export const VERT_MAIN = `
{vec4 o=vec4(position,1.);vMP=vec3(dot(aBodyX,o),dot(aBodyY,o),dot(aBodyZ,o));vMark=aMark;
mat3 bR=mat3(normalize(vec3(aBodyX.x,aBodyY.x,aBodyZ.x)),normalize(vec3(aBodyX.y,aBodyY.y,aBodyZ.y)),normalize(vec3(aBodyX.z,aBodyY.z,aBodyZ.z)));
mat3 vR=mat3(modelViewMatrix)*mat3(instanceMatrix);vR=mat3(normalize(vR[0]),normalize(vR[1]),normalize(vR[2]));vBQ=quatOf(vR*transpose(bR));}
`;
/** 布在風裡飄：靜止形狀是從旗桿往 +z 平展，`uv1`＝(沿旗長 0–1, 1−旗長)。只換位置與法線，不動模型 */
export const FLAG = `
{vec4 o=vec4(position,1.);vec3 b=vec3(dot(aBodyX,o),dot(aBodyY,o),dot(aBodyZ,o));float sc=length(vec3(aBodyX.x,aBodyY.x,aBodyZ.x)),fu=uv1.x,fL=max(1.-uv1.y,.3),fs=fu*fL;
mat3 w=mat3(modelMatrix)*mat3(instanceMatrix);w=mat3(normalize(w[0]),normalize(w[1]),normalize(w[2]));vec3 air=uWind*w,fw=vec3(air.x,air.y,air.z+aMark.y);
vec2 fd=fw.xz;float sp=length(fd);fd=sp>1e-3?fd/sp:vec2(0.,1.);float k=clamp(length(fw)/12.,.12,1.),dn=1.-clamp(sp/max(length(fw),1e-3),0.,1.);
vec3 wp=(modelMatrix*instanceMatrix*o).xyz;float amp=1.-smoothstep(700.,1200.,distance(wp,cameraPosition));
float kw=6.28/max(fL*.8,.6),ph=uTime*(4.+5.*k)-fs*kw+b.y*.35,a0=amp*(.05+.16*k)*fL*(.6+.4*sin(uTime*1.3+b.y)),am=a0*fu,w1=sin(ph),w2=sin(ph*1.7+1.3);
float hz=fs*(.92+.08*k)*(1.-.55*(1.-k))*(1.-dn*.5);vec2 fn=vec2(-fd.y,fd.x);
vec3 to=vec3(fd.x*hz,0.,fd.y*hz)+vec3(fn.x,0.,fn.y)*(am*w1)+vec3(0.,-fs*fs/fL*(1.-k)*.75-fs*dn*.6+am*.25*w2,0.)-vec3(0.,0.,fs);
flagTo=vec3(dot(vec3(aBodyX.x,aBodyY.x,aBodyZ.x),to),dot(vec3(aBodyX.y,aBodyY.y,aBodyZ.y),to),dot(vec3(aBodyX.z,aBodyY.z,aBodyZ.z),to))/(sc*sc);
float sl=a0*(w1/max(fL,.5)-fu*kw*cos(ph));vec3 nb=normalize(vec3(fn.x,0.,fn.y)-vec3(fd.x,0.,fd.y)*sl);
objectNormal=normalize(vec3(dot(vec3(aBodyX.x,aBodyY.x,aBodyZ.x),nb),dot(vec3(aBodyX.y,aBodyY.y,aBodyZ.y),nb),dot(vec3(aBodyX.z,aBodyY.z,aBodyZ.z),nb)));}
`;

/** 片段那一邊共用的 */
export const FRAG = `
uniform sampler2D tNoise,tHurt,tDk,tAo;uniform float uQ,uTime,uScale,uShSpan;uniform vec3 uBounce,uBoxL,uBoxS,uDk,uTint;uniform vec4 uF,uAoB,uWin[4],uPort[3],uPortK[3],uEnds,uSoot;uniform vec2 uWinK;
varying vec3 vMP;varying vec4 vMark,vBQ;float dPx,dR,burn,glowK;vec3 dG;float lookShV=0.;
float ln(float d,float w){return(1.-smoothstep(w*.5,w*.5+dPx,abs(d)))*clamp(w/dPx,0.,1.);}
float rp(float x,float p){return(fract(x/p+.5)-.5)*p;}
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
const vec3 RU=vec3(.135,.058,.024);
vec2 deckAt(float z,float up){if(uDk.z<2.)return vec2(uF.w,1e3);float f=clamp((z-uDk.x)*uDk.y,0.,uDk.z-1.001);int i=int(f);vec2 a=texelFetch(tDk,ivec2(i,0),0).xy,b=texelFetch(tDk,ivec2(i+1,0),0).xy;float t=f-float(i);
  if(abs(a.x-b.x)>1.)return(up>.7?abs(vMP.y-a.x)<abs(vMP.y-b.x):t<.55)?a:b;return mix(a,b,t);}
vec4 aoAt(vec3 p){return texture2D(tAo,vec2((p.z-uAoB.x)*uAoB.y,(p.x-uAoB.z)*uAoB.w));}
`;
const HEAD = `dG=vec3(0.);dR=0.;burn=0.;glowK=0.;vec3 p=vMP,n=normalize(turn(vec4(-vBQ.xyz,vBQ.w),normalize(vNormal)));dPx=max(length(dFdx(p)),length(dFdy(p)))+1e-4;
vec4 n1=texture2D(tNoise,vec2(p.z,p.y+p.x)*NA*uScale),n2=texture2D(tNoise,vec2(p.z*NB,p.y*NB+p.x*NB)*uScale);
`;
/** 雜訊的兩種粗細 @param {number} a @param {number} b */
const head = (a, b) => HEAD.replace(/NA/g, String(a)).replace(/NB/g, String(b));
const OPEN = 'if(uQ>.5){vec3 c=diffuseColor.rgb;float near=1.-smoothstep(NEAR),lum=dot(c,vec3(.333)),gry=1.-smoothstep(GREY,c.r-c.b);\n';
const open = (/** @type {string} */ near, /** @type {string} */ grey) => OPEN.replace('NEAR', near).replace('GREY', grey);

/** 舷窗：`uPort`＝[前, 後, 高, 間隔]、`uPortK`＝[起點, 1 有玻璃／0 封死, 半徑, 0] */
const PORTS = `for(int i=0;i<3;i++){vec4 w=uPort[i],k=uPortK[i];if(w.w<=0.||p.z<w.x||p.z>w.y||abs(p.y-w.z)>k.z*3.)continue;vec2 q=vec2(rp(p.z+k.x,w.w),p.y-w.z);float r=length(q),R=k.z;
  if(k.y<.5){float rim=1.-smoothstep(.035,.035+dPx,abs(r-R));c*=1.-.5*rim*near;c=mix(c,c*.86,(1.-smoothstep(R*.85,R*.85+dPx,r))*near);c=mix(c,RU,(1.-smoothstep(.02,.16,abs(q.x)))*step(q.y,-R*.9)*exp((q.y+R*.9)*1.6)*.5*n2.r);dG.zy+=q/max(r,.01)*rim*.5*near;}
  else{float gs=1.-smoothstep(R,R+dPx,r),rm=1.-smoothstep(.03,.03+dPx,abs(r-R-.03)),eb=(1.-smoothstep(.022,.022+dPx,abs(r-R-.105)))*step(.06,q.y);c=mix(c,vec3(.008,.010,.012),gs);dR-=.5*gs;c=mix(c,c*1.18,rm*near);c*=1.-.5*eb*near;dG.zy+=q/max(r,.01)*(rm-eb*.6)*.55*near;c=mix(c,RU,(1.-smoothstep(.02,.13,abs(q.x)))*step(q.y,-R-.025)*exp((q.y+R+.025)*1.5)*.5*n2.r);}break;}
`;
/** 一排方窗：黑帶 → 窗框與玻璃。`uWin`＝[低, 高, 前, 後]、`uWinK`＝[間隔, 框半寬] */
const WINDOWS = `if(abs(n.y)<.45&&lum<.035)for(int i=0;i<4;i++){vec4 w=uWin[i];if(p.y<w.x||p.y>w.y||p.z<w.z||p.z>w.w)continue;float u=uWinK.x<.7?dot(p.xz,normalize(vec2(-n.z,n.x)+1e-4)):abs(n.x)>abs(n.z)?p.z:p.x,fy=min(p.y-w.x,w.y-p.y),fx=uWinK.x*.5-abs(rp(u,uWinK.x)),e=min(fx-uWinK.y,fy-uWinK.y*1.7),gl=smoothstep(-dPx,dPx,e);
  c=mix(vec3(.13,.145,.15)*(.8+.4*n1.r),vec3(.010,.015,.019)+.012*step(.5,fract(sin(floor(u/uWinK.x+.5)*37.7)*91.7)),gl);dR=mix(dR,-9.,gl);dG+=vec3(0.,(1.-gl)*.1,0.);break;}
`;
/** 鋼甲板的防滑紋與鏽；油氈與黃銅壓條；木板縫。`uF`＝[鏽的份量, 焊縫, 甲板 0 木 1 防滑鋼 2 油氈 −1 貼圖已經有, 沒有甲板資料時的甲板高] */
const DECK = `
vec3 lino(vec3 p,float near){vec4 n1=texture2D(tNoise,vec2(p.z,p.y+p.x)*.045),n2=texture2D(tNoise,vec2(p.z,p.y+p.x)*.31);vec3 li=vec3(.098,.050,.030)*(.70+.62*n1.r);li=mix(li,vec3(.125,.092,.070),smoothstep(.42,.75,n2.r*.6+n1.g*.5)*.55);
  float bz=rp(p.z,1.83),bs=ln(bz,.045);li*=1.-.35*ln(bz-.05,.05)*near;li=mix(li,vec3(.20,.145,.068)*(.6+.7*n2.g),bs*.75);return li*(1.-.25*ln(rp(p.x+.91*mod(floor(p.z/1.83+.5),2.),1.82),.025)*near);}
`;
export const SKINS = /** @type {Record<string, { head?: string, main: string }>} */ ({
  hull: { main: `${head(.031, .27)}${open('.12,.8,dPx', '.03,.07')}
    vec2 D=deckAt(p.z,n.y);float wall=1.-smoothstep(.75,.95,abs(n.y)),pn=wall*step(.012,lum);c*=mix(1.,.86+.28*n1.r,uF.x);
    float s1=texture2D(tNoise,vec2(p.z*.11,p.y*.011)).b,s2=texture2D(tNoise,vec2(p.z*.34,p.y*.024)).g,sk=smoothstep(.55,.72,s1*.65+s2*.38);
    float sc=rp(p.z+2.1,9.7),up=max(0.,uF.w-p.y),sp=(1.-smoothstep(0.,.16+.05*up,abs(sc+(s2-.5)*.4)))*exp(-up*.22)*(.3+1.1*s2);
    float wl=smoothstep(3.,.6,p.y)*step(0.,p.y),ru=clamp(sk*.6+sp*.8+wl*smoothstep(.45,.8,n2.r+n1.g*.35)*.6+n2.a*n1.a*.35,0.,1.)*pn*uF.x*smoothstep(.01,.06,lum);
    c=mix(c,RU*(.7+.7*n2.g),ru*.72);dR+=ru*.2;c=mix(c,vec3(.32,.34,.33),wl*smoothstep(.4,.75,s1)*.32*pn*uF.x*smoothstep(.03,.08,lum));
    float ww=smoothstep(.45,.72,texture2D(tNoise,vec2(p.z*.07+.4,p.y*.008)).b);c*=1.-.14*ww*wall*uF.x;dG.z+=cos(p.z*4.6)*.012*near*wall*(.5+n1.r)*uF.y;
    ${PORTS}diffuseColor.rgb=c;}` },
  deck: { head: DECK, main: `${head(.031, .27)}if(n.y>.7)diffuseColor.rgb*=uTint;${open('.12,.8,dPx', '.03,.07')}
    c*=mix(1.,.84+.32*n1.r,min(uF.x+.25,1.));if(uF.z<-.5){}else if(uF.z<.5){float gr=texture2D(tNoise,vec2(p.x*2.2,p.z*.05)).g;c*=.90+.20*gr;float sx=ln(rp(p.x,.152),.012),k=floor(p.x/.152+.5),bt=ln(rp(p.z+fract(sin(k*12.9)*437.5)*7.3,7.3),.014),fn=1.-smoothstep(.012,.06,dPx);
      c*=1.-.45*max(sx,bt)*fn;c*=.93+.14*fract(sin(k*78.2)*43758.5);dG.x+=sin((p.x/.152)*6.2832)*.05*fn;c=mix(c,c*vec3(.72,.66,.60),smoothstep(.6,.85,n2.r*.6+n1.g*.45)*.6*uF.x);}
    else if(uF.z<1.5){float sg=texture2D(tNoise,p.xz*1.7).g;c*=.86+.28*sg;dG.xz+=(vec2(texture2D(tNoise,p.xz*1.7+vec2(.004,0.)).g,texture2D(tNoise,p.xz*1.7+vec2(0.,.004)).g)-sg)*2.2*(1.-smoothstep(.01,.05,dPx));
      float ol=smoothstep(.58,.8,texture2D(tNoise,vec2(p.x*.09,p.z*.011)).b);c*=1.-.28*ol;dR-=.18*ol;c=mix(c,RU,n2.a*n1.a*.22);}
    else if(n.y>.7)c=lino(p,near);
    float wet=smoothstep(.60,.82,n1.r*.6+n2.r*.4)*uF.x;c*=1.-.16*wet;dR-=.18*wet;if(n.y>.7)c*=mix(1.,aoAt(p).r,.85);diffuseColor.rgb=c;}` },
  top: { main: `${head(.031, .27)}${open('.12,.8,dPx', '.03,.07')}
    float dy=p.y-deckAt(p.z,n.y).x,wall=1.-smoothstep(.5,.8,abs(n.y)),u=abs(n.x)>abs(n.z)?p.z:p.x,pt=gry*step(.035,lum);c*=mix(1.,.86+.28*n1.r,uF.x);
    float s1=texture2D(tNoise,vec2(u*.19,p.y*.03)).b,s3=texture2D(tNoise,vec2(u*.45+.3,p.y*.018)).g;c*=1.-.17*smoothstep(.45,.75,s1)*wall*pt*uF.x;
    float ru=clamp(smoothstep(.60,.78,s3*.7+s1*.35)*.42*wall+n2.a*n1.a*.35,0.,1.)*pt*uF.x;c=mix(c,RU*1.1,ru);dR+=ru*.2;
    float sm=max(ln(rp(u,2.4),.028),ln(rp(p.y-.4,2.15),.028)*.85)*uF.y*pt*wall*near;c*=1.-.36*sm;dG.y+=smoothstep(.09,.0,rp(p.y-.4,2.15))*step(0.,rp(p.y-.4,2.15))*.12*near*wall*pt*uF.y;
    float tp=(1.-wall)*step(0.,n.y)*pt;c*=1.-tp*(.10+.22*smoothstep(.4,.75,n2.r))*uF.x;dR+=.1*tp*uF.x;if(lum<.014)dR-=.22;
    if(uDk.z>1.)c*=mix(1.,mix(.72,1.,smoothstep(-.1,.9,dy)),wall*step(-.1,dy)*step(dy,3.))*mix(1.,aoAt(p).g,step(-.1,dy)*step(dy,2.));
    ${WINDOWS}diffuseColor.rgb=c;}` },
  all: { head: DECK, main: `${head(.045, .31)}if(uQ<.5){if(uF.z>1.5&&n.y>.7&&diffuseColor.r-diffuseColor.b>.04&&abs(p.y-deckAt(p.z,n.y).x)<.22)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.060,.038),.85)*aoAt(p).r;}
    ${open('.15,.9,dPx', '.02,.05')}
    vec2 D=deckAt(p.z,n.y);float dy=p.y-D.x,ax=abs(p.x),red=smoothstep(.03,.08,c.r-c.g)*step(p.y,1.),pnt=gry*step(.05,lum);vec4 ao=aoAt(p);
    if(lum<.03&&dy<-.8)for(int i=0;i<3;i++)if(uPort[i].w>0.&&uPortK[i].y>.5&&p.z>uPort[i].x&&p.z<uPort[i].y&&abs(p.y-uPort[i].z)<.34)discard;   // 模型上的黑點拿掉，下面畫有框的
    if(dy<-.03&&abs(n.y)<.85){                                   // 船殼
      float st=1.45,yy=p.y-.35,k=floor(yy/st),zz=p.z+mod(k,2.)*3.05,sy=rp(yy,st),sz=rp(zz,6.1),a=ln(sy,.035),b=ln(sz,.028);c*=1.-.42*max(a,b*.8)*near*uF.y;dG.y+=(smoothstep(.10,.0,sy)*step(0.,sy))*.16*near*uF.y;
      dG.z+=cos(p.z*5.2)*.018*near*(.5+n1.r)*uF.y;c*=.80+.42*n1.r;c=mix(c,c*vec3(1.06,1.02,.95),n2.g);
      if(pnt+red>.5){float s1=texture2D(tNoise,vec2(p.z*.16,p.y*.016+k*.13)).b,s2=texture2D(tNoise,vec2(p.z*.42,p.y*.03)).g,sk=smoothstep(.54,.70,s1*.65+s2*.38),fr=(yy-k*st)/st;
        float sc=rp(p.z+1.3,7.3),sw=.13+.07*(-dy),sp=(1.-smoothstep(0.,sw,abs(sc+(s2-.5)*.25)))*exp(dy*.30)*(.35+1.1*s2),wl=smoothstep(1.7,.5,p.y)*step(.0,p.y);
        float ru=clamp(sk*(.35+.65*fr)*.75+sp*.9+wl*smoothstep(.45,.8,n2.r+n1.g*.35)*.55+n2.a*n1.a*.5,0.,1.)*uF.x;c=mix(c,RU*(.7+.7*n2.g),ru*.72*(red>.5?.3:1.));dR+=ru*.2;c=mix(c,vec3(.30,.32,.31),wl*smoothstep(.4,.75,s1)*.30*uF.x);}
      c*=1.-.3*ln(p.z-uEnds.z,.05)*step(0.,p.y)*step(-900.,uEnds.z);
      if(uEnds.w>0.){float dc=dy+uEnds.w,cb=1.-smoothstep(.06,.06+dPx,abs(dc)),cl=ln(rp(p.z,1.2),.10)*(1.-smoothstep(.11,.11+dPx,abs(dc)));c=mix(c,c*.72,max(cb,cl)*near);c*=1.-.45*ln(dc+.10,.06)*near;dG.y+=-dc/.06*.9*cb*near;}   // 舷側的電纜
      ${PORTS}
    }else if(n.y>.7&&abs(dy)<.22){                               // 露天甲板
      float ed=D.y-ax,stl=uF.z<1.5?1.:max(max(smoothstep(uEnds.x,uEnds.x-.6,p.z),smoothstep(uEnds.y,uEnds.y+.6,p.z)),1.-smoothstep(.42,.46,ed));
      vec3 sd=vec3(.095,.105,.108)*(.75+.5*n1.r);vec2 g=vec2(rp(p.z+p.x,.28),rp(p.z-p.x,.28));sd*=1.+.22*max(ln(g.x,.03),ln(g.y,.03))*(1.-smoothstep(.02,.08,dPx));sd=mix(sd,RU,n2.a*n1.g*.7);
      c=mix(lino(p,near),sd,stl);float wet=smoothstep(.58,.8,n1.r*.6+n2.r*.4);c*=1.-.22*wet;dR-=.22*wet;dR+=.12*(1.-stl);c=mix(c,RU,(1.-smoothstep(.0,.35,ed))*n2.r*.5);c*=ao.r;
    }else if(pnt>.4||gry<.5){                                    // 上層結構
      float wall=1.-smoothstep(.5,.75,abs(n.y)),u=abs(n.x)>abs(n.z)?p.z:p.x;c*=.84+.32*n1.r;
      float s1=texture2D(tNoise,vec2(u*.22,p.y*.035)).b,s3=texture2D(tNoise,vec2(u*.5+.3,p.y*.02)).g,cv=step(.5,gry);c*=1.-.16*smoothstep(.45,.75,s1)*wall*cv;c=mix(c,RU*1.2,smoothstep(.60,.78,s3*.7+s1*.35)*.38*wall*cv*uF.x);
      c=mix(c,RU,wall*smoothstep(.34,.0,dy)*smoothstep(.35,.7,n2.r)*.55*uF.x);c=mix(c,RU,n2.a*n1.a*.35*cv*uF.x);
      if(pnt>.4){float sm=max(ln(rp(u,2.1),.026),ln(rp(p.y-.4,1.95),.026)*.8)*uF.y;c*=1.-.34*sm*near*wall;c*=1.-.18*(1.-wall)*step(0.,n.y);}
      float so=smoothstep(3.6,.0,abs(p.y-uSoot.x))*step(ax,uSoot.y)*step(uSoot.z,p.z)*step(p.z,uSoot.w)*step(uSoot.x-4.1,p.y);c*=1.-.45*so*(.5+n2.r);        // 煙囪頂的煤灰
      c*=mix(1.,.62+.38*smoothstep(-.1,1.1,dy),wall*step(-.1,dy))*mix(1.,ao.g,step(-.1,dy));
    }
    ${WINDOWS}
    if(c.r-c.b>.03&&lum>.1&&abs(n.y)<.6&&dy>.4){float u=dot(p.xz,normalize(vec2(-n.z,n.x)+1e-4)),fd=sin(u*9.+sin(p.y*3.+u)*.8),ed=ln(rp(u,.92),.03);c*=.80+.20*smoothstep(-1.,.6,fd);c*=1.-.45*ed*near;c*=1.-.3*ln(rp(p.y+.12,1.02),.04)*near;dG.xz+=vec2(-n.z,n.x)*cos(u*9.)*.16*near;}   // 帆布：皺褶、繫繩
    diffuseColor.rgb=c;}` },
  plane: { main: `${head(.045, .31)}` },
  plain: { main: `${head(.045, .31)}` },
});
/** 受損：分區的從圖集取，整台的加上去。先發黑，再露鏽，重的才有破口；著火的地方縫裡發紅。到 0.35、0.7、1 是三級 */
export const HURT = `
{float d=vMark.z,f=vMark.w,seed=fract(vMark.x*.618);
if(vMark.x>-.5){vec3 b=clamp((p-uBoxL)/uBoxS,0.,1.);vec2 o=vec2(mod(vMark.x,${TILE.cols}.),floor(vMark.x/${TILE.cols}.))*vec2(${TILE.w}.,${TILE.h}.),S=vec2(${TILE.w * TILE.cols}.,${TILE.h * TILE.rows}.);
  float z=.5+b.z*${TILE.w - 1}.;vec2 k=min(texture2D(tHurt,(o+vec2(z,.5+b.y*${TILE.h / 2 - 1}.))/S).rg,texture2D(tHurt,(o+vec2(z,${TILE.h / 2}.5+b.x*${TILE.h / 2 - 1}.))/S).rg);d=max(d,k.r);f=max(f,k.g);}
if(d>.02){vec3 q=p*uScale+seed*17.;float a=texture2D(tNoise,vec2(q.z*.021+seed,q.y*.021+q.x*.017)).r,b=texture2D(tNoise,vec2(q.z*.083,q.y*.083+q.x*.071)).r,e=texture2D(tNoise,vec2(q.z*.37,q.y*.37+q.x*.33)).g;
  float m=clamp((a*.52+b*.33+e*.15-.5)*2.6+.5,0.,1.),run=texture2D(tNoise,vec2((q.z+q.x)*.16,q.y*.012)).b;m=mix(m,m*.8+.2*run,step(abs(n.y),.6));
  float dull=smoothstep(.62-.5*d,1.05-.5*d,m+.25*d);burn=smoothstep(.80-.55*d,.92-.55*d,m);float rust=smoothstep(.66-.5*d,.82-.5*d,m)*(1.-burn);
  vec3 h=diffuseColor.rgb;h*=1.-.62*dull*d;h=mix(h,mix(RU,vec3(.15,.15,.145),step(2.,uScale))*(.7+.9*e),rust*.62); // 鋼的露鏽，鋁的露底漆
 h=mix(h,vec3(.016,.014,.013)*(.6+.9*e),burn*.95);h=mix(h,vec3(.10,.098,.094),burn*smoothstep(.60,.72,e)*.35);
  float hs=smoothstep(.62,1.,d),hx=m-(1.16-.40*hs)+(e-.5)*.09,hole=smoothstep(0.,.02+dPx*.05,hx)*step(.001,hs),lip=smoothstep(-.055,-.012,hx)*(1.-hole)*step(.001,hs);
  h=mix(h,vec3(.13,.115,.10)*(.5+e),lip*.6);h=mix(h,vec3(.002),hole);dG+=vec3(n2.r-.5,n1.r-.5,n2.g-.5)*burn*.7;dR+=.3*burn-.25*lip;diffuseColor.rgb=h;burn=max(burn,hole);
  float fl=.62+.38*sin(uTime*5.+a*30.+seed*9.);vec4 w=texture2D(tNoise,vec2(q.z*.045+seed*3.,q.y*.045+q.x*.037)+.37);float vein=smoothstep(.055,.0,abs(b-.5))*smoothstep(.35,.6,e);glowK=f*fl*max(burn*smoothstep(.58,.72,w.r)*(.012+.34*vein),hole*(.03+.34*smoothstep(.46,.70,w.r*.5+b*.5)))*(uScale<2.?smoothstep(-.3,.8,p.y):1.);}}
`;
/** 切開的斷口：`vWear.a`＝離斷面多遠（1＝不靠近，整架永遠是 1）。越近越黑，邊緣一片一片的 */
export const CHAR = `
if(vWear.a<.996){vec3 q=p*uScale;float a=texture2D(tNoise,vec2(q.z*.05+q.y*.031,q.x*.05+q.y*.043)).r,e=texture2D(tNoise,vec2(q.z*.23+q.y*.19,q.x*.23-q.y*.17)).g,k=smoothstep(.30,.72,1.-vWear.a+(a*.65+e*.35-.5)*1.1);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015,.013,.012)*(.6+.9*e),k*.96);burn=max(burn,k);dR+=.35*k;dG+=vec3(e-.5,a-.5,.5-e)*k*.5;}
`;
/** 蒙皮的接縫：拿漆色圖自己和它模糊後的差當凹線，不用另外一張法線圖 */
export const PANEL = `
if(uQ>.5&&dPx<.05){vec2 t=1./vec2(textureSize(map,0)),u=vMapUv;const vec3 L=vec3(.3,.59,.11);float o=dot(texture2D(map,u,2.6).rgb,L),a=dot(texture2D(map,u).rgb,L),x=dot(texture2D(map,u+vec2(t.x,0.)).rgb,L),y=dot(texture2D(map,u+vec2(0.,t.y)).rgb,L);
  vec3 h=clamp((sqrt(vec3(a,x,y))-sqrt(o))*6.,-1.,.3);float k=2.*(1.-smoothstep(.012,.05,dPx));vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv);float dt=ux.x*uy.y-ux.y*uy.x;
  if(abs(dt)>1e-12){vec3 T=normalize((dx*uy.y-dy*ux.y)/dt),B=normalize((dy*ux.x-dx*uy.x)/dt);normal=normalize(normal+(T*(h.y-h.x)+B*(h.z-h.x))*k*faceDirection*2.);roughnessFactor=clamp(roughnessFactor*(1.-.45*h.x),.25,1.);}}
`;
/** 漆色圖的明暗當凹凸。`uRelief`＝白到黑差幾公尺 */
export const RELIEF = `
if(uQ>.5){vec2 ax=dFdx(vMapUv),ay=dFdy(vMapUv);float h=texture2D(map,vMapUv).x;vec2 dh=vec2(texture2D(map,vMapUv+ax).x-h,texture2D(map,vMapUv+ay).x-h)*uRelief;vec3 sx=normalize(dFdx(-vViewPosition)),sy=normalize(dFdy(-vViewPosition)),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;
  normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}
`;
/** 光：環境圖只留鏡面反射；半球光的權重改 2.5 次方（直立面本來就比頂面少很多天光）；直立面上離遮擋物很遠的長影淡掉 */
const swap = (/** @type {string} */ s, /** @type {string | RegExp} */ a, /** @type {string} */ b) => { const r = s.replace(a, b); if (r === s) throw Error(`著色器片段對不上：${a}`); return r; };
export const LIGHTS = {
  '#include <lights_pars_begin>': swap(C.lights_pars_begin, /float hemiDiffuseWeight = 0\.5 \* dotNL \+ 0\.5;/, 'float hemiDiffuseWeight = 0.5 * dotNL + 0.5; hemiDiffuseWeight *= hemiDiffuseWeight * sqrt( hemiDiffuseWeight );'),
  '#include <lights_fragment_maps>': swap(C.lights_fragment_maps, /iblIrradiance\s*\+=\s*getIBLIrradiance\(\s*geometryNormal\s*\)\s*;/, 'irradiance += uBounce * LOOK_BOUNCE;'),
  '#include <shadowmap_pars_fragment>': swap(C.shadowmap_pars_fragment, /return shadow;/, 'if ( frustumTest && lookShV > 0.05 && uQ > 0.5 ) shadow = mix( shadow, 1.0, lookShV * 0.45 * smoothstep( 2.0, 12.0, ( shadowCoord.z - unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy ) ) ) * uShSpan ) );\n\t\treturn shadow;'),
};
