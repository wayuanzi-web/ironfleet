// 全部零件的顏色、圓角、圖示與網頁樣式，只有這一份。零件和座位都不自己寫顏色。字級在 type.json。
/** 自己、目標、危險、友軍四種顏色各有固定的形狀（MARK），色盲配色只換顏色 */
export const COLORS = {
  ink: '#f3ecd2', dim: '#c4baa0', line: 'rgba(214,200,150,.6)', edge: 'rgba(0,0,0,.85)', face: 'rgba(24,30,26,.56)', panel: 'rgba(12,20,24,.94)', soft: 'rgba(255,255,255,.06)',
  amber: '#e8a23a', gold: '#ffcf7a', olive: '#6f8236', lime: '#c9de86', weapon: '#ffb36b', look: '#9ad0ff', dark: '#1a1306', shade: 'rgba(12,20,24,.42)', deep: 'rgba(12,20,24,.7)', mask: '#000000', fog: '#c8d2d7', solid: '#0c1418',
  own: '#8dff9c', target: '#ffc861', danger: '#ff5a46', ally: '#79bdff', unknown: '#b9c0c4',
};
const BLIND = { own: '#59b2ff', danger: '#ff9a1f', ally: '#e6f1ff', target: '#ffe27a' };
/** @typedef {typeof COLORS} Palette */
/** @param {boolean} [blind] @returns {Palette} */
export const palette = (blind) => (blind ? { ...COLORS, ...BLIND } : COLORS);
/** 顏色之外的第二種表達 */
export const MARK = /** @type {const} */ ({ own: 'circle', target: 'square', danger: 'triangle', ally: 'diamond' });
export const RADIUS = 7;
/** 圖示：24×24 的線 */
export const ICONS = {
  inf: 'M12 12c-2-3-3.8-4.5-6-4.5a4.5 4.5 0 000 9c2.2 0 4-1.500 6-4.5s3.8-4.5 6-4.5a4.5 4.5 0 010 9c-2.2 0-4-1.500-6-4.5z',
  yes: 'M4 13l5 5L20 6', no: 'M6 6l12 12M18 6L6 18', phone: 'M7 3h10v18H7zM11 18h2', drag: 'M12 3v18M3 12h18M12 3l-2 3M12 3l2 3M12 21l-2-3M12 21l2-3M3 12l3-2M3 12l3 2M21 12l-3-2M21 12l-3 2',
};
/** @param {keyof typeof ICONS} name @param {number} [px] */
export const icon = (name, px = 14) => `<svg class="pk-i" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

/** 網頁樣式。放在 `.pk` 底下，不影響外面 @param {{stack: readonly string[]}} type @param {{blind?: boolean, calm?: boolean}} [o] calm＝減少閃光，閃的改成常亮 */
export function css(type, { blind = false, calm = false } = {}) {
  const c = palette(blind);
  const font = type.stack.map((f) => (/^[\w-]+$/.test(f) ? f : `"${f}"`)).join(',');
  const out = `text-shadow:0 0 2px ${c.edge},0 1px 2px ${c.edge},0 0 3px ${c.edge}`;
  return `
