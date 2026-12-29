// 版本字：提交時間（台灣時間）加提交編號前 7 碼。同一筆提交永遠得到同一個字。
'use strict';
const { execFileSync } = require('child_process');
module.exports = function version(ref = 'HEAD', cwd = process.cwd()) {
  const [sha, at] = execFileSync('git', ['log', '-1', '--format=%H %cI', ref], { cwd, encoding: 'utf8' }).trim().split(' ');
  const t = new Date(new Date(at).getTime() + 8 * 3600e3).toISOString();
  return { sha, text: `${t.slice(0, 10)} ${t.slice(11, 16)} ${sha.slice(0, 7)}` };
};
if (require.main === module) console.log(module.exports(process.argv[2]).text);
