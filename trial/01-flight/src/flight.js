// 玩家飛行核心（試搬）。由 tools/port-flight.js 從經典版 index.html（固定版本 3c6898f）產生，不要手改。
// 不碰畫面、不碰按鍵元件；外面給輸入（inp、GY、P.thr…），這裡算一步，訊息從 hooks 出去。
import * as THREE from 'three';
export const hooks={say(){},syncBtns(){},die(){}};
const say=(...a)=>hooks.say(...a),syncBtns=()=>hooks.syncBtns();
export const DT=1/120;
const clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const wrapPi=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export {clamp,lerp,sstep,wrapPi,V3};
const AC={S:46.5,CLA:3.6,CD0:0.023,KI:0.15,TMIL:124600,TAB:195800,AMAX:0.49,GMAX:7.5,GMIN:-3,
  M0:19500,BOMB:450,CLFLAP:0.75,ONSPEED:0.141,GH:2.1};
const G0=9.81,DECK_Y=20;
const LD=V3(-Math.sin(0.157),0,-Math.cos(0.157)),LP0=V3(6,DECK_Y,160),AIMS=73;
export {AC,G0,DECK_Y,LD,LP0,AIMS};
// 平的海：沒有地形。經典版海上也回 -30
export const groundH=()=>-30;
const P={pos:V3(),vel:V3(),q:new THREE.Quaternion(),w:V3(),acc:V3(),thr:0,thrAct:0,gear:true,flaps:true,hook:false,brake:false,at:false,
  onDeck:false,state:'cat',catT:0,hp:100,bombs:4,ammo:578,alpha:0,beta:0,g:1,gAvg:1,aim:V3(0,0,-1),psi:0,th:0,fireCd:0,V:0,mach:0};
export {P};
export const M={mode:'menu',diff:0,phase:0,t:0,paused:true,over:false,why:''};
const inp={ezOn:false,ex:0,ey:0,stickOn:false,sx:0,sy:0,fire:false,keys:{}};
export {inp};
export const LOCK={e:null};   // 鎖定不搬：追蹤輔助 trackBank 要的敵機留空
export const CT={ez:true};    // 簡易搖桿（預設）
export const GY={on:false,ok:false,roll:0,pitch:0};
export const SENS=[.65,1,1.45];let sens=1;export const setSens=v=>{sens=v},getSens=()=>sens;
const fwd=V3(),up=V3(),right=V3(),vb=V3(),vh=V3(),qi=new THREE.Quaternion(),t1=V3(),t2=V3(),t3=V3(),eul=new THREE.Euler(0,0,0,'YXZ'),dq=new THREE.Quaternion();
const mass=()=>AC.M0+P.bombs*AC.BOMB;
function setAtt(psi,th){P.psi=psi;P.th=th;eul.set(th,psi,0);P.q.setFromEuler(eul)}
/* ---------- 飛行模型 ---------- */
const clOf=a=>{const s=sstep(.5,.95,Math.abs(a));return AC.CLA*a*(1-s)+Math.sin(2*a)*s};
/* 飛行控制：像真飛機一樣「壓坡度＋拉桿」轉彎。
   bankG(坡度目標, 需要的 G) → 滾轉量與攻角指令；坡度最多 78 度，不會翻過頭。 */
const BANKMAX=1.36;   // 指向圈／體感最大坡度約 78°
/* bankG(坡度目標, G, 選項 o)：o.p＝最大滾轉率（rad/s，預設約 100°/s）、o.rf＝嚴格「先滾再拉」。
   滾轉率有加速、減速（剩幾度就慢下來），到位不過衝；像真飛機壓坡度，不會一下子翻過去。 */
function rollTo(e,pMax,o){const rate=-P.w.z,hv=pMax<=2.2,aR=hv?3.4:5,dR=hv?2.3:3;   // 一般操控（≤126°/s）滾轉加速約 195°/s²、減速約 130°/s²：有重量感、到位不過衝；特技／指向圈維持原本的快速
  let pD=Math.sign(e)*Math.min(pMax,Math.sqrt(2*dR*Math.abs(e)),(hv?3:4)*Math.abs(e));             // 減速：約 170°/s²（剩幾度就慢下來）
  if(Math.abs(e)<.035&&Math.abs(rate)<.17)pD=e*4;                                               // 誤差 <2° 且滾轉率 <10°/s：吸附
  if(!(P.pcT>=P.simT-.05))P.pc=rate;P.pcT=P.simT;
  P.pc+=clamp(pD-P.pc,-aR*DT,aR*DT);                                                            // 加速（特技：約 290°/s²）
  const V=P.vel.length(),qd=.5*1.225*Math.exp(-P.pos.y/8500)*V*V,au=3.1*clamp(qd/9000,.15,1);
  return clamp((P.pc+1.0*(P.pc-rate))/au,-1,1)}
