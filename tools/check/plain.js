// 把一段字換成看得到的樣子：還原跳脫寫法、拿掉看不見的字與標籤。公開前掃描拿來比對，遮檔名（redline.js 的 mask）也用同一份，掃得到的才遮得到
'use strict';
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
module.exports = { unescape, looks };