.pk{position:absolute;inset:0;isolation:isolate;overflow:hidden;color:${c.ink};font:14px/1.4 ${font};-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-text-size-adjust:none;touch-action:none}
.pk *{box-sizing:border-box}.pk canvas{position:absolute;left:0;top:0;pointer-events:none}
.pk-in{position:absolute;inset:0;touch-action:none}
.pk-safe{position:absolute;visibility:hidden;pointer-events:none;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);top:0;bottom:env(safe-area-inset-bottom,0px)}
.pk-i{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;vertical-align:-2px;filter:drop-shadow(0 0 1px ${c.edge})}
.pk-k{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;pointer-events:none;border:1.5px solid ${c.line};border-radius:${RADIUS}px;background:linear-gradient(180deg,rgba(40,46,40,.5),rgba(16,20,18,.6));line-height:1;white-space:nowrap;${out}}
.pk-k b{font-weight:700}.pk-k i{font-style:normal;font-weight:700;color:${c.gold}}.pk-k i:empty{display:none}
.pk-k.round{border-radius:50%}.pk-k.w{border-color:${c.weapon}}.pk-k.v{border-color:${c.look}}
.pk-k.off{border-color:rgba(214,200,150,.28);background:rgba(16,20,18,.42)}.pk-k.off b,.pk-k.off i{opacity:.62}
.pk-k.none{visibility:hidden}.pk-k.low i{color:${c.danger}}
.pk-k.on{background:linear-gradient(180deg,rgba(111,130,54,.86),rgba(74,88,36,.86));border-color:${c.lime}}
.pk-k.dn{background:rgba(232,162,58,.62);border-color:${c.gold}}
.pk-k.hot{border-color:${c.gold};box-shadow:0 0 0 3px ${c.gold},0 0 12px 3px ${c.amber}}.pk-k.mute{opacity:.4}
.pk-k.now{box-shadow:0 0 0 4px ${c.danger}${calm ? '' : ';animation:pk-now .5s infinite alternate'}}@keyframes pk-now{to{box-shadow:0 0 0 7px ${c.danger}}}
.pk-k::before{content:"";position:absolute;inset:-1.5px;border-radius:inherit;padding:3px;opacity:0;background:conic-gradient(${c.gold} calc(var(--r,0)*1turn),rgba(0,0,0,.5) 0);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.pk-k.load::before{opacity:1}
.pk-k .grip{position:absolute;top:9px;opacity:.75}
.pk-st{position:absolute;border-radius:50%;pointer-events:none;border:2px solid rgba(214,200,150,.42);background:radial-gradient(circle,rgba(20,24,20,.1) 40%,rgba(20,24,20,.34))}
/* 搖桿墊在抬頭顯示底下，不蓋住目標框；放手就淡到幾乎看不見 */.pk-st,.pk-kn.low{z-index:-1}.pk-st.rest,.pk-kn.rest{opacity:.14;transition:opacity .25s}
.pk-kn{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 40% 35%,rgba(239,230,200,.72),rgba(150,140,100,.5));border:1px solid rgba(255,240,200,.7);will-change:transform}
.pk-hm{position:absolute;pointer-events:none;border:1.5px solid ${c.line};border-radius:36px;background:linear-gradient(90deg,rgba(16,20,18,.62),rgba(40,46,40,.3) 50%,rgba(16,20,18,.62))}
.pk-hm::before{content:"";position:absolute;left:50%;top:8px;bottom:8px;width:2px;margin-left:-1px;background:${c.line}}
.pk-sl{position:absolute;pointer-events:none;border:1.5px solid ${c.line};border-radius:${RADIUS}px;background:rgba(16,20,18,.55);overflow:hidden}
.pk-sl u{position:absolute;left:0;right:0;bottom:0;height:100%;transform-origin:bottom;background:linear-gradient(0deg,rgba(111,130,54,.75),rgba(201,222,134,.7))}
.pk-sl s{position:absolute;left:0;right:0;top:0;height:12%;background:rgba(232,120,40,.42);border-bottom:2px solid ${c.amber}}
.pk-sl em{position:absolute;left:0;right:0;height:0;border-top:2px dashed ${c.ink};font:700 12px/1 ${font};text-align:center;padding-top:2px;${out}}.pk-sl em.on{border-top-style:solid;color:${c.lime}}
.pk-sl b{position:absolute;left:0;right:0;bottom:3px;text-align:center;font:700 12px/1 ${font};${out}}
.pk-h{position:absolute;display:flex;align-items:center;justify-content:center;pointer-events:none;border-radius:${RADIUS}px;background:${c.deep};border-left:4px solid ${c.gold};padding:2px 6px;text-align:center;font-weight:700;line-height:1.2;visibility:hidden}
.pk-h.on{visibility:visible}.pk-h.p1{border-color:${c.danger};color:${c.danger};background:${c.panel}}.pk-h.p2{border-color:${c.amber}}.pk-h.p3{border-color:${c.lime}}.pk-h.p4{border-color:${c.line}}
.pk-turn{position:absolute;inset:0;z-index:9;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0b1620;font-size:20px;font-weight:700}.pk.tall .pk-turn{display:flex}.pk-turn svg{transform:rotate(90deg)}
`;
}

/** 面板（設定、暫停、結算、載入、問一題）的網頁樣式，放在 `.pp` 底下。面板不一定在戰鬥裡，所以和 `.pk` 分開
 * @param {{stack: readonly string[]}} type @param {{blind?: boolean, scale?: number}} [o] scale＝字級放大幾倍 */
export function panelCss(type, { blind = false, scale = 1 } = {}) {
  const c = palette(blind);
  const font = type.stack.map((f) => (/^[\w-]+$/.test(f) ? f : `"${f}"`)).join(','), px = (/** @type {number} */ n) => `${Math.round(n * scale * 10) / 10}px`;
  return `