function bankG(bankT,nT,o){const V=Math.max(30,P.vel.length()),rho=1.225*Math.exp(-P.pos.y/8500),qS=Math.max(1,.5*rho*V*V*AC.S),W=mass()*G0,clF=P.flaps?AC.CLFLAP:0;
  const bank=Math.atan2(-right.y,up.y),e=wrapPi(bankT-bank);
  const roll=rollTo(e,(o&&o.p)||1.75,o);
  if(o&&o.rf){if(nT>1){const gm=Math.asin(clamp(vh.y,-1,1)),nL=Math.min(nT,Math.max(1,levelN(bank,gm,0))),k=clamp(1-(Math.abs(e)-.1)/.45,0,1);nT=Math.max(nL,1+(nT-1)*k)}}   // 先滾再拉：坡度差 30° 以上只拉到保持高度所需，到位前才拉滿
  else if(nT>0)nT=Math.max(Math.min(nT,1),nT*Math.cos(Math.max(0,Math.abs(e)-.15)));   // FIX1：坡度沒到位前不拉滿，避免先拉後滾（轉彎爬升、想俯衝卻先抬頭）
  const nLo=(o&&o.nMin)||-1.5;let n=clamp(nT,nLo,P.gear?1.4:AC.GMAX);   // o.nMin：簡易搖桿前推到底的短時負 G（最多 -3G，見 controls）
  // G 建立時間（v0.18）：指令 G 有變化率上限——加 G 約 7 G/s（1→7.5G 約 0.9 秒，像真飛機的 G onset）、卸 G 約 12 G/s；自動拉起（o.fast）不受限
  if(!(o&&o.fast)){if(!(P.nCT>=P.simT-.05))P.nC=clamp(P.g||1,Math.min(nLo,-1.5),AC.GMAX);P.nCT=P.simT;P.nC+=clamp(n-P.nC,-(nLo<-1.6?16:12)*DT,(P.nC<2?9:7)*DT);n=P.nC}else{P.nC=n;P.nCT=P.simT}
  const aCmd=(n*W/qS-clF)/AC.CLA;return{roll,aCmd,pitch:0,yaw:0,steer:0}}
/* 轉向手感方案（簡易搖桿）：real＝真實（原本：推桿只拉到保持高度所需的 G）、arcade＝街機（推多少＝要多少 G，坡度跟著 G 走、仍不超過 82°，低速急轉自動後燃、對準附近敵機時微幅追蹤輔助）。
   nTop＝滿推要的 G（再受這個速度拉得出的 G×gk 限制）、ge＝推桿→G 曲線、bMax＝最大坡度、rp＝滾轉率（°/s，基本＋推桿量×增益）、abV＝低於這速度（m/s）急轉自動後燃、ast＝追蹤輔助強度 */
const TFP={real:{nTop:0,bMax:1.31,rp:[55,65],abV:0,ast:0,xt:0,idk:1},
  arcade:{nTop:7.3,gk:1,ge:2.3,bMax:1.43,rp:[45,55],abV:190,ast:.85,xt:1.15,idk:.45},
  blast:{nTop:7.5,gk:1,ge:1.5,bMax:1.45,rp:[80,110],abV:260,ast:.9,xt:1,idk:.25}};
let TF=TFP.arcade;try{const v=localStorage.getItem('ironfleet_pv_turn');if(v&&TFP[v])TF=TFP[v]}catch(e){}
function setTF(k){if(TFP[k])TF=TFP[k];try{localStorage.setItem('ironfleet_pv_turn',k)}catch(e){}}
function gAvail(V){const rho=1.225*Math.exp(-P.pos.y/8500),qS=.5*rho*V*V*AC.S;return Math.min(AC.GMAX,qS*(AC.CLA*AC.AMAX+(P.flaps?AC.CLFLAP:0))/(mass()*G0))}
// 追蹤輔助：推桿方向與附近敵機（機頭 ±26° 內）同側時，把坡度往「升力指向敵機」的方向帶一點；放開搖桿就不作用（照樣自動改平）
const _kA=V3(),_kB=V3(),_kC=V3();
function trackBank(bT,ax,sgn){if(!TF.ast||ax<.06||!LOCK.e||!LOCK.e.alive||LOCK.e._ang>.45||P.gear)return bT;const e=LOCK.e;
  _kA.copy(e.pos).addScaledVector(e.vel,.6).sub(P.pos).normalize();const cs=clamp(_kA.dot(vh),-1,1);_kB.copy(_kA).addScaledVector(vh,-cs);if(_kB.lengthSq()<1e-6)return bT;_kB.normalize();
  if(_kB.dot(right)*sgn<-.2)return bT;                                       // 敵機在反方向：照玩家的意思
  _kC.set(0,1,0).addScaledVector(vh,-vh.y).normalize();const th=Math.acos(cs),V=P.vel.length();
  const ay=Math.min(.9*th*V,AC.GMAX*G0)*_kB.dot(_kC)+G0*Math.cos(Math.asin(clamp(vh.y,-1,1))),axL=Math.min(.9*th*V,AC.GMAX*G0)*_kB.dot(_kD.crossVectors(vh,_kC));
  const bD=clamp(Math.atan2(axL,ay),-TF.bMax,TF.bMax),w=TF.ast*clamp(1-e._ang/.45,0,1)*sstep(.06,.2,ax);return bT+(bD-bT)*w}
const _kD=V3();
function bankCap(V){const rho=1.225*Math.exp(-P.pos.y/8500),qS=.5*rho*V*V*AC.S,nA=Math.min(AC.GMAX,qS*(AC.CLA*AC.AMAX+(P.flaps?AC.CLFLAP:0))/(mass()*G0))*.85;return nA>1.05?Math.acos(1/nA):.3}   // 這個速度拉得出的 G 能撐的坡度
/* 特別動作（按「特技」鍵才會做，一般推桿永遠不會翻過去）：
   roll＝360° 副翼滾（方向看搖桿左右，預設往右）；splitS＝按住簡易搖桿往下推再按「特技」：翻背→拉下→反向改平（高度夠才做） */
