// 操作重播比對：試搬版重跑經典版錄下的 12 段（加 1 段亂數），再驗「中途存檔還原後接著飛」。不用瀏覽器。
// 用法：node --import ./test/node3.mjs test/replay.mjs
import fs from 'node:fs';import {createRequire} from 'node:module';
const S=createRequire(import.meta.url)('./segments.js');const {G}=await import('../src/headless.js');const {save,load}=await import('../src/save.js');const {inp,GY}=await import('../src/flight.js');
// 容許值（試搬時訂的）：位置 1 公尺、速度 0.5 公尺/秒、姿態 0.5 度、G 0.05
const TOL={pos:1,vel:.5,att:.5,g:.05};
const cmp=(A,B)=>{const m={pos:0,vel:0,att:0,g:0};for(let i=0;i<A.length;i++){const a=A[i],b=B[i];m.pos=Math.max(m.pos,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));m.vel=Math.max(m.vel,Math.hypot(a[3]-b[3],a[4]-b[4],a[5]-b[5]));
  const d=Math.hypot(a[6]-b[6],a[7]-b[7],a[8]-b[8],a[9]-b[9]),e=Math.hypot(a[6]+b[6],a[7]+b[7],a[8]+b[8],a[9]+b[9]);m.att=Math.max(m.att,4*Math.asin(Math.min(1,Math.min(d,e)/2))*57.2958);m.g=Math.max(m.g,Math.abs(a[10]-b[10]))}return m};
const f=x=>x===0?'0':x<1e-3?x.toExponential(1):x.toFixed(3);let bad=0;
const facts=R=>{let g0=1e9,g1=-1e9,h0=1e9,b=0,hd=0,last=null;for(const r of R){g0=Math.min(g0,r[10]);g1=Math.max(g1,r[10]);h0=Math.min(h0,r[1]);const [x,y,z,w]=r.slice(6,10);b=Math.max(b,Math.abs(Math.atan2(-2*(x*y+w*z),1-2*(x*x+z*z))));const h=Math.atan2(r[3],-r[5]);if(last!==null){let d=h-last;d-=2*Math.PI*Math.round(d/(2*Math.PI));hd+=d}last=h}
  const v0=Math.hypot(...R[0].slice(3,6)),v1=Math.hypot(...R.at(-1).slice(3,6));return`轉向 ${(hd*57.3).toFixed(0)}°、坡度最大 ${(b*57.3).toFixed(0)}°、G ${g0.toFixed(1)}～${g1.toFixed(1)}、最低 ${h0.toFixed(0)} m、速度 ${v0.toFixed(0)}→${v1.toFixed(0)}${R.some(r=>r[12])?'、有自動拉起':''}`};
for(const s of S){const base=JSON.parse(fs.readFileSync(new URL(`./baseline/${s.id}.json`,import.meta.url)));const r=S.runSeg(G,s);
  if(r.rows.length!==base.rows.length||r.state!==base.state){bad++;console.log('失敗',s.id,'筆數或狀態不同');continue}
  const m=cmp(base.rows,r.rows),ok=m.pos<=TOL.pos&&m.vel<=TOL.vel&&m.att<=TOL.att&&m.g<=TOL.g;if(!ok)bad++;
  // 反證：輸入差 5% 就要看得出來（不是比對本身太鬆）
  // 存檔還原：在 40% 處把狀態存起來、弄亂、還原，後半要一模一樣
  const cut=Math.round(s.sec*.4*120);let i=0;const G2={...G,start:G.start,run(sec,fn){G.run(sec,t=>{fn(t);if(i++===cut){const o=JSON.parse(JSON.stringify(save(),(k,v)=>v===undefined?'__u':v),(k,v)=>v);for(const k in o)if(o[k]==='__u')o[k]=undefined;
      const I={...inp},Y={...GY};G.start('free');G.P.pc=9;G.P.nC=-2;G.P.lastG=1;G.P.abA=1;load(o);Object.assign(inp,I);Object.assign(GY,Y);G.M.paused=true}})}};
  const r2=S.runSeg(G2,s),m2=cmp(r.rows,r2.rows),ok2=m2.pos===0&&m2.vel===0&&m2.g===0;if(!ok2)bad++;
  console.log(`${ok?'通過':'失敗'}  ${s.id} ${s.name}：位置 ${f(m.pos)} m、速度 ${f(m.vel)} m/s、姿態 ${f(m.att)}°、G ${f(m.g)}｜還原 ${ok2?'相同':'不同 '+f(m2.pos)}\n      ${facts(base.rows)}`)}
{const s={...S[1],ev:[[.5,{ez:[.95,0]}]]},base=JSON.parse(fs.readFileSync(new URL('./baseline/02-full180.json',import.meta.url)));const m=cmp(base.rows,S.runSeg(G,s).rows);const caught=m.pos>TOL.pos;if(!caught)bad++;console.log(`${caught?'通過':'失敗'}  反證：滿推改成 0.95，位置差 ${f(m.pos)} m（要超過容許值才算抓得到）`)}
console.log(bad?`有 ${bad} 項沒過`:'全部通過');process.exit(bad?1:0);
