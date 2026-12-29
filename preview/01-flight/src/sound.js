// 聲音：引擎、後燃、風切、渦輪、機砲、命中。照經典版的合成法（index.html 4600–4655），不用音檔。
import {P,M,clamp} from './flight.js';
let AX=null,eng,engF,out,gun=null;
export function wake(){if(AX){if(AX.state!=='running'&&!document.hidden)AX.resume().catch(()=>{});return}
  try{AX=new (window.AudioContext||window.webkitAudioContext)();out=AX.createDynamicsCompressor();out.threshold.value=-12;out.ratio.value=8;out.connect(AX.destination);
    const n=AX.sampleRate*2,buf=AX.createBuffer(1,n,AX.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;AX._buf=buf;
    const mk=(type,f,q)=>{const s=AX.createBufferSource();s.buffer=buf;s.loop=true;s.playbackRate.value=.7+Math.random()*.3;const fl=AX.createBiquadFilter();fl.type=type;fl.frequency.value=f;if(q)fl.Q.value=q;const g=AX.createGain();g.gain.value=0;s.connect(fl).connect(g).connect(out);s.start();return[g,fl]};
    [eng,engF]=mk('lowpass',300);AX.rum=mk('lowpass',130)[0];AX.wind=mk('bandpass',950,.7)[0];
    const o=AX.createOscillator(),og=AX.createGain(),of=AX.createBiquadFilter();o.type='sawtooth';og.gain.value=0;of.type='lowpass';of.frequency.value=2500;o.connect(of).connect(og).connect(out);o.start();AX.tur=o;AX.turG=og}catch(e){AX=null}}
function tone(t,dur,type,f,f1,g0){const o=AX.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+dur);const g=AX.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(g0,t+.004);g.gain.exponentialRampToValueAtTime(.0003,t+dur);o.connect(g).connect(out);o.start(t);o.stop(t+dur+.05)}
function nz(t,dur,type,f,q,g0,f1){const s=AX.createBufferSource();s.buffer=AX._buf;const fl=AX.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,t);if(f1)fl.frequency.exponentialRampToValueAtTime(f1,t+dur);if(q)fl.Q.value=q;const g=AX.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(g0,t+.005);g.gain.exponentialRampToValueAtTime(.0003,t+dur);s.connect(fl).connect(g).connect(out);s.start(t,Math.random()*1.5);s.stop(t+dur+.05)}
export function shot(){if(!AX)return;const t=AX.currentTime;if(!gun){const s=AX.createBufferSource();s.buffer=AX._buf;s.loop=true;const lp=AX.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1300;lp.Q.value=.8;const am=AX.createGain();am.gain.value=.55;const lfo=AX.createOscillator();lfo.type='square';lfo.frequency.value=68;const lg=AX.createGain();lg.gain.value=.45;lfo.connect(lg).connect(am.gain);
    const sq=AX.createOscillator();sq.type='sawtooth';sq.frequency.value=68;const sl=AX.createBiquadFilter();sl.type='lowpass';sl.frequency.value=260;const sg=AX.createGain();sg.gain.value=.5;sq.connect(sl).connect(sg).connect(am);const m=AX.createGain();m.gain.value=0;s.connect(lp).connect(am).connect(m).connect(out);s.start(t);lfo.start(t);sq.start(t);gun={m,lp,on:false,last:0}}
  gun.last=t;if(!gun.on){gun.on=true;gun.m.gain.cancelScheduledValues(t);gun.m.gain.setTargetAtTime(.42,t,.012);gun.lp.frequency.setTargetAtTime(1300,t,.02);tone(t,.05,'square',90,50,.25)}}
let hT=0;export function hit(){if(!AX)return;const t=AX.currentTime;if(t<hT)return;hT=t+.07;tone(t,.045,'square',2700,2100,.05)}
export function tap(){if(AX)tone(AX.currentTime,.06,'triangle',900,700,.05)}
export function crash(){if(!AX)return;const t=AX.currentTime;tone(t,1,'sine',95,28,.8);nz(t,1.6,'lowpass',900,0,.7,90)}
export function tick(){if(!AX)return;const run=!M.paused&&P.state==='fly',t=AX.currentTime,th=P.thrEff??P.thrAct,ab=clamp((th-.85)/.15,0,1),qd=.5*1.225*Math.exp(-P.pos.y/8500)*P.V*P.V;
  if(gun&&gun.on&&(t-gun.last>.07||!run)){gun.on=false;gun.m.gain.cancelScheduledValues(t);gun.m.gain.setTargetAtTime(0,t,.045);nz(t,.75,'lowpass',420,0,.16,120);tone(t,.45,'sawtooth',70,30,.035)}
  eng.gain.value=run?.05+.12*P.thrAct:0;engF.frequency.value=300+2600*P.thrAct*P.thrAct;AX.rum.gain.value=run?.35*ab:0;AX.wind.gain.value=run?Math.min(.18,qd/60000*.12)+(P.alpha>.3?.05:0):0;AX.tur.frequency.value=600+900*P.thrAct;AX.turG.gain.value=run?.008+.01*P.thrAct:0}
export const suspend=()=>{if(AX)AX.suspend().catch(()=>{})};
