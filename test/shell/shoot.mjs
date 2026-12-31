// 開試玩頁拍照：node test/shell/shoot.mjs 資料夾 [秒數,…]。推的時候會自己鎖定、丟飛彈。軟體畫圖很慢，時間自己一格一格推，不等真的時鐘
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../base/serve.mjs';
import { open } from './page.mjs';
const [dir = 'out/shell', times = '0,4,12'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const browser = await launch(), x = await open(browser, { scale: 2 }); let at = 0;
for (const t of times.split(',').map(Number)) { for (; at < t; at++) { await x.page.evaluate(() => { const b = shell.flow.battle; if (b && shell.flow.state === 'fight') { if (!b.snapshot().player.target) b.act('target.next'); else b.act('drop.main'); } }); await x.page.evaluate(() => window.frames(1)); } await x.run(0.1); await x.page.screenshot({ path: join(dir, `t${String(t).padStart(3, '0')}.png`) }); }
console.log(JSON.stringify(await x.page.evaluate(() => ({ state: shell.flow.state, notes: shell.notes, stat: shell.base.stat }))), x.bad); await browser.close(); await x.web.close();
