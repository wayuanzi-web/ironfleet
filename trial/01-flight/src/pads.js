// 觸控：兩種版面共用一套指標處理。搖桿曲線、直接搖桿、油門條、指向圈、體感照經典版（index.html 4669–4720）。
import * as THREE from 'three';
import {P,M,inp,CT,GY,SENS,getSens,setSens,clamp,wrapPi,sstep,trick} from './flight.js';
import {layout} from './layout.js';
const $=id=>document.getElementById(id);
export const thrOf=s=>s<=.78?s/.78*.85:s<.88?.85:.85+(s-.88)/.12*.15,slOf=t=>t<=.85?t/.85*.78:.88+(t-.85)/.15*.12;
const LS={get(k,d){try{const v=localStorage.getItem('ironfleet_pv_'+k);return v===null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem('ironfleet_pv_'+k,v)}catch(e){}}};
// 設定：版面 classic／same；操控 0 簡易搖桿、1 體感、2 指向圈；gundrag 機砲鍵可拖；mirror 左右對調
export const SET={lay:LS.get('lay','classic'),ctl:+LS.get('ctrl','0'),gundrag:LS.get('gundrag','0')==='1',mirror:LS.get('mirror','0')==='1',
  put(k,v){this[k]=v;LS.set(k==='ctl'?'ctrl':k,v===true?'1':v===false?'0':v);apply()}};
export const VIEW={cockpit:false,back:false,target:false,yaw:0,pitch:0,drag:false};   // 看哪裡（畫面用，不進模擬）
export const SPD={mode:0,v:0};   // 一致版面 P3：1＝維持現在速度、2＝掃射速度 180（新做的，經典版沒有）
export const cb={say(){},sound(){},pause(){},wake(){}};
export let C={};let safe={l:0,r:0,t:0,b:0};
const B={W1:['機砲','∞'],W2:['炸彈','剩 8'],W3:['飛彈','剩 14'],W4:['反艦','剩 6'],W5:['干擾彈','剩 120'],W6:['跟瞄',''],W7:['打哪裡','船身'],W8:['看飛彈',''],V1:['座艙',''],V2:['回位',''],V3:['目標',''],V5:['後方',''],
  S1:['暫停',''],S2:['地圖',''],S3:['改平',''],S4:['換目標',''],S5:['特技',''],P1:['油－',''],P2:['油＋',''],P3:['自動','關'],P4:['減速','關'],K1:['船頭',''],K2:['船身',''],K3:['船尾','']};
const el={},ptr=new Map(),held={};let gun=null;const raw={on:false,x:0,y:0},drag={x:0,y:0};
const cv=(v,dz,ex)=>{const a=Math.abs(v);return a<dz?0:Math.sign(v)*Math.pow((a-dz)/(1-dz),ex)};
// 搖桿＋機砲鍵拖曳（最多 30%）合成一份
function mix(){const g=SET.gundrag&&gun,dx=g?drag.x*.3:0,dy=g?drag.y*.3:0,on=raw.on||!!(dx||dy);
  if(on){inp.ezOn=true;inp.ex=clamp(raw.x+dx,-1,1);inp.ey=clamp(raw.y+dy,-1,1);P.hold=null;P.ezRel=false}else if(inp.ezOn){inp.ezOn=false;inp.ex=inp.ey=0;P.ezRel=true}}
const flash=id=>{const e=el[id];if(!e)return;e.classList.add('lit');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('lit'),220);cb.sound('tap')};
const DOWN={W1(e){gun={id:e.pointerId,x:e.clientX,y:e.clientY};drag.x=drag.y=0;inp.fire=true},P4(){P.brake=!P.brake},S1(){cb.pause()},S5(){trick()},
  V1(){if(SET.lay==='classic'){const t=performance.now();held.V1={t};held.V1.h=setTimeout(()=>{VIEW.back=true;held.V1.long=1},250)}else VIEW.cockpit=!VIEW.cockpit},
  V2(){VIEW.yaw=VIEW.pitch=0;VIEW.cockpit=VIEW.back=VIEW.target=false},V3(){VIEW.target=true},V5(){VIEW.back=true},
  S3(){P.hold=null;P.man=null;P.ezRel=true;P.aim.copy(P.vel).normalize();cb.say('改平',1)},P1(){SPD.mode=0;held.thr=-1},P2(){SPD.mode=0;held.thr=1;held.cap=P.thr<.849?.85:1},
  P3(){SPD.mode=(SPD.mode+1)%3;SPD.v=SPD.mode===2?180:P.V;cb.say(SPD.mode===1?'自動油門：維持 '+Math.round(P.V*3.6)+' 公里/時':SPD.mode===2?'掃射速度 648 公里/時':'自動油門：關',1.6);if(SPD.mode!==2)P.brake=false}};
