// 小工具：雜湊、穩定的 JSON、取到公分。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
export const sha = (b, n = 64) => crypto.createHash('sha256').update(b).digest('hex').slice(0, n);
export const readJson = (f, dflt) => {
  if (!fs.existsSync(f)) { if (dflt !== undefined) return dflt; throw new Error(`找不到 ${f}`); }
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${f} 不是正確的 JSON：${e.message}`); }
};
// 鍵排序過的 JSON，拿來算雜湊；順序不同不算改過
export const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
    : JSON.stringify(v ?? null));
export const cm = (x) => Math.round(x * 100) / 100 + 0; // 模擬資料取到公分；+0 把 -0 變 0
export const r = (x, d = 4) => { const k = 10 ** d; return Math.round(x * k) / k + 0; };
export const cm3 = (a) => Array.from(a, cm);
// 短的物件一行一筆，看差異時一行就是一個東西
export function pretty(v, depth = 0, width = 150) {
  const one = JSON.stringify(v);
  if (v === null || typeof v !== 'object' || (depth > 0 && one.length <= width)) return one.replace(/,"/g, ', "').replace(/":/g, '": ');
  const pad = '  '.repeat(depth + 1); const end = '  '.repeat(depth);
  if (Array.isArray(v)) return `[\n${v.map((x) => pad + pretty(x, depth + 1, width)).join(',\n')}\n${end}]`;
  return `{\n${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${pad}${JSON.stringify(k)}: ${pretty(x, depth + 1, width)}`).join(',\n')}\n${end}}`;
}
export const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `${pretty(v)}\n`); };
export const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true })
  .sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : []);