.pp{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;overflow:hidden;color:${c.ink};background:rgba(6,11,14,.62);font:${px(14)}/1.45 ${font};-webkit-text-size-adjust:none;touch-action:manipulation;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
.pp *{box-sizing:border-box}.pp h2,.pp h3,.pp p{margin:0}
.pp-box{display:flex;flex-direction:column;width:min(760px,100%);max-height:100%;background:${c.solid};border:1.5px solid ${c.line};border-radius:${RADIUS + 3}px;overflow:hidden}
.pp.full .pp-box{height:100%}.pp.small .pp-box{width:min(440px,calc(100% - 24px))}
.pp-top{display:flex;align-items:center;gap:10px;padding:6px 8px 6px 14px;border-bottom:1px solid ${c.line};flex:none}
.pp-top h2{font-size:${px(17)};flex:1;min-width:0}.pp-top small{color:${c.dim};font-weight:400;font-size:${px(13)};margin-left:8px}
.pp-mid{overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:10px 14px;flex:1 1 auto;min-height:0}
.pp-foot{display:flex;flex-wrap:wrap;gap:8px;padding:8px;border-top:1px solid ${c.line};flex:none}.pp-foot .pp-b{flex:1 1 0}
.pp-b{min-height:44px;min-width:44px;padding:5px 12px;border:1.5px solid ${c.line};border-radius:${RADIUS}px;background:${c.soft};color:${c.ink};font:700 ${px(14)}/1.2 ${font};cursor:pointer;text-align:center}
.pp-b:active{background:rgba(232,162,58,.5)}.pp-b:focus-visible{outline:3px solid ${c.gold};outline-offset:1px}
.pp-b.best{background:${c.amber};border-color:${c.gold};color:${c.dark}}.pp-b.on{background:${c.olive};border-color:${c.lime}}.pp-b.on::before{content:"✓ "}
.pp-b.off{opacity:.55}.pp-b.bare{border-color:transparent;background:none}.pp-b i{display:block;font-style:normal;font-weight:400;font-size:${px(12)};color:${c.dim}}.pp-b.best i{color:${c.dark}}
.pp-side{display:flex;flex:1 1 auto;min-height:0}.pp-tabs{display:flex;flex-direction:column;gap:4px;padding:6px;border-right:1px solid ${c.line};overflow:auto;touch-action:pan-y;flex:none}.pp-tabs .pp-b{text-align:left;padding:5px 10px}
.pp-tabs .pp-b.on::before{content:none}
.pp-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 0;border-bottom:1px solid rgba(214,200,150,.18)}.pp-row:last-child{border:0}
.pp-row>span{flex:1 1 ${px(150)};min-width:0;font-weight:700}.pp-row>span small{display:block;font-weight:400;color:${c.dim};font-size:${px(12)}}.pp-row>p{flex-basis:100%;color:${c.gold};font-size:${px(13)}}
.pp-pick{display:flex;flex-wrap:wrap;gap:6px}.pp-pick .pp-b{padding:5px 10px}.pp-row.dim{opacity:.5}
.pp-say{font-size:${px(17)};font-weight:700}.pp-dim{color:${c.dim};font-size:${px(13)}}.pp-bad{color:${c.danger}}.pp-good{color:${c.own}}
.pp-stars{display:flex;flex-direction:column;gap:3px;margin:6px 0;padding:0;list-style:none}.pp-stars svg{margin-right:6px}.pp-stars .no{color:${c.dim}}
.pp-big{font-size:${px(26)};letter-spacing:3px;color:${c.gold}}.pp-two{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:flex-start}.pp-two>*{flex:1 1 ${px(230)};min-width:0}
.pp-facts{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:8px 0}.pp-facts dt{color:${c.dim}}.pp-facts dd{margin:0;font-weight:700}
.pp-tag{display:inline-block;border:1px solid ${c.gold};color:${c.gold};border-radius:4px;padding:0 6px;font-size:${px(12)};font-weight:700}
.pp-pic{width:100%;border:1px solid ${c.line};border-radius:${RADIUS}px;overflow:hidden}
.pp-cells{display:inline-grid;grid-auto-flow:column;gap:2px 8px;font-weight:700;white-space:nowrap;line-height:1.3}.pp-cells.grid{grid-template-rows:auto auto}.pp-cells.arms{grid-auto-flow:row}.pp-cells .dim{opacity:.45}.pp-cells span:not(.dim){color:${c.gold}}
.pp-bar{height:12px;border:1.5px solid ${c.line};border-radius:6px;overflow:hidden;margin:8px 0}.pp-bar u{display:block;height:100%;background:${c.olive};transform-origin:left}
.pp-text{width:100%;height:7em;background:${c.mask};color:${c.ink};border:1px solid ${c.line};border-radius:${RADIUS}px;font:12px/1.4 monospace;resize:none;-webkit-user-select:text;user-select:text}
.pp-map{position:relative;overflow:hidden;margin:6px auto;background:${c.deep};border:1px solid ${c.line};border-radius:${RADIUS}px}.pp-map div{position:absolute;border:1px solid ${c.line};border-radius:4px;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.05;font-weight:700;overflow:hidden}.pp-map .round{border-radius:50%}.pp-map .w{border-color:${c.weapon}}.pp-map .v{border-color:${c.look}}.pp-map .lit{background:${c.olive};border-color:${c.lime}}
.pp-count{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;pointer-events:none;font:700 96px/1 ${font};color:${c.gold};text-shadow:0 0 6px ${c.edge},0 0 2px ${c.edge}}
.pp-low{position:absolute;z-index:7;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:calc(100% - 24px);padding:8px 8px 8px 14px;color:${c.ink};background:${c.panel};border:1.5px solid ${c.line};border-radius:${RADIUS + 3}px;font:700 ${px(14)}/1.3 ${font}}
`;
}
