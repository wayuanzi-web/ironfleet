// 試飛頁：把核心、靶場、按鍵、畫面、聲音接起來。測試掛鉤 __G 和經典版同名。
import * as THREE from 'three';
import * as F from './flight.js';import {stepRange,resetRange,T,N,bullets,ev} from './range.js';import {run} from './headless.js';import {save,load} from './save.js';
import * as pads from './pads.js';import * as view from './view.js';import * as hud from './hud.js';import * as snd from './sound.js';
const {P,M,inp,DT,GY}=F,$=id=>document.getElementById(id),SET=pads.SET;
let acc=0,last=performance.now(),dead=0,sim=0;const Q={q:1,n:0,t:0,fps:0};
F.hooks.say=(s,t)=>hud.say(s,t);F.hooks.syncBtns=()=>pads.labels();
F.hooks.die=why=>{dead=2.4;hud.say((why==='墜海'?'墜海了，2 秒後重來':why+'，2 秒後重來'),2.4);snd.crash();view.bigSplash(P.pos)};
ev.shot=()=>snd.shot();ev.hit=p=>{hud.HM.t=0;view.spark(p);snd.hit()};ev.splash=p=>view.splash(p);
pads.cb.say=hud.say;pads.cb.sound=()=>snd.tap();pads.cb.wake=snd.wake;pads.cb.pause=()=>menu(true);
export function start(mode){F.start(mode||'free');resetRange();pads.SPD.mode=0;pads.VIEW.cockpit=pads.VIEW.back=pads.VIEW.target=false;pads.VIEW.yaw=pads.VIEW.pitch=0;dead=0;acc=0;GY.cal=true;if(SET.ctl===1)GY.on=true;view.resetCam();show(false);pads.apply();hud.say('把機頭對準靶機前面的黃圈，按住機砲',6)}
function show(m){document.body.classList.toggle('menu',m);$('menu').style.display=m?'flex':'none'}
function menu(pause){pads.releaseAll();M.paused=true;$('go').textContent=pause?'重新開始':'起飛';$('back').style.display=pause?'':'none';show(true);sel()}
$('go').onclick=()=>{snd.wake();start('free')};$('back').onclick=()=>{snd.wake();M.paused=false;GY.cal=true;show(false);pads.apply()};
function sel(){for(const b of document.querySelectorAll('[data-k]')){const k=b.dataset.k,v=b.dataset.v;b.classList.toggle('sel',String(k==='ctl'?SET.ctl:k==='lay'?SET.lay:SET[k]?1:0)===v)}}
for(const b of document.querySelectorAll('[data-k]'))b.onclick=()=>{const k=b.dataset.k,v=b.dataset.v;if(k==='ctl'){SET.put('ctl',+v);$('msg').textContent='';if(+v===1)pads.gyEnable(s=>{$('msg').textContent=s;sel()})}else SET.put(k,k==='lay'?v:v==='1');sel()};
function resize(){hud.resize();view.resize(Q.q);pads.apply();if(innerHeight>innerWidth&&!M.paused&&M.mode!=='menu')menu(true)}
addEventListener('resize',resize);addEventListener('orientationchange',()=>setTimeout(resize,300));
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!M.paused&&M.mode!=='menu')menu(true);snd.suspend()}});document.addEventListener('gesturestart',e=>e.preventDefault());document.addEventListener('contextmenu',e=>e.preventDefault());
function frame(now){requestAnimationFrame(frame);const rdt=Math.min(1,(now-last)/1000),dt=Math.min(.1,rdt);last=now;
  // 跑不動時只降 3D 解析度，不減細節
  if(!M.paused&&!window.__NOAUTO){Q.n++;Q.t+=rdt;if(Q.t>=4){Q.fps=Q.n/Q.t;Q.n=Q.t=0;const lo=1/Math.min(window.devicePixelRatio||1,2);if(Q.fps<50&&Q.q>lo+.01){Q.q=Math.max(lo,Q.q-.15);view.resize(Q.q)}else if(Q.fps>58&&Q.q<1){Q.q=Math.min(1,Q.q+.05);view.resize(Q.q)}}}
  if(!M.paused){pads.tick(dt);acc+=dt;let n=0;const t0=performance.now();while(acc>=DT&&n<12){F.simStep(DT);acc-=DT;n++}if(n===12)acc=0;stepRange(dt);sim=performance.now()-t0;if(P.state==='dead'&&(dead-=dt)<=0)start(M.mode)}
  if(!document.hidden){view.draw(M.paused?0:dt,now,inp);hud.draw(M.paused?0:dt)}snd.tick()}
hud.init($('hud'));view.init($('gl'),()=>{$('load').style.display='none'});F.start('free');M.mode='menu';M.paused=true;resetRange();view.resetCam();resize();sel();show(true);requestAnimationFrame(frame);
window.__G={THREE,start,run:(s,f)=>run(s,f),P,M,inp,GY,trick:F.trick,AC:F.AC,DT,T,N,bullets,LA:F.LA,CT:F.CT,setTF:F.setTF,simStep:F.simStep,save,load,SET,VIEW:pads.VIEW,SPD:pads.SPD,view,Q,get C(){return pads.C},get sim(){return sim},get model(){return view.info.model},onMotion:pads.onMotion,menu};
