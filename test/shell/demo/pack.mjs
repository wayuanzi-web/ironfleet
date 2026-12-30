// 試玩頁要的三份小檔：模型清單、版本、特效表。打包與瀏覽器測試共用。模型用公開網站上那一份，先 `npm run assets:get`
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFx } from '../../../tools/fx/table.mjs';
import { FILES } from '../content.js';
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8'), json = (f) => JSON.parse(read(f));
/** 兵器代號 → 產物的名字、登記檔 */
const MODELS = { 'common.fa18e': ['fa18e', 'packs/common/models/air/fa18e/meta.json'], 'pacific.yamato-1945': ['yamato-1945', 'packs/pacific/models/sea/yamato-1945/meta.json'],
  'pacific.kagero-1945': ['kagero-1945', 'packs/pacific/models/sea/kagero-1945/meta.json'], 'pacific.a6m5': ['a6m5', 'packs/pacific/models/air/a6m5/meta.json'] };
/** @param {string} assets 產物放在哪，相對於頁面 @param {(id: string) => string | undefined} [key] 要哪一份；沒給用資料夾裡有的 */
export function files(assets, key) {
  const dir = join(ROOT, 'out/assets/index'), have = existsSync(dir) ? readdirSync(dir).map((f) => ({ key: f.slice(0, -5), ...json(`out/assets/index/${f}`) })) : [];
  const rows = Object.fromEntries(Object.entries(MODELS).map(([id, [name, meta]]) => { const want = key?.(name), r = have.find((x) => x.id === name && (!want || x.key === want)); return [id, r ? { id, flags: json(meta).flags, layers: r.layers, tex: r.tex } : null]; }));
  const content = createHash('sha256').update(FILES.map(read).join('\0')).update(read('test/shell/content.js')).digest('hex').slice(0, 16);
  return { 'model.json': JSON.stringify({ assets, rows }), 'about.json': JSON.stringify({ engine: read('engine/VERSION').trim(), content }), 'fx-table.json': JSON.stringify(readFx(ROOT)) };
}
