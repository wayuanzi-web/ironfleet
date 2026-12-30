// 一場戰役連同它用得到的每一個檔，收成一包純 JSON：打包時做一次，開打時不用再讀檔。要收哪些檔，只問 reach.js。
import { PATHS, applyOverrides, makeLibrary } from './load.js';
import { reach } from './reach.js';
import { clone } from './shape.js';

const TABLES = ['ground', 'score', 'ammo', 'sink-kinds'];
/**
 * 開一場戰役：{ …戰役檔, files: { 路徑: 內容 } }。替換表開著就套好。找不到戰役檔丟例外。
 * weapons＝穿越自己配掛載時選得到的武器代號，由外殼給；沒給就只有這一場用得到的。不存在的略過，真的掛了才由 fitRun、buildSetup 說 */
export function openCampaign(read, id, others = [], weapons = []) {
  const pack = id.split('.')[0];
  const lib = makeLibrary(read, { pack, others });
  const raw = lib.get('campaign', id);
  if (!raw) throw new Error(`沒有戰役 ${id}`);
  const file = applyOverrides(raw, lib.get('overrides', id));
  const paths = [...reach('campaign', file, { read, pack, others, weapons }), ...TABLES.map((t) => PATHS[t]()).filter((p) => read(p) !== undefined)].sort();
  return clone({ ...file, files: Object.fromEntries(paths.map((p) => [p, read(p)])) });
}
