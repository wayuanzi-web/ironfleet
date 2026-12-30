// 模型資料格式的檢查。欄位表是正本；白話說明在 docs/howto/models/format.md。
// 寫法：'!'＝必填；型別 str int num bool obj arr any、id 代號、pid 可帶包名的代號、v3 三個數字、n2 兩個數字；'?null' 可以是 null
import { MATERIALS } from './names.mjs';
export const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/; const PID = /^([a-z0-9_]+\.)?[a-z0-9]+(-[a-z0-9]+)*$/; const isN = (v) => typeof v === 'number' && Number.isFinite(v);
// 分區的種類與後果的字，照設計書二第 3 節
export const ZONE_KINDS = new Set('turret aa magazine engine rudder bridge funnel hangar flightdeck catapult radar hull wing tail cockpit fuel track runway wall building'.split(' ')); export const EFFECTS = new Set('power rudder firecontrol flightdeck radar speed guns crew flood'.split(' ')); // 分區是什麼做的（打中時的火花、塵土查它），照設計書二
export const ZONE_MATS = new Set('steel wood concrete sand coral soil mud rock grass fuel'.split(' ')); const STATES = new Set(['hangar', 'parked', 'cargo', 'power']);
const T = {
  str: (v) => typeof v === 'string', text: (v) => typeof v === 'string' && v.trim() !== '', int: Number.isInteger, num: isN, bool: (v) => typeof v === 'boolean', any: () => true,
  fxword: (v) => (typeof v === 'string' ? EFFECTS.has(v) : v !== null && typeof v === 'object' && Object.keys(v).length === 1 && EFFECTS.has(Object.keys(v)[0]) && isN(Object.values(v)[0])), zkind: (v) => ZONE_KINDS.has(v), zmat: (v) => ZONE_MATS.has(v), armor: (v) => (isN(v) && v >= 0) || (v !== null && typeof v === 'object' && Object.keys(v).sort().join() === 'front,rear,side,top' && Object.values(v).every((x) => isN(x) && x >= 0)),
  obj: (v) => v !== null && typeof v === 'object' && !Array.isArray(v), arr: Array.isArray, id: (v) => typeof v === 'string' && ID.test(v), pid: (v) => typeof v === 'string' && PID.test(v),
  v3: (v) => Array.isArray(v) && v.length === 3 && v.every(isN), n2: (v) => Array.isArray(v) && v.length === 2 && v.every(isN) && v[0] <= v[1], frac: (v) => isN(v) && v >= 0 && v <= 1, pos: (v) => isN(v) && v > 0, wh: (v) => Array.isArray(v) && v.length === 2 && v.every((x) => isN(x) && x > 0), nn: (v) => isN(v) && v >= 0,
  at: (v) => Array.isArray(v) && v.length === 3 && isN(v[0]) && isN(v[2]) && (isN(v[1]) || /^deck([+-]\d+(\.\d+)?)?$/.test(v[1])), node: (v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(v), mat: (v) => MATERIALS.has(v), level: (v) => Number.isInteger(v) && v >= 1 && v <= 5,
};
const NAME = { str: '字串', text: '不是空白的字串', int: '整數', num: '數字', bool: '真假值', obj: '物件', arr: '清單', id: '小寫代號', pid: '代號（可帶包名）', v3: '三個數字', n2: '[最小, 最大]', frac: '0–1', wh: '[寬, 高]，公尺，都大於 0', pos: '大於 0 的數字', nn: '0 以上的數字', at: '[x, y 或 "deck+1.5", z]', node: '節點名稱', mat: `材質（${[...MATERIALS].join('、')}）`, level: '1–5 的整數', fxword: `後果（${[...EFFECTS].join('、')}，或 {"speed": 0.5}）`, zkind: `分區種類（${[...ZONE_KINDS].join('、')}）`, zmat: `${[...ZONE_MATS].join('、')} 其中一個`, armor: '毫米數字，或 {front, side, rear, top}' };
export function check(v, shape, where, bad = []) {
  if (typeof shape === 'string') {
    const nul = shape.endsWith('?null'); const t = shape.replace('?null', '').replace(/^!/, ''); if (nul && v === null) return bad;
    if (t.includes('|')) { if (!t.split('|').includes(v)) bad.push(`${where} 要是 ${t.split('|').join('、')} 其中一個`); } else if (!T[t](v)) bad.push(`${where} 要是${NAME[t]}`);
    return bad;
  }
  if (Array.isArray(shape)) { if (!Array.isArray(v)) bad.push(`${where} 要是清單`); else v.forEach((x, i) => check(x, shape[0], `${where}[${x?.id ?? x?.zone ?? i}]`, bad)); return bad; }
  if (!T.obj(v)) { bad.push(`${where} 要是物件`); return bad; }
  const { '*': rest, _open: open, ...own } = shape;
  for (const [k, s] of Object.entries(own)) { const must = s?.must || (typeof s === 'string' && s.startsWith('!')); if (v[k] === undefined) { if (must) bad.push(`${where} 少了 ${k}`); } else check(v[k], s?.must || s, `${where}.${k}`, bad); }
  for (const k of Object.keys(v)) if (!(k in own)) { if (rest) check(v[k], rest, `${where}.${k}`, bad); else if (!open) bad.push(`${where} 有不認得的欄位 ${k}`); }
  return bad;
}
const must = (s) => ({ must: s });
const FLAGS = { bakedMarks: 'bool', bakedParts: 'bool', bakedMounts: 'bool', vertexPaint: 'bool', noHull: 'bool', proxy: 'bool' };
const LOOKS = { grime: 'nn', seams: 'nn', deck: 'wood|steel|linoleum|own', deckTint: ['num'], windows: [['num']], windowPitch: ['num'], ports: [{ z: '!n2', y: '!num', every: '!pos', r: '!pos', at: 'num', open: 'bool' }], steelEnds: 'n2', joint: 'num', cable: 'nn', soot: { top: '!num', half: '!nn', z: '!n2' } };
const LIMIT = { min: 'num', max: 'num', rate: 'nn' }; const SHAPES = [{ shape: '!box|cylinder|deckhouse|prism|wall|loft', rings: ['arr'], mirror: 'bool', y0: 'num', y1: 'num', pts: ['arr'], top: ['arr'], tops: ['num'], shift: ['num'], round: 'pos', topRound: 'pos', t: 'pos', closed: 'bool', yaw: 'num', pitch: 'num', roll: 'num', mat: 'mat', lib: 'id', at: 'v3', size: 'v3', taper: 'num', from: 'v3', to: 'v3', r: 'pos', r1: 'nn', seg: 'int', lod: 'int', id: 'id' }];
// 上層構造（軍艦樣板）：每一格的意思在 docs/howto/models/format.md
const LIST = ['arr']; const SUPER = {
  plats: [{ y: '!num', pts: must(['arr']) }], searchlights: { x: '!pos', z: '!arr', y: 'num' }, ladders: LIST, directors: ['v3'],
  bridge: { make: '!id', z: 'num', body: must(LIST), walkways: '!arr', bridgeY: '!num', wingY: 'num', cmdY: '!num', cmd: '!v3', dir: '!arr', hood: '!arr', rf: '!pos', rfY: '!num', rfZ: '!num', wing: '!pos', yard: 'pos', zflagX: 'num', rearPlat: { y: '!num', extra: '!num' }, bands: LIST, glaze: LIST, glassAlpha: 'frac', glazeShade: 'frac', radar22: 'arr', tubs: LIST, trunks: LIST, ladderZ: 'arr', doors: LIST, cables: LIST, portY: 'arr', portZ: 'arr', post: 'arr' },
  funnels: [{ z: '!num', y0: '!num', y1: '!num', rake: '!num', w0: '!pos', l0: '!pos', w1: '!pos', l1: '!pos', flare: 'nn', capSlope: 'num', whistleT: 'frac', pipes: 'arr', rearHood: 'bool' }],
  masts: [{ z: '!num', y0: '!num', y1: '!num', zt: '!num', scale: 'pos', gaff: 'v3', blackFrom: 'num', radar13: 'any', r: 'pos', legX: 'pos', legZ: 'num', legY: 'num', struts: LIST, strutYard: 'pos', strutTies: LIST, boom: LIST }],
  aft: { z: '!num', y0: '!num', y1: '!num', rf: '!pos' },
};
const ZONE = { zone: '!node', shape: '!box|sphere|capsule|section', at: 'at', size: 'v3', r: 'pos', to: 'v3', z0: 'num', z1: 'num', y0: 'num', y1: 'num', frac: 'bool', parent: 'node?null' };
const POINT = { at: '!at', dir: 'v3', sizeM: 'pos', zone: 'node' };
export const ANCHORS = { zones: [ZONE], points: { '*': POINT }, chunks: { '*': { zone: '!node', nodes: must(['node']), pivot: 'v3', fall: 'v3', shapes: SHAPES } }, eyes: { '*': { at: '!at', dir: 'v3' } }, marks: { '*': { at: '!at', dir: '!v3', up: 'v3', size: must(['pos']) } }, kits: { '*': { at: '!at', dir: 'v3' } },
  hardpoints: { '*': { at: '!at', dir: 'v3', kinds: must(['id']), maxKg: 'pos' } }, muzzles: { '*': { at: '!at', dir: 'v3', joint: 'node' } }, cuts: 'arr', closeCuts: ['num'], layout: 'obj',
  // 破口樣板與會掉的零件：意思與寫法在 docs/howto/models/format.md
  breaches: { '*': { zone: '!node', at: '!at', size: '!wh', dir: 'v3', look: 'hole|tear|peel|bullets', when: 'frac', deepM: 'pos' } },
  drops: { '*': { zone: '!node', nodes: ['node'], mounts: ['str'], items: ['id'], pick: [{ x: 'n2', y: 'n2', z: 'n2' }], on: ['node'], when: 'frac', pivot: 'at', fall: 'v3', floats: 'bool', kg: 'pos' } } };
const MOUNT = { id: '!id', part: '!pid', at: '!at', yaw: 'num', arc: 'n2', zone: 'node', magazine: 'str?null' };
const DETAIL = { id: '!id', part: '!pid', at: '!at', yaw: 'num', scale: 'pos', why: '!text', src: '!text', conf: '!text', size: 'num' };
// 差分的 add：to 說加到哪裡，欄位就照那一種驗。沒寫 to 是細節零件
const ADD = { detail: { to: 'str', ...DETAIL }, mounts: { to: 'str', ...MOUNT }, turrets: { to: 'str', ...MOUNT, id: '!node' } };
// 經典版修補清單的每一步有哪些格
const STEP = { rename: { node: '!node', to: '!node' }, drop: { node: '!node' }, extras: { node: '!node', set: 'obj', remove: ['str'] }, material: { from: '!text', to: '!mat', lib: 'id', node: 'node' }, joint: { node: '!node', to: 'node', at: 'v3', axis: 'v3', min: '!num', max: '!num', rate: 'nn', slide: 'bool' }, merge: { nodes: must(['node']), to: '!node' }, split: { node: '!node', by: 'material|plane|lump', into: '!obj', keep: 'node', cap: 'mat', maxOpen: 'int' },
  part: { part: '!pid', nodes: ['node'], closeNodes: ['node'], swap: 'str', mounts: [{ id: '!id', at: 'v3', yaw: 'num', arc: 'n2', zone: 'node', magazine: 'str?null', muzzles: ['v3'] }] }, anchors: { on: ['node'], ...ANCHORS }, include: { model: '!pid', nodes: must(['node']), under: 'node' }, unmount: { ids: must(['id']) }, far: { lods: must(['int']), one: 'bool' }, move: { node: '!node', by: '!v3', pick: ['obj'] } };
const STEPS = { do: '!rename|merge|split|part|anchors|material|joint|drop|include|extras|unmount|far|move', why: '!text', _open: true };
// 船殼的可選模組（樣板 warship 用；位置是公尺，z 往艦艉為正）。沒寫的格子照船長補預設值，見 templates/ship_hull.py 的 defaults
const SPACING = { bow: must([['num']]), mid: '!pos', stern: must([['num']]) };
const PAIRS = [['num']]; const ENDS = 'arr';
const BOW = { scale: 'pos', crest: { d: '!pos', dy: '!num', proud: 'nn', base: 'pos' }, bulwark: must({ h0: '!pos', h1: '!pos', xEnd: '!pos', t: '!pos', lean: '!num', chockX: '!pos', chockW: '!pos', chockH: '!pos', chockDy: '!num', gable: 'arr', ringTube: '!pos', ringOut: '!num' }),
  hawse: must({ z: '!num', dy: '!num', deckZ: '!num', deckX: '!pos', lensL: '!pos', lensW: '!pos', lensH: '!pos', r: '!pos', bell: 'pos' }), anchor: must({ _open: true, out: 'num', fluke: 'num' }), bolster: { w: '!pos', h: '!pos', t: '!pos', up: '!num' },
  chain: must(PAIRS), stopperZ: '!num', lash: { z: '!num', to: must(PAIRS) }, gypsy: '!v3', navel: must(['num']), capstan: must(['num']), jack: must({ z: '!num', h: '!pos', strutX: '!pos', strutDy: '!pos' }), bitts: must(LIST), cover: ['num'], skylights: PAIRS, coils: PAIRS, stemHole: { dy: '!num', r: '!pos', rim: '!pos' }, bead: { z1: '!num', r: '!pos', dy: '!num' } };
const FITTINGS = { bitts: ['num'], bittsClose: ['num'], vents: PAIRS, ventsClose: PAIRS, chocks: ['num'], hatches: PAIRS, gangways: ['num'], gangwayY: 'num', clutter: LIST, railFrom: 'num', railTo: 'num', rafts: PAIRS, gunDirectors: PAIRS, ladders: LIST, wires: [{ from: must(ENDS), to: must(ENDS), sag: 'nn', both: 'bool' }] };
const HULL = { camber: '!nn', bow: { zWL: 'num', stemTo: 'num', to: 'num', dp: 'nn', rt: 'nn', re: 'pos', ry0: 'nn', ry: 'pos', sg: 'nn', sl: 'pos', zf1: 'num' }, bulb: { z0: '!num', z1: '!num', y: '!num', r: '!pos', nose: 'pos', up: 'pos', down: 'nn', wide: 'pos', join: 'num', neck: ['num'] },
  belt: { z0: '!num', z1: '!num', y0: '!num', y1: '!num', depth: '!nn' }, bulge: { z0: '!num', z1: '!num', y0: '!num', y1: '!num', depth: '!nn' }, foredeck: { side: '!num', center: '!num', half: '!pos', to: '!num' }, portholes: [['num']], spacing: { game: must(SPACING), close: must(SPACING) } };
const SOURCE = { author: '!text', license: '!text', licenseUrl: 'str?null', changes: 'str', classic: { file: '!text', commit: '!text' } };
export const F = {
  spec: { id: '!id', schema: '!int', kind: 'model|scene', level: '!level', targetLevel: 'level', origin: 'own|classic', template: 'id?null', parts: ['pid'], materials: ['id'], extends: 'pid?null', hullFrom: 'pid?null', libPin: 'str?null', flags: FLAGS, renames: { '*': 'node' } },
  params: { schema: '!int', type: '!ship|sub|air|land|fixed', dims: must({ _open: true, length: '!pos', deckLib: 'id', deckColor: 'id', steelColor: 'id', bottom: { color: '!id', to: 'num', line: { color: '!id', to: '!num' } } }), stations: [{ z: '!num', deck: '!nn', wl: '!nn', deckY: '!num', keelY: '!num', flat: 'nn', n: 'pos' }], hull: HULL, bow: BOW, fittings: FITTINGS, super: SUPER, blocks: SHAPES, joints: [{ id: '!node', at: '!at', axis: '!v3', ...LIMIT, slide: 'bool', shapes: SHAPES, parent: 'node' }], turrets: [{ ...MOUNT, id: '!node' }], mounts: [MOUNT], ...ANCHORS, lods: ['int'], groundY: 'num' },
  part: { schema: '!int', type: 'ship|air|sub|land|fixed', shapes: SHAPES, recipe: { _open: true, make: '!id', look: { '*': 'id' } }, yaw: LIMIT, guns: [{ at: '!v3', shapes: SHAPES, muzzle: '!v3', pitch: LIMIT, fixed: 'bool' }], note: 'str' },
  clips: { schema: '!int', note: 'str', bones: must([{ id: '!id', parent: '!int', rest: '!v3' }]), parts: must([{ id: '!id', color: '!v3' }]), optional: ['id'], clips: must([{ id: '!id', frames: must([{ o: '!v3', b: must({ '*': 'v3' }) }]) }]) },
  detail: [DETAIL],
  variant: { add: [{ to: 'detail|mounts|turrets', _open: true }], remove: ['str'], replace: { '*': 'str' }, move: { '*': 'v3' }, params: 'obj', steps: [STEPS], closeSteps: [STEPS], wreckSteps: [STEPS] },
  patch: { schema: '!int', from: must({ file: '!text', commit: '!text', close: 'str', wreck: 'str', make: 'id', with: 'obj', made: 'str' }), type: '!ship|sub|air|land|fixed', groundY: 'num', steps: must([STEPS]), closeSteps: [STEPS], wreckSteps: [STEPS], closeCuts: ['num'] },
  zonesSrc: { schema: '!int', zones: must([{ zone: '!node', kind: '!zkind', hp: '!pos', effects: ['fxword'], recoverSec: 'nn', suppress: 'nn?null', armorMm: 'armor', needsPower: 'bool', fire: 'frac', repairSec: 'nn?null', fuel: 'nn', whenState: [{ if: '!obj', fuel: 'nn', chain: ['node'], delaySec: 'n2' }], mat: 'zmat', parent: 'node?null', fx: 'obj', manual: 'bool', shape: 'any' }]), aimCells: { bow: must(['num']), mid: must(['num']), stern: must(['num']) }, aimScatterM: 'pos', arcs: { '*': 'n2' }, manualFingerprint: 'str', estimated: ['str'], look: LOOKS },
  sinkSrc: { schema: '!int', kind: 'own|generic', estimated: must(['str']), massT: '!pos', gmM: '!pos', rollSec: '!pos', draftM: 'pos', levels: ['num'], sections: 'any', sectionsAt: ['num'],
    compartments: must([{ id: '!node', name: 'str', z0: '!num', z1: '!num', side: '!C|P|S', y0: '!num', y1: '!num', volM3: 'pos', perm: '!frac', xM: 'num', capT: 'pos', to: must(['node']) }]), cuts: must(['num']), segments: 'arr', turrets: 'arr', weights: must([{ z0: '!num', z1: '!num', tons: '!pos' }]), spotWeights: [{ z: '!num', tons: '!pos' }],
    magazines: must([{ id: '!node', z0: '!num', z1: '!num', turret: 'str?null', tons: '!pos', kind: 'str' }]), tanks: [{ id: '!node', z0: '!num', z1: '!num', side: 'C|P|S', tons: '!pos', kind: 'str' }], openings: must({ '*': 'arr' }),
    floodT: 'pos', capsizeDeg: 'pos', holdSec: 'nn', clockScale: '!pos', counterFloodMaxM3: '!nn', innerBreach: '!frac', burnPumpSec: 'nn', magazine: { direct: 'bool', igniteBy: ['str'], directHits: 'int', fuseSec: 'nn', fire: 'bool', burnSec: 'nn', capsize: 'bool', tiltDeg: 'num' }, classify: 'obj', physics: 'obj', knobs: { '*': 'num' }, cases: 'any', deckCellM: 'pos' },
  palette: { schema: '!int', note: 'str', sources: must({ '*': { title: '!text', url: '!text', license: '!text' } }), paints: must([{ id: '!id', name: '!text', srgb: must(['int']), basis: '!text', src: must(['str']), conf: '!高|中|低', use: '!text' }]) },
  material: { id: '!id', schema: '!int', name: '!text', kind: '!mat', base: 'id', tileM: '!pos', px: '!int', normalScale: 'nn', color: must(['num']), rough: must(['num']), metal: '!frac', env: 'nn', layers: must([{ do: '!noise|seams|planks|strips|dots|weave|grit|cracks|blades', _open: true }]), license: '!text', source: '!text' },
  source: SOURCE,
};
// 方塊清單裡每一種形狀自己要寫的格
const flat = (l) => Array.isArray(l) && l.every((p) => Array.isArray(p) && p.length === 2 && p.every(isN));
function shapeErrors(list, where) {
  const bad = []; for (const b of list || []) {
    const say = (t) => bad.push(`${where}：${{ box: '方塊', cylinder: '圓柱', deckhouse: '甲板室', prism: '柱', wall: '板牆', loft: '放樣' }[b.shape]} ${b.id ?? ''} ${t}`); const high = isN(b.y0) && (b.tops ? b.tops.length === b.pts?.length && b.tops.every((y) => y > b.y0) : isN(b.y1) && b.y1 > b.y0);
    if (b.shape === 'box' && !(b.at && b.size)) say('要寫 at、size'); if (b.shape === 'cylinder' && !(b.from && b.to && b.r)) say('要寫 from、to、r');
    if (b.shape === 'deckhouse' && !(isN(b.y0) && isN(b.y1) && b.y1 > b.y0 && flat(b.pts) && b.pts.length > 1 && b.pts.every((p, i, a) => p[0] >= 0 && (!i || p[1] > a[i - 1][1])))) say('要寫 y0、y1（上面比下面高）與 pts（右舷外形 [x, z]，由前往後，至少兩點）');
    if (b.shape === 'prism' && !(high && flat(b.pts) && b.pts.length > 2 && (!b.top || (flat(b.top) && b.top.length === b.pts.length)))) say('要寫 y0、y1（或 tops：每一點的頂高）與 pts（外形 [x, z]，至少三點）；top 的點數要和 pts 一樣');
    if (b.shape === 'wall' && !(high && b.t && flat(b.pts) && b.pts.length > (b.closed ? 2 : 1))) say('要寫 y0、y1（或 tops：每一點的頂高）、t（板厚）與 pts（[x, z]，至少兩點，圍一圈至少三點）');
    if (b.shape === 'loft') { const R = b.rings || []; const n = Math.max(0, ...R.map((q) => q.length)); if (R.length < 2 || n < 3 || !R.every((q) => q.every((p) => Array.isArray(p) && p.length === 3 && p.every(isN)))) say('要寫 rings（由頭到尾至少兩圈，每一圈至少三個點 [x, y, z]）'); else if (!R.every((q, i) => q.length === n || (q.length === 1 && (i === 0 || i === R.length - 1)))) say(`每一圈的點數要一樣（最多的有 ${n} 點）；只有頭尾可以只寫一點，收成尖的`); }
    if (b.shape !== 'loft' && (b.rings || b.mirror !== undefined)) say('不能寫 rings、mirror，只有 loft 用得到');
    if (b.round && b.tops) say('倒圓（round）以後點數會變，不能同時寫 tops'); if (b.shift && b.shift.length !== 2) say('的 shift 要是 [x, z]'); if (b.shape !== 'box' && (b.yaw || b.pitch || b.roll)) say('不能寫 yaw、pitch、roll，只有方塊可以轉');
  } return bad;
}
// 材質微調（hull.json 的 look）：欄位和 engine/base/look/body.js 的 LookNotes 一樣。畫面一次只畫得下 4 段窗、3 排舷窗，多寫的會不見，所以擋下來
function lookErrors(k, where) {
  const bad = []; const say = (t) => bad.push(`${where} 的 look ${t}`); const list = (v, n) => Array.isArray(v) && v.length === n && v.every(isN); const rise = ([a, b]) => a < b;
  if (k.grime > 1.5) say('的 grime 要在 0 到 1.5 之間'); if (k.deckTint && !(k.deckTint.length === 3 && k.deckTint.every((x) => x >= 0))) say('的 deckTint 要是三個 0 以上的數（紅、綠、藍各乘多少）');
  if (k.windows?.length > 4) say(`的 windows 最多 4 段，現在 ${k.windows.length} 段`); (k.windows || []).forEach((w, i) => { if (!(list(w, 4) && rise(w) && rise(w.slice(2)))) say(`的 windows 第 ${i + 1} 段要是 [低, 高, 前, 後]，低比高小、前比後小（艦艏是負的）`); });
  if (k.windowPitch && !(list(k.windowPitch, 2) && k.windowPitch[1] >= 0 && k.windowPitch[1] * 2 < k.windowPitch[0])) say('的 windowPitch 要是 [一格多寬, 窗框半寬]，兩邊的框加起來要比一格窄');
  if (k.ports?.length > 3) say(`的 ports 最多 3 排，現在 ${k.ports.length} 排`); (k.ports || []).forEach((q, i) => { if (!rise(q.z)) say(`的 ports 第 ${i + 1} 排的 z 前後不可以一樣`); if (q.r * 2 >= q.every) say(`的 ports 第 ${i + 1} 排的窗比間隔還大`); });
  return bad;
}
// 破口與會掉的零件：代號、要寫齊的格。imported＝經典版匯入的，細節零件沒有代號可以指
function wearErrors(A, where) {
  const bad = []; const name = (id, what) => { if (!/^[a-z0-9_]+$/.test(id)) bad.push(`${where} 的${what} ${id} 名稱只准小寫英文、數字、底線`); }; const len = (v) => Math.hypot(...(v || [1]));
  for (const [id, x] of Object.entries(A.breaches || {})) { name(id, '破口'); const say = (t) => bad.push(`${where} 的破口 ${id} ${t}`); if (x.when === 0) say('的 when 要大於 0'); if (!len(x.dir)) say('的 dir 不可以全是 0'); }
  for (const [id, x] of Object.entries(A.drops || {})) {
    name(id, '會掉的零件'); const say = (t) => bad.push(`${where} 會掉的零件 ${id} ${t}`); if (!['nodes', 'mounts', 'items', 'pick'].some((k) => x[k]?.length)) say('要寫是哪些東西：nodes（自己會動或已經切開的節點）、mounts（砲座代號）、items（細節零件代號）、pick（用方塊圈出整塊），至少一種'); if (x.on && !x.pick) say('寫了 on 沒寫 pick：on 是說從哪個節點挑'); if ((x.pick || []).some((b) => !Object.keys(b).length || Object.values(b).some(([a, c]) => a === c))) say('的 pick 每個方塊至少要寫一個方向，而且要有厚度'); if (!x.pivot !== !x.fall) say('的 pivot（倒的支點）和 fall（往哪邊倒）要一起寫；直接掉下來的兩個都不寫'); if (!len(x.fall)) say('的 fall 不可以全是 0'); if (x.when === 0) say('的 when 要大於 0');
  } return bad;
}
export function validate(kind, v, where = kind) {
  const bad = check(v, F[kind], where); if (bad.length) return bad;
  const dup = (list, key, what) => { const s = new Set(); for (const x of list || []) { if (s.has(x[key])) bad.push(`${where} 的${what} ${x[key]} 重複`); s.add(x[key]); } };
  if (kind === 'spec') {
    if ((v.targetLevel ?? v.level) < v.level) bad.push(`${where} 的 targetLevel 比 level 小`);
    if (v.extends && v.hullFrom) bad.push(`${where} 不可以同時寫 extends 和 hullFrom`);
    for (const k of ['origin', 'flags']) if (k === 'flags' && Object.values(v.flags || {}).includes(false)) bad.push(`${where} 的 flags 只寫成立的`);
  }
  if (kind === 'params') for (const [w, list] of [['blocks', v.blocks], ...(v.joints || []).map((j) => [j.id, j.shapes]), ...Object.entries(v.chunks || {}).map(([k, c]) => [k, c.shapes])]) bad.push(...shapeErrors(list, `${where} 的 ${w}`));
  if (kind === 'params') for (const m of v.super?.masts || []) if (m.radar13 !== undefined && typeof m.radar13 !== 'boolean' && !(Array.isArray(m.radar13) && m.radar13.every(isN))) bad.push(`${where} 的桅 radar13 要是真假值，或一串離中線的公尺數`);
  if (kind === 'part') for (const [w, list] of [['shapes', v.shapes], ...(v.guns || []).map((g, i) => [`guns[${i}]`, g.shapes])]) bad.push(...shapeErrors(list, `${where} 的 ${w}`));
  if (kind === 'part') { const g = v.guns || []; if (!v.shapes === !v.recipe) bad.push(`${where} 的 shapes（方塊清單）和 recipe（Blender 做的）要寫一個、只寫一個`); else if (v.recipe ? g.some((x) => x.shapes) : g.some((x) => !x.shapes)) bad.push(`${where} 的 guns：${v.recipe ? '用 recipe 就不寫 shapes，砲管由程式做' : '少了 shapes'}`); }
  if (kind === 'detail') dup(v, 'id', '零件');
  if (kind === 'variant') { for (const [i, a] of (v.add || []).entries()) check(a, ADD[a.to || 'detail'], `${where}.add[${a.id ?? i}]`, bad); dup(v.add, 'id', '新增零件'); }
  for (const k of (kind === 'patch' || kind === 'variant' ? ['steps', 'closeSteps', 'wreckSteps'] : [])) for (const [i, { do: what, why, expect, ...s }] of (v[k] || []).entries()) check(s, STEP[what], `${where}${k === 'steps' ? '' : ` 的 ${k}`} 第 ${i + 1} 步（${what}）`, bad);
  if (kind === 'params') bad.push(...wearErrors(v, where)); for (const [i, s] of [...(kind === 'patch' || kind === 'variant' ? v.steps || [] : [])].entries()) if (s.do === 'anchors') bad.push(...wearErrors(s, `${where} 第 ${i + 1} 步`));
  if (kind === 'params') { dup(v.zones, 'zone', '分區'); dup([...(v.turrets || []), ...(v.mounts || [])], 'id', '砲座'); (v.stations || []).forEach((s, i, a) => { if (i && s.z <= a[i - 1].z) bad.push(`${where} 的站位要由艦艏往艦艉排：${s.z}`); });
    for (const n of Object.keys(v.points || {})) if (!/^(fire|smoke|blast|leak)_/.test(n)) bad.push(`${where} 的點 ${n} 要用 fire_、smoke_、blast_、leak_ 開頭`); for (const n of Object.keys(v.chunks || {})) if (!/^[a-z0-9_]+$/.test(n)) bad.push(`${where} 的分塊 ${n} 名稱不合`); }
  if (kind === 'zonesSrc') { if (v.look) bad.push(...lookErrors(v.look, where)); dup(v.zones, 'zone', '分區'); const go = new Map(v.zones.map((z) => [z.zone, (z.whenState || []).flatMap((w) => w.chain || [])]));
    for (const z of v.zones) for (const w of z.whenState || []) for (const k of Object.keys(w.if)) if (!STATES.has(k)) bad.push(`${where} 的分區 ${z.zone} 的 if 寫了 ${k}，只准 ${[...STATES].join('、')}`);
    for (const [a, l] of go) for (const b of l) if (!go.has(b)) bad.push(`${where} 的分區 ${a} 會引爆 ${b}，沒有這一區`); for (const a of go.keys()) { const seen = new Set(); const walk = (x) => (go.get(x) || []).some((y) => y === a || (!seen.has(y) && seen.add(y) && walk(y))); if (walk(a)) bad.push(`${where} 的分區 ${a} 引爆繞一圈又回到自己`); } }
  if (kind === 'sinkSrc') {
    // to＝相鄰的艙，兩邊有一邊寫就算
    dup(v.compartments, 'id', '艙'); const ids = new Map(v.compartments.map((c) => [c.id, c]));
    for (const c of v.compartments) { if (c.z1 <= c.z0 || c.y1 <= c.y0) bad.push(`${where} 的艙 ${c.id} 前後或上下顛倒`); for (const o of c.to) if (!ids.has(o)) bad.push(`${where} 的艙 ${c.id} 相鄰 ${o}，沒有這個艙`); else if (o === c.id) bad.push(`${where} 的艙 ${c.id} 寫自己和自己相鄰`); }
  }
  if (kind === 'palette') { dup(v.paints, 'id', '漆'); for (const p of v.paints) { if (p.srgb.length !== 3 || p.srgb.some((x) => x < 0 || x > 255)) bad.push(`${where} 的 ${p.id} 顏色要是三個 0–255`); for (const s of p.src) if (!v.sources[s]) bad.push(`${where} 的 ${p.id} 引用沒有的來源 ${s}`); } }
  return bad;
}
