// 從經典版 index.html 切出「玩家飛行」產生 src/flight.js。用法：CLASSIC=<經典版資料夾> node tools/port-flight.js
// 目的：看得出哪裡照抄、哪裡改了。每一處修改都是「找到原文、換掉」，找不到就報錯。
'use strict';
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(process.env.CLASSIC,'index.html'),'utf8').split('\n');
const L=(a,b=a)=>src.slice(a-1,b).join('\n');
const must=(n,s)=>{if(!src[n-1].startsWith(s))throw new Error('經典版第 '+n+' 行不是預期的 '+s);return n};
let log=[];
const swap=(t,a,b,why)=>{const n=t.split(a).length-1;if(n!==1)throw new Error('要換的原文出現 '+n+' 次：'+a.slice(0,60));log.push(why);return t.replace(a,()=>b)};
const cut=(t,a,b,why)=>{const i=t.indexOf(a),j=t.indexOf(b,i);if(i<0||j<0)throw new Error('切不到：'+a.slice(0,60));log.push(why);return t.slice(0,i)+t.slice(j)};

const helpers=L(must(340,'const clamp='),343);
const ac=L(must(346,'const AC='),348);
const deck='const LD=V3(-Math.sin(0.157),0,-Math.cos(0.157)),LP0=V3(6,DECK_Y,160),AIMS=73;';
if(!src[889].startsWith('const LD=V3(-Math.sin(0.157),0,-Math.cos(0.157)),LP0=V3(6,DECK_Y,160)'))throw new Error('LD');
const stateP=L(must(1568,'const P={'),1569);
const inp=L(must(1572,'const inp='));
const vecs=L(must(1574,'const fwd='),1575);
const setAtt=L(must(1579,'function setAtt'));
let fly=L(must(1604,'/* ---------- 飛行模型'),1700);
let ctl=L(must(1701,'function lsoEnd'),1772);
let sim=L(must(1774,'function simStep'),1825);

fly=swap(fly,"localStorage.getItem('skyhawk_turn')","localStorage.getItem('ironfleet_pv_turn')",'存檔名改 ironfleet_pv_turn（讀）');
fly=swap(fly,"localStorage.setItem('skyhawk_turn',k)","localStorage.setItem('ironfleet_pv_turn',k)",'存檔名改 ironfleet_pv_turn（寫）');
fly=swap(fly,"localStorage.getItem('skyhawk_la')","localStorage.getItem('ironfleet_pv_la')",'存檔名改 ironfleet_pv_la');
fly=swap(fly,"if(typeof tfStatus==='function')tfStatus()","",'拿掉選單更新 tfStatus');
fly=swap(fly,"const canyon=M.mode==='mission'&&M.phase===2&&-P.pos.z<19300,cap=canyon?floorOf(-P.pos.z)+LIM[M.diff]*.85:1e9;","const cap=1e9;",'gcasPlan：拿掉峽谷任務的高度上限');
ctl=swap(ctl,'const BS=window.__BS||[.6,2.0]','const BS=[.6,2.0]','指向圈：拿掉測試用的 window.__BS');
ctl=swap(ctl,'&&!(M.mode==="mission"&&M.phase===3)','','指向圈：拿掉峽谷任務的例外');
sim=swap(sim,'P.simT=(P.simT||0)+dt;topUp();','P.simT=(P.simT||0)+dt;','simStep：拿掉無限彈藥 topUp');
sim=cut(sim,"  if(P.state==='cat'){","  const c=controls();",'simStep：拿掉彈射器等待');
sim=cut(sim,"  if(P.onDeck){const fhx","  else{P.vel.addScaledVector(P.acc,dt);",'simStep：拿掉甲板滑行、彈射、攔阻');
sim=swap(sim,"  else{P.vel.addScaledVector(P.acc,dt);","  {P.vel.addScaledVector(P.acc,dt);",'（同上，else 改成區塊）');
sim=swap(sim,"  const py=P.pos.y;P.pos.addScaledVector(P.vel,dt);","  P.pos.addScaledVector(P.vel,dt);",'simStep：拿掉觸艦要用的 py');
sim=cut(sim,"  // 甲板\n","  if(!(P.pos.y===P.pos.y))",'simStep：拿掉觸艦判定');
sim=cut(sim,"  if(P.pos.x>23&&P.pos.x<37","  if(!P.onDeck){const gh=",'simStep：拿掉撞艦島');

