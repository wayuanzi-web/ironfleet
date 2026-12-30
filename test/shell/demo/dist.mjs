// 打包成 dist/ 的共同做法，07-shell 與 07-stress 都用：照 repo 原來的資料夾放，只收用得到的檔。模型用公開網站上那一份（assets/），這裡只帶清單。
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from './pack.mjs';
const OUT = join(ROOT, 'dist'), read = (/** @type {string} */ f) => readFileSync(join(ROOT, f), 'utf8');
/** 外殼、引擎、按鍵的假資料：每一頁都要 */
const BASIC = [...['shell', 'air', 'core', 'world', 'schema', 'base', 'padkit', 'save', 'fx', 'ship'].map((d) => `engine/${d}`), 'seats', 'packs/common/lang/zh-TW', 'packs/common/fx/tex', ...['page.js', 'fake.js', 'demo/hud.json', 'demo/text.json'].map((f) => `test/padkit/${f}`)];
/** 說明檔、型別檔、測試不帶，只留替身要用的那一支 */
const keep = (/** @type {string} */ s) => !/\.md$|\.test\.m?js$|\.d\.ts$/.test(s) && (!/\/engine\/.*\/test(\/|$)/.test(s) || /engine\/core\/test(\/fakes\.js)?$/.test(s));
/** 產物的名字 → 現在這一版的代號 @returns {Record<string, string>} */
export const keysNow = () => Object.fromEntries(execFileSync('node', ['tools/models/lib/cli.mjs', 'keys'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').map((l) => l.trim().split(' ')).map(([id, key]) => [(/** @type {string} */ (id.split('.').at(-1))), key]));
/** @param {{ take: readonly string[], page: string, made: Record<string, string | Buffer>, none?: readonly string[] }} o `take`＝另外要帶的檔與資料夾；`page`＝首頁；`made`＝另外產生的檔；`none`＝沒有現在這一版的模型，加 `--loose` 才放行 */
export function dist({ take, page, made, none = [] }) {
  if (none.length && !process.argv.includes('--loose')) throw new Error(`沒有現在這一版的模型：${none.join('、')}。先跑 npm run assets:get`);
  const put = (/** @type {string} */ f, /** @type {string | Buffer} */ t) => { mkdirSync(dirname(join(OUT, f)), { recursive: true }); writeFileSync(join(OUT, f), t); }, all = [...BASIC, ...take];
  rmSync(OUT, { recursive: true, force: true });
  for (const f of all) { if (!existsSync(join(ROOT, f))) throw new Error(`少了 ${f}`); mkdirSync(dirname(join(OUT, f)), { recursive: true }); cpSync(join(ROOT, f), join(OUT, f), { recursive: true, filter: keep }); }
  // 舊一點的手機瀏覽器不認得直接引用 JSON 的寫法：改成一支小程式
  let turned = 0;
  for (const f of readdirSync(OUT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.js'))) { const t = readFileSync(join(OUT, f), 'utf8'), u = t.replace(/(from\s*['"])([^'"]+\.json)(['"])\s*with\s*\{\s*type:\s*['"]json['"]\s*\}/g, (_m, a, p, c) => { const j = join(dirname(f), p); put(`${j}.js`, `export default ${readFileSync(join(OUT, j), 'utf8').trim()};\n`); turned++; return `${a}${p}.js${c}`; }); if (u !== t) writeFileSync(join(OUT, f), u); }
  for (const [to, from] of Object.entries(JSON.parse(read('engine/base/vendor.json')).files)) put(to, read(from).replace(/ \([\w.+-]+@[\w.-]+\)/g, '')); // 版權那一行留著，只拿掉作者的信箱
  cpSync(join(ROOT, 'node_modules/three/LICENSE'), join(OUT, 'vendor/LICENSE'));
  for (const [f, t] of Object.entries(made)) put(f, t); put('index.html', read(page));
  console.log(`dist/ 打包好了：${all.length} 項，改寫 ${turned} 處引用${none.length ? `；沒有模型：${none.join('、')}` : ''}`);
}
