// 只看一個物件自己就知道對不對的規則：「某格寫了 A，就一定要寫 B」。
// own　這幾格的內容由 check 自己查，照表查的那一輪先跳過
import { MOVES, DEG_PER_RAD } from '../tables/index.js';
import { checkAnchor } from './anchors.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const at = (p, k) => (p ? `${p}.${k}` : k);
/** 剛好寫一個 */
function oneOf(keys, v, p, c) {
  const has = keys.filter((k) => v[k] !== undefined);
  if (has.length !== 1) c.report.bad(p, `${keys.join('、')} 要剛好寫一個，現在${has.length ? `寫了 ${has.join('、')}` : '都沒寫'}`);
  return has[0];
}
const need = (keys, why, v, p, c) => { for (const k of keys) if (v[k] === undefined) c.report.bad(at(p, k), `${why}必填`); };
const closeIn = (v, p, c) => {
  const [a, b] = [v.inM ?? 2500, v.outM ?? 4000];
  if (b <= a) c.report.bad(p, `離開的距離 outM 要大於進入的 inM，現在是 ${a} → ${b}`);
};
/** 換機、補命的三格 */
const nextUnit = (v, p, c, keys) => { if (v.do === 'next-unit') need(keys, 'next-unit ', v, p, c); };
const seatFile = (seat, preset, p, c) => {
  for (const x of isObj(preset) ? Object.values(preset) : [preset]) if (typeof x === 'string' && typeof seat === 'string') c.refer('seat', `${seat}/${x}`, p);
};
/** 變體：物件逐格合併、清單整個換掉、null 回到預設 */
export function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) { if (v === null) delete out[k]; else out[k] = isObj(v) ? merge(base[k], v) : v; }
  return out;
}
/** 每一個變體都合併好再查一次，錯了講是哪一個變體 */
const variants = (name, fixed) => (v, p, c) => {
  if (!isObj(v.variants)) return;
  for (const [id, over] of Object.entries(v.variants)) {
    const q = at(p, `variants.${id}`);
    if (!isObj(over)) { c.report.bad(q, '變體要寫物件'); continue; }
    for (const k of fixed) if (k in over) c.report.bad(`${q}.${k}`, '變體不准改這一格');
    const { variants: _, ...base } = v;
    if (JSON.stringify(over).includes('"__proto__"')) c.report.bad(q, '不可以用 __proto__ 當格名');
    const plain = c.report.attempt(() => c.object(name, base, q)).map((x) => `${x.path}\n${x.say}`);
    c.report.put(c.report.attempt(() => c.object(name, merge(base, over), q)).filter((x) => !plain.includes(`${x.path}\n${x.say}`)));
  }
};
const POWERED = ['fixed-wing', 'surface', 'sub', 'tracked', 'wheeled'];
const GUNS = ['gun', 'shell', 'flak'];
/** 浪：只有船寫；海況越高不會搖得越小、打得越準，海況 3 以下準度不受影響 */
const CALM = 3;
function waves(v, p, c) {
  for (const [k, l] of [['sway', v.sway?.maxDeg], ['seaAim', v.seaAim]]) {
    if (v[k] == null) continue;
    const q = k === 'sway' ? at(p, 'sway.maxDeg') : at(p, k);
    if (v.class !== 'ship') c.report.bad(at(p, k), `只有船（class: "ship"）才寫，這是 ${v.class}`);
    if (!Array.isArray(l) || l.some((x) => typeof x !== 'number')) continue;
    const i = l.findIndex((x, n) => n && x < l[n - 1]);
    if (i > 0) c.report.bad(q, `海況 ${i} 比海況 ${i - 1} 小：${l[i - 1]} → ${l[i]}；要一路變大或不變`);
    if (k === 'seaAim' && l.slice(0, CALM + 1).some((x) => x !== 1)) c.report.bad(q, `海況 0–${CALM} 不影響準度，前 ${CALM + 1} 個要寫 1`);
  }
}

