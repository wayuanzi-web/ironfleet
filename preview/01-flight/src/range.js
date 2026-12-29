// 靶場：一架會動的無人靶機＋機砲。只算命中，靶機不會掉。不碰畫面，發生什麼從 ev 回報。
// 機砲數字照經典版 updWorld：每秒 30 發、初速 1,030 公尺/秒加機速、散布約 2.2 毫弧度、1.7 秒消失、命中半徑² 90。
import {V3,G0,P,M,inp,fwd,up,right} from './flight.js';
let seed=1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
export const T={pos:V3(),vel:V3(),c:V3(),a:0,R:2200,v:165,alt:1500,t:0,bank:0};
export const bullets=[];export const N={shot:0,hit:0};export const ev={shot(){},hit(){},splash(){}};
export function place(x,z,alt){T.c.set(x,0,z);T.alt=alt;T.a=Math.PI*.5;T.t=0;stepTarget(0)}
export function resetRange(){seed=1;bullets.length=0;N.shot=N.hit=0;P.fireCd=0;place(P.pos.x-T.R,P.pos.z-2600,Math.max(500,P.pos.y))}
function stepTarget(dt){T.t+=dt;T.a+=T.v/T.R*dt;const y=T.alt+140*Math.sin(T.t*.21),vy=140*.21*Math.cos(T.t*.21);
  T.pos.set(T.c.x+T.R*Math.sin(T.a),y,T.c.z+T.R*Math.cos(T.a));T.vel.set(Math.cos(T.a)*T.v,vy,-Math.sin(T.a)*T.v);T.bank=Math.atan(T.v*T.v/T.R/G0)}
const _r=V3(),_a=V3(),_b=V3(),_d=V3(),_q=V3();
// 子彈相對靶機的線段最近距離²（線段掃掠：手機快慢不影響命中）
function segD2(a,b,p){_d.copy(b).sub(a);const l=_d.lengthSq(),t=l>0?Math.max(0,Math.min(1,_q.copy(p).sub(a).dot(_d)/l)):0;return _q.copy(a).addScaledVector(_d,t).distanceToSquared(p)}
export function stepRange(dt){stepTarget(dt);
  if(T.pos.distanceTo(P.pos)>14000&&P.state==='fly'){const h=Math.atan2(P.vel.x,-P.vel.z);place(P.pos.x+Math.sin(h)*5000-T.R,P.pos.z-Math.cos(h)*5000,Math.max(500,Math.min(6000,P.pos.y)))}   // 飛太遠：靶機改到前方 5 公里
  const n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n,on=(inp.fire||inp.keys.Space)&&P.state==='fly';
  for(let k=0;k<n;k++){P.fireCd=Math.max(P.fireCd-h,on?-h:0);
    if(on&&P.fireCd<=1e-9){P.fireCd+=1/30;N.shot++;fwd.set(0,0,-1).applyQuaternion(P.q);right.set(1,0,0).applyQuaternion(P.q);up.set(0,1,0).applyQuaternion(P.q);
      const r=1030*.0022*Math.sqrt(-2*Math.log(1-rnd()*.999)),a=rnd()*6.283;
      bullets.push({p:P.pos.clone().addScaledVector(fwd,8),v:fwd.clone().multiplyScalar(1030).addScaledVector(right,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r).add(P.vel),t:1.7,n:N.shot});ev.shot(N.shot)}
    for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];_r.copy(b.p);b.v.y-=G0*h;b.p.addScaledVector(b.v,h);b.t-=h;let dead=b.t<=0;
      _a.copy(_r).addScaledVector(T.vel,h);if(!dead&&b.p.distanceToSquared(T.pos)<4e3&&segD2(_a,b.p,T.pos)<90){N.hit++;dead=true;ev.hit(b.p)}
      else if(!dead&&b.p.y<0){dead=true;ev.splash(b.p)}
      if(dead)bullets.splice(i,1)}}}
// 提前量：要瞄哪裡才打得到（含機速與下墜），out＝世界座標；太遠回 false
export function lead(out){let t=0;for(let i=0;i<6;i++){_b.copy(T.pos).addScaledVector(T.vel,t).addScaledVector(P.vel,-t);t=_b.distanceTo(P.pos)/1030}
  if(t>1.6)return false;out.copy(_b);out.y+=.5*G0*t*t;return true}
export const state=()=>({T:{a:T.a,t:T.t,alt:T.alt,c:T.c.toArray()},N:{...N}});
