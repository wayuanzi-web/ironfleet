// 自製船的產生器：plans/<代號>.mjs ＋ 樣板 → 模型與單位資料夾的來源檔；parts.mjs → 零件庫。
// 用法：node tools/models/patches/ship/make.mjs [代號…]（沒寫就全部重做）；--check 只比對、不寫。產生完再跑 npm run models -- write 代號。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { cruiser } from './jp-ca.mjs';
import { carrier } from './carrier.mjs';
import { merchant } from './merchant.mjs';
import { destroyer } from './destroyer.mjs';
import { DD_PARTS } from './dd-parts.mjs';
import { partFiles } from './parts.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../../..');
export const TEMPLATES = { 'myoko-1942': cruiser }; // 軍艦（測試在 ship-kit.test.mjs）
export const MERCHANTS = { 'genyo-1944': merchant }; // 商船（測試在 merchant-kit.test.mjs，多查油艙）
export const CARRIERS = { 'hiyo-1944': carrier, 'taiho-1944': carrier }; // 航空母艦（測試在 carrier-kit.test.mjs，多查升降機與機庫）
export const DESTROYERS = { 'akizuki-1945': destroyer, 'suzutsuki-1945': destroyer, 'yugumo-1945': destroyer, 'asashio-1945': destroyer, 'hatsuharu-1945': destroyer, 'kagero-1945': destroyer, 'kagero-1942': destroyer }; // 驅逐艦（測試在 destroyer-kit.test.mjs）
const ALL = { ...TEMPLATES, ...MERCHANTS, ...CARRIERS, ...DESTROYERS };
// 一筆一行：和手寫的資料檔同一個樣子，看差異方便
const LIMIT = 160;
const show = (v, pad = '') => { const one = JSON.stringify(v); if (v === null || typeof v !== 'object' || (one.length < LIMIT && pad) || (Array.isArray(v) && v.every((x) => typeof x !== 'object'))) return one; const p = `${pad} `; if (Array.isArray(v)) return `[\n${v.map((x) => p + (pad.length >= 1 ? JSON.stringify(x) : show(x, p))).join(',\n')}\n${pad}]`; return `{\n${Object.entries(v).map(([k, x]) => `${p}${JSON.stringify(k)}: ${pad.length >= 1 ? JSON.stringify(x) : show(x, p)}`).join(',\n')}\n${pad}}`; };
export const text = (v) => `${show(v)}\n`;
export async function files(id) {
  const plan = (await import(pathToFileURL(path.join(import.meta.dirname, 'plans', `${id}.mjs`)).href)).default; const m = ALL[id](plan); const [model, unit] = [`packs/pacific/models/sea/${id}`, `packs/pacific/units/${id}`];
  return { [`${model}/params.json`]: text(m.params), [`${model}/detail/3.json`]: text(m.detail), [`${unit}/zones.src.json`]: text(m.zones), [`${unit}/sink.src.json`]: text(m.sink) };
}
export const parts = (root = ROOT) => Object.fromEntries([...partFiles(root), ...partFiles(root, DD_PARTS)].flatMap((p) => Object.entries(p.files).map(([f, v]) => [`${p.dir}/${f}`, text(v)])));
export async function all(ids = Object.keys(ALL)) { const out = parts(); for (const id of ids) Object.assign(out, await files(id)); return out; }
export const stale = async (root = ROOT) => Object.entries(await all()).filter(([f, t]) => !fs.existsSync(path.join(root, f)) || fs.readFileSync(path.join(root, f), 'utf8') !== t).map(([f]) => f);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2); const ids = args.filter((a) => !a.startsWith('--')); const bad = ids.filter((i) => !ALL[i]); if (bad.length) { console.error(`沒有 ${bad} 的參數檔；有：${Object.keys(ALL)}`); process.exit(1); }
  if (args.includes('--check')) { const old = await stale(); for (const f of old) console.error(`過期：${f}`); process.exit(old.length ? 1 : 0); }
  for (const [f, t] of Object.entries(await all(ids.length ? ids : undefined))) { const p = path.join(ROOT, f); if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === t) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); console.log(`寫好 ${f}`); }
}
