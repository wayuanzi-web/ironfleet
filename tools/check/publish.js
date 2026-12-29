// 公開前掃描：推上 gh-pages 之前，把要推的資料夾從頭掃一遍，有一項不對就不准推。
// 用法：npm run check:publish -- <資料夾>　　做法、怎麼修、看不到什麼：docs/howto/check/publish.md
// 六種：對話網址（與代號、token）、個人資料、工作區路徑、真實人名、沒登記授權的素材、鎖住場次的標題與代號。
// 原則是「看不懂就不過」：不認得的檔、壓縮檔、捷徑、空資料夾都算沒過。每次先拿六個假的考自己，考不過也不准推。
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const redline = require('./redline.js');
const hidden = require('./hidden.js');
const licenses = require('./licenses.js');

const TEXT = new Set('html htm js mjs cjs ts css json webmanifest xml txt vtt glsl vert frag wgsl svg gltf'.split(' '));
const ASSET = new Set('png jpg jpeg webp avif gif ico svg glb gltf bin ktx2 hdr mp3 ogg opus m4a aac wav webm mp4 woff woff2 ttf otf'.split(' '));
const PLAIN = /^(?:\.nojekyll|(?:LICENSE|NOTICE)(?:[.-][\w.-]+)?)$/;
const MAGIC = [
  ['png', /^\x89PNG/], ['jpg', /^\xff\xd8\xff/], ['gif', /^GIF8/], ['webp', /^RIFF[^]{4}WEBP/], ['wav', /^RIFF[^]{4}WAVE/], ['glb', /^glTF/],
  ['ktx2', /^\xabKTX 20/], ['ogg', /^OggS/], ['mp3', /^ID3|^\xff[\xfb\xf3\xf2]/], ['mp4', /^[^]{4}ftyp/], ['webm', /^\x1a\x45\xdf\xa3/],
  ['woff', /^wOFF/], ['woff2', /^wOF2/], ['otf', /^OTTO/], ['ttf', /^\0\x01\0\0/], ['ico', /^\0\0\x01\0/],
  ['壓縮檔', /^PK\x03\x04|^\x1f\x8b|^7z\xbc\xaf|^\x28\xb5\x2f\xfd|^BZh|^Rar!/], ['pdf', /^%PDF/],
];
const kindOf = (buf) => { const h = buf.subarray(0, 16).toString('latin1'); return MAGIC.find(([, re]) => re.test(h))?.[0]; };
const extOf = (f) => path.extname(f).slice(1).toLowerCase();
const IDNO = /(?<![A-Za-z0-9])[A-Z][12]\d{8}(?![A-Za-z0-9])/; // 身分證字號的樣子
const WORK = /(?<![\w.])\/(?:mnt|workspace|tmp|var\/folders)\/[\w.-]+|file:\/\/\/\w/;