const out=`// 玩家飛行核心（試搬）。由 tools/port-flight.js 從經典版 index.html（固定版本 3c6898f）產生，不要手改。
// 不碰畫面、不碰按鍵元件；外面給輸入（inp、GY、P.thr…），這裡算一步，訊息從 hooks 出去。
import * as THREE from 'three';
export const hooks={say(){},syncBtns(){},die(){}};
const say=(...a)=>hooks.say(...a),syncBtns=()=>hooks.syncBtns();
export const DT=1/120;
${helpers}
export {clamp,lerp,sstep,wrapPi,V3};
${ac}
${deck}
export {AC,G0,DECK_Y,LD,LP0,AIMS};
// 平的海：沒有地形。經典版海上也回 -30
export const groundH=()=>-30;
${stateP}
export {P};
export const M={mode:'menu',diff:0,phase:0,t:0,paused:true,over:false,why:''};
${inp}
export {inp};
export const LOCK={e:null};   // 鎖定不搬：追蹤輔助 trackBank 要的敵機留空
export const CT={ez:true};    // 簡易搖桿（預設）
export const GY={on:false,ok:false,roll:0,pitch:0};
export const SENS=[.65,1,1.45];let sens=1;export const setSens=v=>{sens=v},getSens=()=>sens;
${vecs}
${setAtt}
${fly}
${ctl}
function die(why){if(P.state==='dead')return;P.state='dead';M.why=why;hooks.die(why)}
${sim}
export {simStep,controls,bankG,trick,TFP,setTF,LA,fwd,up,right,setAtt,lsoZone,gAvail};export const getTF=()=>TF;

/* ---------- 開場狀態（照經典版 spawn 的 free 與 land，任務、敵人、教學拿掉） ---------- */
export function start(mode){M.mode=mode;M.paused=false;M.over=false;M.why='';M.t=0;
  for(const k of Object.keys(P))if(!P0K.has(k))delete P[k];
  P.negT=0;P.gcasN=0;P.gcas=false;P.gcasB=null;P.lsoA=null;P.hold=null;P.man=null;P.manCd=0;P.ovr=null;P.bt=0;P.simT=0;P.w.set(0,0,0);P.acc.set(0,0,0);P.hp=100;P.ammo=578;P.onDeck=false;P.catT=0;P.state='fly';P.brake=false;P.g=P.gAvg=1;P.fireCd=0;
  const air=(x,y,z,psi,v,th=0)=>{P.pos.set(x,y,z);setAtt(psi,th);P.vel.set(0,0,-1).applyQuaternion(P.q).multiplyScalar(v);P.thr=P.thrAct=.8;P.gear=P.flaps=P.hook=false;P.at=false};
  if(mode==='land'){const d=3500,x=LP0.x-LD.x*d,z=LP0.z-LD.z*d;air(x,DECK_Y+AC.GH+Math.tan(0.061)*(d+AIMS),z,0.157,74,0.08);
    P.vel.y=-74*Math.sin(0.061);P.gear=P.flaps=P.hook=true;P.thr=P.thrAct=.14;P.at=true;P.bombs=0}
  else{air(0,1500,-1500,0,230);P.bombs=8}
  P.aim.copy(P.vel).normalize();P.gearT=P.gear?1:0;syncBtns()}
const P0K=new Set(Object.keys(P));
`;
const dst=path.join(__dirname,'../src/flight.js');fs.writeFileSync(dst,out);
if(/skyhawk_/.test(out))throw new Error('還有 skyhawk_ 的存檔名');
console.log('寫出 '+dst.replace(process.cwd()+'/','')+'，'+out.length+' 字；改了 '+log.length+' 處：\n- '+log.join('\n- '));
