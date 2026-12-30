// 日軍驅逐艦要用、零件庫原本沒有的零件。寫法同 parts.mjs：尺寸查得到的寫在 refs，其餘是推估。原點與朝向：座的中心、砲口朝 −z。
import { CLOTH, DARK, GLASS, METAL, Shapes } from './kit.mjs';
import { barrel, deg, NAV, part, twin } from './parts.mjs';
const ID = 'https://www.historyofwar.org/Pictures/pictures_akizuki_class_destroyer_plans4.html'; const PHOTO = 'https://commons.wikimedia.org/wiki/File:Fuyuzuki.jpg';
const SEEN = [{ title: '秋月型識別圖（側面加俯視），只看、只量', url: ID, license: '頁面沒寫；推估為美國政府作品' }, { title: '冬月 1944-05-23 右前方，只看、只量', url: PHOTO, license: '維基共享資源頁面標示公有領域' }];
// 前面圓、後面兩角斜切的砲室外形：half 半寬、zf 最前、zb 最後、deep 圓弧多深、bev 後角切多少
const shell = (half, zf, zb, deep, bev, n = 12) => [...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [half * Math.cos(a), zf + deep * (1 - Math.sin(a))]; }), [-half, zb - bev], [-half + bev * 1.1, zb], [half - bev * 1.1, zb], [half, zb - bev]];

