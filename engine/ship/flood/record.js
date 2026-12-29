// @ts-nocheck 照經典版的排法，不補型別；叫它的 index.js 有型別
// 把一艘船從某一刻起用完整自由度錄成演出（每 0.1 秒一筆，可以分段算），和讀錄好的資料。模擬不用這一支；給沉沒畫面用，不寫回。
// 從經典版搬來（docs/from-classic/sources/03-flood.md），排法照原樣。
var REC_DT=.1,KS=8;
/**
 * 從頭（給 `hits`）或從模擬存下來的那一刻（給 `from`，`P.revive()` 的結果）錄成演出。`depth`＝水深，一個數字或 [船首, 舯, 船尾]
 * @param {any} P `makePhysics` 的輸出，要用每秒 60 次的 @param {any} o 旋鈕 @param {any[]} hits @param {any} [from] @param {number} [maxB] @param {any} [depth]
 */
export function recorder(P,o,hits,from,maxB,depth){var MD=P.M,DT=P.DT,S=from||P.init(o,hits),SF=new Float64Array(MD.NS*8),NS=MD.NS;for(var i0=0;i0<NS;i0++)SF[i0*8]=NaN;if(from){Object.assign(S.o,o);for(var h0=0;h0<(hits||[]).length;h0++)S.sched.push(hits[h0].slice())}if(depth!=null)S.sea=depth;var nmax=Math.ceil((S.o.tMax||260)/REC_DT)+2,nb=maxB||20;
  var rec={ver:1,seed:S.o.seed,dt:REC_DT,n:0,dur:0,NS:NS,nb:0,bodies:[],P:new Float32Array(nmax*nb*7),K:new Float32Array(nmax*nb*KS),W:new Float32Array(nmax*NS*8),G:new Float32Array(nmax*6),ev:S.ev,stZ:Array.prototype.slice.call(MD.Z),stDz:Array.prototype.slice.call(MD.DZ),comp:[],fl:null,t0:S.t,tf0:S.tf,nbMax:nb,ev0:S.ev.length};
  var NC=0,FL=[],hold=0,per=Math.round(REC_DT/DT),R={rec:rec,S:S,done:false,steps:0};
  function frame(){var f=rec.n,k;if(f>=nmax-1){R.done=true;return}
    for(k=0;k<S.B.length;k++){var b=S.B[k];if(k>=nb)break;if(!rec.bodies[k])rec.bodies[k]={id:b.id,name:b.name,kind:b.kind,segs:b.segs.slice(),z0:b.z0,z1:b.z1,gc:b.gc.slice(),p0:b.p0?b.p0.slice():null,t0:+(b.t0-rec.t0).toFixed(3),t1:-1};var bd=rec.bodies[k];if(b.t1>=0&&bd.t1<0)bd.t1=+(b.t1-rec.t0).toFixed(3);
      var o7=(f*nb+k)*7,o8=(f*nb+k)*KS;rec.P[o7]=b.X[0];rec.P[o7+1]=b.X[1];rec.P[o7+2]=b.X[2];rec.P[o7+3]=b.q[0];rec.P[o7+4]=b.q[1];rec.P[o7+5]=b.q[2];rec.P[o7+6]=b.q[3];
      rec.K[o8]=b.V[0];rec.K[o8+1]=b.V[1];rec.K[o8+2]=b.V[2];rec.K[o8+3]=b.W[0];rec.K[o8+4]=b.W[1];rec.K[o8+5]=b.W[2];rec.K[o8+6]=b.Vd;rec.K[o8+7]=b.dVdt}
    rec.nb=Math.max(rec.nb,Math.min(S.B.length,nb));for(k=0;k<NS*8;k++)rec.W[f*NS*8+k]=SF[k];
    var mb=P.main(S),fl=P.floodT(S);rec.G[f*6]=mb?P.roll(mb):0;rec.G[f*6+1]=mb?P.trim(mb):0;rec.G[f*6+2]=mb?-(mb.X[1]-mb.gc[1]):0;rec.G[f*6+3]=fl;rec.G[f*6+4]=S.tf-rec.tf0;rec.G[f*6+5]=S.pw;
    var row=new Float32Array(S.C.length);for(k=0;k<S.C.length;k++)row[k]=S.C[k].Vw*1.025;FL.push(row);rec.n=f+1;rec.dur=Math.round(f*REC_DT*100)/100}
  frame();
  R.run=function(nsteps){for(var j=0;j<nsteps&&!R.done;j++){P.step(S,SF);R.steps++;if(R.steps%per===0){frame();
      var all=true,any=false;for(var k=0;k<S.B.length;k++){var b=S.B[k];if(!b.alive||b.kind==='turret')continue;any=true;if(!(b.sub>.995&&b.X[1]<-45))all=false}
      if(any&&all)hold+=REC_DT;else hold=0;if(hold>=S.o.endHold||S.t-rec.t0>=S.o.tMax-1e-6||(!any&&S.t-rec.t0>5))R.done=true}}
    if(R.done)fin();return R.done};
  function fin(){if(rec.fl)return;NC=S.C.length;rec.comp=S.C.map(function(c){return c.id});rec.fl=new Float32Array(rec.n*NC);for(var f=0;f<rec.n;f++)for(var k=0;k<FL[f].length;k++)rec.fl[f*NC+k]=FL[f][k];
    rec.P=rec.P.slice(0,rec.n*nb*7);rec.K=rec.K.slice(0,rec.n*nb*KS);rec.W=rec.W.slice(0,rec.n*NS*8);rec.G=rec.G.slice(0,rec.n*6);rec.nbMax=nb;
    rec.ev=rec.ev.slice(rec.ev0);for(var k=0;k<rec.ev.length;k++)rec.ev[k].t=+(rec.ev[k].t-rec.t0).toFixed(3);rec.case=S.o.name||'';rec.knobs=S.o;rec.final={t:S.t,tf:S.tf}}
  return R}
