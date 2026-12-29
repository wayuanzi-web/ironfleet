// 把 packs/common/fx/ 的效果檔收成一張表：打包、測試、展示頁都用這一支，不各讀各的。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
/** @param {string} root repo 的根目錄 @returns {{ table: Record<string, any>, defaults: any, scale: any, rolls: any }} `rolls`＝火球貼圖序列的說明；圖在 `tex/` */
export function readFx(root) {
  const dir = join(root, 'packs/common/fx'), json = (/** @type {string} */ f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const ids = readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(dir, d.name, 'fx.json'))).map(d => d.name).sort();
  return { table: Object.fromEntries(ids.map(id => [id, json(`${id}/fx.json`)])), defaults: json('defaults.json'), scale: json('scale.json'), rolls: json('tex/rolls.json') };
}
