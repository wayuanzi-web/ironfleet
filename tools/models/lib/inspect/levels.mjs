// 每一級的參考規格與「這一級要有什麼」。數字抄自手冊7「三、五個等級」。規格只列出、不擋。
// 類別：capital 戰艦航母、cruiser 巡洋艦、escort 驅逐艦護航艦、merchant 商船油船、sub 潛艦、craft 登陸艇、lship 登陸艦、single 單引擎機、multi 多引擎機、jet 噴射機、tank 戰車、gun 岸砲牽引砲、building 建物、ordnance 彈藥、person 人物
export const CLASSES = { capital: '戰艦、航母', cruiser: '巡洋艦', escort: '驅逐艦、護航艦', merchant: '商船、油船', sub: '潛艦', craft: '登陸艇', lship: '登陸艦', single: '單引擎飛機', multi: '多引擎飛機', jet: '現代噴射機', tank: '戰車、兩棲車', gun: '岸砲、牽引砲', building: '建物、掩體', ordnance: '彈藥', person: '人物' };
//           [1 級, 2, 3, 4, 5], 近景（瘦身版）
const TRIS = { capital: [[1500, 15000, 40000, 90000, 100000], 220000], cruiser: [[1200, 10000, 25000, 50000, 65000], 150000], escort: [[800, 8000, 15000, 30000, 40000], 110000], merchant: [[600, 6000, 12000, 25000, 40000], 100000], sub: [[500, 5000, 10000, 22000, 35000], 90000], craft: [[300, 2000, 5000, 10000, 20000], 45000], lship: [[300, 5000, 12000, 25000, 45000], null], single: [[500, 5000, 12000, 25000, 60000], null], multi: [[600, 6000, 15000, 35000, 90000], 300000], jet: [[600, 5000, 12000, 36000, 90000], null], tank: [[400, 4000, 8000, 15000, 40000], null], gun: [[200, 2000, 6000, 12000, 25000], null], building: [[100, 800, 3000, 8000, 20000], null], ordnance: [[null, 300, 1000, 2500, 5000], null], person: [[184, 735, 2300, 5600, 12000], null] };
export const SHIPS = ['capital', 'cruiser', 'escort', 'merchant', 'sub', 'craft', 'lship']; export const PLANES = ['single', 'multi', 'jet']; const MB = 1048576;
const DRAWS = (c) => (SHIPS.includes(c) ? [1, 6, 12, 25, 35] : PLANES.includes(c) ? [1, 6, 8, 12, 40] : [1, 4, 6, 10, 20]);
const BYTES = (c) => [0.05, 0.3, 0.5, c === 'capital' ? 1.2 : PLANES.includes(c) ? 0.6 : 1, c === 'capital' ? 1.5 : PLANES.includes(c) ? 2 : 1].map((x) => x * MB);
export const LAST = (c) => (c === 'capital' ? 4500 : SHIPS.includes(c) ? 2000 : PLANES.includes(c) ? 600 : null); // 最遠一層
export const SEGMENTS = (c) => ({ capital: 3, cruiser: 2 })[c] || 1; export const SEGMENT = { tris: 110000, bytes: 2 * MB };
export const MASS = ['escort', 'single', 'multi', 'jet', 'tank', 'gun', 'craft']; // 會很多份一起擺的
export const spec = (cls, level) => ({ tris: TRIS[cls][0][level - 1], close: level === 5 ? TRIS[cls][1] : null, draws: DRAWS(cls)[level - 1], bytes: BYTES(cls)[level - 1] });
// 沒寫類別時照種類與大小猜
export function guess(type, meta, hull = null) {
  const J = Object.keys(meta.joints || {}); const L = meta.size?.z || 0; if (type === 'sub') return 'sub'; if (type === 'ship') return L > 205 ? 'capital' : L > 150 ? 'cruiser' : L > 70 ? 'escort' : L > 40 ? 'lship' : 'craft';
  if (type === 'air' && !hull?.zones?.length && !J.length) return 'ordnance'; if (type === 'air') return J.some((n) => /^nozPet/.test(n)) ? 'jet' : J.filter((n) => /^prop\d/.test(n)).length > 1 ? 'multi' : 'single'; if (type === 'land') return 'tank'; return J.includes('gun') ? 'gun' : 'building';
}
// 命中分區最少幾個、沉沒資料最少幾格。照目標等級
const ZONES = (c) => (SHIPS.includes(c) ? [1, 1, 5, 8, 12] : PLANES.includes(c) ? [1, 1, 5, 8, 12] : ['tank', 'craft'].includes(c) ? [1, 1, 5, 7, 10] : [1, 1, 1, 1, 1]);
// refs.json 裡除了作者、年份以外，還有沒有寫尺寸的出處
const sized = (r) => Boolean(r?.dims || r?.sizes || r?.decide || r?.items);
// x：{ cls, spec, meta, hull, sink, sinkSrc, layers, pieces, outline }。na＝{ 要有的那一項: 為什麼這個模型沒有 }。回傳 [{ level, need, ok, have }]；data＝照目標等級、上線前就要有的
export function needs(x) {
  const out = []; const add = (level, need, ok, have = '', data = false) => out.push({ level, need, ok: Boolean(ok), have: String(have), data }); const { cls, meta, hull, sink } = x; const J = meta.joints || {}; const kind = (k) => Object.values(J).filter((j) => j.kind === k).length; const jn = (re) => Object.keys(J).filter((n) => J[n].kind === 'joint' && re.test(n)); const t = meta.tris || {}; const ship = SHIPS.includes(cls); const air = PLANES.includes(cls); if (['ordnance', 'person'].includes(cls)) { add(3, '三層遠近', t.LOD1 && t.LOD2, Object.keys(t).filter((k) => /^LOD\d$/.test(k)).join('、')); add(4, '主要尺寸有出處', sized(x.refs)); return done(out, x); }
  const lods = Object.keys(t).filter((k) => /^LOD\d$/.test(k)).length; add(2, '兩層遠近', lods >= 2, `${lods} 層`); add(3, '三層遠近', lods >= 3, `${lods} 層`);
  const z = hull?.zones?.length || 0; ZONES(cls).forEach((n, i) => { if (i && n !== ZONES(cls)[i - 1]) add(i + 1, `命中分區至少 ${n} 個`, z >= n, `${z} 個`, true); else if (i === 1) add(2, '有命中分區', z >= 1, `${z} 個`, true); });
  if (ship) {
    const T = jn(/^[TS]\d+$/).length + jn(/^(TT|deckGun)\d+$/).length; const g = jn(/^[TS]\d+g\d$/).length; const armed = ['capital', 'cruiser', 'escort', 'sub'].includes(cls) && !hull?.zones?.some((q) => q.kind === 'flightdeck'); if (armed) { add(3, '主砲塔會轉', T, `${T} 座`); add(4, '砲管會俯仰', g, `${g} 根`); }
    const C = sink?.compartments?.length || 0; const own = x.sinkSrc?.kind === 'own'; add(2, '有沉沒資料', sink, '', true); add(4, '甲板高度圖', sink?.deckMap, '', true); add(4, '剖面由模型切', sink?.stations?.length, `${sink?.stations?.length || 0} 條`, true);
    add(5, '專屬的沉沒資料（不是通用分艙）', own, x.sinkSrc?.kind || '沒有', true); add(5, '進水區至少 18 個', C >= 18, `${C} 個`, true); add(5, '切面至少 5 個', (sink?.cuts?.length || 0) >= 5, `${sink?.cuts?.length || 0} 個`, true); const S = Object.keys(x.sinkSrc?.cases || {}).length; add(5, '沉沒情境至少 4 種', S >= 4, `${S} 種`, true); add(5, '推定的地方有標', (x.sinkSrc?.estimated || []).length, `${(x.sinkSrc?.estimated || []).length} 項`); add(5, '漏油點 leak_', kind('leak'), `${kind('leak')} 個`); add(5, '眼睛位置 eye_', kind('eye'), `${kind('eye')} 個`, true);
    add(5, '舵會動', jn(/^rud/).length, `${jn(/^rud/).length} 片`); add(5, '螺旋槳會轉', jn(/^prop/).length, `${jn(/^prop/).length} 個`);
    add(5, '近景', x.layers.close?.length, `${x.layers.close?.length || 0} 份`); add(5, `近景分 ${SEGMENTS(cls)} 段`, (x.layers.close?.length || 0) >= SEGMENTS(cls), `${x.layers.close?.length || 0} 段`); add(5, '沉沒時材質合併的版本', x.layers.sinking, '管線還不會做');
  } else if (air) {
    const has = (re) => jn(re).length; const surf = [[/^ail[LR]/, 2, '副翼'], [/^(elev|stab)[LR]/, 2, '升降舵'], [/^rud[LR]/, 1, '方向舵']]; for (const [re, n, name] of surf) add(3, `${name}會動`, has(re) >= n, `${has(re)} 片`); if (cls === 'jet') add(5, '噴口會動', has(/^nozPet/), `${has(/^nozPet/)} 片`); else add(3, '螺旋槳會轉', has(/^prop/), `${has(/^prop/)} 個`);
    const n = cls === 'multi' ? 7 : 5; add(3, '斷開的五塊', x.pieces.length >= 5, `${x.pieces.length} 塊`); if (n > 5) add(4, '斷開的七塊', x.pieces.length >= n, `${x.pieces.length} 塊`); add(4, '起落架收放（會停地面或甲板的）', has(/^gear/), `${has(/^gear/)} 組`); add(4, '座艙加駕駛', x.names.has('cockpit'), ''); add(5, '座艙罩會開', has(/^canopy/), ''); add(5, '襟翼會動', has(/^flap/), `${has(/^flap/)} 片`); add(4, '掛點 station_', kind('station'), `${kind('station')} 個`, true); add(5, '眼睛位置 eye_', kind('eye'), `${kind('eye')} 個`, true); add(5, '漏油點 leak_', kind('leak'), `${kind('leak')} 個`);
  } else if (cls === 'tank') { add(3, '砲塔會轉', jn(/^turret/).length, ''); add(4, '砲管會俯仰', jn(/^gun/).length, ''); add(5, '履帶會動', jn(/^track/).length === 2, ''); add(5, '艙蓋會開', jn(/^hatch/).length, ''); add(5, '車長眼睛位置 eye_', kind('eye'), '', true); } else { const c = Object.keys(hull?.chunks || {}).length; const min = [0, 0, 2, 4, 8]; for (const l of [3, 4, 5]) add(l, `倒塌分塊至少 ${min[l - 1]} 塊`, c >= min[l - 1], `${c} 塊`, true); }
  const P = Object.entries(hull?.points || {}); const burn = new Set(P.filter(([n]) => /^(fire|smoke)_/.test(n)).map(([, p]) => p.zone)); const bare = (hull?.zones || []).filter((q) => q.effects?.length && !burn.has(q.zone) && !burn.has(q.parent)).map((q) => q.zone); add(3, '有起火或冒煙的點', burn.size, `${burn.size} 區`); add(4, '每個會壞的分區都有起火或冒煙的點', hull && !bare.length, bare.length ? `少 ${bare.join('、')}` : ''); const mags = (hull?.zones || []).filter((q) => ['magazine', 'fuel'].includes(q.kind)); add(4, '彈藥庫、油槽有爆點 blast_', !mags.length || kind('blast'), `${kind('blast')} 個`);
  add(4, '側影疊圖過關（outline.json）', x.outline === 'ok', x.outline === 'none' ? '還沒有線圖資料' : x.outline === 'ok' ? '' : '沒過'); const own = (x.details || []).length ? x.details.every((d) => d.why && d.src) : x.spec.origin === 'classic' ? sized(x.refs) : true; add(4, '主要尺寸有出處', own); return done(out, x);
}
const done = (out, x) => { for (const n of out) if (!n.ok && x.na?.[n.need]) { n.ok = true; n.na = x.na[n.need]; } return out; };
// 少一項就記低一級：現在做到幾級
export function reached(list) { let l = 1; while (l < 5 && list.filter((n) => n.level === l + 1).every((n) => n.ok)) l++; return l; }
