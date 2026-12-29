// 測試用的暫存 repo：假船、假零件、兩份假戰役，加上真的共用材質。每個測試自己一份，改壞也不影響別人。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Repo } from '../../models/lib/repo.mjs';
import { checkAll } from '../../models/lib/check.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { writeBack } from '../../models/lib/build.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { classicFile } from './classic/fetch.mjs';
export const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const SEED = path.join(os.tmpdir(), `models-seed-${process.pid}`);
export const git = (dir, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=noreply@anthropic.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export class Sand {
  constructor(dir) { this.dir = dir; this.out = path.join(dir, 'out'); }
  at(f) { return path.join(this.dir, 'packs/_fake', f); }
  edit(f, fn) { const p = this.at(f); const v = readJson(p); writeJson(p, fn(v) || v); return this; }
  repo() { return new Repo(this.dir); }
  async write(opt = {}) { const R = this.repo(); for (const e of R.models.values()) writeBack(R, e, await buildAny(R, e, { out: this.out, ...opt })); }
  check(opt = {}) { return checkAll(this.dir, { out: this.out, base: 'main', ...opt }); }
  commit(m = 'x') { git(this.dir, 'add', '-A'); git(this.dir, 'commit', '-q', '-m', m); return this; }
  branch(n = 'work') { git(this.dir, 'checkout', '-q', '-b', n); return this; }
}
let seed; // 建好、提交好的起點只做一次
export async function sand(t) {
  seed ||= (async () => { fs.rmSync(SEED, { recursive: true, force: true }); fs.mkdirSync(SEED, { recursive: true }); fs.cpSync(path.join(ROOT, 'tools/check/models/fixtures/packs'), path.join(SEED, 'packs'), { recursive: true }); for (const d of ['packs/common/materials', 'packs/pacific/liveries']) fs.cpSync(path.join(ROOT, d), path.join(SEED, d), { recursive: true }); fs.writeFileSync(path.join(SEED, '.gitignore'), 'out/\nnode_modules\n'); fs.cpSync(path.join(ROOT, 'tools/models/lib'), path.join(SEED, 'tools/models/lib'), { recursive: true }); git(SEED, 'init', '-q', '-b', 'main'); const s = new Sand(SEED); await s.write(); s.commit('起點'); await s.check(); })(); // 先跑一次檢查，材質的貼圖就在快取裡
  await seed; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-')); fs.cpSync(SEED, dir, { recursive: true }); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return new Sand(dir).branch();
}
export const { sha } = readJson(new URL('../../build/classic.json', import.meta.url).pathname); export const now = (f) => classicFile(sha, `assets/${f}.glb`);
// 搬進一艘經典版的船（不修補），當成已經在主線上
export async function ship(t, steps = [], { close = false, file = 'yamato', flags = { vertexPaint: true, bakedParts: true } } = {}) {
  const s = await sand(t); const d = s.at('models/sea/big'); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id: 'big', schema: 1, level: 3, origin: 'classic', template: null, parts: ['fake-gun'], flags }); writeJson(`${d}/refs.json`, { source: { author: 'x', license: '自己做的', classic: { file: 'x', commit: '0'.repeat(40) } } }); writeJson(`${d}/patch.json`, { schema: 1, from: { file: 'x', commit: sha }, type: 'ship', steps }); fs.copyFileSync(now(file), `${d}/source.glb`); if (close) fs.copyFileSync(now('yamato_cine'), `${d}/source-close.glb`);
  const build = async () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.big'), { out: s.out }); }; return { s, d, build, only: new Set(['_fake.big']) };
}
process.on('exit', () => fs.rmSync(SEED, { recursive: true, force: true }));
