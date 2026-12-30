// 把展示頁打包成 dist/：照 repo 原來的資料夾放，只收用得到的檔、不收說明檔與測試。先 npm run assets:get 才有真的模型。之後 node tools/build/publish.js 09-sink
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readFx } from '../../../tools/fx/table.mjs';
import { ROOT, ships } from '../load.mjs';
const OUT = join(ROOT, 'dist'), TAKE = [...['base', 'fx', 'world', 'ship', 'schema', 'core/limits.json'].map(d => `engine/${d}`), ...['packs/common/fx/tex'].filter(f => existsSync(join(ROOT, f))), 'engine/world/test/island.js', 'test/fx/stage.js', 'test/sink/stage.js', 'test/sink/verdict.js', 'test/sink/demo/main.js', 'test/sink/demo/words.json'];
rmSync(OUT, { recursive: true, force: true });
for (const f of TAKE) { if (!existsSync(join(ROOT, f))) throw new Error(`少了 ${f}`); mkdirSync(dirname(join(OUT, f)), { recursive: true }); cpSync(join(ROOT, f), join(OUT, f), { recursive: true, filter: s => !s.endsWith('.md') && (f.includes('test/') || !/\/test(\/|$)/.test(s)) }); }
// 外部檔的檔頭有作者的電子郵件，公開前拿掉；授權那一行留著
for (const [to, from] of Object.entries(JSON.parse(readFileSync(join(ROOT, 'engine/base/vendor.json'), 'utf8')).files)) { mkdirSync(dirname(join(OUT, to)), { recursive: true }); writeFileSync(join(OUT, to), readFileSync(join(ROOT, from), 'utf8').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')); }
const list = ships(); writeFileSync(join(OUT, 'fx-table.json'), JSON.stringify(readFx(ROOT))); writeFileSync(join(OUT, 'sink-ships.json'), JSON.stringify(list));
const html = readFileSync(join(ROOT, 'test/sink/demo/index.html'), 'utf8'), to = html.replace('src="./main.js"', 'src="./test/sink/demo/main.js"'); if (to === html) throw new Error('index.html 裡找不到 main.js');
writeFileSync(join(OUT, 'index.html'), to); console.log(`dist/ 打包好了；有模型的船：${Object.values(list).filter(s => s.row).map(s => s.name).join('、') || '沒有，先跑 npm run assets:get'}`);
