// 測試跑完的那一行結論：過幾條、沒過幾條、跳過幾條與名字。跳過的一定要看得到，不可以安靜跳過。
import fs from 'node:fs';
export const say = (n) => [`模型測試：${n.pass + n.fail + n.skip.length} 條，過 ${n.pass}、沒過 ${n.fail}、跳過 ${n.skip.length}`, ...n.skip.map(([name, why]) => `- 跳過：${name}${why && why !== true ? `（${why}）` : ''}`)].join('\n');
export default async function* tally(events) {
  const n = { pass: 0, fail: 0, skip: [] }; for await (const { type, data } of events) { if (!['test:pass', 'test:fail'].includes(type) || data.nesting || data.details?.type === 'suite') continue; if (data.skip !== undefined && data.skip !== false) n.skip.push([data.name, data.skip]); else n[type === 'test:pass' ? 'pass' : 'fail']++; }
  const text = say(n); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`); yield `\n${text}\n`;
}
