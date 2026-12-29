// 一場戰役連同它指到的每一個檔，收成一包純 JSON：打包時做一次，開打時不用再讀檔。
import { checkCampaign } from './campaign.js';
import { checkFile } from './checks/files.js';
import { PATHS, applyOverrides, makeLibrary } from './load.js';
import { clone } from './shape.js';

const WITH = { unit: ['unit', 'hull', 'sink'], weapon: ['weapon'], rule: ['rules'] };
const TABLES = ['ground', 'score', 'ammo', 'sink-kinds'];
/** 這一場指到的兵器、船體、沉沒檔、武器、場景、規則包、玩法零件：檔案路徑。lib＝makeLibrary() 給的那一間；weapons＝這一場沒指到、玩家自己配得到的 */
export function reach(file, lib, read, pack, weapons = []) {
  const seen = new Set();
  const go = (path, format) => {
    if (!path || seen.has(path) || read(path) === undefined) return;
    seen.add(path);
    if (format !== 'unit' && format !== 'weapon') return;
    const j = read(path);
    follow(checkFile(format, j, lib).refs);
    // 變體裡的砲座：沒寫 weapon 的，part 就是武器代號
    for (const m of Object.values(j.variants ?? {}).flatMap((x) => x.mounts ?? [])) go(PATHS.weapon(m.weapon ?? m.part), 'weapon');
  };
  const follow = (refs) => { for (const { kind, id } of refs.values()) for (const f of WITH[kind] ?? []) go(PATHS[f](id), f); };
  follow(checkCampaign(file, lib).refs);
  for (const x of file.substitutes ?? []) for (const f of WITH.unit) go(PATHS[f](x.use), f);
  for (const S of file.segments) {
    for (const p of [pack, 'common']) for (const f of ['terrain', 'anchors']) go(PATHS[f](S.world.terrain, p), f);
    for (const m of [S.play, ...Object.values(S.roles).map((R) => R.play)]) if (m) go(PATHS.mode(m), 'mode');
  }
  for (const w of weapons) go(PATHS.weapon(w), 'weapon');
  for (const t of TABLES) go(PATHS[t](), t);
  return [...seen].sort();
}
/**
 * 開一場戰役：{ …戰役檔, files: { 路徑: 內容 } }。替換表開著就套好。找不到戰役檔丟例外。
 * weapons＝穿越自己配掛載時選得到的武器代號，由外殼給；沒給就只有這一場指到的。不存在的略過，真的掛了才由 fitRun、buildSetup 說 */
export function openCampaign(read, id, others = [], weapons = []) {
  const pack = id.split('.')[0];
  const lib = makeLibrary(read, { pack, others });
  const raw = lib.get('campaign', id);
  if (!raw) throw new Error(`沒有戰役 ${id}`);
  const file = applyOverrides(raw, lib.get('overrides', id));
  const files = Object.fromEntries(reach(file, makeLibrary(read, { pack, others, rules: file.rules ?? [] }), read, pack, weapons).map((p) => [p, read(p)]));
  return clone({ ...file, files });
}
