// 用 Blender 的 Python 模組跑建模腳本。它結束時會當掉（代碼 139）是正常的：只看檔案有沒有出來、檢查過不過。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
// GitHub 的機器沒有預裝：用到才裝（約 20 秒），同一次流程只裝一次
function install() {
  const dir = path.join(os.tmpdir(), 'models-python'); const r = spawnSync('sh', [new URL('./setup-blender.sh', import.meta.url).pathname, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); if (r.status) throw new Error(`Blender 裝不起來：\n${r.stderr.slice(-1500)}`); return (process.env.MODELS_PYTHON = path.join(dir, 'bin/python'));
}
export function runBlender(args, out, { env = {}, cwd } = {}) {
  const py = process.env.MODELS_PYTHON || (process.env.CI && install()); if (!py || !fs.existsSync(py)) throw new Error('沒有 Blender 的 Python：先跑 tools/models/lib/setup-blender.sh，再把 MODELS_PYTHON 指到它印出來的路徑');
  fs.rmSync(out, { force: true }); const r = spawnSync(py, ['-I', ...args], { cwd: cwd || path.dirname(args[0]), encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, ...env } });
  if (!fs.existsSync(out) || !fs.statSync(out).size) throw new Error(`建模腳本沒有產生 ${path.basename(out)}（代碼 ${r.status ?? r.signal}）：\n${`${r.stdout}\n${r.stderr}`.slice(-1500)}`);
  return { log: r.stdout, crashedAtExit: r.status !== 0 };
}
