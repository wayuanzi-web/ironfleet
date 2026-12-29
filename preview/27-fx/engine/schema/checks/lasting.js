// 要守到收場的任務，武器打完會不會沒事做：只列出，不擋。
import { goalOf, taskOf } from './goals.js';
import { guarded, leaves, argsOf } from '../conds.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function noteLasting(file, report) {
  for (const ch of file.chains) for (const st of ch.steps) {
    const S = file.segments.find((x) => x.id === st.seg);
    if (!S) continue;
    for (const r of st.roles) for (const a of ch.arms) {
      if (!S.roles[r]) continue;
      const R = S.roles[S.roles[r].shareWith ?? r];
      if (!R) continue;
      const g = taskOf(file, S, ch.goal ?? goalOf(S, r), a, r);
      if (!g?.win || !guarded(g.win)) continue;
      const pick = (v) => (isObj(v) && (v.historic || v.breakthrough) ? v[a] : v);
      const dry = [pick(R.onDry) ?? []].flat();
      const p = `segments.${S.id}.roles.${r}`;
      for (const x of dry) {
        if (x.do === 'return' || x.do === 'finish') report.info(`${p}.onDry`, `${a} 的任務要守到收場，彈藥打光卻是 ${x.do}：剩下的時間沒有事做`);
        if (x.do === 'next-unit' && x.lives !== null && !dry.some((y) => y.do === 'resupply')) report.info(`${p}.onDry`, `${a} 的任務要守到收場，換機 ${x.lives} 次也會用完，後面沒有補給`);
      }
      if (!dry.length && pick(R.onPlayerLost)?.do === 'end' && leaves(g.win).some((c) => argsOf(c).group && argsOf(c).atLeast)) report.info(`${p}.onDry`, `${a} 的任務要守到收場，沒寫彈藥打光怎麼辦`);
    }
  }
}
