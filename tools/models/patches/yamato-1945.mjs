// 大和修補程式：內建動作做不到的寫在這裡。default 改平常版（patch.json 的步驟全部做完才跑）。
import { mountsOf } from '../lib/mounts.mjs';

// 每座小砲屬於哪一區：那一區壞了，那座砲就不能打。照砲座站的位置分；塔樓上的跟艦橋，貼著副砲塔的跟副砲塔。
const SIDE = (a, b) => ({ odd: a, even: b }); // 經典版的編號：單數在右舷、雙數在左舷，中線上的另外寫
const GROUPS = [
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34], SIDE('aa-starboard', 'aa-port')], // 甲板兩側
  [[11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 39, 40, 41, 42, 43, 44], SIDE('ha-starboard', 'ha-port')], // 高角砲平台上，夾在高角砲中間
  [[35, 36, 37, 38, 52], 'aa-stern'], [[45, 46, 50, 51, 54], 'aa-bow'], [[47, 48, 49], 'bridge'], [[53], 'secondary-2'],
];
export function zoneOfMount(id) {
  const n = Number(id.slice(2)); const pick = (z) => (typeof z === 'string' ? z : n % 2 ? z.odd : z.even);
  if (id.startsWith('ha')) return pick(SIDE('ha-starboard', 'ha-port'));
  const g = GROUPS.find(([l]) => l.includes(n)); if (!g) throw new Error(`砲座 ${id} 沒有寫屬於哪一區`); return pick(g[1]);
}
// 主砲塔與副砲塔：登記成砲座，寫明哪一區壞了不能打、彈藥庫是哪一個。副砲的彈藥庫沒有自己的分區，不寫
const TURRETS = { T1: ['jp-46cm-triple', 'turret-1', 'magazine-1'], T2: ['jp-46cm-triple', 'turret-2', 'magazine-2'], T3: ['jp-46cm-triple', 'turret-3', 'magazine-3'], S1: ['jp-155mm-triple', 'secondary-1'], S2: ['jp-155mm-triple', 'secondary-2'] };

export default function (d, { find }) {
  if (!find(d, 'zone_bow')) return; // 量 expect 的時候只套前幾步：分區都放好了才跑
  const L0 = find(d, 'LOD0');
  L0.setExtras({ ...L0.getExtras(), mounts: mountsOf(L0.getExtras()).map(({ loose, ...q }) => ({ ...q, zone: zoneOfMount(q.id) })) });
  for (const [n, [part, zone, magazine]] of Object.entries(TURRETS)) { const t = find(d, n); t.setExtras({ ...t.getExtras(), part, zone, ...(magazine && { magazine }) }); }
}
