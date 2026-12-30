// 自製船要用、零件庫原本沒有的零件。只用方塊清單或現成的砲塔做法，不必改建模程式（工具版本不會跟著升）。
// 尺寸：查得到的寫在各零件的 refs.json，其餘是推估。原點與朝向同零件庫：座的中心、砲口朝 −z。
import fs from 'node:fs';
import { DARK, METAL, Shapes, tidy } from './kit.mjs';
const OWN = { author: '本專案（照公開的尺寸數字做的）', license: '自己做的' }; export const deg = (d) => Math.round((d * Math.PI / 180) * 1e4) / 1e4; export const NAV = '查不到（頁面沒有授權說明）；只取數字';
const LIBS = (shapes) => [...new Set(shapes.map((s) => s.lib))].sort();
export const part = (id, note, refs, more) => ({ id, params: tidy({ schema: 1, type: 'ship', note, ...more }), refs: { source: OWN, checked: '2026-12-30', ...refs }, materials: more.shapes ? LIBS(more.shapes) : ['steel-hull', 'paint-matte', 'metal-bare', 'canvas', 'glass'] });

// 五〇口徑三年式二號 20.3 公分連裝，妙高型以後的重巡共用。旋轉部底面是原點；砲座露出甲板的部分由船身做
function gun20() {
  const at = (x) => [x, 1.25, -2.3]; const pitch = { min: deg(-5), max: deg(40), rate: deg(6) };
  return part('jp-20cm-twin', '20.3 公分連裝砲塔。左右各 120 度、每秒 4 度；俯仰 −5 到 40 度、每秒 6 度。砲塔外框推估，見 refs.json。船上的射界用 arc 另外寫',
    { year: '1942', refs: [{ title: 'NavWeaps：20 cm/50 3rd Year Type No. 2', url: 'https://www.navweaps.com/Weapons/WNJAP_8-50_3ns.php', license: NAV }],
      dims: [{ item: '砲身全長', value: 10.31, unit: '公尺', conf: '單源' }, { item: '兩砲中心距', value: 1.9, unit: '公尺', conf: '單源' }, { item: '旋轉部重', value: '166–175', unit: '公噸', conf: '單源' }, { item: '俯仰、轉速', value: '−5 到 40 度；俯仰每秒 6 度、旋轉每秒 4 度', unit: '', conf: '單源' }, { item: '砲室寬、長、高', value: '6.0、8.7、2.6', unit: '公尺', conf: '推估', note: '沒有查到數字，也沒有看過圖；照兩砲中心距與座圈直徑（同頁另一型 5.0–5.7 公尺）估的' }, { item: '砲口離旋轉中心', value: 9.6, unit: '公尺', conf: '推估' }, { item: '砲塔上的測距儀', value: 6, unit: '公尺', conf: '單源', note: '同一頁說改良 D 型這一類帶 6 公尺測距儀；哪幾座真的有裝沒查到，先每座都做' }] },
    { recipe: { make: 'jp-turret', shape: { n: 2, w: 6, rf: 6.6, lf: 3.7, lr: 5, h: 2.6, slope: 1.3, rs: 0.1, barrel: 7.3, gap: 1.9, trunY: 1.25, trunZ: -2.3, trunZ0: -1.1, barbR: 2.75, hood: 0.65 } }, yaw: { min: deg(-120), max: deg(120), rate: deg(4) }, guns: [-0.95, 0.95].map((x) => ({ at: at(x), muzzle: [0, 0, -7.3], pitch })) });
}
// 小口徑連裝：底座、旋轉座、搖架、兩管、彈匣、射手座
export function twin(S, { gap, trun, base = 0.55, wide = 0.8 }) {
  S.cyl('base', [0, 0, 0], [0, 0.12, 0], base + 0.18, { seg: 14 }); S.cyl('pedestal', [0, 0.1, 0], [0, trun - 0.42, 0], base, { r1: base * 0.55, seg: 12 }); S.box('cradle', [0, trun - 0.5, 0.1], [gap + 0.42, 0.72, wide * 1.6]);
  S.both(() => { S.box('seat', [gap / 2 + 0.42, trun - 0.5, 0.45], [0.42, 0.1, 0.5], {}, DARK); S.box('seat-back', [gap / 2 + 0.42, trun - 0.42, 0.7], [0.4, 0.42, 0.06], {}, DARK); S.box('seat-arm', [gap / 2 + 0.2, trun - 0.46, 0.35], [0.24, 0.1, 0.2]); S.cyl('wheel', [gap / 2 + 0.2, trun - 0.05, -0.12], [gap / 2 + 0.26, trun - 0.05, -0.12], 0.2, { seg: 10, lod: 0 }, DARK); });
  S.box('sight-post', [0, trun + 0.2, -0.05], [0.06, 0.42, 0.06], { lod: 0 }, METAL); S.box('sight', [0, trun + 0.6, -0.07], [0.42, 0.05, 0.05], { lod: 0 }, METAL); return S;
}
// 一根砲管：從砲耳算起，跟著俯仰
export const barrel = ({ len, cal }) => { const S = new Shapes(); S.cyl('jacket', [0, 0, -0.1], [0, 0, -0.4 - len * 0.3], cal * 1.7, { seg: 8 }, METAL); S.cyl('barrel', [0, 0, -0.6], [0, 0, -len + 0.25], cal, { seg: 8 }, METAL); S.cyl('flash', [0, 0, -len + 0.3], [0, 0, -len], cal * 1.2, { r1: cal * 1.9, seg: 8 }, METAL); S.box('magazine', [0, 0.16, 0.05], [0.16, 0.36, 0.34], {}, DARK); return S.list; };
const aa = (id, note, refs, o, pitch) => { const S = twin(new Shapes(), o); return part(id, note, refs, { shapes: S.list, yaw: { min: -3.1416, max: 3.1416, rate: deg(o.turn) }, guns: [-o.gap / 2, o.gap / 2].map((x) => ({ at: [x, o.trun, 0], muzzle: [0, 0, -o.len], pitch: { min: deg(pitch[0]), max: deg(pitch[1]), rate: deg(pitch[2]) }, shapes: barrel(o) })) }); };
const mg25 = () => aa('jp-25mm-twin', '25 公釐連裝機砲。俯仰 −10 到 85 度；轉速 18、俯仰 12 度／秒是有動力的型式，多數靠人力，更慢', { year: '1942', refs: [{ title: 'NavWeaps：25 mm/60 Type 96', url: 'https://www.navweaps.com/Weapons/WNJAP_25mm-60_mg.php', license: NAV }], dims: [{ item: '砲身全長', value: 2.3, unit: '公尺', conf: '單源' }, { item: '其他外形', value: '兩管相距 0.5、砲耳高 1.2 公尺', unit: '', conf: '推估，和三聯裝那一型同一個比例' }] }, { gap: 0.5, trun: 1.2, len: 2.6, cal: 0.055, turn: 18 }, [-10, 85, 12]);
const mg13 = () => aa('jp-13mm-twin', '13 公釐連裝機槍，開戰初期裝在艦橋前面。轉速與俯仰推估', { year: '1942', refs: [{ title: 'NavWeaps：13.2 mm/76 Type 93', url: 'https://navweaps.com/Weapons/WNJAP_13mm-76_mg.php', license: NAV }], dims: [{ item: '槍身全長', value: 1.41, unit: '公尺', conf: '單源（同頁另一說 1.597）' }, { item: '其他外形', value: '兩管相距 0.36、槍耳高 1.15 公尺', unit: '', conf: '推估' }] }, { gap: 0.36, trun: 1.15, len: 1.45, cal: 0.035, base: 0.38, wide: 0.55, turn: 30 }, [-15, 85, 20]);
// 折起主翼的零式水偵：機身與浮筒抄 jp-e13a（那一份由 patches/e13a/deck.mjs 產生），外翼換成立起來的一片
function folded(root) {
  const base = JSON.parse(fs.readFileSync(`${root}/packs/pacific/models/parts/jp-e13a/params.json`, 'utf8')); const far = (s) => Math.min(...[...(s.pts || []), ...(s.at ? [s.at] : []), ...(s.from ? [s.from, s.to] : [])].map((p) => Math.abs(p[0]))); const wing = (s) => s.shape === 'prism' && far(s) >= 2.7;
  const S = new Shapes(); const G = ['paint', 'paint-jp-air-green']; const lean = Math.tan(0.14); const rows = [[2.5, 1.4, -0.55], [4.7, 1.12, -0.58], [6, 0.86, -0.61], [6.75, 0.36, -0.62]]; // [高, 半弦長, 前後中心]
  const cut = ([y, half, z]) => { const x = 2.66 - (y - 2.5) * lean; return [[x - 0.1, z - half * 0.92], [x + 0.1, z - half * 0.92], [x + 0.13, z - half * 0.3], [x + 0.03, z + half], [x - 0.03, z + half], [x - 0.13, z - half * 0.3]]; };
  S.both(() => { rows.slice(1).forEach((q, i) => S.prism('folded', cut(rows[i]), rows[i][0], q[0], { top: cut(q) }, G)); });
  return part('jp-e13a-folded', '停放在甲板上、外翼往上折的零式水上偵察機。機身與浮筒同 jp-e13a（從那一份抄，不要手改）；折翼的角度推估。原點＝浮筒底，機首朝 −z', { year: '1942', refs: [{ title: '英文維基：愛知 E13A', url: 'https://en.wikipedia.org/wiki/Aichi_E13A', license: '文字為 CC BY-SA；這裡只取數字' }], dims: [{ item: '翼展（展開）', value: 14.5, unit: '公尺', conf: '多源一致' }, { item: '折起後的寬與折起的角度', value: '5.6 公尺、離垂直 8 度', unit: '', conf: '推估' }] }, { shapes: [...base.shapes.filter((s) => !wing(s)), ...S.list] });
}
// 9 公尺內火艇、後段蓋帆布：和 jp-launch-9m 同一套尺寸；原本那一型後段敞開，舵輪柱沒有接到東西，所以另開一型
const launch = () => part('jp-launch-9m-covered', '9 公尺內火艇，後段蓋帆布，連艇架。原點＝甲板，艏朝 −z', { year: '1942', refs: [], dims: [{ item: '長、寬、深', value: '9.0、2.4、1.2', unit: '公尺', conf: '推估，同 jp-launch-9m' }] }, { recipe: { make: 'jp-boat', kind: 'launch', L: 9, B: 2.4, D: 1.2, cabin: 0.75, cover: true } });
// 四五口徑十年式 12 公分高角砲單裝：油船、貨船、海防艦共用。有輕便的前盾
function gun12() {
  const S = new Shapes(); const trun = 1.75; const base = 0.95; S.cyl('base', [0, 0, 0], [0, 0.18, 0], base, { seg: 18 }); S.cyl('pedestal', [0, 0.16, 0], [0, 0.95, 0], 0.72, { r1: 0.5, seg: 14 }); S.box('carriage', [0, 0.8, 0.15], [1.15, 0.28, 1.5]); S.box('platform', [0, 0.22, 0.75], [2.5, 0.08, 2]);
  S.both(() => { S.box('cheek', [0.42, 1, 0.1], [0.16, 0.95, 0.95], { taper: 0.25 }); S.box('platform-stay', [0.8, 0.28, 0.35], [0.1, 0.6, 0.1], {}, METAL); S.box('seat', [1.02, 0.85, 0.75], [0.4, 0.08, 0.4], {}, DARK); S.cyl('seat-post', [1.02, 0.28, 0.75], [1.02, 0.86, 0.75], 0.05, { seg: 6 }, METAL); S.box('gear', [0.72, 1.1, 0.2], [0.42, 0.4, 0.5]); S.cyl('wheel', [0.94, 1.35, 0.2], [1, 1.35, 0.2], 0.24, { seg: 12, lod: 0 }, DARK); S.box('shield-arm', [0.52, 1.15, -0.55], [0.1, 0.12, 0.75], {}, METAL); S.box('shield', [0.72, 0.75, -0.95], [0.92, 1.75, 0.06], { pitch: 0.12 }); S.box('shield-side', [1.2, 0.75, -0.62], [0.06, 1.6, 0.72], { yaw: -0.18 }); S.box('sight', [0.62, 1.95, -0.2], [0.12, 0.16, 0.5], { lod: 0 }, DARK).box('sight-arm', [0.5, 1.8, -0.15], [0.3, 0.18, 0.12], { lod: 0 }, METAL); });
  const G = new Shapes(); G.cyl('breech', [0, 0, 1.05], [0, 0, 0.2], 0.25, { seg: 12 }, METAL); G.box('sleeve', [0, -0.27, -0.35], [0.5, 0.54, 1.5]); G.cyl('recoil', [0, 0.32, 0.5], [0, 0.32, -1.25], 0.11, { seg: 8 }, METAL); G.cyl('recoil-low', [0, -0.3, 0.4], [0, -0.3, -1], 0.1, { seg: 8 }, METAL); G.cyl('barrel', [0, 0, -0.3], [0, 0, -4.55], 0.155, { r1: 0.095, seg: 12 }, METAL); G.cyl('bore', [0, 0, -4.53], [0, 0, -4.56], 0.062, { seg: 8 }, DARK); G.both(() => G.cyl('trunnion', [0.2, 0, 0], [0.45, 0, 0], 0.13, { seg: 10 }, METAL));
  return part('jp-12cm-ha-single', '四五口徑十年式 12 公分高角砲單裝，有輕便前盾。左右能轉一整圈、每秒 10 度；俯仰 −10 到 75 度、每秒 6.5 度，是有動力的型式，人力的更慢。船上的射界用 arc 另外寫',
    { year: '1942', refs: [{ title: 'NavWeaps：12 cm/45 10th Year Type', url: 'https://navweaps.com/Weapons/WNJAP_47-45_10ns.php', license: NAV }], dims: [{ item: '砲身全長', value: 5.604, unit: '公尺', conf: '單源' }, { item: '單裝砲座重', value: '7.8（B 型）、10.0（B2 型）', unit: '公噸', conf: '單源' }, { item: '俯仰、轉速', value: '−10 到 75 度；俯仰每秒 6.5 度、旋轉每秒 10 度（B2 型）', unit: '', conf: '單源' }, { item: '砲耳高、前盾、底座', value: '砲耳高 1.75、砲口離砲耳 4.55', unit: '公尺', conf: '推估', note: '沒有看過圖；前盾只有「三〇年代起很多單裝砲加了輕便的盾」這一句' }] },
    { shapes: S.list, yaw: { min: deg(-180), max: deg(180), rate: deg(10) }, guns: [{ at: [0, trun, 0], muzzle: [0, 0, -4.55], pitch: { min: deg(-10), max: deg(75), rate: deg(6.5) }, shapes: G.list }] });
}
export const PARTS = [gun20, gun12, mg25, mg13, folded, launch];
export const partFiles = (root, list = PARTS) => list.map((f) => f(root)).map(({ id, params, refs, materials }) => ({ dir: `packs/pacific/models/parts/${id}`, files: { 'params.json': { ...params, note: `自動產生，不要手改：tools/models/patches/ship/${list === PARTS ? 'parts' : 'dd-parts'}.mjs。${params.note}` }, 'spec.json': { id, schema: 1, level: 5, origin: 'own', materials }, 'refs.json': refs } }));