const UP={W1(){gun=null;drag.x=drag.y=0;inp.fire=false;mix()},V1(){const h=held.V1;if(!h)return;clearTimeout(h.h);if(h.long)VIEW.back=false;else VIEW.cockpit=!VIEW.cockpit;held.V1=null},V3(){VIEW.target=false},V5(){VIEW.back=false},P1(){held.thr=0},P2(){held.thr=0}};
function build(){const box=$('btns');box.textContent='';for(const k in el)delete el[k];
  for(const id in B){if(!C[id]||(SET.lay==='classic'&&['V2','V3','V5','S2','S3','P1','P2','P3','W7'].includes(id)))continue;const r=C[id],d=document.createElement('div');d.className='btn g'+id[0]+(r.round?' round':'')+(id==='W1'?' main':'');d.id='b'+id;d.dataset.act=id;
    d.style.cssText=`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;d.innerHTML='<b></b><i></i>';d.firstChild.textContent=B[id][0];d.lastChild.textContent=B[id][1];
    const works=id in DOWN;d.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();cb.wake();try{d.setPointerCapture(e.pointerId)}catch(x){}if(works){d.classList.add('dn');DOWN[id](e)}else{flash(id);if(id[0]==='K')for(const k of ['K1','K2','K3'])el[k].classList.toggle('on',k===id)}labels()});
    if(id==='W1')d.addEventListener('pointermove',e=>{if(!gun||gun.id!==e.pointerId||!SET.gundrag)return;let dx=(e.clientX-gun.x)/60,dy=(e.clientY-gun.y)/60;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}drag.x=cv(dx,.12,1);drag.y=cv(dy,.12,1);mix()});
    const up=()=>{if(!d.classList.contains('dn'))return;d.classList.remove('dn');if(UP[id])UP[id]();labels()};d.addEventListener('pointerup',up);d.addEventListener('pointercancel',up);d.addEventListener('lostpointercapture',up);
    box.appendChild(d);el[id]=d}
  $('thr').style.display=C.THR?'block':'none';if(C.THR){const r=C.THR;$('thr').style.cssText=`display:block;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`}
  document.body.classList.toggle('gundrag',SET.gundrag);stickHome();labels()}
export function labels(){const t=(id,b,i,on)=>{const e=el[id];if(!e)return;if(b!==null&&e.firstChild.textContent!==b)e.firstChild.textContent=b;if(i!==null&&e.lastChild.textContent!==i)e.lastChild.textContent=i;e.classList.toggle('on',!!on)};
  t('P4',null,P.brake?'開':'關',P.brake);t('P3',null,['關','跟速','掃射'][SPD.mode],SPD.mode);t('V1',VIEW.cockpit?'機外':'座艙',null,VIEW.cockpit)}
const base=$('stickBase'),knob=$('stickKnob');
function put(x,y,kx,ky,d){base.style.display=knob.style.display='block';base.style.left=x+'px';base.style.top=y+'px';base.style.width=base.style.height=d+'px';base.style.margin=-d/2+'px';knob.style.left=kx+'px';knob.style.top=ky+'px'}
function stickHome(){const s=C.STICK;if(SET.ctl===0&&s)put(s.cx,s.cy,s.cx,s.cy,s.base*2);else base.style.display=knob.style.display='none'}
const mx=x=>SET.mirror?innerWidth-x:x;   // 對調時用鏡射後的橫座標判斷落在哪一區
const has=k=>[...ptr.values()].some(p=>p.kind===k);
function ezMove(p,x,y){const s=C.STICK;let dx=(x-s.cx)/s.r,dy=(y-s.cy)/s.r;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}raw.on=true;raw.x=cv(dx,.1,1.4);raw.y=cv(dy,.1,1.4);put(s.cx,s.cy,s.cx+dx*s.r,s.cy+dy*s.r,s.base*2);mix()}
const pad=$('pad');
pad.addEventListener('pointerdown',e=>{e.preventDefault();cb.wake();if(M.paused)return;try{pad.setPointerCapture(e.pointerId)}catch(x){}const x=e.clientX,y=e.clientY,s=C.STICK,W=innerWidth,H=innerHeight,ez=SET.ctl===0,cl=SET.lay==='classic';let kind;
  if(cl&&mx(x)<(SET.mirror?safe.r:safe.l)+58&&y>H*.2-24&&y<H*.82+24)kind='thr';
  else if(ez&&Math.hypot(x-s.cx,y-s.cy)<s.hit)kind='ez';
  else if(cl)kind=mx(x)<W*.45?'stick':ez?'none':'aim';
  else kind=SET.ctl===2&&mx(x)>W*.3?'aim':'look';
  if(kind!=='none'&&has(kind))kind='none';
  ptr.set(e.pointerId,{kind,x0:x,y0:y,x,y,s0:slOf(P.thr),mv:false,vy:VIEW.yaw,vp:VIEW.pitch});
  if(kind==='ez')ezMove(null,x,y);
  if(kind==='aim'){P.hold=null;P.ezRel=false;const now=performance.now();if(now-(inp.lastTapUp||0)<350&&Math.hypot(x-(inp.ltx||0),y-(inp.lty||0))<40){P.aim.copy(P.vel).normalize();if(Math.abs(P.aim.y)<.34){P.aim.y=0;P.aim.normalize()}cb.say('指向圈回正',1);inp.lastTapUp=0}}
  if(kind==='stick'){inp.stickOn=true;inp.sx=inp.sy=0;put2(x,y,x,y)}
  if(kind==='look')VIEW.drag=true});
const b2=$('stick2'),k2=$('knob2');function put2(x,y,kx,ky){b2.style.display=k2.style.display='block';b2.style.left=x+'px';b2.style.top=y+'px';k2.style.left=kx+'px';k2.style.top=ky+'px'}
pad.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const x=e.clientX,y=e.clientY;
  if(p.kind==='thr'){if(Math.abs(y-p.y0)>12)p.mv=true;if(p.mv){P.thr=thrOf(clamp(p.s0-(y-p.y0)/(innerHeight*.62),0,1));SPD.mode=0;if(P.at)P.at=false}}
  else if(p.kind==='stick'){let dx=(x-p.x0)/95,dy=(y-p.y0)/95;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}inp.sx=cv(dx,.08,2);inp.sy=cv(dy,.08,2);put2(p.x0,p.y0,p.x0+dx*95,p.y0+dy*95)}
  else if(p.kind==='ez')ezMove(p,x,y);
  else if(p.kind==='aim'){const dx=x-p.x,dy=y-p.y,s=.0048*SENS[getSens()],hv=P.vel.lengthSq()>900?Math.atan2(P.vel.x,-P.vel.z):Math.atan2(P.aim.x,-P.aim.z);let yaw=hv+clamp(wrapPi(Math.atan2(P.aim.x,-P.aim.z)-hv)+dx*s,-3.05,3.05),pit=clamp(Math.asin(clamp(P.aim.y,-1,1))-dy*s*.6,-1.22,1.22);P.aim.set(Math.sin(yaw)*Math.cos(pit),Math.sin(pit),-Math.cos(yaw)*Math.cos(pit))}
  else if(p.kind==='look'){VIEW.yaw=clamp(p.vy-(x-p.x0)*.009,-Math.PI,Math.PI);VIEW.pitch=clamp(p.vp-(y-p.y0)*.006,-.9,.9)}
  p.x=x;p.y=y});
function pup(e){const p=ptr.get(e.pointerId);if(!p)return;ptr.delete(e.pointerId);
  if(p.kind==='aim'){if(Math.hypot(p.x-p.x0,p.y-p.y0)<12){inp.lastTapUp=performance.now();inp.ltx=p.x0;inp.lty=p.y0}else inp.lastTapUp=0}
  if(p.kind==='ez'){raw.on=false;raw.x=raw.y=0;mix();stickHome()}
  if(p.kind==='look')VIEW.drag=false;
  if(p.kind==='stick'){inp.stickOn=false;b2.style.display=k2.style.display='none';const r=new THREE.Vector3(1,0,0).applyQuaternion(P.q),u=new THREE.Vector3(0,1,0).applyQuaternion(P.q),b0=Math.atan2(-r.y,u.y);P.hold={bank:Math.abs(b0)<.09?0:clamp(b0,-.52,.52)}}}
pad.addEventListener('pointerup',pup);pad.addEventListener('pointercancel',pup);
export function releaseAll(){for(const id of [...ptr.keys()])pup({pointerId:id});for(const k in el)if(el[k].classList.contains('dn')){el[k].classList.remove('dn');if(UP[k])UP[k]()}inp.fire=false;inp.keys={};held.thr=0}
// 每幀：油門鍵按住、自動油門、鍵盤、轉頭看鬆手後慢慢回來
export function tick(dt){const k=inp.keys;let t=held.thr||0;if(k.Digit1)t=-1;if(k.Digit2){t=1;held.cap=held.cap||(P.thr<.849?.85:1)}else if(!held.thr)held.cap=0;
  if(t)P.thr=clamp(P.thr+t*dt*.6,0,t>0?Math.max(P.thr,held.cap||1):1);
  if(SPD.mode){const e=SPD.v-P.V;P.thr=clamp(P.thr+(e*.03-P.acc.dot(P.vel)/Math.max(1,P.V)*.06)*dt*3,0,1);if(SPD.mode===2)P.brake=e<-12?true:e>-3?false:P.brake}
  if(!VIEW.drag&&!k.KeyL){const f=Math.exp(-dt*2.5);VIEW.yaw*=f;VIEW.pitch*=f}
  if(C.THR){const h=(slOf(P.thr)*100).toFixed(1)+'%';if($('thrFill').style.height!==h)$('thrFill').style.height=h}labels()}
const KEY={KeyB:'W2',KeyR:'W3',KeyE:'W4',KeyC:'W5',KeyG:'W6',KeyX:'W7',KeyV:'W8',Digit3:'P3',Digit4:'P4',KeyF:'V1',KeyZ:'V2',KeyT:'V3',Period:'V5',KeyM:'S2',KeyH:'S3',KeyQ:'S4',KeyN:'S5',Escape:'S1'};
addEventListener('keydown',e=>{if(M.mode==='menu')return;inp.keys[e.code]=true;if(e.repeat)return;const id=KEY[e.code];if(!id)return;cb.wake();if(id==='V1')VIEW.cockpit=!VIEW.cockpit;else if(DOWN[id])DOWN[id](e);else flash(id);labels()});
addEventListener('keyup',e=>{inp.keys[e.code]=false;const id=KEY[e.code];if(id==='V3')VIEW.target=false;if(id==='V5')VIEW.back=false});
export function apply(){const cs=getComputedStyle(document.documentElement),n=k=>parseFloat(cs.getPropertyValue(k))||0;const pr=$('safe').getBoundingClientRect();safe={l:pr.left,t:pr.top,r:innerWidth-pr.right,b:innerHeight-pr.bottom};
  CT.ez=SET.ctl===0;if(SET.ctl!==1)GY.on=false;releaseAll();C=layout(SET.lay,innerWidth,innerHeight,safe,SET.mirror);build()}
/* ---------- 體感（照經典版 onMotion） ---------- */
GY.inv=false;GY.last=0;GY.f=null;GY.n0=null;GY.cal=true;
const gyAngle=()=>((screen.orientation&&typeof screen.orientation.angle==='number')?screen.orientation.angle:(typeof window.orientation==='number'?window.orientation:0))*Math.PI/180;
export function onMotion(e){const g=e.accelerationIncludingGravity;if(!g||g.x===null||g.x===undefined)return;const now=performance.now(),dtE=clamp(((now-(GY.last||now))/1000)||1/60,1/240,.1);GY.last=now;GY.ok=true;
  const a=gyAngle(),c=Math.cos(a),s=Math.sin(a),ux=g.x*c+g.y*s,uy=-g.x*s+g.y*c,uz=g.z;
  if(!GY.f)GY.f={x:ux,y:uy,z:uz};const f=GY.f,k=1-Math.exp(-dtE/.07);f.x+=(ux-f.x)*k;f.y+=(uy-f.y)*k;f.z+=(uz-f.z)*k;
  if(GY.cal||!GY.n0){const sg=(f.y+f.z)<0?-1:1;GY.sg=sg}
  const sg=GY.sg||1,x=f.x*sg,y=f.y*sg,z=f.z*sg,gl=Math.hypot(x,y,z)||9.81,hp=Math.hypot(x,y);
  const steer=Math.atan2(-x,y),lat=Math.asin(clamp(-x/gl,-1,1)),tilt=Math.atan2(z,hp);
  if(GY.cal||!GY.n0){GY.n0={s:steer,l:lat,t:tilt};GY.cal=false}
  const dz=(v,d)=>Math.abs(v)<d?0:(v-Math.sign(v)*d)/(1-d);
  const w=sstep(.18,.45,hp/gl),rA=w*wrapPi(steer-GY.n0.s)+(1-w)*(lat-GY.n0.l);
  const r=clamp(rA/.8,-1,1),p=clamp(-(tilt-GY.n0.t)/.5,-1,1)*(GY.inv?-1:1);
  GY.roll=Math.sign(r)*Math.pow(dz(Math.abs(r),.05),1.5);GY.pitch=Math.sign(p)*Math.pow(dz(Math.abs(p),.07),1.15)}
let gyBound=false;
export async function gyEnable(msg){GY.on=true;GY.ok=false;GY.cal=true;msg('正在讀取手機感應器…');
  try{if(typeof DeviceMotionEvent!=='undefined'&&typeof DeviceMotionEvent.requestPermission==='function'){const r=await DeviceMotionEvent.requestPermission();if(r!=='granted')throw new Error('denied')}}catch(e){GY.on=false;SET.put('ctl',0);msg('沒有取得動作感應的權限，改回簡易搖桿');return}
  if(!gyBound){gyBound=true;addEventListener('devicemotion',onMotion)}
  setTimeout(()=>{if(GY.on&&!GY.ok){GY.on=false;SET.put('ctl',0);msg('這台裝置讀不到感應器，改回簡易搖桿')}else if(GY.on)msg('體感已開：左右傾＝轉彎，前後傾＝俯仰。出擊時的拿法＝水平')},1500)}
export {setSens};
