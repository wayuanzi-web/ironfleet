// 把試飛頁打包成 dist/：照 repo 原來的資料夾放，只收用得到的檔、不收說明檔與測試。之後 node tools/build/publish.js 01-flight
// 飛機模型用公開網站上那一份（assets/），這裡只帶清單；要先 node tools/models/lib/cli.mjs build fa18e
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), OUT = join(ROOT, 'dist'), read = (f) => readFileSync(join(ROOT, f), 'utf8'), put = (f, t) => { mkdirSync(dirname(join(OUT, f)), { recursive: true }); writeFileSync(join(OUT, f), t); };
const TAKE = ['engine/air', 'engine/core', 'engine/world', 'engine/schema', 'engine/base', 'engine/padkit', 'engine/save', 'seats', 'packs/common/lang/zh-TW', 'packs/common/units/fa18e/unit.json', 'packs/common/units/fa18e/hull.json', 'test/air/stage.js', 'test/air/demo/main.js', 'test/air/demo/course.js', 'test/air/demo/page.json', ...['page.js', 'stage.js', 'fake.js', 'demo/hud.json', 'demo/text.json'].map((f) => `test/padkit/${f}`)];
/** 測試檔不帶，只留開場要用的那一支 */
const keep = (s) => !/\.md$|\.test\.m?js$|\.d\.ts$/.test(s) && (!/\/engine\/.*\/test(\/|$)/.test(s) || /engine\/core\/test(\/fakes\.js)?$/.test(s));
rmSync(OUT, { recursive: true, force: true });
for (const f of TAKE) { if (!existsSync(join(ROOT, f))) throw new Error(`少了 ${f}`); mkdirSync(dirname(join(OUT, f)), { recursive: true }); cpSync(join(ROOT, f), join(OUT, f), { recursive: true, filter: keep }); }
// 舊一點的手機瀏覽器不認得直接引用 JSON 的寫法：改成一支小程式
const files = readdirSync(OUT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.js')); let turned = 0;
for (const f of files) { const t = readFileSync(join(OUT, f), 'utf8'), u = t.replace(/(from\s*['"])([^'"]+\.json)(['"])\s*with\s*\{\s*type:\s*['"]json['"]\s*\}/g, (_m, a, p, c) => { const j = join(dirname(f), p); put(`${j}.js`, `export default ${readFileSync(join(OUT, j), 'utf8').trim()};\n`); turned++; return `${a}${p}.js${c}`; }); if (u !== t) writeFileSync(join(OUT, f), u); }
const vendor = JSON.parse(read('engine/base/vendor.json')); for (const [to, from] of Object.entries(vendor.files)) { mkdirSync(dirname(join(OUT, to)), { recursive: true }); put(to, read(from).replace(/ \([\w.+-]+@[\w.-]+\)/g, '')); } /* 版權那一行留著，只拿掉作者的信箱 */ cpSync(join(ROOT, 'node_modules/three/LICENSE'), join(OUT, 'vendor/LICENSE'));
const key = execFileSync('node', ['tools/models/lib/cli.mjs', 'keys', 'fa18e'], { cwd: ROOT, encoding: 'utf8' }).trim().split(' ').at(-1), { layers, tex, id } = JSON.parse(read(`out/assets/index/${key}.json`));
put('model.json', JSON.stringify({ assets: process.argv[2] ?? '../../assets/', row: { id, key, layers: { ...layers, seat: null }, tex } }));
const view = JSON.parse(read('docs/plans/09-samples/limits.view.json')); put('limits.json', JSON.stringify({ view: view.view, guard: view.guard })); put('index.html', read('test/air/demo/index.html'));
console.log(`dist/ 打包好了：${TAKE.length} 項，改寫 ${turned} 處引用`);
