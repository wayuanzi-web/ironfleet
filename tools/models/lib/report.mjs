// 自動流程用：把截圖放進 shots 分支，把「改了哪些模型」那張表貼到合併請求（同一則一直改，不洗版）。
// 用法 node tools/models/lib/report.mjs <shots 裡的資料夾名> [合併請求編號]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readJson } from './util.mjs';
export const MARK = '<!-- models -->';
export function comment(md, shots, base) { // 每個模型一段：前後對照放最前面
  const out = [MARK, '### 模型的改動', '', md.trim(), '']; for (const s of shots) { const first = s.files.find((f) => /-compare\./.test(f)) || s.files.find((f) => /-angles\./.test(f)); out.push(`**${s.ref}**${s.diff === null ? '' : `　和改前比，畫面最多差 ${(s.diff * 100).toFixed(1)}%（左：改前，中：改後，右：不同的地方標紅）`}`, '', `![${s.ref}](${base}/${first})`, '', s.files.filter((f) => f !== first).map((f) => `[${{ angles: '8 個角度', close: '近景', damage: '三級受損', joints: '可動件轉到底', crowd: '24 份一起擺', compare: '前後對照' }[f.match(/-(\w+)\.webp$/)[1]]}](${base}/${f})`).join('　'), ''); } return out.join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [name, number] = process.argv.slice(2); const src = 'out/shots-models'; const list = readJson(path.join(src, 'shots.json'), []); if (!list.length) { console.log('沒有要拍的模型，不貼'); process.exit(0); }
  const r = createRequire(import.meta.url)('../../build/shots.js').shots(name, { src }); console.log(`截圖：shots 分支 ${name}（${r?.sha || '沒有圖'}）`); if (!number) process.exit(0);
  const repo = process.env.GITHUB_REPOSITORY; const gh = (...a) => execFileSync('gh', ['api', ...a], { encoding: 'utf8' }).trim(); const body = comment(fs.readFileSync('out/models.md', 'utf8'), list, `https://raw.githubusercontent.com/${repo}/${r.sha}/${name}`); fs.writeFileSync('out/models-comment.md', body);
  const old = gh(`repos/${repo}/issues/${number}/comments?per_page=100`, '--jq', `[.[] | select(.body | startswith("${MARK}")) | .id][0] // empty`); if (old) gh('-X', 'PATCH', `repos/${repo}/issues/comments/${old}`, '-F', 'body=@out/models-comment.md'); else gh(`repos/${repo}/issues/${number}/comments`, '-F', 'body=@out/models-comment.md'); console.log('表貼好了');
}