function trick(){if(P.state!=='fly'||P.onDeck||P.gear||P.man||P.simT<(P.manCd||0))return;const V=P.vel.length();if(V<110){say('速度太低，不能做特技',1.5);return}
  const dir=Math.sign(inp.ezOn?inp.ex:(P.ezAct?P.ezX:0))||1;
  if(inp.ezOn&&inp.ey>.5){const agl=P.pos.y-Math.max(0,groundH(P.pos.x,P.pos.z));if(agl<1800||V>330){say(agl<1800?'高度不夠（需離地 1,800 公尺），不能翻背拉下':'速度太快，不能翻背拉下',2);return}
    P.man={k:'splitS',dir,ph:0,acc:0};say('翻背拉下（Split-S）',2)}
  else{P.man={k:'roll',dir,acc:0};say('副翼滾 360°',1.5)}}
function manCtl(bank,gamma,ref){const m=P.man,rate=-P.w.z;m.acc+=rate*m.dir*DT;P.aim.copy(ref);
  if(m.k==='roll'){const rem=2*Math.PI-m.acc;if(rem<.06){P.man=null;P.manCd=P.simT+3;P.ezRel=true;return null}
    return{roll:rollTo(m.dir*Math.max(rem,.02),3.1),aCmd:aOfN(Math.cos(bank)*Math.cos(gamma)+.25),pitch:0,yaw:0,steer:0}}
  // Split-S
  if(m.ph===0){const rem=Math.PI-m.acc;if(rem<.08)m.ph=1;return{roll:rollTo(m.dir*Math.max(rem,.02),2.1),aCmd:aOfN(.4),pitch:0,yaw:0,steer:0}}
  if(m.ph===1&&gamma<-1.2)m.ph=2;
  if(m.ph===1)return bankG(m.dir>0?Math.PI-.001:-Math.PI+.001,AC.GMAX*.85,{p:1.2});
  if(gamma>-.12){P.man=null;P.manCd=P.simT+3;P.ezRel=true;return null}
  if(gamma>-1.05)return bankG(0,AC.GMAX*.85,{p:1.2});
  return{roll:rollTo(0,1),aCmd:aOfN(AC.GMAX*.85),pitch:0,yaw:0,steer:0}}
function aOfN(n){const V=Math.max(30,P.vel.length()),qS=Math.max(1,.5*1.225*Math.exp(-P.pos.y/8500)*V*V*AC.S);return(clamp(n,-1.5,AC.GMAX)*mass()*G0/qS-(P.flaps?AC.CLFLAP:0))/AC.CLA}
function levelN(bank,gamma,gdot){const V=Math.max(30,P.vel.length());return(Math.cos(gamma)+V*gdot/G0)/Math.max(.2,Math.cos(bank))}
const gyA0=()=>GY.on&&GY.ok&&!inp.ezOn;
/* 著艦輔助（v0.20，簡易搖桿／體感；擬真難度不提供）：起落架＋尾鉤放下、在艦尾後方 6 公里內、航向對正 ±25° 時，
   「上下」不再是航跡升降率，而是「相對下滑道（3.5°，對準助降鏡）的修正」（推到底約 ±3°）；「左右」是相對中線的修正（約 ±11°）。
   放開搖桿＝自動維持下滑道與中線（不是改平飛），並自動開「自動油門」維持進場攻角（約 8°）。大力拉／推或左右推到底、或油門推到底＝暫停輔助（重飛），搖桿回中再恢復 */
const LA={on:(()=>{try{return localStorage.getItem('ironfleet_pv_la')!=='0'}catch(e){return true}})()};
function lsoZone(V){if(!LA.on||M.diff>=2||!P.gear||!P.hook||P.onDeck||P.state!=='fly'||V<40)return null;
  const ax=LP0.x+LD.x*AIMS,az=LP0.z+LD.z*AIMS,rx=P.pos.x-ax,rz=P.pos.z-az,along=-(rx*LD.x+rz*LD.z),lat=rx*LD.z-rz*LD.x;
  const eng=!!P.lsoA;if(!eng&&along<300)return null;if(along<-150||along>6200||Math.abs(lat)>Math.max(0,along)*(eng?.3:.15)+(eng?200:80)||P.pos.y>750)return null;   // 橫向偏太多（修不回來）就不接手；已接手的放寬（修不回來會在最後 500 公尺叫重飛）
  const hdg=Math.atan2(vh.x,-vh.z),LDh=Math.atan2(LD.x,-LD.z),he=wrapPi(hdg-LDh);if(Math.abs(he)>(eng?.7:.44))return null;
  return{along,lat,hdg,LDh,hE:P.pos.y-DECK_Y-AC.GH-Math.tan(.061)*Math.max(0,along)}}   // 過了落點仍照 3.5° 下沉（航母著艦不拉平）
