// 把展示頁打包成 dist/：照 repo 原來的資料夾放，只收用得到的檔、不收說明檔。之後 node tools/build/publish.js 09-base
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), OUT = join(ROOT, 'dist');
const TAKE = ['engine/padkit', 'engine/schema/pad', 'engine/save/settings.js', 'engine/save/text.js', 'seats', 'packs/common/lang/zh-TW', ...['page.js', 'stage.js', 'fake.js', 'demo/main.js', 'demo/hud.json', 'demo/lesson.json', 'demo/page.json', 'demo/text.json'].map((f) => `test/padkit/${f}`)];
rmSync(OUT, { recursive: true, force: true });
for (const f of TAKE) { if (!existsSync(join(ROOT, f))) throw new Error(`少了 ${f}`); mkdirSync(dirname(join(OUT, f)), { recursive: true }); cpSync(join(ROOT, f), join(OUT, f), { recursive: true, filter: (s) => !s.endsWith('.md') }); }
const html = readFileSync(join(ROOT, 'test/padkit/demo/index.html'), 'utf8'), to = html.replace('src="./main.js"', 'src="./test/padkit/demo/main.js"');
if (to === html) throw new Error('index.html 裡找不到 main.js');
writeFileSync(join(OUT, 'index.html'), to);
console.log(`dist/ 打包好了：${TAKE.length} 項`);
