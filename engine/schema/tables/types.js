// 欄位表用的型別。每一種有 k（檢查器認這個）與 s（印在說明與錯誤訊息裡的那一句）。
// 要多一種型別：在這裡加，再到 ../shape.js 的 KINDS 加怎麼查；少一邊 tables.test.js 會紅。
export const MUST = '必';
export const MAY = '選';

const re = (pattern, s, more) => ({ k: 're', re: pattern, s, ...more });
const show = (v) => `\`${JSON.stringify(v)}\``;
const span = (word, a, b) => (a === -Infinity ? word : b === Infinity ? `${word} ≥${a}` : `${word} ${a}–${b}`);
const FX = 'blast|fire|smoke|splash|debris|dust|muzzle|trail|leak|break|collapse|glow';
const FAR = /^_?[a-z]+\.[a-z0-9][a-z0-9-]*$/;
// 兵器、武器可以指到其中一個變體："包.代號@變體"
const PICK = /^_?[a-z]+\.[a-z0-9][a-z0-9-]*(@[a-z0-9-]+)?$/;

/** 武器的類別。武器檔的 class、條件的 weapon 用同一份 */
export const WEAPON_CLASS = ['gun', 'bomb', 'rocket', 'missile', 'torpedo', 'depth', 'shell', 'flak', 'store'];
/** 點得到名的沉法。指定打法的 class、條件 sink-class 用同一份 */
export const SINK_CLASS = ['magazine-1', 'magazine-2', 'magazine-3', 'capsize-explode', 'stern', 'bow', 'even', 'cap-left', 'cap-right', 'break', 'hangar', 'burn-out'];

export const T = {
  any: { k: 'any', s: '任意' },
  str: { k: 'str', s: '字串' },
  bool: { k: 'bool', s: '真假值' },
  nul: { k: 'nul', s: '`null`' },
  num: (a = -Infinity, b = Infinity) => ({ k: 'num', a, b, s: span('數字', a, b) }),
  int: (a = -Infinity, b = Infinity) => ({ k: 'int', a, b, s: span('整數', a, b) }),
  // 角度：檔案裡寫什麼單位，載入時照 u 換（../angles.js）
  deg: (a = 0, b = 360) => ({ k: 'num', a, b, u: 'deg', s: `度 ${a}–${b}` }),
  degs: (a = 0, b = Infinity) => ({ k: 'num', a, b, u: 'deg', s: span('度／秒', a, b) }),
  rad: (a = -Infinity, b = Infinity) => ({ k: 'num', a, b, u: 'rad', s: span('弧度', a, b) }),
  date: re(/^\d{4}-\d{2}-\d{2}$/, '`"YYYY-MM-DD"`'),
  time: re(/^([01]\d|2[0-3]):[0-5]\d$/, '`"HH:MM"`'),
  version: re(/^\d+\.\d+\.\d+$/, '三段數字，例如 `"0.3.0"`'),
  // 代號。ref＝指到哪一種檔，檢查工具拿去查在不在
  code: re(/^(?!constructor$)[a-z0-9][a-z0-9-]*$/, '代號'),
  pack: re(/^_?[a-z]+$/, '包名'),
  scene: re(/^[\u4e00-\u9fff\d]{1,2}[甲乙丙丁戊己庚辛]$/, '場次編號'),
  pcode: re(FAR, '跨包代號'),
  pid: re(/^(_?[a-z]+\.)?[a-z0-9][a-z0-9-]*$/, '跨包代號；同一包可以省包名'),
  unit: re(PICK, '兵器代號', { ref: 'unit' }),
  weapon: re(PICK, '武器代號', { ref: 'weapon' }),
  rule: re(FAR, '規則包代號', { ref: 'rule' }),
  text: { k: 'text', s: '語言檔代號' },
  fx: re(new RegExp(`^(${FX})\\.[a-z0-9-]+$`), '效果編號', { ref: 'fx' }),
  atRole: re(/^@[a-z0-9-]+$/, '`"@角色"`'),
  atSeg: re(/^@[a-z0-9-]+$/, '`"@段"`'),
  en: (...v) => ({ k: 'en', v, s: v.map(show).join('／') }),
  // 組合
  list: (t, min = 0, max = Infinity) => ({ k: 'list', t, min, max, s: `清單［${t.s}］${min || max < Infinity ? `（${min}–${max === Infinity ? '' : max}）` : ''}` }),
  map: (t, key) => ({ k: 'map', t, key, s: `物件：${key || '代號'} → ${t.s}` }),
  tup: (...t) => ({ k: 'tup', t, s: `\`[${t.map((x) => x.s).join('，')}]\`` }),
  or: (...t) => ({ k: 'or', t, s: t.map((x) => x.s).join('，或 ') }),
  o: (n) => ({ k: 'o', n, s: `〔${n}〕` }),
  arms2: (t) => ({ k: 'arms2', t, s: `${t.s}（可分兵器）` }),
  // 位置與接點：p＝只收哪幾種開頭
  pos: { k: 'pos', s: '位置：`[東, 北]` 或 `"@接點"`' },
  poss: { k: 'poss', s: '位置，或位置的清單' },
  path: { k: 'path', s: '一串位置，或 `"@lane_…"`、`"@rwy_…"`' },
  spots: { k: 'spots', t: { k: 'o', n: '進場點', s: '〔進場點〕' }, s: '清單［進場點］，或 `"@集合"`' },
  anchor: (...p) => ({ k: 'anchor', p, s: p.length ? p.map((x) => `\`"@${x}…"\``).join('／') : '接點' }),
  area: { k: 'anchor', p: ['area_', 'line_', 'beach_', 'rwy_', 'lane_', 'pier_'], s: '`"@area_…"`／`"@line_…"`／`"@beach_…"`／`"@rwy_…"`' },
  // 戰役檔裡互相指
  grp: { k: 'grp', s: '分隊、角色或 `sets` 的代號' },
  grps: { k: 'grps', s: '分隊代號，或清單' },
  // 命令的對象：同上，不收接點
  team: { k: 'grp', s: '分隊、角色或 `sets` 的代號', solid: true },
  teams: { k: 'grps', s: '分隊代號，或清單', solid: true },
  after: { k: 'after', s: '條件代號、`"first-hit"`、`"last-hit"`、`"last-hit-underwater"`、`"first-shot"` 或事件的 `id`' },
  cond: { k: 'cond', s: '條件' },
  order: { k: 'order', s: '命令' },
  action: { k: 'action', s: '動作' },
  patch: { k: 'patch', s: '補丁清單' },
  effect: { k: 'effect', s: '效果清單' },
};
