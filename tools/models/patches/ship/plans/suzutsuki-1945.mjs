// 涼月，1945 年 4 月：和冬月（akizuki-1945.mjs）同一份參數，只換不一樣的：方角艦橋、比較長的後部甲板室、砲後面的通風筒、碗形進氣口。
// 方角艦橋的前後位置照損傷圖（−23 到 −17.3）；高度、寬度、後部甲板室的細部沒有戰時的照片，是推估。
import BASE from './akizuki-1945.mjs';
const PI = Math.PI; const swap = (list, id, ...to) => list.flatMap((h) => (h.id === id ? to : [h]));
const cases = Object.fromEntries(Object.entries(BASE.sink.cases).map(([k, c]) => [k.replace('ak', 'sz'), c]));
export default {
  ...BASE, id: 'suzutsuki-1945',
  bridge: { square: true, y: 4.9, levels: [{ h: 2.45, half: 3.1, zf: -23.6, zb: -17.4, door: -19.4 }, { h: 2.3, half: 3, zf: -23.4, zb: -17.6 }, { h: 2.3, half: 2.9, zf: -23, zb: -18, window: -20.2, glass: [10.65, 11.35], lip: 0.4, shield: 1.3 }],
    wings: [{ level: 2, z: -19.6, in: 2.85, x: 4.2, len: 2 }], director: { ...BASE.bridge.director, z: -19.4 }, glasses: [[1.2, -22.6, -0.3], [2.3, -21.6, -0.9]] },
  houses: [...swap(BASE.houses, 'light-house', { id: 'after-house', half: 2.3, zf: 13.3, zb: 26.3, deep: 0.9, y1: 4.75, lip: 0.15, doors: [18, 24], ports: [4.15, 15.6, 23, 1.8] }, { id: 'light-house', half: 1.35, zf: 13.5, zb: 17.4, deep: 0.8, y0: 4.7, y1: 6.75 }).filter((h) => h.id !== 'rudder-house')],
  bowls: [[1.95, -5.3, 0.6, 3.1], [1.95, -12.4, 0.6, 3.1]], pipes: [[0, 25.2, 1, 4.7, 9.3], [0, 23.3, 0.5, 4.7, 6.3]], hatches: BASE.hatches.filter(([, z]) => z !== 20), reels: BASE.reels.filter(([, z]) => z !== 25),
  masts: [BASE.masts[0], { ...BASE.masts[1], y0: 4.7, legX: 1.8, legZ: 2.4 }], points: BASE.points.map((p) => (p[0] === 'smoke_mainmast' ? [p[0], [0.9, 5, 18.8], ...p.slice(2)] : p)),
  drops: { ...BASE.drops, mainmast: { ...BASE.drops.mainmast, pick: [{ x: [-4, 4], y: [4.6, 16], z: [18.25, 24] }], pivot: [0, 4.8, 19.2] } },
  eyes: { captain: { at: [0, 11.3, -22.6] }, lookout: { at: [0, 13.4, -22.4] }, gunner: { at: [0, 15.1, -20.3] } }, kits: { ...BASE.kits, director: { at: [0, 15.9, -19.4] } },
  zones: { ...BASE.zones, boxes: BASE.zones.boxes.map((b) => (b[0] === 'bridge' ? ['bridge', [-3.2, 3.2, 4.9, 13, -24, -17.5]] : b)) }, sink: { ...BASE.sink, cases }, detail: BASE.detail.map((d) => d),
};
