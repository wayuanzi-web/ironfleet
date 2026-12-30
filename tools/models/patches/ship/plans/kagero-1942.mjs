// 陽炎型驅逐艦，1942 年：和 1945 年（kagero-1945.mjs）同一份參數，換回後甲板室上的主砲（T3）、連裝機砲兩座、沒有電探、沒有單裝機砲與艦橋前那一座。
// 依據在 packs/pacific/models/sea/kagero-1942/refs.json。代號照舊：T2 是最後面那一座，T3 是甲板室上高一層的那一座。
import { dd127 } from '../dd-127.mjs';
import { C } from './kagero-1945.mjs';
const [T1, T2] = C.guns;
export default dd127({
  ...C, id: 'kagero-1942', caseId: 'kf',
  guns: [T1, { id: 'T3', z: 24.8, y: 5.65, faces: -1, arc: [-2.4, 2.4], magazine: 'magazine-2' }, T2],
  houses: C.houses.map((h) => (h.id === 'aft-house' ? { ...h, rail: [19.6, 28.8] } : h)),
  aa: C.aa.filter((a) => a.id === 'mid').map((a) => ({ ...a, part: 'jp-25mm-twin' })), aaBoxes: C.aaBoxes.filter(([id]) => id === 'aa-mid'), singles: [],
  radar22: null, masts: [C.masts[0], { ...C.masts[1], radar13: undefined }], blocks: C.blocks.filter(([, y]) => y !== 17.6), throwers: [49],
});
