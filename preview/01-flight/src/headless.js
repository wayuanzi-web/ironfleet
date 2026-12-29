// 沒有畫面的 __G：給 Node 測試用，形狀和經典版的測試掛鉤相同
import * as F from './flight.js';import {stepRange,resetRange} from './range.js';
export const run=(sec,fn)=>{const n=Math.round(sec/F.DT);for(let i=0;i<n;i++){if(fn)fn(i*F.DT);F.simStep(F.DT);if(i%2===0)stepRange(F.DT*2)}};
export const G={P:F.P,M:F.M,inp:F.inp,GY:F.GY,trick:F.trick,DT:F.DT,simStep:F.simStep,AC:F.AC,start(m){F.start(m);resetRange()},run};