function lsoCtl(Z,EX,EY,on,bank,gamma,gR,V){const A=P.lsoA;
  if(on&&(Math.abs(EY)>.75||Math.abs(EX)>.85)){A.sus=(A.sus||0)+DT;if(A.sus>.3)A.off=1}else A.sus=0;
  if(A.off&&(!on||(Math.abs(EY)<.15&&Math.abs(EX)<.15)))A.off=0;
  if(!A.wo&&Z.along<500&&Z.along>0&&(Math.abs(Z.lat)>14+Z.along*.03||Z.hE<-9||Z.hE>25)){A.wo=1;P.at=false;P.thr=1;syncBtns();say('重飛！偏離下滑道／中線太多：加滿油門爬升，繞回艦尾再進場',5)}   // 像 LSO 打重飛燈：最後 500 公尺還偏很多就不硬落（避免撞艦尾、側傾觸艦）
  if(A.wo){P.lsoOn=false;if(on&&(Math.abs(EY)>.3||Math.abs(EX)>.3))return null;return bankG(0,levelN(bank,gamma,clamp((.1-gamma)*1.2,-.1,.1)),{p:.9})}
  if(A.off||(!P.at&&P.thr>.95))return null;
  A.k=Math.min(1,(A.k||0)+DT/1.5);const au=.35+.65*sstep(150,800,Z.along),ey=on?clamp(EY/.75,-1,1)*au:0,ex=on?clamp(EX/.85,-1,1)*au:0;   // 最後 800 公尺搖桿修正量漸減（手抖不會把飛機推離下滑道）
  const gd0=-.061-clamp(Z.hE/(Math.max(V,50)*5),-.045,.045)-ey*.052;            // 下滑道：偏高就多降一點（約 5 秒修回），推／拉＝在下滑道上下 ±3°
  const gd=clamp((gd0-gamma)*1.6,-.12,.12)*(.3+.7*A.k)-gR*.2;
  const iM=.2+.15*sstep(800,2500,Z.along),hd=Z.LDh+clamp(Z.lat/(V*5+Math.max(0,Z.along)*.03),-iM,iM)+ex*.2,bL=.14+.3*sstep(150,1200,Z.along);   // 中線：偏多少就斜切回來；越靠近甲板坡度越小（觸艦時不會側傾）
  const bT=clamp(wrapPi(hd-Z.hdg)*V/(G0*1.8),-bL,bL);P.lsoOn=true;P.lsoHE=Z.hE;
  return bankG(bT,clamp(levelN(bank,gamma,gd),.3,1.7),{p:.7})}
/* 自動防撞地的逃脫路線：幾種「坡度＋G」的候選，各自用簡單質點模型往前推 3.5 秒（前 0.3 秒當作還在滾轉／建立 G），
   要求全程離地 ≥12 公尺；能避開的裡面挑「爬升最少＋坡度小」的；第一關峽谷段（雷達鎖定區）爬過上限 85% 另外扣分。都避不開就挑離地最多的。
   每 0.1 秒重算一次，上一個選擇還安全且差不多好就沿用（不會左右抖） */
const _gc=[[0,AC.GMAX],[0,4],[.6,AC.GMAX],[-.6,AC.GMAX],[1.05,AC.GMAX],[-1.05,AC.GMAX],[1.3,AC.GMAX],[-1.3,AC.GMAX],[.6,4.5],[-.6,4.5]],_gqP=V3(),_gqV=V3(),_gqU=V3(),_gqR=V3(),_gqW=V3();
function gcasPlan(V,bank){if(P.gcasB&&P.simT<P.gcasRT)return P.gcasB;P.gcasRT=P.simT+.1;
  const cap=1e9;let best=null,safest=null,pvNow=null;
  for(const [b,nc] of _gc){const n=Math.min(nc,gAvail(V)*.95);_gqP.copy(P.pos);_gqV.copy(P.vel);let clr=1e9,peak=P.pos.y,top=0;const h=.25;
    const tE=Math.max(3.5,P.gcasH||0)+.01;for(let t=h;t<=tE;t+=h){const vv=_gqV.length(),vd=_gqU.copy(_gqV).multiplyScalar(1/vv);
      if(t>.3){const u0=_gqW.set(0,1,0).addScaledVector(vd,-vd.y);if(u0.lengthSq()<1e-6)u0.set(0,1,0);u0.normalize();_gqR.crossVectors(vd,u0);
        const ax=n*G0*(u0.x*Math.cos(b)+_gqR.x*Math.sin(b)),ay=n*G0*(u0.y*Math.cos(b)+_gqR.y*Math.sin(b))-G0,az=n*G0*(u0.z*Math.cos(b)+_gqR.z*Math.sin(b));_gqV.x+=ax*h;_gqV.y+=ay*h;_gqV.z+=az*h;_gqV.setLength(vv)}
      _gqP.addScaledVector(_gqV,h);const c=_gqP.y-Math.max(0,groundH(_gqP.x,_gqP.z))-12;clr=Math.min(clr,c);peak=Math.max(peak,_gqP.y);if(_gqP.y>cap)top+=h}
    const sc=(peak-P.pos.y)+60*Math.abs(b)+40*Math.abs(wrapPi(b-bank))+300*top+(nc<AC.GMAX?20:0),r={b,n,clr,sc};
    if(clr>=0&&(!best||sc<best.sc))best=r;if(!safest||clr>safest.clr)safest=r;if(P.gcasB&&P.gcasB.b===b&&P.gcasB.nc===nc){r.prev=1;pvNow=r}r.nc=nc}
  let e=best||safest;if(pvNow&&pvNow.clr>=0&&best&&pvNow.sc<=best.sc+50)e=pvNow;
  P.gcasB=e;return e}
