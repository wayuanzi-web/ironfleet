// 瑞鶴差分檔：船身、砲的原型向翔鶴借（patch.json 的 include），甲板與艦體迷彩換成自己的貼圖。
// 原檔把這兩張貼圖掛在海面下的 deckcard 上（只用來帶貼圖，經典版載入時也是這樣換），換完就拿掉。內建動作換不了貼圖，所以寫在這裡。
// 砲位、艦橋、煙囪改到實拍量到的位置，內容在 shokaku-class.mjs（翔鶴共用）；瑞鶴多的五座三聯裝（aa25 到 aa29）查證是沒有的，拿掉。
import { mounts, refit } from './shokaku-class.mjs';
export default function (d, { find }) {
  if (!find(d, 'zone_bow')) return; // 量 expect 的時候只套前幾步：等全部套完（分區是最後一步）才換貼圖
  const card = find(d, 'deckcard'); if (!card) throw new Error('原檔沒有 deckcard');
  const from = (m) => m.getExtras().from || m.getName();
  const own = new Map(card.getMesh().listPrimitives().map((p) => [from(p.getMaterial()), p.getMaterial()]));
  const mine = new Set(own.values()); card.getMesh().dispose(); card.dispose();
  const done = new Set();
  for (const m of d.getRoot().listMaterials()) { const c = own.get(from(m)); if (!c || mine.has(m)) continue; m.setBaseColorTexture(c.getBaseColorTexture()); done.add(from(m)); }
  // 換下來的翔鶴貼圖沒人用了，拿掉，不然會跟著出貨
  for (const t of d.getRoot().listTextures()) if (t.listParents().every((x) => x.propertyType === 'Root')) t.dispose();
  for (const k of own.keys()) if (!done.has(k)) throw new Error(`借來的船身沒有材質 ${k}，貼圖換不上`);
  const old = (g) => g.tris.length < 200 && g.lo[1] < 13.1 && g.hi[1] < 14; // 四座機砲台與艦尾的腳座，跟著 aa25 到 aa29 拿掉
  refit(d, 'extra', 'fine', old); mounts(d, ['aa25', 'aa26', 'aa27', 'aa28', 'aa29']);
}
// 共用檔 a4aec223deff
