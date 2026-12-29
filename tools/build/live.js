// 推完 gh-pages 之後：真的打開網址，看版本字換了沒。
// 實測流程用內建權杖推，網站自己就會重建；等了 3 分鐘還是舊的，才呼叫一次「要求重建」（重建次數每小時有限，不多叫）。
// 用法 node tools/build/live.js main "<版本字>"　要有 GH_TOKEN 與 GITHUB_REPOSITORY
'use strict';
const fs = require('fs');
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function live({ name, version, repo, token, limit = 900, every = 10, askAfter = 180, get = fetch, sleep = wait, now = Date.now }) {
  const t0 = now();
  const [owner, project] = repo.split('/');
  const url = `https://${owner}.github.io/${project}/preview/${name}/`;
  const ask = async () => {
    const res = await get(`https://api.github.com/repos/${repo}/pages/builds`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    return `要求重建 HTTP ${res.status}`;
  };
  let asked = '網站自己重建';
  for (;;) {
    try {
      const r = await get(`${url}?t=${now()}`, { cache: 'no-store' });
      if (r.ok && (await r.text()).includes(version)) return { ok: true, asked, seconds: Math.round((now() - t0) / 1000), url };
    } catch { /* 連不到就下一輪再試 */ }
    if ((now() - t0) / 1000 >= limit) return { ok: false, asked, seconds: Math.round((now() - t0) / 1000), url };
    if (asked === '網站自己重建' && (now() - t0) / 1000 >= askAfter) asked = await ask();
    await sleep(every);
  }
}
module.exports = { live };

if (require.main === module) {
  const [name, version] = process.argv.slice(2);
  live({ name, version, repo: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN }).then((r) => {
    const line = `${r.asked}；${r.ok ? `${r.seconds} 秒後網站看得到新版本` : `等了 ${r.seconds} 秒網站還是舊的`}`;
    console.log(line);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `note=${line}\n`);
    process.exit(r.ok ? 0 : 1);
  });
}
