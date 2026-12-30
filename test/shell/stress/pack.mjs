// 壓力測試頁要的小檔：模型清單（現成的；方塊由頁面自己做）、版本、特效表。打包與瀏覽器測試共用
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFx } from '../../../tools/fx/table.mjs';
import { ROOT } from '../demo/pack.mjs';
import { FILES, MODELS } from './field.js';
const read = (/** @type {string} */ f) => readFileSync(join(ROOT, f), 'utf8'), json = (/** @type {string} */ f) => JSON.parse(read(f));
/** @param {string} assets 產物放在哪，相對於頁面 @param {(id: string) => string | undefined} [key] 要哪一份；沒給用資料夾裡有的 */
export function files(assets, key) {
  const dir = join(ROOT, 'out/assets/index'), have = existsSync(dir) ? readdirSync(dir).map((f) => ({ key: f.slice(0, -5), ...json(`out/assets/index/${f}`) })) : [];
  const metaOf = (/** @type {string} */ id, /** @type {string} */ name) => { const pack = id.split('.')[0]; for (const k of ['air', 'sea']) { const f = `packs/${pack}/models/${k}/${name}/meta.json`; if (existsSync(join(ROOT, f))) return json(f); } return {}; };
  const rows = Object.fromEntries(Object.entries(MODELS).map(([id, name]) => { const want = key?.(name), r = have.find((x) => x.id === name && (!want || x.key === want)); return [id, r ? { id, flags: metaOf(id, name).flags, layers: r.layers, tex: r.tex } : null]; }));
  const content = createHash('sha256').update(FILES.map(read).join('\0')).update(read('test/shell/stress/field.js')).digest('hex').slice(0, 16);
  return { made: { 'model.json': JSON.stringify({ assets, rows }), 'about.json': JSON.stringify({ engine: read('engine/VERSION').trim(), content }), 'fx-table.json': JSON.stringify(readFx(ROOT)) }, none: Object.keys(rows).filter((id) => !rows[id]) };
}
