// 操作重播的 12 段，加一段亂數。從試搬帶過來（分支 line/01-flight-trial 的 749f9d0），和經典版固定版本 3c6898f 錄基準時用的是同一份。
// ez＝簡易搖桿［右、下］，stick＝直接搖桿［右、抬頭］，gy＝體感［右、抬頭］，aim＝指向圈［方位、仰角，弧度］；給 0 是放開
export const SEGMENTS = [
  { id: '01-light', name: '輕推', sec: 15, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[0.5, { ez: [0.2, 0] }]] },
  { id: '02-full180', name: '滿推 180 度', sec: 15, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[0.5, { ez: [1, 0] }]] },
  { id: '03-pushdive', name: '推下俯衝', sec: 10, init: { alt: 4000, v: 230, thr: 0.7 }, ev: [[0.5, { ez: [0, 1] }]] },
  { id: '04-pullup', name: '拉起', sec: 12, init: { alt: 3500, v: 260, thr: 0.85, th: -0.6 }, ev: [[0.3, { ez: [0, -1] }]] },
  { id: '05-release', name: '放開改平', sec: 14, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[0.5, { ez: [0.9, -0.1] }], [5, { ez: 0 }]] },
  { id: '06-gcas', name: '低空自動拉起', sec: 14, init: { alt: 600, v: 240, thr: 0.8 }, ev: [[0.5, { ez: [0, 0.9] }], [11, { ez: 0 }]] },
  { id: '07-roll', name: '副翼滾', sec: 12, init: { alt: 3000, v: 240, thr: 0.85 }, ev: [[0.5, { ez: [0.3, 0] }], [1.5, { trick: 1 }], [2, { ez: 0 }]] },
  { id: '08-splits', name: '翻背拉下', sec: 20, init: { alt: 5500, v: 230, thr: 0.7 }, ev: [[0.2, { ez: [0, 0.8] }], [0.4, { trick: 1 }], [1, { ez: 0 }]] },
  { id: '09-diverelease', name: '俯衝中放開搖桿', sec: 14, init: { alt: 4500, v: 230, thr: 0.7 }, ev: [[0.5, { ez: [0, 0.8] }], [5, { ez: 0 }]] },
  { id: '10-gunturn', name: '按住機砲同時轉向（左半邊直接搖桿）', sec: 14, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[1, { stick: [0.6, 0.1] }], [2.2, { stick: [0.05, 0.5] }], [9, { stick: 0 }]] },
  { id: '11-gyro', name: '體感轉彎', sec: 16, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[0, { gy: [0, 0] }], [1, { gy: [0.5, 0.1] }], [6, { gy: [-0.7, 0.25] }], [11, { gy: [0, 0] }]] },
  { id: '12-aim', name: '指向圈轉彎', sec: 16, init: { alt: 3000, v: 230, thr: 0.85 }, ev: [[0.5, { aim: [0.35, 0] }], [4, { aim: [1.6, 0.1] }], [10, { aim: [1.3, -0.5] }]] },
  { id: '13-random', name: '附加：亂數搖桿、油門、減速板、襟翼（種子 7）', sec: 20, init: { alt: 4000, v: 230, thr: 0.85 }, fine: true, ev: random(7) },
];
function random(s) {
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647, o = [];
  for (let t = 0.3; t < 19.5; t += 0.35 + r() * 0.8) { const k = r(); o.push([+t.toFixed(3), k < 0.6 ? { ez: [+(r() * 2 - 1).toFixed(3), +(r() * 1.6 - 0.9).toFixed(3)] } : k < 0.72 ? { ez: 0 } : k < 0.85 ? { thr: +(0.3 + r() * 0.7).toFixed(3) } : k < 0.93 ? { brake: 1 } : { flaps: 1 }]); }
  return o;
}
