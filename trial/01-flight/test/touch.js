// 真的觸控事件：同一段手指軌跡餵給經典版和試搬版，比推桿量與 1 秒後的坡度、航向。用法：node test/touch.js（和 baseline/touch.json 比）；加 CLASSIC=<經典版資料夾> 會重錄基準
const path=require('path'),fs=require('fs'),BF=path.join(__dirname,'baseline/touch.json'),mine=require('./lib'),classic=process.env.CLASSIC&&require(path.join(process.env.CLASSIC,'test/lib.js'));
const W=844,H=390,opt={viewport:{width:W,height:H},deviceScaleFactor:1,hasTouch:true,isMobile:true};let bad=0;
const say=(ok,s)=>{if(!ok)bad++;console.log((ok?'通過':'失敗')+'  '+s)};
const fly=`(()=>{const G=__G,P=G.P;G.M.paused=true;const I=G.inp,k={on:I.ezOn,x:I.ex,y:I.ey,s:I.stickOn,sx:I.sx,sy:I.sy,f:I.fire,t:P.thr};P.pos.set(0,3000,40000);P.q.set(0,0,0,1);P.vel.set(0,0,-230);P.w.set(0,0,0);P.acc.set(0,0,0);P.aim.set(0,0,-1);P.bombs=4;P.thr=P.thrAct=.85;for(const n of ['pc','pcT','nC','nCT','lastG','ps'])delete P[n];P.hold=null;P.man=null;P.gcas=false;P.abA=0;P.negT=0;P.g=1;
 G.run(1);const a=P.q,b=Math.atan2(-2*(a.x*a.y+a.w*a.z),1-2*(a.x*a.x+a.z*a.z))*57.2958;return{...k,bank:b,hdg:Math.atan2(P.vel.x,-P.vel.z)*57.2958,vy:P.vel.y}})()`;
async function page(lib,lay,mir){const {b,p,errs}=await lib.open(opt);await p.waitForFunction(()=>window.__G&&(window.__G.model?window.__G.model!=='載入中':window.__G.ORD),{timeout:60000});await p.evaluate(([l,m])=>{const G=__G;if(G.SET){G.SET.put('lay',l);G.SET.put('mirror',m)}G.start('free')},[lay,mir]);const c=await p.context().newCDPSession(p);
 // 瀏覽器把滑動併到下一幀才送，等兩幀再讀，才是最後的手指位置
 const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))),send=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([id,x,y])=>({id,x,y}))});return{b,p,send,settle,errs}}
