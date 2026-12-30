// 一場戰役（或一個兵器、武器）用得到哪些檔。開場的包、檢查工具都只問這裡，不各自找。
// 戰役檔看的是每一種玩法套完補丁的樣子，原文只是其中一種：無雙、變化、選項、挑戰卡、難度帶進來的，原文別處不一定寫過。
import { checkFile } from './checks/files.js';
import { expand, picksOf } from './expand.js';
import { PATHS, makeLibrary } from './load.js';
import { makeReport } from './report.js';
import { makeChecker } from './shape.js';

/** 點名了這一種，要連哪幾個檔一起收 */
const WITH = { unit: ['unit', 'hull', 'sink'], weapon: ['weapon'], rule: ['rules'] };

/** 少了必填格、寫壞的那一層收不到就算了：哪一格不對由檢查說，這裡不當掉 */
const attempt = (run) => { try { run(); } catch { /* 檢查會說 */ } };

/** 戰役檔點名的每一樣：{ refs: [{ kind, id }], terrains, modes }。型別寫成兵器、武器、規則包的格子都算，加新的格子不用改這裡 */
export function named(file) {
  const refs = new Map();
  const [terrains, modes] = [new Set(), new Set()];
  const see = (D) => {
    const c = makeChecker(makeReport());
    c.refs = refs;
    c.object('戰役檔', D, '');
    attempt(() => {
      for (const S of D.segments) {
        terrains.add(S.world?.terrain);
        for (const m of [S.play, ...Object.values(S.roles ?? {}).map((R) => R.play)]) if (m) modes.add(m);
      }
    });
  };
  see(file);
  attempt(() => { for (const { pick } of picksOf(file)) attempt(() => see(expand(file, pick).file)); });
  attempt(() => { for (const x of file.substitutes ?? []) refs.set(`unit ${x.use}`, { kind: 'unit', id: x.use }); });
  return { refs: [...refs.values()], terrains: [...terrains], modes: [...modes] };
}
/**
 * 用得到的檔案路徑，存在的才算。format＝campaign、unit 或 weapon，file＝它的內容（不含它自己）。
 * read(路徑) → 內容；pack＝自己的包；others＝其他的包（場景找不到時照這個順序找）；weapons＝原文沒寫、玩家自己配得到的武器
 */
export function reach(format, file, { read, pack, others = [], weapons = [] }) {
  const lib = makeLibrary(read, { pack, others, rules: format === 'campaign' && Array.isArray(file.rules) ? file.rules : [] });
  const seen = new Set();
  const go = (path, kind) => {
    if (!path || seen.has(path) || read(path) === undefined) return;
    seen.add(path);
    if (kind === 'unit' || kind === 'weapon') inside(kind, read(path));
  };
  /** 兵器、武器自己再點名的：掛載的武器、載的飛機、代替的彈… */
  const inside = (kind, j) => {
    follow(checkFile(kind, j, lib).refs.values());
    // 變體裡的砲座：沒寫 weapon 的，part 就是武器代號
    for (const m of Object.values(j.variants ?? {}).flatMap((x) => x.mounts ?? [])) go(PATHS.weapon(m.weapon ?? m.part), 'weapon');
  };
  const follow = (refs) => { for (const { kind, id } of refs) for (const f of WITH[kind] ?? []) go(PATHS[f](id), f); };
  if (format !== 'campaign') inside(format, file);
  else {
    const { refs, terrains, modes } = named(file);
    follow(refs);
    // 場景：和資料室同一個找法，先找到的那一個
    for (const t of terrains) for (const f of ['terrain', 'anchors']) go([...new Set([pack, 'common', ...others])].map((p) => PATHS[f](t, p)).find((p) => read(p) !== undefined), f);
    for (const m of modes) go(PATHS.mode(m), 'mode');
  }
  for (const w of weapons) go(PATHS.weapon(w), 'weapon');
  return [...seen].sort();
}
