// 固定名稱的比對。資料在 names.json。
import fs from 'node:fs';
export const NAMES = JSON.parse(fs.readFileSync(new URL('./names.json', import.meta.url), 'utf8'));
const any = (list) => new RegExp(`^(?:${list.join('|')})$`);
const all = (o) => any(Object.values(o).flat());
const RE = { root: any(NAMES.roots), static: all(NAMES.static), joint: all(NAMES.joints), chunk: any([NAMES.chunks]), drop: any([NAMES.drops]), meshOf: new RegExp(`^${NAMES.meshOf}$`) };
export const MATERIALS = new Set(NAMES.materials);
export const anchorKind = (name) => Object.keys(NAMES.anchors).find((p) => name.startsWith(p)) || null;

// 這個節點名稱是哪一種：root、joint（會動）、static、anchor（量測點）、chunk、drop（會掉的零件）、mesh（某個轉軸底下的網格）、null＝不認得
export function kindOf(name) {
  if (RE.root.test(name)) return 'root';
  if (anchorKind(name)) return 'anchor';
  if (RE.joint.test(name)) return 'joint';
  if (RE.static.test(name)) return 'static';
  if (RE.chunk.test(name)) return 'chunk';
  if (RE.drop.test(name)) return 'drop';
  if (RE.meshOf.test(name)) return 'mesh';
  return null;
}
