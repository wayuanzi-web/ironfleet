// 操作重播的 12 段（手冊2「0-4 試搬的細節」）加 1 段亂數。經典版與試搬版吃同一份輸入。
// 輸入用控制律真正收到的量：ex/ey＝簡易搖桿（右正、往下推正），sx/sy＝直接搖桿，GY＝體感，aim＝指向圈方向。
module.exports=[
 {id:'01-light',name:'輕推',sec:15,init:{alt:3000,v:230,thr:.85},ev:[[.5,{ez:[.2,0]}]]},
 {id:'02-full180',name:'滿推 180 度',sec:15,init:{alt:3000,v:230,thr:.85},ev:[[.5,{ez:[1,0]}]]},
 {id:'03-pushdive',name:'推下俯衝',sec:10,init:{alt:4000,v:230,thr:.7},ev:[[.5,{ez:[0,1]}]]},
 {id:'04-pullup',name:'拉起',sec:12,init:{alt:3500,v:260,thr:.85,th:-.6},ev:[[.3,{ez:[0,-1]}]]},
 {id:'05-release',name:'放開改平',sec:14,init:{alt:3000,v:230,thr:.85},ev:[[.5,{ez:[.9,-.1]}],[5,{ez:0}]]},
 {id:'06-gcas',name:'低空自動拉起',sec:14,init:{alt:600,v:240,thr:.8},ev:[[.5,{ez:[0,.9]}],[11,{ez:0}]]},
 {id:'07-roll',name:'副翼滾',sec:12,init:{alt:3000,v:240,thr:.85},ev:[[.5,{ez:[.3,0]}],[1.5,{trick:1}],[2,{ez:0}]]},
 {id:'08-splits',name:'翻背拉下',sec:20,init:{alt:5500,v:230,thr:.7},ev:[[.2,{ez:[0,.8]}],[.4,{trick:1}],[1,{ez:0}]]},
 {id:'09-diverelease',name:'俯衝中放開搖桿',sec:14,init:{alt:4500,v:230,thr:.7},ev:[[.5,{ez:[0,.8]}],[5,{ez:0}]]},
 {id:'10-gunturn',name:'按住機砲同時轉向（左半邊直接搖桿）',sec:14,init:{alt:3000,v:230,thr:.85},ev:[[.5,{fire:1}],[1,{stick:[.6,.1]}],[2.2,{stick:[.05,.5]}],[9,{stick:0}],[9.5,{fire:0}]]},
 {id:'11-gyro',name:'體感轉彎',sec:16,init:{alt:3000,v:230,thr:.85},ev:[[0,{gy:[0,0]}],[1,{gy:[.5,.1]}],[6,{gy:[-.7,.25]}],[11,{gy:[0,0]}]]},
 {id:'12-aim',name:'指向圈轉彎',sec:16,init:{alt:3000,v:230,thr:.85},ev:[[.5,{aim:[.35,0]}],[4,{aim:[1.6,.1]}],[10,{aim:[1.3,-.5]}]]},
 {id:'13-random',name:'附加：亂數搖桿、油門、減速板、襟翼（種子 7）',sec:20,init:{alt:4000,v:230,thr:.85},ev:(()=>{let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647,o=[];for(let t=.3;t<19.5;t+=.35+r()*.8){const k=r();o.push([+t.toFixed(3),k<.6?{ez:[+(r()*2-1).toFixed(3),+(r()*1.6-.9).toFixed(3)]}:k<.72?{ez:0}:k<.85?{thr:+(.3+r()*.7).toFixed(3)}:k<.93?{brake:1}:{flaps:1}])}return o})()},
];
// 在頁面或 Node 裡跑一段。G＝__G 或同形狀的物件
module.exports.runSeg=function(G,seg){const P=G.P,I=G.inp,GY=G.GY;G.start('free');G.M.paused=true;
 const th=seg.init.th||0;P.pos.set(0,seg.init.alt,40000);P.q.set(Math.sin(th/2),0,0,Math.cos(th/2));P.vel.set(0,Math.sin(th)*seg.init.v,-Math.cos(th)*seg.init.v);
 P.aim.copy(P.vel).normalize();P.thr=P.thrAct=seg.init.thr;P.bombs=4;P.ezRel=false;I.ezOn=I.stickOn=I.fire=false;I.ex=I.ey=I.sx=I.sy=0;GY.on=GY.ok=false;GY.roll=GY.pitch=0;
 const ev=seg.ev.map(([t,a])=>[Math.round(t*120),a]);let k=0,i=0;const out=[];
 const snap=()=>out.push([P.pos.x,P.pos.y,P.pos.z,P.vel.x,P.vel.y,P.vel.z,P.q.x,P.q.y,P.q.z,P.q.w,P.g,P.thrAct,P.gcas?1:0]);
 G.run(seg.sec,()=>{while(k<ev.length&&ev[k][0]<=i){const a=ev[k++][1];
   if('ez' in a){if(a.ez){I.ezOn=true;I.ex=a.ez[0];I.ey=a.ez[1];P.hold=null;P.ezRel=false}else{I.ezOn=false;I.ex=I.ey=0;P.ezRel=true}}
   if('stick' in a){if(a.stick){I.stickOn=true;I.sx=a.stick[0];I.sy=a.stick[1]}else{I.stickOn=false;const x=1-2*(P.q.y*P.q.y+P.q.z*P.q.z),rY=2*(P.q.x*P.q.y+P.q.w*P.q.z),uY=1-2*(P.q.x*P.q.x+P.q.z*P.q.z),b=Math.atan2(-rY,uY);P.hold={bank:Math.abs(b)<.09?0:Math.max(-.52,Math.min(.52,b))}}}
   if('gy' in a){GY.on=GY.ok=true;GY.roll=a.gy[0];GY.pitch=a.gy[1]}
   if('aim' in a){const [y,p]=a.aim;P.hold=null;P.aim.set(Math.sin(y)*Math.cos(p),Math.sin(p),-Math.cos(y)*Math.cos(p))}
   if('trick' in a)G.trick();if('fire' in a)I.fire=!!a.fire;if('thr' in a)P.thr=a.thr;if('brake' in a)P.brake=!P.brake;if('flaps' in a)P.flaps=!P.flaps}
  if(i%12===0)snap();i++});
 snap();GY.on=GY.ok=false;I.ezOn=I.stickOn=I.fire=false;return{state:P.state,rows:out}};