// 六五口徑九八式 10 公分連裝高角砲，驅逐艦用的密閉砲塔：前面是圓的，頂上兩道砲縫，比航艦用的高
function gun10() {
  const S = new Shapes(); const [ty, tz] = [1.75, -1.25]; const low = shell(2.3, -3.35, 2.3, 1.9, 1); const top = shell(1.75, -2.1, 1.75, 1.45, 0.75);
  S.cyl('ring', [0, 0, 0], [0, 0.24, 0], 2.15, { seg: 32 }); S.prism('house', low, 0.2, 1.05); S.prism('house', low, 1.05, 1.85); S.prism('house-top', low, 1.85, 2.85, { top }); S.wall('house-seam', low, 1.8, 1.88, 0.05, { closed: true, lod: 0 });
  S.prism('gun-hood', [[0.95, -2.75], [0.95, 0.1], [-0.95, 0.1], [-0.95, -2.75]], 1.9, 3.12, { top: [[0.8, -1.75], [0.8, -0.2], [-0.8, -0.2], [-0.8, -1.75]] });
  S.both(() => { S.box('slot', [0.33, 1.5, -2.72], [0.25, 1.35, 0.5], { pitch: 0.42 }, GLASS); S.box('sight-hood', [1.25, 2.78, -0.75], [0.5, 0.26, 0.62]); S.box('sight-glass', [1.25, 2.84, -1.08], [0.34, 0.14, 0.05], { lod: 0 }, DARK); S.cyl('side-port', [2.26, 1.45, 0.1], [2.35, 1.45, 0.1], 0.17, { seg: 8, lod: 0 }, DARK); S.cyl('side-port', [2.26, 1.45, 0.75], [2.35, 1.45, 0.75], 0.17, { seg: 8, lod: 0 }, DARK); for (const y of [0.45, 0.85, 1.25, 1.65]) S.box('step', [2.33, y, -0.65], [0.12, 0.05, 0.42], { lod: 0 }, METAL); S.box('rear-door', [0.62, 0.35, 2.29], [0.78, 1.4, 0.09], { lod: 0 }, DARK); S.box('roof-vent', [0.85, 2.8, 1.1], [0.42, 0.24, 0.5]); });
  S.cyl('roof-hatch', [0, 2.82, 0.95], [0, 2.94, 0.95], 0.32, { seg: 14 }); S.cyl('grab-rail', [-1.2, 2.96, 1.55], [1.2, 2.96, 1.55], 0.03, { seg: 5, lod: 0 }, METAL); S.both(() => S.cyl('grab-post', [1.2, 2.8, 1.55], [1.2, 2.97, 1.55], 0.03, { seg: 5, lod: 0 }, METAL));
  const gun = () => { const G = new Shapes(); G.cyl('breech', [0, 0, 1], [0, 0, -0.5], 0.21, { seg: 10 }, METAL); G.cyl('jacket', [0, 0, -0.45], [0, 0, -2.7], 0.155, { r1: 0.125, seg: 12 }, METAL); G.cyl('barrel', [0, 0, -2.68], [0, 0, -5.75], 0.118, { r1: 0.084, seg: 12 }, METAL); G.cyl('muzzle', [0, 0, -5.68], [0, 0, -5.79], 0.1, { seg: 12 }, METAL); G.cyl('bore', [0, 0, -5.77], [0, 0, -5.8], 0.052, { seg: 8 }, DARK); G.box('bag', [0, -0.2, -2.05], [0.42, 0.42, 0.5], { taper: 0.2 }, CLOTH); return G.list; };
  return part('jp-100mm-twin-dd', '九八式 10 公分連裝高角砲，驅逐艦用的密閉砲塔。俯仰 −10 到 90 度、每秒 16 度；旋轉每秒 13 度。船上的射界用 arc 另外寫',
    { year: '1942', refs: [{ title: 'NavWeaps：10 cm/65 Type 98', url: 'https://navweaps.com/Weapons/WNJAP_39-65_t98.php', license: NAV }, ...SEEN], dims: [{ item: '砲身全長', value: 6.73, unit: '公尺', conf: '單源' }, { item: '兩砲中心距', value: 0.66, unit: '公尺', conf: '單源' }, { item: '俯仰、轉速', value: '−10 到 90 度；俯仰每秒 16 度、旋轉每秒 11–16 度', unit: '', conf: '單源' }, { item: '初速', value: 1000, unit: '公尺／秒', conf: '單源' }, { item: '砲室寬、長、高', value: '4.6、5.65、3.1', unit: '公尺', conf: '實測，粗略', note: '識別圖量到約 5.0、6.2、3.0 到 3.4；同一張圖的船寬量出來偏大約 6%，所以寬長往下取' }, { item: '砲口離旋轉中心', value: 7.05, unit: '公尺', conf: '實測，粗略', note: '識別圖約 7.5' }, { item: '砲耳高、砲耳在中心前面', value: '1.75、1.25', unit: '公尺', conf: '推估' }] },
    { shapes: S.list, yaw: { min: deg(-180), max: deg(180), rate: deg(13) }, guns: [-0.33, 0.33].map((x) => ({ at: [x, ty, tz], muzzle: [0, 0, -5.8], pitch: { min: deg(-10), max: deg(90), rate: deg(16) }, shapes: gun() })) });
}
// 爆雷：一顆 0.45 公尺粗、0.78 公尺長
const drum = (S, id, [x, y, z], axis = 0) => { const [dx, dz] = axis ? [0, 0.39] : [0.39, 0]; S.cyl(id, [x - dx, y, z - dz], [x + dx, y, z + dz], 0.225, { seg: 10 }, DARK); };
// Y 砲（九四式投射機）：一個座、左右各一根斜管，上面各托一顆爆雷
function thrower() {
  const S = new Shapes(); S.box('bed', [0, 0, 0], [1.5, 0.14, 1.1]); S.cyl('chamber', [0, 0.1, 0], [0, 0.62, 0], 0.24, { seg: 12 }, METAL);
  S.both(() => { S.cyl('tube', [0.05, 0.45, 0], [0.72, 1.12, 0], 0.15, { seg: 10 }, METAL); S.box('cradle', [0.8, 1.12, 0], [0.42, 0.1, 0.62], { roll: 0.78 }, METAL); drum(S, 'charge', [0.98, 1.4, 0], 1); });
  return part('jp-depth-thrower', '爆雷投射機（Y 形，左右各投一顆）。固定不轉；原點＝甲板', { year: '1941', refs: SEEN, dims: [{ item: '外形', value: '座 1.5 × 1.1、高約 1.6', unit: '公尺', conf: '推估', note: '識別圖只看得到艦尾有兩處，細部看不出來' }] }, { shapes: S.list });
}
// 裝填架：一排預備的爆雷，投射機旁邊用
function rack() {
  const S = new Shapes(); for (const z of [-0.95, 0.95]) S.box('frame', [0, 0, z], [0.9, 1.05, 0.08], {}, METAL); for (const x of [-0.4, 0.4]) S.box('beam', [x, 0.08, 0], [0.08, 0.08, 1.9], {}, METAL); for (const [y, zs] of [[0.36, [-0.72, -0.24, 0.24, 0.72]], [0.735, [-0.48, 0, 0.48]]]) for (const z of zs) drum(S, 'charge', [0, y, z]);
  return part('jp-depth-rack', '預備爆雷架，七顆。原點＝甲板，長邊沿前後', { year: '1941', refs: SEEN, dims: [{ item: '外形', value: '0.9 × 2.0 × 1.05', unit: '公尺', conf: '推估' }] }, { shapes: S.list });
}
// 投放軌：兩條往艦艉的軌，一排爆雷滾下去。原點＝軌的中央、甲板高，尾端朝 ＋z
function rails() {
  const S = new Shapes(); const L = 5.4; S.both(() => { S.box('rail', [0.34, 0.3, 0], [0.09, 0.12, L], {}, METAL); S.box('guard', [0.42, 0.72, 0], [0.06, 0.08, L], {}, METAL); for (const z of [-2.5, -1.25, 0, 1.25, 2.5]) S.box('leg', [0.42, -0.02, z], [0.08, 0.78, 0.1], {}, METAL); S.box('lip', [0.34, 0.12, L / 2 + 0.18], [0.09, 0.12, 0.5], { pitch: 0.5 }, METAL); }); for (const z of [-2.5, 0, 2.5]) S.box('tie', [0, 0.02, z], [0.9, 0.08, 0.1], {}, METAL); for (let i = 0; i < 9; i++) drum(S, 'charge', [0, 0.64, 2.35 - i * 0.5]);
  return part('jp-depth-rails', '爆雷投放軌，九顆。原點＝甲板，尾端朝 +z', { year: '1941', refs: SEEN, dims: [{ item: '外形', value: '長 5.4、寬 0.9', unit: '公尺', conf: '推估' }] }, { shapes: S.list });
}
const boat = (id, name, r, L) => () => part(id, `${name}，吊在艇柱上用的（沒有艇架）。原點＝龍骨，艏朝 −z`, { year: '1942', refs: [], dims: [{ item: '長、寬、深', value: `${L}、${r.B}、${r.D}`, unit: '公尺', conf: '推估；驅逐艦帶 7 公尺カッター與 7.5 公尺內火艇是常見的說法，這次沒有查到來源' }] }, { recipe: { make: 'jp-boat', L, cradle: false, ...r } });
// 五〇口徑三年式 12.7 公分連裝，驅逐艦的防盾砲塔。D 型與 C 型外形一樣，只差最大仰角；B 型短一點
const NW127 = { title: 'NavWeaps：12.7 cm/50 3rd Year Type', url: 'https://www.navweaps.com/Weapons/WNJAP_5-50_3ns.php', license: NAV }; const LOOK127 = [{ title: '朝霜 1943-11 右舷、長波 1942-06 左舷，只看、只量', url: 'https://commons.wikimedia.org/wiki/File:Asashimo.jpg', license: '維基共享資源頁面標示公有領域' }, { title: '朝潮型、初春型識別圖（1938），只看、只量', url: 'https://commons.wikimedia.org/wiki/File:Lot-2406-21_(26699365500).jpg', license: '公有領域（美國海軍）' }];
const gun127 = (id, type, min, max, zf, zb) => () => {
  const S = new Shapes(); const [ty, tz, h] = [1.35, zf + 1.65, 2.35]; const plan = (w, f, b, c) => [[w - c, f], [w, f + c * 1.1], [w, b - 0.35], [w - 0.35, b], [-w + 0.35, b], [-w, b - 0.35], [-w, f + c * 1.1], [-w + c, f]]; const low = plan(2.2, zf, zb, 0.75); const top = plan(2.02, zf + 0.75, zb - 0.08, 0.7);
  S.cyl('ring', [0, 0, 0], [0, 0.24, 0], 1.95, { seg: 28 }); S.prism('house', low, 0.2, 1.3); S.prism('house-top', low, 1.3, h - 0.18, { top }); S.prism('roof', top, h - 0.18, h, { top: plan(1.8, zf + 1.05, zb - 0.3, 0.62) }); S.wall('house-seam', low, 1.26, 1.33, 0.05, { closed: true, lod: 0 });
  S.both(() => {
    S.box('slot', [0.45, 1.0, zf + 0.42], [0.42, 1.12, 0.6], { pitch: 0.36 }, DARK); S.box('sight-hood', [1.45, h - 0.04, zf + 1.75], [0.46, 0.26, 0.6]); S.box('sight-glass', [1.45, h + 0.02, zf + 1.44], [0.3, 0.13, 0.05], { lod: 0 }, DARK); S.box('side-door', [2.21, 0.42, zb - 1.15], [0.07, 1.45, 0.78], { lod: 0 }, DARK); for (const y of [0.5, 0.85, 1.2, 1.55]) S.box('step', [2.21, y, zf + 1.9], [0.12, 0.05, 0.42], { lod: 0 }, METAL);
    S.box('rib', [2.2, 0.3, 0.1], [0.08, 1.75, 0.07], { lod: 0 }); S.box('vent', [1, h - 0.03, zb - 1.05], [0.5, 0.2, 0.42]); S.cyl('side-port', [2.18, 1.55, 0.75], [2.25, 1.55, 0.75], 0.15, { seg: 8, lod: 0 }, DARK); S.box('rear-hatch', [0.85, 0.42, zb], [0.72, 1.3, 0.08], { lod: 0 }, DARK); });
  S.cyl('roof-hatch', [0, h - 0.03, zb - 1.5], [0, h + 0.1, zb - 1.5], 0.32, { seg: 14 }); S.wall('roof-gutter', plan(2.06, zf + 0.72, zb - 0.05, 0.7), h - 0.22, h - 0.15, 0.05, { closed: true, lod: 0 });
  const gun = () => { const G = new Shapes(); G.cyl('breech', [0, 0, 0.9], [0, 0, -0.5], 0.23, { seg: 10 }, METAL); G.cyl('jacket', [0, 0, -0.45], [0, 0, -2.55], 0.185, { r1: 0.15, seg: 12 }, METAL); G.cyl('barrel', [0, 0, -2.53], [0, 0, -4.86], 0.138, { r1: 0.105, seg: 12 }, METAL); G.cyl('muzzle', [0, 0, -4.8], [0, 0, -4.9], 0.118, { seg: 12 }, METAL); G.cyl('bore', [0, 0, -4.88], [0, 0, -4.91], 0.064, { seg: 8 }, DARK); G.box('bag', [0, -0.27, -1.75], [0.52, 0.54, 0.6], { taper: 0.24 }, CLOTH); return G.list; };
  return part(id, `五〇口徑三年式 12.7 公分連裝砲，${type} 型，驅逐艦的防盾砲塔。俯仰 ${min} 到 ${max} 度。船上的射界用 arc 另外寫`,
    { year: '1942', refs: [NW127, ...LOOK127], dims: [{ item: '砲身全長', value: 6.48, unit: '公尺', conf: '單源', note: '來源寫 6.483 公尺' }, { item: '砲室寬、長、高', value: `4.4、${Math.round((zb - zf) * 10) / 10}、2.35`, unit: '公尺', conf: '實測，粗略', note: '識別圖量到長 4.4 到 4.9、寬 4.6；照片量到長約 6（有斜）、高 2.2 到 2.6' }, { item: '俯仰範圍', value: `${min}～${max}`, unit: '度', conf: '單源', note: '同一頁把 B、C、D 型分開列' }, { item: '俯仰、轉速', value: '俯仰每秒 6～12 度、旋轉每秒 4～6 度', unit: '', conf: '單源', note: '取上限' }, { item: '旋轉部分重', value: type === 'B' ? 33 : 34, unit: '公噸', conf: '單源，來源自己註明各型不要太當真' }, { item: '兩砲中心距、砲耳高', value: '0.9、1.35', unit: '公尺', conf: '推估' }] },
    { shapes: S.list, yaw: { min: deg(-180), max: deg(180), rate: deg(6) }, guns: [-0.45, 0.45].map((x) => ({ at: [x, ty, tz], muzzle: [0, 0, -4.91], pitch: { min: deg(min), max: deg(max), rate: deg(12) }, shapes: gun() })) });
};
// 九〇式 61 公分三聯裝魚雷管，有防盾。原點＝旋轉座的底，管口朝 −z
function tubes3() {
  const S = new Shapes(); const [r, y, step] = [0.36, 1.0, 0.8]; S.cyl('turntable', [0, 0, 0], [0, 0.3, 0], 1.5, { seg: 24 }); S.box('bed', [0, 0.26, 0.2], [2.5, 0.34, 5.2]);
  const tube = () => { const T = new Shapes(); T.cyl('tube', [0, 0, 4.1], [0, 0, -3.3], r, { seg: 14 }, ['paint', 'paint-matte']); T.cyl('tube-spoon', [0, -0.04, -3.3], [0, -0.04, -4.25], r * 0.96, { seg: 14 }, ['paint', 'paint-matte']); T.cyl('tube-mouth', [0, 0, -4.24], [0, 0, -4.27], r * 0.78, { seg: 12 }, DARK); for (const z of [-2.9, 2.6, 3.95]) T.cyl('tube-band', [0, 0, z - 0.07], [0, 0, z + 0.07], r + 0.05, { seg: 14, lod: 0 }); T.cyl('tube-door', [0, 0, 4.08], [0, 0, 4.28], r + 0.06, { seg: 14 }); T.box('charge-pot', [0, r - 0.04, 3.1], [0.2, 0.3, 0.42], { lod: 0 }); return T.list; };
  for (const x of [-step, 0, step]) S.list.push(...tube().map((q) => ({ ...q, id: `${q.id}${x < 0 ? '-l' : x ? '-r' : ''}`, ...(q.at && { at: [q.at[0] + x, q.at[1] + y, q.at[2]] }), ...(q.from && { from: [q.from[0] + x, q.from[1] + y, q.from[2]], to: [q.to[0] + x, q.to[1] + y, q.to[2]] }) }))); // 固定的管子由架子帶著轉；下面 guns 的 shapes 只是格式要有
  const low = [[1.45, -2.25], [1.8, -1.75], [1.8, 1.5], [1.45, 1.95], [-1.45, 1.95], [-1.8, 1.5], [-1.8, -1.75], [-1.45, -2.25]]; const top = low.map(([x, z]) => [x * 0.86, z * 0.8]); S.prism('shield', low, 0.42, 1.75); S.prism('shield-top', low, 1.75, 2.3, { top });
  S.both(() => { S.box('shield-door', [1.81, 0.62, 0.5], [0.06, 1.1, 0.7], { lod: 0 }, DARK); S.box('sight-hood', [0.75, 2.24, -0.9], [0.45, 0.26, 0.5]); }); S.cyl('hatch', [0, 2.27, 0.6], [0, 2.38, 0.6], 0.3, { seg: 12 });
  return part('jp-61cm-triple-tubes', '九〇式 61 公分三聯裝魚雷發射管，有防盾。放在 turrets，代號 TT1、TT2。轉動範圍要在船上用 arc 限制', { year: '1942', refs: LOOK127.slice(1), dims: [{ item: '九三式魚雷全長、直徑', value: '9.0、0.61', unit: '公尺', conf: '單源，同四聯裝那一座' }, { item: '防盾長、寬、高', value: '4.2、3.6、2.3', unit: '公尺', conf: '實測，粗略', note: '初春型識別圖量到長約 4、寬約 3.7' }, { item: '管長、管距', value: '8.5、0.8', unit: '公尺', conf: '推估' }] }, { shapes: S.list, yaw: { min: deg(-180), max: deg(180), rate: 0.2 }, guns: [-step, 0, step].map((x) => ({ at: [x, y, 0], muzzle: [0, 0, -4.3], fixed: true, shapes: tube() })) });
}
// 25 公釐三聯裝，沒有自帶圍板：圍板由船上的機砲台做，小船用
function triple25() {
  const o = { gap: 0.64, trun: 1.2, len: 2.6, cal: 0.055, base: 0.6 }; const S = twin(new Shapes(), o);
  return part('jp-25mm-triple-open', '25 公釐三聯裝機砲，沒有圍板（圍板寫在船上）。俯仰 −10 到 85 度；轉速 18、俯仰 12 度／秒是有動力的型式，多數靠人力，更慢', { year: '1945', refs: [{ title: 'NavWeaps：25 mm/60 Type 96', url: 'https://www.navweaps.com/Weapons/WNJAP_25mm-60_mg.php', license: NAV }], dims: [{ item: '砲身全長', value: 2.3, unit: '公尺', conf: '單源' }, { item: '其他外形', value: '三管相距 0.32、砲耳高 1.2 公尺', unit: '', conf: '推估，和連裝那一型同一個比例' }] },
    { shapes: S.list, yaw: { min: -3.1416, max: 3.1416, rate: deg(18) }, guns: [-0.32, 0, 0.32].map((x) => ({ at: [x, o.trun, 0], muzzle: [0, 0, -o.len], pitch: { min: deg(-10), max: deg(85), rate: deg(12) }, shapes: barrel(o) })) });
}
export const DD_PARTS = [gun10, triple25, gun127('jp-127mm-twin-dd', 'D', -8, 75, -2.9, 2.45), gun127('jp-127mm-twin-dd-b', 'B', -7, 75, -2.75, 2.05), gun127('jp-127mm-twin-dd-c', 'C', -7, 55, -2.8, 2.35), tubes3, thrower, rack, rails, boat('jp-cutter-7m', '7 公尺カッター，蓋帆布', { kind: 'cutter', B: 2, D: 0.75, cover: true }, 7), boat('jp-launch-7m', '7.5 公尺內火艇，後段蓋帆布', { kind: 'launch', B: 2.1, D: 1.05, cabin: 0.68, cover: true }, 7.5)];