// 手勢：從搖桿中心按下，滑到 (dx,dy)×滿推半徑
async function stick(o,cx,cy,r,dx,dy){await o.p.evaluate(()=>{__G.M.paused=false});await o.send('touchStart',[[1,cx,cy]]);for(let i=1;i<=6;i++)await o.send('touchMove',[[1,cx+dx*r*i/6,cy+dy*r*i/6]]);await o.settle();const v=await o.p.evaluate(fly);await o.send('touchEnd',[]);return v}
const G4=[['右 0.5',.5,0],['右滿',1.1,0],['左 0.7 上 0.3',-.7,-.3],['下 0.8',0,.8]];
(async()=>{const jobs=[['經典版原作',classic,'classic',false],['試搬 經典',mine,'classic',false],['試搬 經典 對調',mine,'classic',true],['試搬 一致',mine,'same',false],['試搬 一致 對調',mine,'same',true]].filter(j=>j[1]);
 const R=await Promise.all(jobs.map(async([n,lib,lay,mir])=>{const o=await page(lib,lay,mir);const s=n==='經典版原作'?{cx:W-190-70-96,cy:H-96,r:80}:await o.p.evaluate(()=>__G.C.STICK);const res=[];for(const [,dx,dy] of G4)res.push(await stick(o,s.cx,s.cy,s.r,dx,dy));
  // 左半邊直接搖桿（經典版面）：按下處為中心，滑右 60 像素
  let dir=null;if(lay==='classic'){const x0=mir?W-200:200;await o.p.evaluate(()=>{__G.M.paused=false});await o.send('touchStart',[[1,x0,200]]);for(let i=1;i<=4;i++)await o.send('touchMove',[[1,x0+15*i,200]]);await o.settle();dir=await o.p.evaluate(fly);await o.send('touchEnd',[])}
  let three=null;if(lib===mine){ // 三指：搖桿＋機砲＋看（或左半邊），放開機砲後搖桿還在
   const c=await o.p.evaluate(()=>{__G.M.paused=false;const b=__G.C.W1;return[b.x+b.w/2,b.y+b.h/2]});const lx=lay==='classic'?null:(mir?W*.62:W*.38);const A=[1,s.cx,s.cy],A2=[1,s.cx+s.r*.6,s.cy],F=[2,...c],K=lx?[3,lx,H*.5]:(mir?[3,W-24,H*.5]:[3,24,H*.5]),K2=[3,K[1]+(lx?60:0),K[2]-(lx?0:40)];
   const t0=await o.p.evaluate(()=>__G.P.thr);await o.send('touchStart',[A]);await o.send('touchMove',[A2]);await o.send('touchStart',[A2,F]);await o.send('touchStart',[A2,F,K]);await o.send('touchMove',[A2,F,K2]);
   await o.settle();three=await o.p.evaluate(()=>({ez:__G.inp.ezOn,ex:__G.inp.ex,fire:__G.inp.fire,thr:__G.P.thr,yaw:__G.VIEW.yaw,shot:__G.N.shot}));three.t0=t0;await o.p.waitForTimeout(500);three.shot2=await o.p.evaluate(()=>__G.N.shot);
   await o.send('touchEnd',[F]);await o.settle();const q=await o.p.evaluate(()=>({ez:__G.inp.ezOn,fire:__G.inp.fire}));three.after=q;await o.send('touchEnd',[]);await o.settle();three.end=await o.p.evaluate(()=>({ez:__G.inp.ezOn,rel:__G.P.ezRel}));
   // 機砲鍵可拖：只按機砲往右拖
   await o.p.evaluate(()=>{__G.SET.put('gundrag',true);__G.M.paused=false});await o.send('touchStart',[F]);await o.send('touchMove',[[2,c[0]+30,c[1]]]);await o.send('touchMove',[[2,c[0]+80,c[1]]]);await o.settle();three.drag=await o.p.evaluate(()=>({ex:__G.inp.ex,ez:__G.inp.ezOn,fire:__G.inp.fire}));await o.send('touchEnd',[]);three.dragEnd=await o.p.evaluate(()=>({ez:__G.inp.ezOn,fire:__G.inp.fire}))}
  await o.b.close();return{n,res,dir,three,errs:o.errs}}));
 if(classic)fs.writeFileSync(BF,JSON.stringify({from:'skyhawk 3c6898f',n:R[0].n,res:R[0].res,dir:R[0].dir},null,1)+'\n');else R.unshift({...JSON.parse(fs.readFileSync(BF)),errs:[]});
 const base=R[0];for(const r of R){if(r.errs.length)say(false,r.n+' 有錯誤 '+r.errs[0]);if(r===base){G4.forEach(([g],i)=>console.log('　基準  '+r.n+' '+g+`：推桿 ${r.res[i].x.toFixed(3)}, ${r.res[i].y.toFixed(3)}｜1 秒後坡度 ${r.res[i].bank.toFixed(1)}°`));continue}
  const ds=G4.map(([g],i)=>{const a=base.res[i],c=r.res[i];return{g,dx:Math.max(Math.abs(a.x-c.x),Math.abs(a.y-c.y)),db:Math.abs(a.bank-c.bank),same:Math.abs(a.bank)<1||Math.sign(a.bank)===Math.sign(c.bank)}});
  say(ds.every(d=>d.dx<.02&&d.db<2&&d.same),`${r.n}：四種手勢方向相同，推桿量最多差 ${Math.max(...ds.map(d=>d.dx)).toFixed(4)}，坡度最多差 ${Math.max(...ds.map(d=>d.db)).toFixed(2)}°`);
  if(r.dir&&base.dir)say(Math.abs(r.dir.sx-base.dir.sx)<.02&&Math.abs(r.dir.bank-base.dir.bank)<2,`${r.n}：左半邊直接搖桿 ${r.dir.sx.toFixed(3)}（原作 ${base.dir.sx.toFixed(3)}），坡度 ${r.dir.bank.toFixed(1)}°（原作 ${base.dir.bank.toFixed(1)}°）`);
  const t=r.three;say(t.ez&&t.ex>.3&&t.fire&&t.shot2>t.shot&&t.after.ez&&!t.after.fire&&!t.end.ez&&t.end.rel&&(Math.abs(t.yaw)>.2||Math.abs(t.thr-t.t0)>.05),`${r.n}：三指同時（轉、打、${Math.abs(t.yaw)>.2?'看':'油門'}）互不影響；放開機砲後還在轉`+(process.env.DBG?JSON.stringify(t):''));
  say(t.drag.ez&&Math.abs(t.drag.ex-.3)<.01&&t.drag.fire&&!t.dragEnd.ez&&!t.dragEnd.fire,`${r.n}：機砲鍵拖到底加 ${t.drag.ex.toFixed(2)} 的搖桿量，放開歸零`)}
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');process.exit(bad?1:0)})();
