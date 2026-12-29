// 飛行狀態的存與還原：列出「跨步記住」的每一個欄位。少列一個，test/replay.mjs 的還原測試就會對不上。
import {P,M} from './flight.js';
export const VEC=['pos','vel','w','acc','aim'];                                    // 向量
export const NUM=['thr','thrAct','g','gAvg','V','mach','alpha','beta','bombs','psi','th','simT',  // 機體
  'gear','flaps','hook','brake','at','state','onDeck',
  'abA','pc','pcT','nC','nCT','ps','lastG','negT','ezRel','ezAct','ezX','manCd',    // 駕駛輔助
  'gcas','gcasN','gcasT','gcasH','gcasRT','gcasSay'];
export const OBJ=['hold','man','ovr','gcasB','lsoA','gyF'];                        // 小物件或空
export function save(){const o={q:P.q.toArray(),diff:M.diff};for(const k of VEC)o[k]=P[k].toArray();for(const k of NUM)o[k]=P[k];for(const k of OBJ)o[k]=P[k]?{...P[k]}:P[k];return o}
export function load(o){P.q.fromArray(o.q);M.diff=o.diff;for(const k of VEC)P[k].fromArray(o[k]);for(const k of NUM)P[k]=o[k];for(const k of OBJ)P[k]=o[k]?{...o[k]}:o[k]}