export const LOCAL = {
  世界: { own: ['anchors'], check(v, p, c) {
    if (v.anchors === undefined) return;
    if (!isObj(v.anchors)) { c.want({ s: '物件：接點名 → 位置' }, v.anchors, at(p, 'anchors')); return; }
    for (const [k, a] of Object.entries(v.anchors)) checkAnchor(k, a, at(p, `anchors.${k}`), c);
  } },
  步驟: { check(v, p, c) {
    const k = oneOf(['seg', 'choices', 'transit'], v, p, c);
    if (k === 'seg') need(['roles'], '寫了 seg ', v, p, c);
    else if (v.roles) c.report.bad(at(p, 'roles'), '只有打一段（seg）才寫 roles');
  } },
  帶入: { own: ['count'], check(v, p, c) {
    const k = oneOf(['group', 'world', 'count'], v, p, c);
    if (k === 'group') need(['fields'], '寫了 group ', v, p, c);
    if (k !== 'count') return;
    need(['as'], '寫了 count ', v, p, c);
    // 數的是前面那一段的東西，名字到那一段找
    const from = c.look.segment?.(v.from);
    c.within(from ? c.scopeOf(from) : null, () => c.object('數什麼', v.count, at(p, 'count')));
  } },
  數什麼: { check(v, p, c) { oneOf(['group', 'ammo', 'when'], v, p, c); } },
  選擇: { check(v, p, c) {
    if (!Array.isArray(v.options)) return;
    const o = v.options.find((x) => x?.id === v.default);
    if (!o) c.report.bad(at(p, 'default'), `選項裡沒有 ${JSON.stringify(v.default)}`);
    else if (o.showIf) c.report.bad(at(p, 'default'), '預設的選項不可以有 showIf（倒數完可能選不到）');
  } },
  航程: { check(v, p, c) { if (v.wind !== false) need(['hdg'], '算風（wind 沒寫 false）', v, p, c); } },
  變化: { check(v, p, c) { if (v.by === 'player') need(['text'], '給玩家選的', v, p, c); } },
  遮蔽區: { check(v, p, c) {
    if (v.kind !== 'ring') { if (v.innerM !== undefined) c.report.bad(at(p, 'innerM'), '只有 ring 才有中間放晴的半徑'); return; }
    need(['radiusM', 'innerM'], '環形的 ', v, p, c);
    if (v.innerM >= v.radiusM) c.report.bad(at(p, 'innerM'), `要小於 radiusM（${v.radiusM}），現在是 ${v.innerM}`);
  } },
  節點網路: { check(v, p, c) {
    const ids = new Set((Array.isArray(v.nodes) ? v.nodes : []).map((x) => x?.id));
    for (const l of Array.isArray(v.links) ? v.links : []) for (const x of Array.isArray(l) ? l : []) if (!ids.has(x)) c.report.bad(at(p, 'links'), `沒有節點 ${x}`);
  } },
  角色: { check(v, p, c) {
    if (v.shareWith) for (const k of ['unit', 'start', 'initial', 'onPlayerLost', 'side']) { if (v[k] !== undefined) c.report.warn(at(p, k), '和別人共用同一個單位（shareWith），這一格用對方的'); }
    else need(['side', 'start', 'onPlayerLost'], '沒寫 shareWith ', v, p, c);
    seatFile(v.seat, v.preset, at(p, 'preset'), c);
    const dry = isObj(v.onDry) && !v.onDry.do ? Object.entries(v.onDry) : [[null, v.onDry]];
    for (const [arms, list] of dry) if (Array.isArray(list)) list.forEach((x, i) => {
      const q = `${at(p, 'onDry')}${arms ? `.${arms}` : ''}.${i}.when`;
      if (i === list.length - 1 ? x?.when : !x?.when) c.report.bad(q, i === list.length - 1 ? '最後一筆是「其他情況」，不寫 when' : '不是最後一筆就要寫 when，不然後面的輪不到');
    });
  } },
  座位樣式: { check(v, p, c) { seatFile(v.seat, v.preset, at(p, 'preset'), c); } },
  開始: { check(v, p, c) {
    if (['deck', 'catapult'].includes(v.from)) need(['on'], '從甲板開始要寫是哪一艘，', v, p, c);
    else if (v.at === undefined && v.on === undefined) c.report.bad(at(p, 'at'), 'at、on 至少寫一個');
    if (v.from === 'air') need(['alt'], '從空中開始 ', v, p, c);
  } },
  玩家沒了: { check(v, p, c) {
    nextUnit(v, p, c, ['when', 'lives', 'from']);
    if (v.do === 'ai-takeover') need(['needs'], '交給電腦打完要寫玩家最低要貢獻什麼，', v, p, c);
  } },
  打完了: { check(v, p, c) {
    nextUnit(v, p, c, ['lives', 'from']);
    if (v.do === 'other-weapon') need(['weapon'], '換武器要寫換哪一種，', v, p, c);
    if (v.do !== 'resupply') return;
    need(['sec'], '補給 ', v, p, c);
    oneOf(['at', 'beyond'], v, p, c);
  } },
  近身規則: { check: closeIn },
  穿串規則: { check: closeIn },
  指定打法: { check(v, p, c) {
    if (v.class === undefined && v.when === undefined) c.report.bad(p, 'class、when 至少寫一個');
    for (const x of Array.isArray(v.patch) ? v.patch : []) if (![PLACE, BOUND].some((re) => re.test(x?.set ?? x?.add ?? x?.remove ?? ''))) c.report.bad(at(p, 'patch'), `指定打法只准改環境、位置與目的地，不能改 ${x?.set ?? x?.add ?? x?.remove}`);
  } },
  進場點: { check(v, p, c) {
    oneOf(['at', 'offset'], v, p, c);
    if (v.turnDeg !== undefined && !v.offset) c.report.bad(at(p, 'turnDeg'), '沒寫 offset，航向寫 hdg');
    if (v.hdg !== undefined && v.offset) c.report.bad(at(p, 'hdg'), '寫 offset 的跟著那一隊的航向，差幾度寫 turnDeg');
  } },
  倍增: { check(v, p, c) {
    if (Array.isArray(v.group)) need(['id'], 'group 是清單時 ', v, p, c);
    if (v.liveMax < v.batch) c.report.bad(at(p, 'liveMax'), `不可以小於 batch（${v.batch}），現在是 ${v.liveMax}`);
    const next = v.nextAt ?? Math.floor(v.liveMax / 3);
    if (next >= v.liveMax) c.report.bad(at(p, 'nextAt'), `要小於 liveMax（${v.liveMax}），現在是 ${next}`);
    if (v.spots && v.launchFrom) c.report.warn(p, 'spots 和 launchFrom 同時寫，只有 launchFrom 有用');
  } },
  選變體: { check(v, p, c) { oneOf(['unit', 'weapon'], v, p, c); } },
  組合條件: { own: ['as'], check(v, p, c) {
    // "$參數" 換成 1 再照一般條件查；宣告了沒用、用了沒宣告都講
    const used = new Set();
    const fill = (x) => {
      if (typeof x === 'string' && x[0] === '$') { used.add(x.slice(1)); return x; }
      return Array.isArray(x) ? x.map(fill) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fill(y)])) : x;
    };
    const as = fill(v.as);
    const got = c.report.attempt(() => c.check({ k: 'cond' }, as, at(p, 'as')));
    c.report.put(got.filter((x) => !/現在是 "\$/.test(x.say) && !/叫 "\$/.test(x.say)));
    for (const k of used) if (!(v.params ?? []).includes(k)) c.report.bad(at(p, 'params'), `用了 $${k}，沒有宣告`);
    for (const k of v.params ?? []) if (!used.has(k)) c.report.warn(at(p, 'params'), `宣告了 ${k}，沒有用到`);
  } },
  動法: { check(v, p, c) {
    const table = MOVES[v.kind];
    if (!table || !isObj(v.params)) return;
    for (const [k, x] of Object.entries(v.params)) {
      const q = at(p, `params.${k}`);
      const d = Object.hasOwn(table, k) ? table[k] : null;
      if (!d) { c.report.bad(q, `動法 ${v.kind} 沒有這個參數${c.near(k, Object.keys(table))}`); continue; }
      const [unit, min, max] = d;
      if (unit === '真假') { if (typeof x !== 'boolean') c.want({ s: 'true 或 false' }, x, q); continue; }
      if (typeof x !== 'number') { c.want({ s: `數字（${unit}）` }, x, q); continue; }
      if (x >= min && x <= max) continue;
      const deg = x * DEG_PER_RAD;
      c.report.bad(q, `單位是${unit}，合理範圍 ${min}–${max}，現在是 ${x}${unit === '度／秒' && x > 0 && x < min && deg >= min && deg <= max ? `；看起來填成弧度了，換成度是 ${+deg.toFixed(1)}` : ''}`);
    }
    need(Object.keys(table).filter((k) => table[k][3] && !(k in v.params)).map((k) => `params.${k}`), `動法 ${v.kind} `, {}, p, c);
  } },
  感測: { check(v, p, c) { if (v.kind === 'sonar') need(['mode'], '聲納 ', v, p, c); } },
  兵器表: { check(v, p, c) {
    const kinds = (Array.isArray(v.move) ? v.move : []).map((m) => m?.kind);
    if (kinds.length > 1) v.move.forEach((m, i) => need(['when'], '有兩種以上動法 ', m, at(p, `move.${i}`), c));
    if (kinds.some((k) => POWERED.includes(k)) && !v.engines?.length) c.report.bad(at(p, 'engines'), '有動力的必填，至少一具');
    if (kinds.some((k) => k === 'tracked' || k === 'wheeled')) { if (!v.traction) c.report.bad(at(p, 'traction'), '履帶、輪式必填'); need(['fordM'], '車輛 ', v, p, c); }
    if (v.class === 'ship' || v.class === 'sub') { need(['draft'], '船 ', v, p, c); if (v.tons == null) c.report.bad(at(p, 'tons'), '船必填'); }
    waves(v, p, c);
    if (isObj(v.loadouts) && Object.keys(v.loadouts).length && !v.loadouts.default) c.report.bad(at(p, 'loadouts.default'), '有掛載就要有 default');
    variants('兵器表', ['id', 'class', 'schema'])(v, p, c);
  } },
  武器: { check(v, p, c) {
    if (v.class !== 'store' && !v.damage && !v.ammo?.some((x) => x?.damage)) c.report.bad(at(p, 'damage'), '會傷人的武器必填');
    if (GUNS.includes(v.class)) { need(['calMm'], '砲 ', v, p, c); if (v.rpm === undefined && v.reloadSec === undefined) c.report.bad(at(p, 'rpm'), '連發的寫 rpm，單發的寫 reloadSec，至少一個'); }
    const guided = typeof v.guidance === 'string' ? v.guidance : v.guidance?.type;
    if (guided && guided !== 'none' && !v.flight) c.report.bad(at(p, 'flight'), '有導引的必填');
    if (!['bomb', 'depth', 'store'].includes(v.class) && !v.flight) need(['speed'], '會飛的 ', v, p, c);
    variants('武器', ['id', 'class', 'schema'])(v, p, c);
  } },
  分區: { check(v, p, c) { need(({ box: ['size'], sphere: ['r'], capsule: ['r', 'to'], section: ['z0', 'z1'] })[v.shape] ?? [], `形狀 ${v.shape} `, v, p, c); } },
};
/** 只動環境與位置：指定打法、兩種兵器的差別（無雙走得到的段）共用 */
/** 指定打法另外准改的：開場往哪裡走 */
export const BOUND = /^groups\.[^.]+\.order\.(at|aheadM)$/;
export const PLACE = /^(env|areas)(\.|$)|^groups\.[^.]+\.(at|offset|hdg|alt|formation)(\.|$)|^roles\.[^.]+\.start(\.(at|hdg|alt))?$|^world\.anchors\./;
