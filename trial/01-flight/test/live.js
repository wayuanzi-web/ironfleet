// 打開公開網址，用手機尺寸真的飛一次：起飛、右轉、拉起。用法：node test/live.js [網址] [輸出資料夾] [chromium,webkit]
// chromium 送真的觸控；webkit（Safari 的核心）沒有觸控拖曳的測試接口，改用滑鼠，走的是同一套指標事件。
const pw=require('playwright'),fs=require('fs'),path=require('path');
const url=process.argv[2]||'https://wayuanzi-web.github.io/ironfleet/preview/01-flight/',out=process.argv[3]||'out',kinds=(process.argv[4]||'chromium,webkit').split(',');
const chrome='/usr/bin/google-chrome',DEV={chromium:'Pixel 7 landscape',webkit:'iPhone 14 landscape'};let bad=0;fs.mkdirSync(out,{recursive:true});
const L={ok:[],no:[]};
const say=(ok,s)=>{if(!ok)bad++;(ok?L.ok:L.no).push(s);console.log((ok?'通過 ':'失敗 ')+s)};
// GitHub 每一步最多留 10 則註記，所以合成兩則
const end=()=>{if(process.env.CI){for(const[k,v]of[['notice',L.ok],['error',L.no]])if(v.length)console.log(`::${k}::${v.join('%0A')}`)}process.exit(bad?1:0)};
async function one(kind){const b=await pw[kind].launch(kind==='chromium'?{args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.CI&&fs.existsSync(chrome)?{executablePath:chrome}:{})}:{});
 try{const cx=await b.newContext({...pw.devices[DEV[kind]]}),p=await cx.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()==='error')err.push(m.text()+' '+(m.location().url||''))});p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))err.push(r.status()+' '+new URL(r.url()).pathname)});
  const ext=new Set(),host=new URL(url).host;p.on('request',r=>{const u=new URL(r.url());if(/^http/.test(u.protocol)&&u.host!==host)ext.add(u.host)});
  await p.goto(url,{waitUntil:'load',timeout:90000});await p.waitForFunction(()=>window.__G&&__G.model!=='載入中',null,{timeout:120000});
  const tag=`${kind} ${b.version()} ${DEV[kind]}：`,shot=n=>p.screenshot({path:path.join(out,`${kind}-${n}.jpg`),type:'jpeg',quality:82,timeout:90000});
  say(await p.evaluate(()=>__G.model)==='fa18e.glb',tag+'頁面打開、F/A-18 模型載入，'+await p.locator('#ver').innerText());await shot('1-menu');
  const g=await p.evaluate(()=>{const r=document.getElementById('go').getBoundingClientRect(),b=document.getElementById('box').getBoundingClientRect();return Math.min(innerHeight,b.bottom)-r.bottom});say(g>=0,tag+'「起飛」鍵整顆看得到，離下緣 '+g.toFixed(0));
  await p.tap('#go');say(await p.evaluate(()=>!__G.M.paused&&__G.P.state==='fly'),tag+'點「起飛」開始飛');
  const s=await p.evaluate(()=>({x:__G.C.STICK.cx,y:__G.C.STICK.cy,r:__G.C.STICK.r}));
  const cdp=kind==='chromium'?await cx.newCDPSession(p):null;
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
  const push=async(dx,dy)=>{if(cdp){await touch('touchStart',s.x,s.y);await touch('touchMove',s.x+dx*s.r,s.y+dy*s.r)}else{await p.mouse.move(s.x,s.y);await p.mouse.down();await p.mouse.move(s.x+dx*s.r,s.y+dy*s.r,{steps:3})}},free=()=>cdp?touch('touchEnd'):p.mouse.up();
  const st=()=>p.evaluate(()=>{const P=__G.P,v=P.vel;return{t:P.simT,h:Math.atan2(v.x,-v.z)*180/Math.PI,g:Math.asin(v.y/v.length())*180/Math.PI,y:P.pos.y,ex:__G.inp.ex,ey:__G.inp.ey}});
  const fly=async sec=>{const t=(await st()).t;await p.waitForFunction(x=>__G.P.simT>=x||__G.P.state!=='fly',t+sec,{timeout:150000})};
  let a=await st();await push(1,0);await fly(4);let c=await st();await shot('2-turn');await free();const dh=((c.h-a.h+540)%360)-180;say(dh>30&&c.ex>.9,tag+`搖桿推到右邊 4 秒，航向右轉 ${dh.toFixed(0)} 度`);
  await fly(3);a=await st();await push(0,-1);await fly(3);c=await st();await shot('3-pull');await free();say(c.g>a.g+15&&c.y>a.y,tag+`搖桿往上推 3 秒，機頭抬起：爬升角 ${a.g.toFixed(0)} → ${c.g.toFixed(0)} 度，高度 +${(c.y-a.y).toFixed(0)} 公尺`);
  await p.evaluate(()=>__G.menu(true));await p.click('[data-k=lay][data-v=same]');await p.click('#back');await fly(.5);await shot('4-same');say(await p.evaluate(()=>__G.SET.lay==='same'&&!!document.getElementById('bP3')),tag+'換成「一致」版面');
  say(!err.length,tag+'沒有錯誤 '+err.slice(0,5).join('｜'));say(!ext.size,tag+'沒有連到別的網站 '+[...ext].join(' '))}finally{await b.close()}}
(async()=>{for(const k of kinds)try{await one(k)}catch(e){say(false,k+'：'+e.message.split('\n')[0])}end()})();
