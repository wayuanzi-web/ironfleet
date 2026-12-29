'use strict';
// 設計書附的核對程式也算測試：正式的引擎與格式工具接手以前，public.d.ts 改了要跟它們對得上。接手的工作（1-1 之後的 1-2、1-3a、1-6f）刪掉資料夾時，這裡會自己略過
const test = require('node:test');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../../..');
const run = (f, ...a) => {
  const sep = path.delimiter;
  execFileSync(process.execPath, [f, ...a], { cwd: ROOT, stdio: 'pipe', env: { ...process.env, PATH: `${path.join(ROOT, 'node_modules/.bin')}${sep}${process.env.PATH}` } });
};
for (const [name, f, ...a] of [
  ['只有一段的戰役怎麼判、整場無雙換到哪一格', 'docs/plans/07-single/check.mjs', 'docs/plans/08-samples'],
  ['動作清單、座位檔、版面檔，和 public.d.ts 的動作代號一致', 'docs/plans/09-samples/check.mjs', '--types'],
]) test(`設計書的核對：${name}`, { skip: !fs.existsSync(path.join(ROOT, f)) && '那個資料夾已經刪掉' }, () => run(f, ...a));
