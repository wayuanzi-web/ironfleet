// 好幾段的路線：核心的 makeRoute() 要的四樣零件。核心不認識補丁、接點與度，這裡先換好再交出去。
// 同一條條件在任務、步驟、選項、帶入、次要戰果裡都換成一樣的字：核心照字認是不是同一件事，差一個字就數到兩格去。
import { CONDITIONS } from './tables/index.js';
import { goalOf, placed, tidy } from './goal.js';
import { condition } from './ready.js';
import { openRun } from './run.js';

/** 條件裡只有範圍、線會寫接點，換成名字就好；每一段各有各的場景，這裡不查在不在，格式檢查會擋 */
const bare = (v) => (typeof v === 'string' && v[0] === '@' ? v.slice(1) : v);
const names = { place: (_kind, v) => bare(v) };
/** 路線問的條件 → 核心用的寫法；沒寫的還是沒寫 */
export const asked = (c, file) => c && condition(tidy(c, file), names);
const orders = (G, file) => G && Object.fromEntries(Object.entries(G).map(([k, g]) => [k, g?.orders ? { ...g, orders: g.orders.map((o) => (o.when ? { ...o, when: asked(o.when, file) } : o)) } : g]));

/** 套好補丁、路線會問到的條件都換好的戰役檔。段裡其他的照檔案的寫法，核心不從這裡拿 */
function resolve(run, campaign) {
  const { file } = openRun(run, campaign, undefined, undefined, true);
  const when = (x) => (x.when ? { ...x, when: asked(x.when, file) } : x);
  return {
    ...file,
    chains: file.chains.map((c) => ({ ...c, steps: c.steps.map(when), ...(c.goal && { goal: orders(c.goal, file) }) })),
    segments: file.segments.map((S) => (S.carry ? { ...S, carry: S.carry.map((c) => (c.count ? { ...c, count: when(c.count) } : c)) } : S)),
    choices: file.choices?.map((c) => ({ ...c, options: c.options.map((o) => (o.showIf ? { ...o, showIf: asked(o.showIf, file) } : o)) })),
    badges: file.badges?.map(when),
  };
}
/**
 * 交給核心 makeRoute() 的零件：`makeRoute(routeParts())`，一頁做一次就好，它自己記得套過的。
 * 做出來的除了給外殼走鏈（nextStep、outlook、redo、settleChain），也整包交給 buildSetup 的 core
 */
export const routeParts = () => ({
  resolve,
  goalOf: (run, campaign) => placed(goalOf(run, openRun(run, campaign, undefined, undefined, true).file), names),
  swap: bare,
  kinds: Object.fromEntries(Object.entries(CONDITIONS).map(([k, c]) => [k, c.hold])),
});