function lsoEnd(){if(P.lsoA){if(!P.lsoA.at0)P.at=false;P.lsoA=null;syncBtns()}}   // 離開進場區（觸艦、重飛、轉出去）：自動油門回到玩家原本的設定
function controls(){P.ezAct=false;P.lsoOn=false;if(P.lsoA&&(P.onDeck||P.state!=='fly'||!P.gear||!P.hook||inp.stickOn))lsoEnd();
  const k=inp.keys,kp=(k.KeyS?1:0)-(k.KeyW?1:0),kr=(k.KeyD?1:0)-(k.KeyA?1:0);
  const V=P.vel.length(),ref=V>30?vh:fwd,bank=Math.atan2(-right.y,up.y),gamma=Math.asin(clamp(ref.y,-1,1));
  if(P.ovr)return bankG(P.ovr.bank,P.ovr.n);
  if(inp.stickOn||kp||kr){P.hold=null;P.man=null;P.aim.copy(ref);const tp=inp.stickOn?inp.sy:kp;P.ps=(P.ps||0)+(tp-(P.ps||0))*Math.min(1,(1/120)/.25);
    // 坡度保護（v0.18）：手動搖桿也不會壓過約 85° 翻背（翻背／滾轉只用「特技」鍵）；超過 70° 後同方向的滾轉指令漸減，超過 85° 自動回一點
    let rc=inp.stickOn?inp.sx:kr;const ab=Math.abs(bank);if(ab>1.22&&Math.sign(rc)===Math.sign(bank))rc*=clamp((1.48-ab)/.26,0,1);if(ab>1.48&&up.y>-.5)rc=clamp(rc-Math.sign(bank)*(ab-1.48)*3,-1,1);
    return{pitch:P.ps,roll:rc,yaw:0,steer:inp.stickOn?inp.sx:kr}}
  P.ps=0;
  // 自動防撞地（輔助操控才有；手動搖桿不介入；困難模式沒有）：預測 4 秒內會撞地就改平拉起
  // v0.20：原本一觸發就「改平＋7.5G 拉到爬升為止」——峽谷彎道裡飛向山壁時，等於對著山壁一路往上爬（實測爬到離谷底 1,000 公尺以上），
  // 第一關就被雷達鎖定、防空飛彈打下來。改成：(1) 預測沿「目前的彎曲航跡」（含轉彎加速度），玩家正在轉彎順著峽谷飛就不會誤觸發；
  // (2) 觸發後挑一條「避得開、爬最少」的逃脫路線（改平拉起，或帶坡度沿峽谷轉開），第一關峽谷段爬過雷達上限的路線要加重扣分；
  // (3) 一離開危險就把爬升收回平飛（離地安全高度即停），不會一路爬上去
  if(M.diff<2&&!P.onDeck&&!P.gear&&V>60){const ax=clamp(P.acc.x,-40,40),ay=clamp(P.acc.y,-40,40),az=clamp(P.acc.z,-40,40);let hit=false;
    const agl0=P.pos.y-Math.max(0,groundH(P.pos.x,P.pos.z)),tH=Math.min(5,2.5+clamp(-P.vel.y/60,0,1)+(agl0>250?2:0));P.gcasH=tH;   /* 離地高（>250 m）時看遠一點：高速衝向比自己高的山壁，2 秒才反應來不及 */
    for(let t=.5;t<=tH+.01;t+=.5){const k=.5*Math.min(t,1.5)**2*.8+(t>1.5?1.2*(t-1.5)*.8:0),x=P.pos.x+P.vel.x*t+ax*k,y=P.pos.y+P.vel.y*t+ay*k,z=P.pos.z+P.vel.z*t+az*k;if(y-Math.max(0,groundH(x,z))<8+3*t){hit=true;break}}
    if(hit||P.gcas){if(!P.gcas){if(!(P.simT-(P.gcasSay||-9)<4)||P.simT<(P.gcasSay||0)){say('自動拉起',1.5);P.gcasSay=P.simT}P.gcasN=(P.gcasN||0)+1;P.gcasB=null;P.gcasT=0}P.gcas=true;P.hold=null;P.man=null;P.gcasT+=DT;
      if(!hit&&gamma>-.03){const pull=(inp.ezOn&&inp.ey<-.3)||(gyA0()&&GY.pitch>.3);   // 已脫離危險：爬升角收回平飛再交還
        if(gamma<.06||pull||P.gcasT>6){P.gcas=false;P.gcasB=null}else return bankG(0,Math.max(.3,levelN(bank,gamma,-gamma*1.2)),{p:2.6})}
      if(P.gcas){const e=gcasPlan(V,bank);return bankG(e.b,e.n,{p:2.6,fast:1})}}
    else P.gcas=false}
  if(P.man){if(inp.stickOn||P.onDeck||P.state!=='fly')P.man=null;else{const c=manCtl(bank,gamma,ref);if(c)return c}}
  if(P.onDeck){const hE=wrapPi(Math.atan2(P.aim.x,-P.aim.z)-Math.atan2(ref.x,-ref.z));return{pitch:clamp((Math.asin(clamp(P.aim.y,-1,1))-P.th)*4,0,1),roll:0,yaw:0,steer:clamp(hE*2,-1,1)}}
  // 體感操控：傾斜手機＝坡度，前後傾＝拉起／推下
  // 簡易搖桿：左右＝坡度（最大 80°，自動拉桿保持高度）、上下＝航跡往上／往下（每秒最多約 30°）；放開＝自動改平
  // 體感（v0.18）：手機傾斜當成「一直按著的簡易搖桿」走同一套控制律（左右＝坡度／G、前後＝航跡升降率），所以有同樣的爬升角上限、先滾再拉、G 建立時間，不會一路拉到垂直再翻過去
  const gyA=GY.on&&GY.ok&&!inp.ezOn;if(!gyA)P.gyF=null;
  // 著艦輔助（簡易搖桿或體感；按著或放開都算）
  {const Z=(inp.ezOn||gyA||CT.ez||GY.on)?lsoZone(V):null;if(Z){const gR=(P.lastG!==undefined)?(gamma-P.lastG)*120:0;
      if(!P.lsoA){P.lsoA={at0:P.at};if(!P.at){P.at=true;syncBtns()}say('著艦輔助：放開搖桿就會沿下滑道、對正中線，自動油門；拉桿到底或油門推滿＝重飛',5)}
      let EX=0,EY=0;const on=inp.ezOn||gyA;if(inp.ezOn){EX=inp.ex;EY=inp.ey}else if(gyA){if(!P.gyF)P.gyF={x:0,y:0};const kf=Math.min(1,DT/.12);P.gyF.x+=(clamp(GY.roll,-1,1)-P.gyF.x)*kf;P.gyF.y+=(clamp(-GY.pitch,-1,1)-P.gyF.y)*kf;EX=P.gyF.x;EY=P.gyF.y}
      const c=lsoCtl(Z,EX,EY,on,bank,gamma,gR,V);if(c){P.lastG=gamma;P.aim.copy(ref);if(on){P.ezAct=true;P.ezX=0}return c}}else lsoEnd()}
  if(inp.ezOn||gyA||(P.ezRel&&CT.ez&&!GY.on)){P.aim.copy(ref);const gR=(P.lastG!==undefined)?(gamma-P.lastG)*120:0;P.lastG=gamma;
    if(inp.ezOn||gyA){let EX=inp.ex,EY=inp.ey;
      if(gyA){if(!P.gyF)P.gyF={x:0,y:0};const kf=Math.min(1,DT/.12);P.gyF.x+=(clamp(GY.roll,-1,1)-P.gyF.x)*kf;P.gyF.y+=(clamp(-GY.pitch,-1,1)-P.gyF.y)*kf;EX=P.gyF.x;EY=P.gyF.y}
      P.ezAct=true;P.ezX=EX;/* 推多少＝坡度多大（0.2≈19°、0.4≈34°、0.7≈55°、滿推≈75°），再受「這個速度拉得出的 G」限制；滾轉率 0.2≈70°/s、滿推≈120°/s */
      const ax=Math.abs(EX),ey=EY,ar=TF.nTop>0,bF=ar?TF.bMax:ey<-.7?1.4:1.31;let bM=Math.min(bF,ar?Math.acos(1/Math.max(1.05,gAvail(V)*TF.gk)):bankCap(V));     // 真實：推 0.2≈29°、0.5≈50°、0.7≈61°、滿推 75°；同時往上拉 >0.7 才到 80°
      {const eyD=ey-.8*ax;if(eyD>.08)bM=Math.min(bM,bF-(bF-.52)*sstep(.08,.35,eyD))}   // 往下推：先把坡度收到 30° 左右再俯衝，不會在大坡度推負 G 翻出去（v0.20：左右推得比往下多＝要轉彎（例如峽谷彎道邊轉邊下降），不再把坡度鎖在 30°；大坡度本來就不給負 G）
      // 街機：推多少＝要多少 G（0.2≈1.1G/30°、0.5≈3G/70°、滿推≈6.5G/81°；再加水平轉彎輔助，滿推 180° 約 9 秒），坡度＝這個 G 水平轉彎需要的坡度；小推桿跟真實差不多，好微調
      let bT=Math.sign(EX)*Math.min(bM,ar?Math.max(bF*.75*Math.pow(ax,.6)*Math.min(1,ax/.25),Math.acos(1/(1+(TF.nTop-1)*Math.pow(ax,TF.ge)))):bF*Math.pow(ax,.6));
      if(ar&&ey<.08)bT=clamp(trackBank(bT,ax,Math.sign(EX)),-bM,bM);let gd=-ey*(gyA?.35:.55);
      // 航跡角上限（v0.18）：爬升最多約 65°（速度低就更小，不會拉到失速、垂直）、俯衝最多約 -65°；超過就慢慢把機頭帶回來——不再一路拉過頂、在垂直時坡度失去意義而突然翻 180°
      {const gU=.35+.78*sstep(85,170,V),gL=-1.13;if(gd>0)gd*=clamp((gU-gamma)/.3,0,1);if(gamma>gU)gd=Math.min(gd,(gU-gamma)*.7);if(gd<0)gd*=clamp((gamma-gL)/.3,0,1);if(gamma<gL)gd=Math.max(gd,(gL-gamma)*.7)}
      // 俯衝（v0.20）：原本前推最多 -1G，225 m/s 時航跡每秒只下壓約 5°，翻過山脊來不及對準目標。
      // 前推越多允許的負 G 越大：推 0.45 以下照舊 -1G，推到底 -3G（F/A-18 的負 G 限制）；連續推超過 3 秒後慢慢收回 -2G（短時負 G）。
      // 坡度 30° 以內才給負 G、45° 以上不推負 G（同原本），不滾轉翻背，所以不會從側面翻出去
      const kN=sstep(.45,.95,ey);P.negT=kN>.5&&P.g<-1.3?(P.negT||0)+DT:Math.max(0,(P.negT||0)-DT*2);const nNeg=-1-2*kN*(1-.5*sstep(3,4.5,P.negT));
      let nT=levelN(bank,gamma,gd-gR*.15+(Math.abs(ey)<.05?-gR*.2:0));nT=Math.max(nT,nNeg+(.4-nNeg)*sstep(.55,.8,Math.abs(bank)));   // 坡度 30° 以內最多 nNeg；大於 45° 不推負 G
      return bankG(bT,nT,{p:(TF.rp[0]+TF.rp[1]*Math.max(ax,Math.abs(ey)*.5))/57.3,rf:1,nMin:Math.min(-1.5,nNeg)})}
    const gd=clamp(-gamma*.6,-.14,.14)-gR*.3;return bankG(0,Math.max(-.5+.9*sstep(.55,.8,Math.abs(bank)),levelN(bank,gamma,gd)),{p:.96,rf:1})}   // 放開：約 55°/s 平順改平（75° 約 1.7 秒）
  // 放開搖桿後：維持當下坡度、保持高度，直到再碰畫面
  if(P.hold){P.aim.copy(ref);const bT=P.hold.bank;return bankG(bT,levelN(bank,gamma,-gamma*.6))}
  // 指向圈（三維）：要轉向的加速度＋抵銷重力的升力 → 升力方向（坡度）與大小（G）
  const vd=ref,ad=P.aim,cs=clamp(vd.dot(ad),-1,1),th=Math.acos(cs);
  _pp.copy(ad).addScaledVector(vd,-cs);const pl=_pp.length();if(pl>1e-6)_pp.multiplyScalar(1/pl);else _pp.set(0,0,0);
  const hdE=wrapPi(Math.atan2(ad.x,-ad.z)-Math.atan2(vd.x,-vd.z));
  if(th>1.1&&Math.abs(hdE)>.9){const sd=Math.sign(vd.x*ad.z-vd.z*ad.x)||1;_pp.set(vd.z*sd,0,-vd.x*sd);const hl=Math.hypot(_pp.x,_pp.z)||1;_pp.multiplyScalar(-1/hl);_pp.y=clamp((ad.y-vd.y)*.6,-.5,.5);_pp.normalize()}
  const aMax=AC.GMAX*G0,aTurn=Math.min(.75*th*Math.max(60,V),aMax);
  _gp.set(0,-G0,0).addScaledVector(vd,G0*vd.y);                       // 重力在垂直於速度方向的分量
  _al.copy(_pp).multiplyScalar(aTurn).sub(_gp);
  const nReq=_al.length()/G0;
  _u0.set(0,1,0).addScaledVector(vd,-vd.y);if(_u0.lengthSq()<1e-6)_u0.copy(up);_u0.normalize();_r0.crossVectors(vd,_u0);
  let bD=Math.atan2(_al.dot(_r0),_al.dot(_u0)),nT=nReq;
  const below=(ad.y<vd.y-.5&&th>.5),steep=(Math.asin(clamp(ad.y,-1,1))-Math.asin(clamp(vd.y,-1,1))<-.8&&th>.8);   // 目標在下方 45° 以上：翻背拉下去（真實飛行員的做法），不要長時間推負 G
  let bMax=steep?Math.PI:below?2.36:BANKMAX;
  const BS=[.6,2.0],bSoft=(th<.8&&Math.abs(vd.y)<.26)?Math.min(BANKMAX,BS[0]+BS[1]*th):9; // 小修正限制坡度：偏 10° 約 54°、25° 約 79°、45° 以上不限（像真人修航向，不是每次都急轉）
  if(Math.abs(bD)>bSoft&&Math.abs(bD)<=bMax){const v=_al.dot(_u0)/G0;bD=Math.sign(bD)*bSoft;nT=clamp(v/Math.max(.2,Math.cos(bSoft)),-1.5,nReq)}
  if(Math.abs(bD)>bMax){const b2=wrapPi(bD+Math.PI);if(Math.abs(b2)<=bMax&&_al.dot(_u0)<-.85*_al.length()){bD=b2;nT=-Math.min(nReq,1.5)}else{bD=Math.sign(bD)*bMax}}
  return bankG(bD,nT,{p:2.6})}   // 指向圈（進階）：滾轉上限約 150°/s，用 FIX1 的先滾再拉
