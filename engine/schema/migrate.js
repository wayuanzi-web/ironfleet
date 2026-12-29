// 舊版的檔升到現在這一版，一次升一版。引擎讀到舊檔在記憶體裡升；要改檔用 tools/check/format/migrate.js。
import { VERSIONS, STEPS } from './migrate/index.js';

/** 回傳 { file, from, to }；不用升時 file 就是原來那一份 */
export function upgrade(format, file, { versions = VERSIONS, steps = STEPS } = {}) {
  const to = versions[format];
  if (!to) throw new Error(`沒有格式 ${format}`);
  const from = file?.schema;
  // 沒有 impact 這一種檔；其他的沒寫 schema 由欄位檢查去講
  if (!Number.isInteger(from) || from === to) return { file, from: from ?? to, to };
  if (from > to) throw new Error(`這一份是第 ${from} 版的 ${format}，這個引擎只看得懂到第 ${to} 版`);
  let out = file;
  for (let v = from; v < to; v++) {
    const up = steps[format]?.[v];
    if (!up) throw new Error(`${format} 第 ${v} 版升到第 ${v + 1} 版的程式不在 migrate/`);
    out = { ...up(out), schema: v + 1 };
  }
  return { file: out, from, to };
}
