// 首頁與戰役頁的網頁樣式，放在 `.pf` 底下。顏色、圓角、按鈕的樣子都用 padkit 那一份，這裡只管排哪裡。
import { palette, RADIUS } from '../../padkit/style.js';
/** @param {{stack: readonly string[]}} type @param {{blind?: boolean, scale?: number}} [o] scale＝字級放大幾倍 */
export function frontCss(type, { blind = false, scale = 1 } = {}) {
  const c = palette(blind), font = type.stack.map((f) => (/^[\w-]+$/.test(f) ? f : `"${f}"`)).join(','), px = (/** @type {number} */ n) => `${Math.round(n * scale * 10) / 10}px`, safe = (/** @type {string} */ s, /** @type {number} */ n) => `max(${n}px,env(safe-area-inset-${s},0px))`;
  return `
.pf{position:absolute;inset:0;z-index:6;overflow:hidden;color:${c.ink};background:linear-gradient(#122531,${c.solid} 70%);font:${px(14)}/1.4 ${font};-webkit-text-size-adjust:none;-webkit-user-select:none;user-select:none;touch-action:manipulation;padding:${safe('top', 8)} ${safe('right', 12)} ${safe('bottom', 12)} ${safe('left', 12)}}
.pf *{box-sizing:border-box}.pf h1,.pf h2,.pf p{margin:0}.pf .pp-b{padding:2px 8px}
.pf-home{display:flex;flex-direction:column;gap:8px;height:100%}
.pf-bar{display:flex;align-items:center;gap:8px;flex:none}.pf-bar h1{flex:1;min-width:0;font-size:${px(18)};letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-big{flex:1 1 auto;min-height:104px;display:flex;align-items:center;gap:16px;width:100%;padding:10px 16px;text-align:left;border:1.5px solid ${c.gold};border-radius:${RADIUS + 3}px;background:${c.soft};color:${c.ink};font:inherit;cursor:pointer;overflow:hidden}
.pf-big>div{flex:1;min-width:0}.pf-big.pic{position:relative;align-items:flex-end}.pf-big.pic>*{position:relative}.pf-big .pf-back{position:absolute;inset:0;z-index:0}.pf-back>*{width:100%;height:100%;object-fit:cover;display:block}.pf-back::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 20%,${c.solid} 88%)}
.pf-sea{background:radial-gradient(60% 46% at 72% 52%,#f3c98a99,transparent),linear-gradient(#20415a 0,#6f8796 40%,#c9a878 53%,#2c5063 53.5%,#16303f 78%)}
.pf-big .pp-cells{flex:none!important;font-size:${px(14)}!important;gap:4px 16px}.pf-big b{display:block;font-size:${px(22)};line-height:1.2}.pf-big i,.pf-card i{font-style:normal;color:${c.gold};font-weight:700}.pf-big small{display:block;color:${c.dim};font-size:${px(13)};margin-top:4px}
.pf-line{display:flex;gap:8px;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;touch-action:pan-x;flex:none;padding-bottom:4px;scrollbar-width:none}.pf-line::-webkit-scrollbar{display:none}
.pf-card{flex:none;width:200px;min-height:104px;padding:7px;display:flex;flex-direction:column;justify-content:space-between;text-align:left;border:1.5px solid ${c.line};border-radius:${RADIUS}px;background:${c.soft};color:${c.ink};font:inherit;cursor:pointer}
.pf-card b{display:block;font-size:${px(15)};line-height:1.25}.pf-card.off{opacity:.55}.pf button:focus-visible{outline:3px solid ${c.gold};outline-offset:1px}
.pf-two{display:grid;grid-template-columns:1fr 1fr;gap:16px;height:100%}.pf-two>div{min-width:0;min-height:0;display:flex;flex-direction:column;gap:8px}
.pf-head{display:flex;gap:8px;flex:none;align-items:center}.pf-head h2{flex:1;min-width:0;font-size:${px(17)};line-height:1.2;overflow:hidden;max-height:44px}.pf-head .pp-pick{flex-wrap:nowrap;overflow-x:auto}
.pf-read{flex:1 1 auto;min-height:0;overflow:auto;touch-action:pan-y;overscroll-behavior:contain;display:flex;flex-direction:column;gap:6px}.pf-read .pp-say{font-size:${px(15)};line-height:1.35}.pf-read ul{margin:0;padding:0;list-style:none;color:${c.dim};font-size:${px(13)}}.pf-read li::before{content:"★ ";color:${c.gold}}
.pf-pic{flex:none;height:min(34%,150px);border:1px solid ${c.line};border-radius:${RADIUS}px;overflow:hidden}.pf-pic img{width:100%;height:100%;object-fit:cover;display:block}
.pf-row{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;flex:none}.pf-row .pp-b{min-width:0;height:44px;overflow:hidden}
.pf-role .pp-b{height:56px}.pf-role .pp-b i{font-size:${px(12)}}.pf-role s{text-decoration:none;color:${c.dim}}.pf-role .on i,.pf-role .on span{color:${c.ink}}.pf-role .on s{color:${c.ink};text-decoration:line-through}.pf-role{grid-auto-columns:minmax(72px,1fr);overflow-x:auto}
.pf-arms .pp-b{height:76px;display:flex;flex-flow:row wrap;justify-content:center;align-content:center;align-items:baseline;gap:1px 6px;padding:2px 6px}.pf-arms .pp-cells{flex-basis:100%;justify-content:center}.pf-arms .pp-b.on::before{content:none}.pf-arms small{font-weight:400;font-size:${px(12)};color:${c.dim}}.pf-arms .on small{color:${c.ink}}.pf-arms .on .pp-cells{justify-self:center;padding:1px 8px;border-radius:6px;background:${c.solid}}.pf-arms .on .pp-cells .dim{opacity:1;color:${c.dim}}.pf-arms .on .pp-cells{flex-basis:auto}
.pf-ramp{display:grid;grid-template-columns:73px 1fr;gap:8px;flex:none}.pf-ramp>.pp-b{height:44px;padding:0 2px;font-size:${px(13)};line-height:1.15;border-style:dashed}.pf-ramp>.pp-b i{font-size:${px(12)}}
.pf-task{flex:none}.pf-task .pp-b{min-width:132px;max-width:200px;height:44px}.pf-ramp .pp-b,.pf-row .pp-b{white-space:nowrap}.pf-go{margin-top:auto}.pf-go .pp-b{height:52px}.pf-go .best{font-size:${px(19)};letter-spacing:.1em}
.pf-say{position:absolute;left:50%;bottom:${safe('bottom', 72)};transform:translateX(-50%);z-index:2;max-width:calc(100% - 24px);padding:8px 14px;border:1.5px solid ${c.gold};border-radius:${RADIUS}px;background:${c.solid};font-weight:700}
`;
}
