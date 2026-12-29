// 兩種版面的格子座標（手冊6「每一格的位置與大小」「經典版面」）。純計算，不碰畫面；test/layout.mjs 直接驗這一份。
// safe＝安全區內縮 {l,r,t,b}。mirror＝左右手對調：先把左右內縮對換，再整張鏡射。
export const TOUCH={same:['P1','P2','P3','P4','W1','W2','W3','W4','W5','W6','W7','W8','V1','V2','V3','V5','S1','S2','S3','S4','S5','MAP'],
  classic:['K1','K2','K3','W1','W2','W3','W4','W5','W6','W8','P4','V1','S1','S4','S5','MAP','THR']};
export function layout(kind,W,H,safe,mirror){const s=mirror?{l:safe.r,r:safe.l,t:safe.t,b:safe.b}:safe,c={},aw=W-s.l-s.r;
  const R=(id,right,bottom,w,h,round)=>c[id]={x:W-s.r-right-w,y:H-s.b-bottom-h,w,h,round},RT=(id,right,top,w,h)=>c[id]={x:W-s.r-right-w,y:s.t+top,w,h},LB=(id,left,bottom,w,h)=>c[id]={x:s.l+left,y:H-s.b-bottom-h,w,h},LT=(id,left,top,w,h)=>c[id]={x:s.l+left,y:s.t+top,w,h};
  c.AIM={x:W/2-60,y:H/2-40,w:120,h:80};
  if(kind==='same'){
    c.STICK={cx:s.l+88,cy:H-s.b-84,r:72,base:72,hit:100};
    [12,65,118,171].forEach((x,i)=>LB('P'+(i+1),x,164,45,48));
    R('W1',12,12,84,84,1);R('W2',108,12,72,64);R('W3',108,88,72,64);R('W4',188,88,64,64);R('W5',188,164,64,48);R('W6',12,108,84,44);R('W7',108,164,72,48);R('W8',12,164,84,48);
    const vw=Math.min(60,(aw-444)/5);for(let i=0;i<5;i++)LB('V'+(i+1),224+i*(vw+8),12,vw,48);delete c.V4;   // F/A-18 沒有 V4，整場空著
    RT('S1',12,8,48,44);RT('S2',68,8,56,44);RT('S3',132,8,72,44);RT('S4',12,60,84,44);RT('S5',104,60,68,44);
    LT('MAP',12,8,120,120);LT('TAPE',140,8,aw-352,30);
    const ah=H-s.t-s.b,ph=Math.max(0,Math.min(ah-266,H/2-94-s.t*0,140));LT('PIP',140,46,ph*16/9,ph);
    {const x=c.PIP.x+c.PIP.w+8,w=W-s.r-212-x;c.STAT={x,y:s.t+46,w,h:60};c.BAR={x,y:s.t+112,w,h:24}}
    {const y=c.PIP.y+c.PIP.h+8;c.RULER={x:s.l+228,y,w:36,h:H-s.b-120-y}}
    LB('HINT',224,68,aw-484,44)}
  else{
    const by=Math.max(96,s.b+77);c.STICK={cx:W-s.r-356,cy:H-by,r:80,base:75,hit:150};
    c.THR={x:s.l+6,y:H*.2,w:34,h:H*.62};
    [48,108,168].forEach((x,i)=>LB('K'+(i+1),x,56,52,44));
    R('W1',18,22,84,84,1);R('W2',116,22,64,64,1);R('W3',116,96,64,64,1);R('P4',190,32,70,44);R('W5',190,86,70,44);R('W4',190,140,70,44);R('V1',26,118,68,44);R('W8',26,170,68,44);
    RT('S4',8,8,70,44);RT('S5',86,8,70,44);RT('W6',8,60,70,44);c.S1={x:W/2-24,y:s.t+8,w:48,h:44};
    LT('MAP',48,8,96,96);{const w=Math.min(176,W/2-24-8-(s.l+152));LT('PIP',152,8,w,w*9/16)}
    {const x=W/2+32,w=Math.min(220,W-s.r-164-x);c.STAT={x,y:s.t+8,w,h:60};c.BAR={x,y:s.t+72,w,h:24}}
    {const w=Math.min(420,aw-352);c.TAPE={x:W/2-w/2,y:s.t+112,w,h:26}}
    c.RULER={x:s.l+48,y:s.t+112,w:36,h:H-s.b-160-(s.t+112)};
    {const x=s.l+48,w=Math.min(260,c.STICK.cx-75-8-x,W/2-60-8-x);c.HINT={x,y:H-s.b-108-44,w,h:44}}}
  if(mirror)for(const k in c){const o=c[k];if('cx'in o)o.cx=W-o.cx;else o.x=W-o.x-o.w}
  return c}
