// 拿經典版某一版的某一個檔來測：只讀，放在 repo 以外的暫存資料夾，推送網址先改成 DISABLED。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { repo } = createRequire(import.meta.url)('../../../build/classic.json');
const dir = process.env.CLASSIC_DIR || path.join(os.tmpdir(), 'classic-read-only'); const git = (...a) => execFileSync('git', a, { cwd: dir, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
export function classicDir() { // 好幾個測試檔同時跑：各自抓到旁邊，先放好的算數
  if (fs.existsSync(path.join(dir, '.git'))) return dir; const mine = `${dir}-${process.pid}`; const run = (...a) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'pipe'] }); run('clone', '-q', '--filter=blob:none', '--no-checkout', repo, mine); run('-C', mine, 'remote', 'set-url', '--push', 'origin', 'DISABLED'); try { fs.renameSync(mine, dir); } catch { fs.rmSync(mine, { recursive: true, force: true }); } return dir;
}
export function classicFile(commit, file) {
  const out = path.join(os.tmpdir(), 'classic-files', `${commit}-${path.basename(file)}`); if (fs.existsSync(out)) return out; classicDir();
  fs.mkdirSync(path.dirname(out), { recursive: true }); const b = git('show', `${commit}:${file}`); fs.writeFileSync(`${out}.tmp${process.pid}`, b); fs.renameSync(`${out}.tmp${process.pid}`, out); return out;
}
