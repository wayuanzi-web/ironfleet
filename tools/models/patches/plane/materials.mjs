// 樣板用到的材質。預設的漆色只從 packs/pacific/liveries/palette.json 拿（螺旋槳的棕色表裡沒有，借用 jp-hull-red）；
// lining（防鏽底漆）、cabin（座艙內漆）表裡沒有，是照照片估的；其餘是金屬、橡膠、皮革、玻璃本身的顏色。
import { paints } from './kit.mjs';
import { TIPS } from './parts.mjs';
// 參數的 ink 可以換掉其中幾色，例如美軍的藍灰。
export const INK = { green: [74, 78, 63], grey: [140, 133, 109], black: [27, 29, 32], yellow: [209, 159, 74], red: [152, 20, 21], white: [226, 224, 214], lining: [92, 116, 108], cabin: [96, 104, 74], iron: [58, 60, 62], steel: [150, 153, 156], brown: [112, 71, 59], navy: [53, 59, 63] };
export function materials(doc, tex, P) {
  const I = { ...INK, ...P.ink }; const L = P.livery; const g = paints(doc); const paint = (rgb, rough = 0.62) => g('paint', 'paint-matte', rgb, { rough });
  const skin = doc.createMaterial('paint').setExtras({ lib: 'paint-matte' }).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.58).setMetallicFactor(0); const put = (name, img) => doc.createTexture(name).setImage(img).setMimeType('image/webp'); skin.setBaseColorTexture(put(`${P.id}-paint`, tex.color)); skin.getBaseColorTextureInfo().setTexCoord(1); if (tex.normal) { skin.setNormalTexture(put(`${P.id}-normal`, tex.normal)); skin.getNormalTextureInfo().setTexCoord(1); }
  const metal = (rgb, metalness = 0.6, rough = 0.42) => g('metal', 'metal-bare', rgb, { rough, metal: metalness });
  // 轉盤：葉片正面的漆色，壓暗一點；疊幾片的濃淡在 parts.mjs 的 blurDisc()
  const haze = (ink, dim, a) => doc.createMaterial('paint').setExtras({ lib: 'paint-matte', from: 'propDisc' }).setBaseColorFactor([...paint(I[ink]).getBaseColorFactor().slice(0, 3).map((v) => v * dim), a]).setRoughnessFactor(0.75).setMetallicFactor(0).setAlphaMode('BLEND');
  const disc = haze(P.prop.ink, 0.6, 0.06); const tips = Object.fromEntries([...new Set((P.prop.tips || TIPS).map(([, , ink]) => ink))].map((ink) => [ink, haze(ink, 1, 0.12)]));
  return { skin, disc, tips, blade: skin, dial: skin, skinPlain: paint(I[L.top]), spin: paint(I[P.prop.spin || P.prop.ink]), black: paint(I.black), lining: paint(I.lining), well: paint(I.well || I.lining), cabin: paint(I.cabin), dark: paint(I.black), leg: paint(I.black), hub: paint(I.grey), white: paint(I.white), red: paint(I.red), green: paint([30, 110, 70]), yellow: paint(I.yellow), frame: paint(I[L.top]), under: paint(I[L.bottom]),
    bare: metal(I.steel), chrome: metal([190, 192, 194]), gun: metal(I.iron), engine: metal([104, 106, 108]), burnt: metal([92, 74, 62]), rubber: g('rubber', 'rubber', [34, 34, 35], { rough: 0.9 }), canvas: g('canvas', 'canvas', [128, 112, 84], { rough: 0.9 }), face: g('canvas', null, [176, 132, 104], { rough: 0.9 }), leather: g('canvas', 'canvas', [62, 48, 37], { rough: 0.9 }), glass: g('glass', null, [160, 178, 184], { rough: 0.04, alpha: 0.24 }),
    // 斷面的燒痕，由淺到深
    scorch: metal([78, 70, 48], 0.3, 0.6), char: metal([33, 28, 22], 0.3, 0.7), soot: metal([12, 11, 10], 0.3, 0.8) };
}
