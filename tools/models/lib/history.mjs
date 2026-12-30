// 從 git 拿以前的樣子：合併前的登記資料、鎖住的舊版工具。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const HERE = 'tools/models/lib'; const git = (root, ...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe'] });
export const mergeBase = (root, ref) => git(root, 'merge-base', ref, 'HEAD').toString().trim();
export function jsonAt(root, ref, file) { try { return JSON.parse(git(root, 'show', `${ref}:${file}`).toString()); } catch { return null; } }
export function hasAt(root, ref, file) { try { git(root, 'cat-file', '-e', `${ref}:${file}`); return true; } catch { return false; } }
export function treeAt(root, ref, dir, paths) { // 把某一版的幾個資料夾攤到 dir
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const have = paths.filter((p) => { try { git(root, 'cat-file', '-e', `${ref}:${p}`); return true; } catch { return false; } }); if (!have.length) return dir; execFileSync('tar', ['x', '-C', dir], { input: git(root, 'archive', '--format=tar', ref, ...have), maxBuffer: 1 << 29 }); return dir;
}
// 合併前的內容包（只拿 .json）攤到 dir，用同一個 Repo 讀：才知道那時有哪些模型與兵器、誰用到它
export function packsAt(root, ref, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const list = git(root, 'ls-tree', '-r', '-z', '--name-only', ref, '--', 'packs').toString().split('\0').filter((f) => f.endsWith('.json')); if (!list.length) return dir;
  execFileSync('tar', ['x', '-C', dir], { input: git(root, 'archive', '--format=tar', ref, '--', ':(glob)packs/**/*.json'), maxBuffer: 1 << 29 }); return dir;
}
// 某一版的建模工具：從歷史找到 VERSION.json 寫那一版的最後一次提交，攤到 out/lib/<版本>/
export async function libAt(repo, version, out) {
  const dir = path.join(out, 'lib', version); const lib = path.join(dir, HERE); if (!fs.existsSync(path.join(lib, 'build.mjs'))) { const f = `${HERE}/VERSION.json`; const hit = git(repo.root, 'log', '--format=%H', '--', HERE).toString().split('\n').filter(Boolean).find((c) => jsonAt(repo.root, c, f)?.version === version); if (!hit) throw new Error(`歷史裡找不到第 ${version} 版的建模工具（libPin）`); treeAt(repo.root, hit, dir, [HERE]); if (!fs.existsSync(path.join(dir, 'node_modules'))) fs.symlinkSync(path.join(path.resolve(new URL('../../..', import.meta.url).pathname), 'node_modules'), path.join(dir, 'node_modules')); }
  fs.copyFileSync(path.join(path.resolve(new URL('../../..', import.meta.url).pathname), 'package-lock.json'), path.join(dir, 'package-lock.json')); // 舊版工具用的也是現在裝的套件
  return { lib, build: await import(pathToFileURL(path.join(lib, 'build.mjs'))), repo: await import(pathToFileURL(path.join(lib, 'repo.mjs'))) };
}