// 跳脫寫法還原成看得到的字。同一段字可以疊好幾層（JSON 裡再包 JSON、%25E4），所以做到不再變為止，最多 5 層。
// 認得：\u4e00、\u{4e00}、\U00004e00、\xe4\xb8\x80、\344\270\200、CSS 的 \4e00、&#19968;、&#x4E00;、%E4%B8%80、%u4e00；十六進位大小寫都可以，前面幾條反斜線都可以
const cp = (h, base) => { const n = parseInt(h, base); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' '; };
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", bsol: '\\', sol: '/', colon: ':', period: '.', commat: '@', num: '#', percnt: '%', lowbar: '_', hyphen: '-', dash: '-' };
function bytes(list) { // 一串位元組：是 UTF-8 就照 UTF-8，不是就一個一個當字元
  const b = Buffer.from(list);
  const t = b.toString('utf8');
  return t.includes('\ufffd') ? b.toString('latin1') : t;
}
function once(t) { // (?<!\\)：只從一串反斜線的最前面開始比，抓到的一樣，不會因為一長串反斜線變慢
  return t.replace(/(?<!\\)\\+U(000[0-9a-fA-F]{5}|0010[0-9a-fA-F]{4})/g, (_, h) => cp(h, 16))
    .replace(/(?:(?<!\\)\\+[ux]\{0*([0-9a-f]{1,6})\})|(?:(?<!\\)\\+|%)u([0-9a-f]{4})/gi, (_, a, b) => (a ? cp(a, 16) : String.fromCharCode(parseInt(b, 16))))
    .replace(/(?:(?<!\\)\\+x[0-9a-f]{2})+/gi, (m) => bytes(m.match(/[0-9a-f]{2}(?=\\|$)/gi).map((h) => parseInt(h, 16))))
    .replace(/(?:(?<!\\)\\+[0-3][0-7]{2}){2,}|(?<!\\)\\+[0-3][0-7]{2}(?![0-9a-f])/gi, (m) => bytes(m.match(/[0-7]{3}/g).map((h) => parseInt(h, 8))))
    .replace(/(?<!\\)\\+0{0,2}([0-9a-f]{4})(?:\r\n|[ \t\r\n\f])?/gi, (_, h) => cp(h, 16))
    .replace(/\\[nrt]/g, '\n').replace(/(?<!\\)\\+\//g, '/')
    .replace(/&#x0*([0-9a-f]{1,6});?/gi, (_, h) => cp(h, 16)).replace(/&#0*(\d{1,7});?/g, (_, d) => cp(d, 10))
    .replace(/&([a-z]{2,31});/gi, (_, n) => NAMED[n.toLowerCase()] || ' ')
    .replace(/(?:%[0-9a-f]{2})+/gi, (m) => bytes(m.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16))));
}
const HIDE = /[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/g; // 看不見的字，夾在中間會騙過比對
function unescape(text) {
  let t = text.replace(HIDE, '');
  for (let k = 0; k < 5; k++) { const n = once(t).replace(HIDE, ''); if (n === t) break; t = n; }
  return t;
}
const looks = (text) => { // 同一段字的幾種看法：原樣、還原跳脫寫法、拿掉標籤（註解裡的字留著、拿掉各看一次）
  const plain = unescape(text);
  const upTo = (t, end, re) => { const k = t.lastIndexOf(end) + end.length; return k < end.length ? t : t.slice(0, k).replace(re, '') + t.slice(k); }; // 後面沒有結尾就不用找，免得一大串 < 會很慢
  const bare = (t) => upTo(t, '>', /<\/?\w[^>]*>/g);
  return [...new Set([text, plain, ...(/<[\w!]/.test(text) ? [bare(plain.replace(/<!--|-->/g, ' ')), bare(upTo(plain, '-->', /<!--[^]*?-->/g))] : [])])];
};
// 很長的一串字：first 先找開頭（結尾是最多 5 萬個 set 裡的字），再一段一段往後接。一條規則一次比好幾百萬個字，程式會當掉
function* spans(t, first, set) {
  const more = new RegExp(`[${set}]{1,50000}`, 'y');
  for (let m; (m = first.exec(t));) {
    let end = first.lastIndex;
    for (more.lastIndex = end; more.test(t);) end = more.lastIndex;
    first.lastIndex = end;
    yield [t.slice(m.index, end), m];
  }
}
const runs = (t, set, min) => Array.from(spans(t, new RegExp(`[${set}]{${min},50000}`, 'g'), set), ([x]) => x); // 連著 min 個以上的整段
const B64 = 'A-Za-z0-9+/_-';
// 沒寫是什麼的 base64（16 個字以上）：解得出文字的拿出來，包兩、三層也拆
function inner(text, deep = 3) {
  const out = [];
  for (const m of deep ? runs(text, B64, 16) : []) {
    const t = utf8(Buffer.from(m, 'base64'));
    if (t && !/[\x00-\x08\x0e-\x1f\x7f]/.test(t)) out.push(t, ...inner(t, deep - 1));
  }
  return out;
}
// 出處檔 refs.json 的來源網址可以含人名（憲法第 26 條：史料來源的網址可以寫）。只放行 sources、images 底下的 url，而且要是一個網址；其他欄位、其他檔照擋
function withoutSourceUrls(text) {
  try {
    const j = JSON.parse(text);
    for (const e of [...Object.values(j.sources || {}), ...Object.values(j.images || {})]) if (e && typeof e.url === 'string' && /^https?:\/\/[^\s"<>\u0080-\uffff]+$/.test(e.url)) e.url = '';
    return JSON.stringify(j, null, 1);
  } catch { return text; }
}
const REFS = /(^|\/)packs\/[\w-]+\/(?:[\w.-]+\/)+refs\.json$/;
const utf8 = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return null; } };
// 照片裡的拍攝位置：EXIF 的 GPS 欄位
function hasGps(buf, kind) {
  if (kind === 'mp4' && [Buffer.from([0xa9, 0x78, 0x79, 0x7a]), 'loci', 'location.ISO6709'].some((x) => buf.includes(x))) return true; // 影片

  for (let i = buf.indexOf('Exif\0\0'); i >= 0; i = buf.indexOf('Exif\0\0', i + 6)) if (gpsAt(buf.subarray(i + 6))) return true;
  for (const tag of ['eXIf', 'EXIF']) { const i = buf.indexOf(tag); if (i >= 0 && gpsAt(buf.subarray(i + (tag === 'EXIF' ? 8 : 4)))) return true; }
  return buf.includes('GPSLatitude');
}
function gpsAt(t) {
  const le = t.subarray(0, 2).toString('latin1') === 'II';
  if (t.length < 10 || (!le && t.subarray(0, 2).toString('latin1') !== 'MM')) return false;
  const u16 = (o) => (o + 2 <= t.length ? (le ? t.readUInt16LE(o) : t.readUInt16BE(o)) : 0);
  const at = le ? t.readUInt32LE(4) : t.readUInt32BE(4);
  for (let k = 0; k < u16(at); k++) if (u16(at + 2 + k * 12) === 0x8825) return true;
  return false;
}
// 模型檔（.glb）裡純粹是幾何的段落：[從第幾個位元組, 多長]。壓縮（meshopt）與沒壓縮的用同一套核對，有一樣對不上就照一般內容掃：
// 頂點或索引有用到、型別是那一種該有的、用到段落結尾；壓縮的再看解開的大小、開頭的位元組；不和別的段落重疊
const MESHOPT = ['EXT_meshopt_compression', 'KHR_meshopt_compression'];
const HEAD = { ATTRIBUTES: [0xa0, 0xa1], TRIANGLES: [0xe0, 0xe1], INDICES: [0xd0, 0xd1] };
const SHAPE = { POSITION: ['VEC3'], NORMAL: ['VEC3'], TANGENT: ['VEC4'], TEXCOORD: ['VEC2'], COLOR: ['VEC3', 'VEC4'], JOINTS: ['VEC4'], WEIGHTS: ['VEC4'], indices: ['SCALAR'] };
const WIDE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const whole = (...list) => list.every((n) => Number.isSafeInteger(n) && n >= 0);
function geometry(buf) {
  try {
    const n = buf.readUInt32LE(12);
    const at = 28 + n; // 二進位那一塊從這裡開始
    const mark = (o) => buf.toString('latin1', o, o + 4);
    if (mark(0) !== 'glTF' || buf.readUInt32LE(4) !== 2 || mark(16) !== 'JSON' || mark(at - 4) !== 'BIN\0') return [];
    const { buffers, bufferViews, accessors, meshes, images = [] } = JSON.parse(buf.toString('utf8', 20, 20 + n));
    const room = buffers[0].byteLength;
    if (buffers[0].uri !== undefined || room > buf.readUInt32LE(at - 8) || at + room > buf.length) return [];
    // 哪個 accessor 當頂點或索引用：編號 → 該有的型別
    const shape = new Map();
    for (const p of meshes.flatMap((m) => m.primitives)) {
      for (const [k, i] of [...[p.attributes, ...(p.targets || [])].flatMap(Object.entries), ['indices', p.indices]]) shape.set(i, SHAPE[k.replace(/_\d+$/, '')] || []);
    }
    // 每一段用到第幾個位元組為止；只要有一個用法不是幾何就不算
    const used = bufferViews.map(() => 0);
    const no = (i) => { used[i] = NaN; };
    for (const x of images) no(x.bufferView);
    accessors.forEach((a, i) => {
      const [v, one] = [bufferViews[a.bufferView], WIDE[a.componentType] * PARTS[a.type]];
      if (a.sparse) for (const x of [a.sparse.indices, a.sparse.values]) no(x.bufferView);
      if (!v) return;
      if (!shape.get(i)?.includes(a.type) || !whole(a.byteOffset || 0, a.count)) no(a.bufferView);
      used[a.bufferView] = Math.max(used[a.bufferView], (a.byteOffset || 0) + (a.count - 1) * (v.byteStride || one) + one);
    });
    const all = [];
    for (const [i, v] of bufferViews.entries()) {
      const ext = MESHOPT.map((k) => v.extensions?.[k]).filter((x) => x !== undefined);
      const fit = used[i] <= v.byteLength && used[i] > v.byteLength - 4; // 尾巴最多補 3 個位元組
      for (const e of [v, ...ext]) {
        const { buffer = 0, byteOffset = 0, byteLength: size } = e;
        if (ext.length > 1 || !whole(buffer, byteOffset, size)) return [];
        const good = e === v || (e.count * e.byteStride === v.byteLength && size < v.byteLength && HEAD[e.mode]?.includes(buf[at + byteOffset]));
        if (buffer === 0) all.push({ from: byteOffset, to: byteOffset + size, ok: fit && good });
      }
    }
    return all.filter((s) => s.ok && s.to <= room && !all.some((o) => o !== s && o.from < s.to && s.from < o.to)).map((s) => [at + s.from, s.to - s.from]);
  } catch { return []; }
}
// 幾何是一堆數字，偶爾湊出「一個字＠一個字.三個字」。段落裡（連前後 200 個位元組）沒有一個像樣的信箱，才把那種亂碼的 @ 換成空白；有一個像樣的，整段照原來的規則掃
// 像樣＝全長 10 個字以上、＠前面至少 3 個英文或數字而且有兩個連在一起。看的是還原跳脫寫法以後的字
const READ = '^\\x00-\\x08\\x0e-\\x1f\\x7f-\\x9f\\ufffd'; // 可讀的字；二進位檔裡連著 12 個以上才看
const readable = (buf) => runs(buf.toString('utf8'), READ, 12).join('\n');
const mailLike = (text) => [...text.matchAll(/(?<![A-Za-z0-9._%+-])([A-Za-z0-9._%+-]+@)(?=((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}))/g)]
  .some(([, name, host]) => name.length + host.length >= 10 && name.replace(/[^A-Za-z0-9]/g, '').length >= 3 && /[A-Za-z0-9]{2}/.test(name));
const MAIL = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/;
function calm(buf) {
  const parts = geometry(buf);
  if (!parts.length) return buf;
  const out = Buffer.from(buf);
  for (const [from, size] of parts) {
    if (looks(readable(buf.subarray(Math.max(0, from - 200), from + size + 200))).some(mailLike)) continue;
    // 找到一個就從它後面重新開始，緊接著的下一個才看得到
    let [at, rest] = [from, buf.toString('latin1', from, from + size)];
    for (let m; (m = MAIL.exec(rest));) {
      out[at + m.index + m[0].indexOf('@')] = 0x20;
      const next = m.index + m[0].length;
      [at, rest] = [at + next, rest.slice(next)];
    }
  }
  return out;
}
// PNG 裡壓縮過的說明文字
function pngText(buf) {
  let out = '';
  for (let o = 8; o + 12 <= buf.length;) {
    const n = buf.readUInt32BE(o);
    const type = buf.toString('latin1', o + 4, o + 8);
    if (type === 'zTXt' || type === 'iTXt') {
      const d = buf.subarray(o + 8, o + 8 + n);
      const at = d.indexOf(Buffer.from([0x78]), d.indexOf(0));
      if (at > 0) for (let i = at; i >= 0 && i < d.length; i = d.indexOf(0x78, i + 1)) { try { out += `\n${zlib.inflateSync(d.subarray(i)).toString('utf8')}`; break; } catch { /* 不是從這裡開始 */ } }
    }
    o += 12 + n;
  }
  return out;
}

function scanFolder(dir, { root = process.cwd(), list = hidden.load(), names = JSON.parse(fs.readFileSync(path.join(__dirname, 'names.json'), 'utf8')), book = licenses.register(root) } = {}) {
  const bad = new Set();
  const people = hidden.nameRules(names);
  const wide = people.filter(({ n }) => /[^\x00-\x7f]/.test(n) || n.length > 8); // 二進位的亂碼湊得出短的西文，只比長的與中文
  let files = 0;

  // 鎖住的場自己的檔（戰役檔、語言檔、小卡）照手冊要跟著上線，知道網址的人才玩得到；只有這些檔可以寫鎖住場次的標題與代號
  const own = (rel) => Object.keys(list.campaigns).some((code) => {
    const [zone, id] = [code.split('.')[0], hidden.short(code)];
    return new RegExp(`(^|/)packs/${zone}/(campaigns|cards|lang/[\\w-]+)/${id}\\.json$`).test(rel);
  });
  function words(text, where, skip, deep) {
    const refs = REFS.test(where);
    for (const t of looks(refs ? withoutSourceUrls(text) : text)) for (const i of hidden.findNames(t, people)) bad.add(`真實人名：${where}${refs ? '' : ` 第 ${t.slice(0, i).split('\n').length} 行`}`);
    for (const t of looks(text)) {
      const line = (i) => `第 ${t.slice(0, i).split('\n').length} 行`;
      redline.scan(bad, t, where);
      const w = WORK.exec(t);
      if (w) bad.add(`工作區路徑：${where} ${line(w.index)}`);
      const id = IDNO.exec(t);
      if (id) bad.add(`個人資料：${where} ${line(id.index)}，像身分證字號`);
      if (!skip) titles(t, where);
    }
    if (deep === false) return;
    for (const t of inner(text)) words(t, `${where} 裡的 base64 文字`, skip, false);
    let n = 0; // 文字檔裡塞的圖、聲音、模型，拆出來照一般檔案掃
    for (const [all, m] of spans(text, /(data:([\w.+/-]*)[^,"'()\s]{0,60};base64,)?[A-Za-z0-9+/_-]{24,50000}/g, B64)) {
      const code = all.slice((m[1] || '').length);
      const buf = Buffer.from(code, 'base64');
      const kind = kindOf(buf);
      if (!m[1] && (code.length < 200 || !kind)) continue;
      one(buf, `${where} 裡的第 ${++n} 個內嵌檔`, kind || /svg/.exec(m[2])?.[0] || (/^(?:image|audio|video|font|model)\//.test(m[2] || '') ? 'bin' : 'txt'), skip);
    }
    for (const m of text.matchAll(/data:image\/svg\+xml(?!;base64)[^,]*,/g)) asset(Buffer.from(text.slice(m.index, m.index + 200)), `${where} 裡的內嵌圖（svg）`);
    for (const m of text.matchAll(/(?:https?:)?\/\/[^\s"'`<>()\\]+\.(\w+)(?=["'`)\s?#>])/g)) {
      if (ASSET.has(m[1].toLowerCase()) && linked(text, m.index)) asset(Buffer.from(m[0]), `${where} 引用的外部素材（${line0(text, m.index)}）`);
    }
  }
  const line0 = (t, i) => `第 ${t.slice(0, i).split('\n').length} 行`;
  const linked = (t, i) => /(?:src|href|srcset|poster)\s*=\s*["']?$|url\(\s*["']?$|(?:load|loadAsync|fetch|import|Audio)\(\s*["'`]$/i.test(t.slice(Math.max(0, i - 40), i));
  function titles(t, where) {
    for (const code of new Set([...hidden.findTitles(t, list), ...hidden.findCodes(t, list)])) bad.add(`鎖住場次的標題或代號：${where}（名單第 ${Object.keys(list.campaigns).indexOf(code) + 1} 場）`);
  }
  function asset(buf, where) {
    const e = book.get(licenses.sha(buf));
    const why = e ? licenses.flaw(e) : '沒有登記';
    if (why) bad.add(`沒登記授權的素材：${where}，${why}`);
  }
  function one(buf, where, ext, skip) {
    const kind = kindOf(buf);
    if (kind === '壓縮檔' || kind === 'pdf') { bad.add(`看不進去的檔：${where}（${kind}）`); return; }
    if (ASSET.has(ext) || ASSET.has(kind)) asset(buf, where);
    if (TEXT.has(ext) && !buf.includes(0)) {
      if (utf8(buf) === null) bad.add(`看不進去的檔：${where}（文字檔要存成 UTF-8）`);
      words(buf.toString('utf8'), where, skip);
      return;
    }
    if (ext === 'ts') bad.add(`看不進去的檔：${where}（不是文字檔，或沒存成 UTF-8；影片請換格式）`);
    if (hasGps(buf, kind)) bad.add(`個人資料：${where} 帶著拍攝位置`);
    const more = kind === 'png' ? pngText(buf) : '';
    redline.scanBytes(bad, buf, where);
    const seen = buf.toString('utf8') + more;
    // 文字在二進位檔裡可能是 UTF-8 或兩個位元組一個字（高低位元組各兩種、從單數或雙數開始），每一種都再還原跳脫寫法
    // 還原只做在連續 12 個字以上、像文字的片段，不然大檔的亂碼會拖很久
    const swap = (b) => Buffer.from(b.subarray(0, b.length & ~1)).swap16();
    const look = (t) => {
      titles(t, where);
      if (hidden.findNames(t.replace(/[\x00-\x1f\ufffd]+/g, '\n'), wide).length) bad.add(`真實人名：${where}`);
    };
    const long = runs(seen, READ, 12).join('\n');
    look(seen);
    look(unescape(long));
    for (const t of inner(long)) for (const v of looks(t)) look(v);
    for (const b of [buf, buf.subarray(1)]) {
      for (const w of [b, swap(b)]) {
        const t = w.toString('utf16le');
        look(t);
        const part = runs(t, '\\x20-\\x7e\\u3000-\\u9fff\\uff00-\\uffef', 12).join('\n');
        if (part) { look(unescape(part)); for (const x of inner(part)) look(unescape(x)); }
      }
    }
    // 其他規則只看夠長的可讀片段，免得二進位的亂碼湊出假的信箱
    const safe = calm(buf);
    words(safe === buf ? long : readable(safe), where, true, false);
  }

  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      const rel = path.relative(dir, f).split(path.sep).join('/');
      const skip = own(rel);
      const name = redline.mask(rel); // 印出來的一律用遮過的
      words(rel, `檔名 ${name}`, skip, false);
      if (e.isDirectory()) { walk(f); continue; }
      if (!e.isFile()) { bad.add(`看不進去的檔：${name}（捷徑或特殊檔）`); continue; }
      files++;
      const ext = PLAIN.test(e.name) ? 'txt' : extOf(e.name);
      if (!TEXT.has(ext) && !ASSET.has(ext) && ext !== 'wasm') { bad.add(`不認得的檔：${name}，先確定要不要公開，要的話把副檔名加進 publish.js`); continue; }
      try { one(fs.readFileSync(f), name, ext, skip); } catch (e) {
        if (!(e instanceof RangeError)) throw e;
        bad.add(`看不進去的檔：${name}（有一段太長，掃不完；拆小或換寫法）`); // 掃不完就當成沒過
      }
    }
  };
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) bad.add('找不到要掃的資料夾');
  else walk(dir);
  if (!files) bad.add('資料夾是空的，沒有東西可以掃');
  for (const x of hidden.listProblems(list)) bad.add(x);
  if (people.length < 100) bad.add(`names.json 只剩 ${people.length} 個人名`);
  return { bad: [...bad], files };
}

// 考自己：六種各放一個假的，要全部抓到；再放一份乾淨的，要過。樣本在執行時才拼出來
const SAMPLES = {
  對話網址: ['a.html', ['https://claude', '.ai/code/', 'abcdef123456'].join('')],
  個人信箱: ['a.json', ['someone', 'example.org'].join('@')],
  工作區路徑: ['a.js', ['', 'home', 'somebody', 'x'].join('/')],
  真實人名: ['a.txt', '測試用的假人名'],
  沒登記授權的素材: ['a.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])],
  鎖住場次的標題: ['a.html', '前面測試用的假標題後面'],
};
function selfTest(opt = {}) {
  const os = require('os');
  const list = structuredClone(opt.list || hidden.load());
  list.campaigns['test.fake-1900'] = { titles: [hidden.seal('測試用的假標題', list.salt)] };
  const names = structuredClone(opt.names || JSON.parse(fs.readFileSync(path.join(__dirname, 'names.json'), 'utf8')));
  names.names.push('測試用的假人名');
  const missed = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-'));
  try {
    const run = (n, f, body) => {
      const d = path.join(tmp, String(n));
      fs.mkdirSync(d);
      fs.writeFileSync(path.join(d, f), body);
      return scanFolder(d, { ...opt, list, names, book: new Map() }).bad;
    };
    Object.entries(SAMPLES).forEach(([kind, [f, body]], n) => { if (!run(n, f, body).some((b) => b.startsWith(kind))) missed.push(kind); });
    if (run('ok', 'index.html', '<!doctype html><meta charset="utf-8">乾淨的一頁').length) missed.push('乾淨的樣本也被擋');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return missed;
}
module.exports = { scanFolder, selfTest, unescape, geometry };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('要給一個資料夾：npm run check:publish -- <資料夾>'); process.exit(1); }
  const missed = selfTest();
  if (missed.length) { console.error(`公開前掃描自己壞了，抓不到：${missed.join('、')}。不准推。`); process.exit(1); }
  const { bad, files } = scanFolder(path.resolve(dir));
  if (bad.length) { console.error(`公開前掃描沒過，不准推（${bad.length} 項）：\n${bad.join('\n')}`); process.exit(1); }
  console.log(`公開前掃描通過（看了 ${files} 個檔）`);
}
