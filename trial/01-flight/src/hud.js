// 抬頭顯示：全部畫在一張 2D 畫布，位置照版面格子。綠色記號照經典版：俯仰梯、機頭十字、速度向量、指向圈；另加靶機框、提前量圈
import {P,M,V3,clamp,wrapPi,fwd,inp,LA} from './flight.js';
import {T,N,lead} from './range.js';import {C,SET,SPD} from './pads.js';import {cam} from './view.js';
let cv,c,DPR=1,W=1,H=1;const G='#8dffa6',INK='#f3ecd2',AMB='#ffc861',ORG='#ff9a5c';export const HM={t:9};
let msg='',mt=0;export function say(s,t=3){msg=s;mt=t}
export function init(el){cv=el;c=cv.getContext('2d')}
export function resize(){DPR=Math.min(window.devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR}
const _p=V3(),_q=V3(),s1={},s2={};function proj(p,o,dir){_p.copy(p);if(dir)_p.multiplyScalar(5000).add(cam.position);_q.copy(_p).applyMatrix4(cam.matrixWorldInverse);o.f=_q.z<0;_p.project(cam);o.x=(_p.x*.5+.5)*W;o.y=(-_p.y*.5+.5)*H;o.ok=o.f&&o.x>-W*.2&&o.x<W*1.2&&o.y>-H*.2&&o.y<H*1.2;return o}
const F=(n,w=700)=>`${w} ${n}px system-ui,-apple-system,"PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif`;
function txt(s,x,y,col=INK,al='left'){c.textAlign=al;c.lineJoin='round';c.lineWidth=3;c.strokeStyle='rgba(4,12,18,.82)';c.strokeText(s,x,y);c.fillStyle=col;c.fillText(s,x,y)}
function path(col,w,f){c.beginPath();f();c.strokeStyle='rgba(4,12,18,.6)';c.lineWidth=w+2;c.stroke();c.strokeStyle=col;c.lineWidth=w;c.stroke()}
const v1=V3(),v2=V3();
export function draw(dt){c.setTransform(DPR,0,0,DPR,0,0);c.clearRect(0,0,W,H);HM.t+=dt;if(M.mode==='menu')return;cam.updateMatrixWorld();c.textBaseline='middle';fwd.set(0,0,-1).applyQuaternion(P.q);const k=clamp(Math.min(W,H)/420,.85,1.5);
  const ch=Math.atan2(cam.matrixWorld.elements[8],cam.matrixWorld.elements[10]),hx=-Math.sin(ch),hz=-Math.cos(ch),az=Math.atan2(hx,-hz);
  // 俯仰梯（避開四周按鍵：只畫在中間）
  c.font=F(11*k,600);for(let p=-60;p<=60;p+=10){const pr=p*Math.PI/180,cp=Math.cos(pr),sp=Math.sin(pr);proj(v1.set(Math.sin(az-.1)*cp,sp,-Math.cos(az-.1)*cp),s1,1);proj(v2.set(Math.sin(az+.1)*cp,sp,-Math.cos(az+.1)*cp),s2,1);if(!s1.ok||!s2.ok)continue;const my=(s1.y+s2.y)/2;if(p&&(my<H*.3||my>H*.78))continue;
    c.globalAlpha=p?.5:.85;path(G,p?1.2:1.6,()=>{if(!p){const ex=(s2.x-s1.x)*.9,ey=(s2.y-s1.y)*.9;c.moveTo(s1.x-ex,s1.y-ey);c.lineTo(s1.x,s1.y);c.moveTo(s2.x,s2.y);c.lineTo(s2.x+ex,s2.y+ey)}else{const gx=(s2.x-s1.x)*.3,gy=(s2.y-s1.y)*.3;c.moveTo(s1.x,s1.y);c.lineTo(s1.x+gx,s1.y+gy);c.moveTo(s2.x-gx,s2.y-gy);c.lineTo(s2.x,s2.y)}});if(p)txt(Math.abs(p)+'',s2.x+4,s2.y,G)}c.globalAlpha=1;
  // 機頭十字、速度向量
  proj(fwd,s1,1);if(s1.ok){const x=s1.x,y=s1.y;path(G,1.8,()=>{for(const [a,b] of [[-1,0],[1,0],[0,-1],[0,1]]){c.moveTo(x+a*4*k,y+b*4*k);c.lineTo(x+a*11*k,y+b*11*k)}});if(HM.t<.2){c.globalAlpha=1-HM.t/.2;path('#fff',2.4,()=>{for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){c.moveTo(x+a*8*k,y+b*8*k);c.lineTo(x+a*14*k,y+b*14*k)}});c.globalAlpha=1}}
  proj(v1.copy(P.vel).normalize(),s2,1);if(s2.ok)path(G,1.5,()=>{const x=s2.x,y=s2.y;c.arc(x,y,5*k,0,7);c.moveTo(x-13*k,y);c.lineTo(x-5*k,y);c.moveTo(x+5*k,y);c.lineTo(x+13*k,y);c.moveTo(x,y-5*k);c.lineTo(x,y-10*k)});
  if(SET.ctl===2){proj(P.aim,s1,1);if(s1.ok)path(AMB,2.2,()=>c.arc(s1.x,s1.y,17*k,0,7))}
  // 靶機框、提前量圈、畫面外箭頭
  const d=T.pos.distanceTo(P.pos);proj(T.pos,s1);const L=165,rx=W-L;if(s1.ok&&s1.x>20&&s1.x<W-20&&s1.y>16&&s1.y<H-16){const r=Math.max(11*k,9/d*H/(2*Math.tan(cam.fov*Math.PI/360)));path(ORG,1.7,()=>{for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){c.moveTo(s1.x+a*r,s1.y+b*r*.45);c.lineTo(s1.x+a*r,s1.y+b*r);c.lineTo(s1.x+a*r*.45,s1.y+b*r)}});c.font=F(12*k);txt('靶機 '+(d/1000).toFixed(1)+' 公里',s1.x,s1.y+r+10*k,ORG,'center');
      if(d<1500&&lead(v1)){proj(v1,s2);if(s2.ok){path(AMB,2,()=>c.arc(s2.x,s2.y,10*k,0,7));path(AMB,3,()=>c.arc(s2.x,s2.y,1,0,7));c.globalAlpha=.5;path(AMB,1.2,()=>{c.moveTo(s1.x,s1.y);c.lineTo(s2.x,s2.y)});c.globalAlpha=1}}}
  else{let ax=s1.x-W/2,ay=s1.y-H/2;if(!s1.f){ax=-ax;ay=-ay}const a=Math.atan2(ay,ax),x=W/2+Math.cos(a)*Math.min(150,W*.18),y=Math.max((C.TAPE&&SET.lay==='classic'?C.TAPE.y+C.TAPE.h:C.BAR?C.BAR.y+C.BAR.h:0)+16,H/2+Math.sin(a)*Math.min(84,H*.22));c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(12*k,0);c.lineTo(-6*k,-8*k);c.lineTo(-2*k,0);c.lineTo(-6*k,8*k);c.closePath();c.fillStyle=ORG;c.strokeStyle='rgba(4,12,18,.8)';c.lineWidth=2;c.stroke();c.fill();c.restore();c.font=F(12*k);txt('靶機 '+(d/1000).toFixed(1)+' 公里',x,y+17*k,ORG,'center')}
  const box=(r,a=.42)=>{c.fillStyle=`rgba(8,20,28,${a})`;c.beginPath();c.roundRect(r.x,r.y,r.w,r.h,5);c.fill()};
  // STAT 四個數字
  if(C.STAT){const r=C.STAT;box(r);const q=[['速度',Math.round(P.V*3.6),'公里/時'],['高度',Math.round(P.pos.y),'公尺'],['馬赫',P.mach.toFixed(2),''],['G',P.g.toFixed(1),'']];q.forEach(([a,b,u],i)=>{const x=r.x+6+(i%2)*(r.w/2),y=r.y+15+(i>>1)*30;c.font=F(11,600);txt(a,x,y,'#cfc6a8');c.font=F(15,800);txt(b+'',x+27,y,i===3&&P.g>6.5?'#ff8a70':INK);if(u&&r.w>200){const w=c.measureText(b+'').width;c.font=F(10,600);txt(u,x+30+w,y+1,'#cfc6a8')}})}
  if(C.BAR){const r=C.BAR;box(r);c.font=F(12.5);const s=`命中 ${N.hit}／發射 ${N.shot}`,s0=`命中 ${N.hit}`;txt(c.measureText(s).width<r.w-10?s:s0,r.x+r.w/2,r.y+r.h/2+1,AMB,'center')}
  // 羅盤帶
  if(C.TAPE){const r=C.TAPE;box(r,.34);const h=Math.atan2(P.vel.x,-P.vel.z),pp=r.w/(100*Math.PI/180);c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();for(let a=0;a<360;a+=15){const x=r.x+r.w/2+wrapPi(a*Math.PI/180-h)*pp;if(x<r.x-20||x>r.x+r.w+20)continue;const n={0:'北',45:'東北',90:'東',135:'東南',180:'南',225:'西南',270:'西',315:'西北'}[a];if(n){c.font=F(12);txt(n,x,r.y+r.h/2+1,INK,'center')}else path('rgba(243,236,210,.7)',1.2,()=>{c.moveTo(x,r.y+r.h-9);c.lineTo(x,r.y+r.h-3)})}
    const tx=clamp(r.x+r.w/2+wrapPi(Math.atan2(T.pos.x-P.pos.x,-(T.pos.z-P.pos.z))-h)*pp,r.x+7,r.x+r.w-7);c.fillStyle=ORG;c.beginPath();c.moveTo(tx-6,r.y);c.lineTo(tx+6,r.y);c.lineTo(tx,r.y+8);c.fill();c.restore();path(G,2,()=>{c.moveTo(r.x+r.w/2,r.y+r.h-7);c.lineTo(r.x+r.w/2,r.y+r.h+2)})}
  // 周邊圖：上方＝航向，半徑 6 公里
  if(C.MAP){const r=C.MAP,R=r.w/2-2,cx=r.x+r.w/2,cy=r.y+r.h/2,h=Math.atan2(P.vel.x,-P.vel.z);c.fillStyle='rgba(8,24,34,.5)';c.beginPath();c.arc(cx,cy,R,0,7);c.fill();path('rgba(200,230,210,.6)',1.2,()=>c.arc(cx,cy,R,0,7));c.globalAlpha=.4;path(G,1,()=>c.arc(cx,cy,R/2,0,7));c.globalAlpha=1;
    const dx=T.pos.x-P.pos.x,dz=T.pos.z-P.pos.z;let x=(dx*Math.cos(h)+dz*Math.sin(h))/6000*R,y=(-dx*Math.sin(h)+dz*Math.cos(h))/6000*R;const l=Math.hypot(x,y);if(l>R-5){x*=(R-5)/l;y*=(R-5)/l}c.fillStyle=ORG;c.strokeStyle='#000';c.lineWidth=1;c.beginPath();c.arc(cx+x,cy+y,4,0,7);c.fill();c.stroke();c.fillStyle=G;c.beginPath();c.moveTo(cx,cy-7);c.lineTo(cx-5,cy+5);c.lineTo(cx+5,cy+5);c.fill();c.font=F(10,600);txt('6 公里',cx,r.y+r.h-9,'#cfe8d4','center')}
  // 高度尺
  if(C.RULER&&C.RULER.h>50){const r=C.RULER;box(r,.28);c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();const pp=r.h/1000,y0=r.y+r.h/2;c.font=F(10,600);const a0=Math.floor((P.pos.y-600)/100)*100;for(let a=a0;a<P.pos.y+600;a+=100){if(a<0)continue;const y=y0-(a-P.pos.y)*pp;path('rgba(243,236,210,.8)',1,()=>{c.moveTo(r.x+r.w,y);c.lineTo(r.x+r.w-(a%500?4:8),y)});if(a%500===0&&y>r.y+8&&y<r.y+r.h-8)txt(a+'',r.x+2,y,INK)}const ys=y0+P.pos.y*pp;if(ys<r.y+r.h){c.fillStyle='rgba(40,110,170,.7)';c.fillRect(r.x,ys,r.w,r.h)}c.restore();path(G,2,()=>{c.moveTo(r.x-2,y0);c.lineTo(r.x+10,y0)})}
  // 提示條
  mt=Math.max(0,mt-dt);let s=mt>0?msg:P.gcas?'自動拉起':SPD.mode===2?'掃射速度中':'';if(s&&C.HINT){const r=C.HINT;c.font=F(14);const L=[];let ln='';for(const ch of s){if(c.measureText(ln+ch).width>r.w-16){L.push(ln);ln=ch}else ln+=ch}L.push(ln);const n=Math.min(2,L.length);box({x:r.x,y:r.y+(n<2?8:0),w:r.w,h:n<2?28:r.h},.5);for(let i=0;i<n;i++)txt(L[i],r.x+r.w/2,r.y+r.h/2+(i-(n-1)/2)*18+1,INK,'center')}}
