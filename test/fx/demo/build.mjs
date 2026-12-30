// 把展示頁打包成 dist/：照 repo 原來的資料夾放，只收用得到的檔、不收說明檔與測試。之後 node tools/build/publish.js 27-fx
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFx } from '../../../tools/fx/table.mjs';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), DEMO = 'test/fx/demo', FILES = readdirSync(join(ROOT, DEMO)), OUT = join(ROOT, 'dist'), ENGINE = ['base', 'fx', 'world', 'schema', 'core/limits.json'];
const TAKE = [...ENGINE.map(d => `engine/${d}`), ...['packs/common/fx/tex'].filter(f => existsSync(join(ROOT, f))), 'engine/world/test/island.js', ...readdirSync(join(ROOT, 'test/fx')).filter(f => f.endsWith('.js')).map(f => `test/fx/${f}`), ...FILES.filter(f => /\.js(on)?$/.test(f)).map(f => `${DEMO}/${f}`)];
rmSync(OUT, { recursive: true, force: true });
for (const f of TAKE) { if (!existsSync(join(ROOT, f))) throw new Error(`少了 ${f}`); mkdirSync(dirname(join(OUT, f)), { recursive: true }); cpSync(join(ROOT, f), join(OUT, f), { recursive: true, filter: s => !s.endsWith('.md') && (f.includes('test/') || !/\/test(\/|$)/.test(s)) }); }
// 外部檔的檔頭有作者的電子郵件，公開前拿掉；授權那一行留著
for (const [to, from] of Object.entries(JSON.parse(readFileSync(join(ROOT, 'engine/base/vendor.json'), 'utf8')).files)) { mkdirSync(dirname(join(OUT, to)), { recursive: true }); writeFileSync(join(OUT, to), readFileSync(join(ROOT, from), 'utf8').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')); }
writeFileSync(join(OUT, 'fx-table.json'), JSON.stringify(readFx(ROOT)));
// 展示頁資料夾裡有幾頁就打包幾頁；每一頁的程式改指到原來的位置
for (const page of FILES.filter(f => f.endsWith('.html'))) { const html = readFileSync(join(ROOT, DEMO, page), 'utf8'), to = html.replace(/src="\.\/(\w+\.js)"/, `src="./${DEMO}/$1"`); if (to === html) throw new Error(`${page} 裡找不到程式`); writeFileSync(join(OUT, page), to); }
console.log('dist/ 打包好了');