/** 一口氣錄完 @param {any} P @param {any} o @param {any[]} hits @param {any} [from] @param {number} [maxB] @param {any} [depth] */
export function record(P,o,hits,from,maxB,depth){var R=recorder(P,o,hits,from,maxB,depth);while(!R.run(6000));return R.rec}
// 取樣：剛體 id 在時刻 t 的矩陣（船座標→物理世界，column-major 16）
export function sample(rec,id,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,nb=rec.nbMax,P=rec.P,o1=(i*nb+id)*7,o2=((i+1<n?i+1:i)*nb+id)*7;
  var x=P[o1]+(P[o2]-P[o1])*a,y=P[o1+1]+(P[o2+1]-P[o1+1])*a,z=P[o1+2]+(P[o2+2]-P[o1+2])*a,qx=P[o1+3],qy=P[o1+4],qz=P[o1+5],qw=P[o1+6],rx=P[o2+3],ry=P[o2+4],rz=P[o2+5],rw=P[o2+6];
  var d=qx*rx+qy*ry+qz*rz+qw*rw;if(d<0){rx=-rx;ry=-ry;rz=-rz;rw=-rw}qx+=(rx-qx)*a;qy+=(ry-qy)*a;qz+=(rz-qz)*a;qw+=(rw-qw)*a;var l=Math.sqrt(qx*qx+qy*qy+qz*qz+qw*qw)||1;qx/=l;qy/=l;qz/=l;qw/=l;
  var g=rec.bodies[id].gc,R0=1-2*(qy*qy+qz*qz),R1=2*(qx*qy-qz*qw),R2=2*(qx*qz+qy*qw),R3=2*(qx*qy+qz*qw),R4=1-2*(qx*qx+qz*qz),R5=2*(qy*qz-qx*qw),R6=2*(qx*qz-qy*qw),R7=2*(qy*qz+qx*qw),R8=1-2*(qx*qx+qy*qy);
  out[0]=R0;out[1]=R3;out[2]=R6;out[3]=0;out[4]=R1;out[5]=R4;out[6]=R7;out[7]=0;out[8]=R2;out[9]=R5;out[10]=R8;out[11]=0;
  out[12]=x-(R0*g[0]+R1*g[1]+R2*g[2]);out[13]=y-(R3*g[0]+R4*g[1]+R5*g[2]);out[14]=z-(R6*g[0]+R7*g[1]+R8*g[2]);out[15]=1;return out}
export function kin(rec,id,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,nb=rec.nbMax,o1=(i*nb+id)*KS,o2=((i+1<n?i+1:i)*nb+id)*KS;for(var k=0;k<KS;k++)out[k]=rec.K[o1+k]+(rec.K[o2+k]-rec.K[o1+k])*a;return out}
export function surf(rec,t,out){var n=rec.n,NS=rec.NS,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,W=rec.W,o1=i*NS*8,o2=(i+1<n?i+1:i)*NS*8;
  for(var k=0;k<NS*8;k++){var u=W[o1+k],v=W[o2+k];out[k]=u!==u||v!==v?(a<.5?u:v):u+(v-u)*a}return out}
export function glob(rec,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,o1=i*6,o2=(i+1<n?i+1:i)*6;for(var k=0;k<6;k++)out[k]=rec.G[o1+k]+(rec.G[o2+k]-rec.G[o1+k])*a;return out}
export function alive(rec,id,t){var b=rec.bodies[id];return !!b&&t>=b.t0-1e-6&&(b.t1<0||t<b.t1)}
