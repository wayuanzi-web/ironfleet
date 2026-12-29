// 版面檢查：五種大小、有無內縮、左右對調，兩種版面。看：出界、重疊、最小間隔、最小鍵
import {layout,TOUCH} from '../src/layout.js';
const SZ=[[826,378],[667,375],[844,390],[932,430],[1024,768]],Z={l:0,r:0,t:0,b:0},IN=[Z,{l:47,r:47,t:0,b:21},{l:47,r:0,t:0,b:21},{l:0,r:47,t:0,b:21}];let bad=0;
for(const kind of ['classic','same']){let n=0,gap=1e9,gw='',mn=1e9,over=0,ctr=0;
  for(const [W,H] of SZ)for(const s of (W===667?[Z]:IN))for(const mir of [0,1]){n++;const c=layout(kind,W,H,s,mir),ids=TOUCH[kind].filter(i=>c[i]),at=`${W}×${H} 內縮${s.l}/${s.r}${mir?' 對調':''}`;
    const B=ids.map(i=>[i,c[i]]),st=c.STICK;B.push(['STICK',{x:st.cx-st.base,y:st.cy-st.base,w:2*st.base,h:2*st.base,st:1}]);
    for(const [i,r] of B){if(r.x<s.l-.01||r.x+r.w>W-s.r+.01||r.y<s.t-.01||r.y+r.h>H-(r.st?0:s.b)+.01){bad++;console.log('出界',kind,i,at)}if(!r.st&&i!=='THR')mn=Math.min(mn,r.w,r.h)}
    const all=B.concat(['STAT','BAR','TAPE','RULER','HINT'].filter(i=>c[i]).map(i=>[i,{...c[i],show:1}]));
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const [a,p]=all[i],[b,q]=all[j],dx=Math.max(p.x-q.x-q.w,q.x-p.x-p.w),dy=Math.max(p.y-q.y-q.h,q.y-p.y-p.h),g=dx>0&&dy>0?Math.hypot(dx,dy):Math.max(dx,dy);
      if(g<-.01){over++;bad++;console.log('重疊',kind,a,b,(-g).toFixed(1),at)}else if(!p.show&&!q.show&&g<gap-1e-6){gap=g;gw=a+'–'+b+' '+at}}
    for(const [i,r] of all){const a=c.AIM,ox=Math.min(r.x+r.w,a.x+a.w)-Math.max(r.x,a.x),oy=Math.min(r.y+r.h,a.y+a.h)-Math.max(r.y,a.y);if(ox>.01&&oy>.01){if(i==='STICK'&&kind==='classic')ctr=Math.max(ctr,oy);else{bad++;console.log('進到準星區',kind,i,at)}}}}
  if(gap<8-.01)bad++;console.log(`${kind==='classic'?'經典':'一致'}：${n} 組，重疊 ${over}，鍵與鍵最小間隔 ${gap.toFixed(1)}（${gw}），最小邊 ${mn.toFixed(1)}，搖桿底盤進準星區最多 ${ctr.toFixed(0)}`)}
console.log(bad?`有 ${bad} 處不合`:'全部通過');process.exit(bad?1:0);
