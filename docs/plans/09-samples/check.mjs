// 核對：按鍵那一整套正式檔（engine/schema/pad/、seats/、engine/padkit/layouts/、語言檔）彼此對得上、排得下、印得下；這裡剩下的上限檔；公開接口的型別。
// 用法：node docs/plans/09-samples/check.mjs [--types]　--types 另外用 tsc 驗 engine/public.d.ts、example.ts，並把每個資料檔代進型別；那個檔不在就算沒過。
// 1–5（動作、短字、座位檔、版面、排得下）搬到 engine/padkit/check.js，測試也叫那一份。
import fs from 'node:fs';
import { checkPad } from '../../../engine/padkit/check.js';
import { expandSeat } from '../../../engine/padkit/seat.js';
import { loadPad } from '../../../test/padkit/load.mjs';
const dir = new URL('./', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const pad = loadPad();
const { bad, stats } = checkPad(pad);
const need = (ok, msg) => { if (!ok) bad.push(msg); };

// 6 上限檔：畫質四檔只增不減、八步齊全、倍率來源和型別同一份
const lim = read('limits.view.json'), T = ['low', 'standard', 'fine', 'unlimited'].map((t) => lim.view.tiers[t]);
const up = (a, b) => b === null || (a !== null && (Array.isArray(a) ? a.every((x, i) => x <= b[i]) : typeof a === 'number' ? a <= b : true));
for (let i = 1; i < 4; i++) for (const k in T[0]) need(k === 'fx' ? Object.keys(T[0].fx).every((f) => up(T[i - 1].fx[f], T[i].fx[f])) : up(T[i - 1][k], T[i][k]), `畫質檔 ${i}：${k} 比上一檔少`);
need(lim.view.steps.map((s) => s.step).join() === '1,2,3,4,5,6,7,8', '八步不齊');
// 戰役檔 budget 的 item（0-5b 附錄 A〔放寬〕）每一個都對得到一格和已登記的旋鈕；slots、attackers、inflight 屬於模擬，不在這裡
const items = 'tris draws close closeSegs scene particles textures downloadStart downloadHold downloadTotal';
need(Object.keys(lim.view.budget).join(' ') === items, `budget 對照表要剛好是 ${items}`);
const knobs = new Set(lim.view.steps.flatMap((s) => s.knobs)), dig = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
for (const [item, b] of Object.entries(lim.view.budget)) {
  for (const k of b.knobs) need(knobs.has(k), `budget ${item}：沒有 ${k} 這個旋鈕`);
  if (!b.owner) for (const t of b.at.includes('*') ? ['low', 'standard', 'fine'] : ['']) need(typeof dig(lim.view, b.at.replace('*', t)) === 'number', `budget ${item}：${b.at.replace('*', t)} 沒有數字`);
}

// 7 型別：公開接口自己過、範例過、每個資料檔都符合宣告
const pub = new URL('../../../engine/public.d.ts', dir);
if (process.argv.includes('--types') && !fs.existsSync(pub)) bad.push('型別：沒有驗。找不到 engine/public.d.ts');
else if (process.argv.includes('--types')) {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const tmp = new URL('_types.tmp.ts', dir), j = JSON.stringify;
  const rows = [`import type { ActionDef, ActionId, CellDef, KeyLabel, KeySub, LayoutFile, Limits, SeatFile, SeatSpec } from '../../../engine/public';`,
    `const ids = ${j(pad.actions.map((a) => a.id))} as const;`,
    `type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;`,
    `export const same: Same<ActionId, (typeof ids)[number]> = true;`,
    `export const defs: ActionDef[] = ${j(pad.actions)};`,
    `export const cells: Record<string, CellDef> = ${j(pad.cells)};`,
    `export const labels: KeyLabel[] = ${j(pad.labels)};`, `export const subs: KeySub[] = ${j(pad.subs)};`,
    ...Object.values(pad.seats).map((s, i) => `export const f${i}: SeatFile = ${j(s)};`),
    ...Object.keys(pad.seats).map((n, i) => `export const s${i}: SeatSpec = ${j(expandSeat(pad.seats, n))};`),
    `export const lim: Pick<Limits['guard'], 'memoryMB' | 'rate'> = ${j({ memoryMB: lim.guard.memoryMB, rate: lim.guard.rate })};`,
    ...Object.values(pad.layouts).map((l, i) => `export const l${i}: LayoutFile = ${j(l)};`)];
  fs.writeFileSync(tmp, rows.join('\n'));
  try {
    execFileSync('tsc', ['--noEmit', '--strict', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', ...[pub, new URL('example.ts', dir), tmp].map((u) => fileURLToPath(u))], { encoding: 'utf8' });
  } catch (e) { bad.push('型別：\n' + (e.stdout || e.message)); } finally { fs.unlinkSync(tmp); }
}

if (bad.length) { console.error([...new Set(bad)].slice(0, 60).join('\n') + `\n沒過：${new Set(bad).size} 項`); process.exit(1); }
console.log(`通過${process.argv.includes('--types') ? '（含型別）' : ''}：動作 ${stats.actions}、鍵名 ${stats.labels}、第二行 ${stats.subs}、座位檔 ${stats.seats}、版面 ${stats.layouts} 組、量字 ${stats.widths} 次；鍵距最小 ${stats.minGap.toFixed(1)}、最窄的鍵 ${stats.minKey.toFixed(1)}、底盤伸進準星區最多 ${stats.overAim.toFixed(0)}`);