const _pp=V3(),_gp=V3(),_al=V3(),_u0=V3(),_r0=V3();
function die(why){if(P.state==='dead')return;P.state='dead';M.why=why;hooks.die(why)}
function simStep(dt){P.simT=(P.simT||0)+dt;
  if(P.state==='dead'||P.state==='done')return;
  fwd.set(0,0,-1).applyQuaternion(P.q);up.set(0,1,0).applyQuaternion(P.q);right.set(1,0,0).applyQuaternion(P.q);
  qi.copy(P.q).invert();const V=P.vel.length();if(V>1)vh.copy(P.vel).multiplyScalar(1/V);else vh.copy(fwd);
  const m=mass(),W=m*G0,rho=1.225*Math.exp(-P.pos.y/8500),qd=.5*rho*V*V,qS=qd*AC.S,mach=V/Math.max(295,340-.004*P.pos.y);
  vb.copy(P.vel).applyQuaternion(qi);let alpha=0,beta=0;if(V>5){alpha=Math.atan2(-vb.y,-vb.z);beta=Math.atan2(vb.x,-vb.z)}P.alpha=alpha;P.beta=beta;P.mach=mach;P.V=V;
  const c=controls();P.cmd=c;
  if(P.at&&!P.onDeck){const CLr=AC.CLA*AC.ONSPEED+(P.flaps?AC.CLFLAP:0),Vr=Math.sqrt(W/(.5*rho*AC.S*CLr));P.thr=clamp(P.thr+((Vr-V)*.06-P.acc.dot(vh)*.12)*dt,0,1)}
  P.thrAct+=(P.thr-P.thrAct)*Math.min(1,dt/.8);
  {const on=TF.abV>0&&P.ezAct&&Math.abs(P.ezX)>.6&&V<TF.abV&&!P.gear&&!P.brake;P.abA=clamp((P.abA||0)+(on?dt/.6:-dt/1.2),0,1)}   // 街機：低速急轉自動點後燃（放開或速度回來就收）
  const clF=P.flaps?AC.CLFLAP:0,CL=clOf(alpha)+clF*Math.cos(alpha),sa=Math.sin(alpha);
  const CD=AC.CD0+AC.KI*CL*CL+.045*sstep(.85,1.05,mach)*(1-.4*sstep(1.2,1.8,mach))+(P.gear?.025:0)+(P.flaps?.045:0)+(P.brake?.12:0)+1.7*sa*sa*sstep(.22,.6,Math.abs(alpha))+(.006+.0025*P.bombs)+.6*beta*beta;
  const th=Math.max(P.thrAct,P.abA>0?P.thrAct+(1-P.thrAct)*P.abA:0);P.thrEff=th;let T=th<=.85?AC.TMIL*(.04+.96*Math.pow(th/.85,1.8)):AC.TMIL+(AC.TAB-AC.TMIL)*(th-.85)/.15;if(th>.85)T*=1+.3*mach*(th-.85)/.15;T*=Math.pow(rho/1.225,.65);
  const F=t2.set(0,0,0);
  if(V>5){t1.copy(up).addScaledVector(vh,-up.dot(vh)).normalize();F.addScaledVector(t1,qS*CL);
    t1.copy(right).addScaledVector(vh,-right.dot(vh)).normalize();F.addScaledVector(t1,-qS*1.2*beta);F.addScaledVector(vh,-qS*CD)}
  F.addScaledVector(fwd,T);P.g=F.dot(up)/W;P.gAvg+=(P.g-P.gAvg)*Math.min(1,dt/1.2);
  // 街機轉向輔助（只在簡易搖桿推桿急轉時）：補一點轉彎加速度（沿升力方向）、少一點誘導阻力，讓急轉不會一下子掉光速度；小幅修正（推 <0.2）完全照物理
  if(V>60&&!P.onDeck&&!P.gear&&(TF.xt||TF.idk<1)&&P.ezAct&&!P.man){const k=sstep(.2,.6,Math.abs(P.ezX));if(k>0){t1.copy(up).addScaledVector(vh,-up.dot(vh)).normalize();t1.y=0;   // 只補水平分量：純粹轉得快，不會邊轉邊爬
    F.addScaledVector(t1,TF.xt*k*Math.max(0,P.g-1)*W);F.addScaledVector(vh,qS*AC.KI*CL*CL*(1-TF.idk)*k*sstep(2,4.5,P.g))}}   // 誘導阻力只在 2G 以上才減（中等轉彎不會越轉越快）
  F.y-=W;P.acc.copy(F).multiplyScalar(1/m);
  {P.vel.addScaledVector(P.acc,dt);
    let wx=0,wy=0;if(V>20){t1.crossVectors(P.vel,P.acc).multiplyScalar(1/(V*V)).applyQuaternion(qi);wx=t1.x;wy=t1.y}
    const auth=clamp(qd/2500,0,1),cg=Math.hypot(vh.x,vh.z);
    let aTrim=qS>1?clamp((W*cg/qS-clF)/AC.CLA,-.05,AC.AMAX):AC.AMAX;
    const aPos=Math.max(aTrim,qS>1?Math.min(AC.AMAX,(AC.GMAX*W/qS-clF)/AC.CLA):AC.AMAX),aNeg=qS>1?Math.max(-.25,(AC.GMIN*W/qS-clF)/AC.CLA):-.25;
    const aCmd=c.aCmd!==undefined?clamp(c.aCmd,aNeg,aPos):c.pitch>=0?aTrim+c.pitch*(aPos-aTrim):aTrim-c.pitch*(aNeg-aTrim);
    const wxT=wx+clamp((aCmd-alpha)*5,-1.3,1.3)*auth-(1-auth)*alpha*1.5,wyT=wy-clamp(beta*4,-1,1)-c.yaw*.15+P.w.z*Math.tan(clamp(alpha,-.6,.6)),wzT=-c.roll*(inp.stickOn?2.6*SENS[sens]:3.1)*clamp(qd/9000,.15,1);
    const kx=Math.min(1,dt/.12);P.w.x+=(wxT-P.w.x)*kx;P.w.y+=(wyT-P.w.y)*kx;P.w.z+=(wzT-P.w.z)*Math.min(1,dt/.18);
    const wl=P.w.length();if(wl>1e-6){t1.copy(P.w).multiplyScalar(1/wl);dq.setFromAxisAngle(t1,wl*dt);P.q.multiply(dq).normalize()}}
  P.pos.addScaledVector(P.vel,dt);
  if(!(P.pos.y===P.pos.y)){die('模擬錯誤');return}
  if(!P.onDeck){const gh=groundH(P.pos.x,P.pos.z);if(P.pos.y<gh+1.5){die('撞山');return}if(P.pos.y<1.5){die('墜海');return}}
  if(P.pos.y>16000||Math.abs(P.pos.x)>70000||Math.abs(P.pos.z)>80000){die(P.pos.y>16000?'超過升限':'飛離作戰區域');return}
}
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
