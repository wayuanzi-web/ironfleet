// 這架飛機用到的材質。外面的漆色只從 packs/pacific/liveries/palette.json 拿（螺旋槳的棕色表裡沒有，借用 jp-hull-red）；
// lining（防鏽底漆）、cabin（座艙內漆）表裡沒有，是照照片估的；其餘是金屬、橡膠、皮革、玻璃本身的顏色。
import { linear } from '../../lib/mesh.mjs';
import { paints } from './kit.mjs';
export const INK = { green: [74, 78, 63], grey: [140, 133, 109], black: [27, 29, 32], yellow: [209, 159, 74], red: [152, 20, 21], white: [226, 224, 214], lining: [92, 116, 108], cabin: [96, 104, 74], iron: [58, 60, 62], steel: [150, 153, 156], brown: [112, 71, 59] };
export function materials(doc, tex) {
  const g = paints(doc); const paint = (rgb, rough = 0.62) => g('paint', 'paint-matte', rgb, { rough });
  const skin = doc.createMaterial('paint').setExtras({ lib: 'paint-matte' }).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.58).setMetallicFactor(0); const put = (name, img) => doc.createTexture(name).setImage(img).setMimeType('image/webp'); skin.setBaseColorTexture(put('a6m5-paint', tex.color)); skin.getBaseColorTextureInfo().setTexCoord(1); if (tex.normal) { skin.setNormalTexture(put('a6m5-normal', tex.normal)); skin.getNormalTextureInfo().setTexCoord(1); }
  const metal = (rgb, metalness = 0.6, rough = 0.42) => g('metal', 'metal-bare', rgb, { rough, metal: metalness });
  void linear;
  return { skin, blade: skin, dial: skin, skinPlain: paint(INK.green), spin: paint(INK.brown), black: paint(INK.black), lining: paint(INK.lining), well: paint(INK.lining), cabin: paint(INK.cabin), dark: paint(INK.black), leg: paint(INK.black), hub: paint(INK.grey), white: paint(INK.white), red: paint(INK.red), green: paint([30, 110, 70]), yellow: paint(INK.yellow), frame: paint(INK.green),
    bare: metal(INK.steel), chrome: metal([190, 192, 194]), gun: metal(INK.iron), engine: metal([104, 106, 108]), burnt: metal([92, 74, 62]), rubber: g('rubber', 'rubber', [34, 34, 35], { rough: 0.9 }), canvas: g('canvas', 'canvas', [128, 112, 84], { rough: 0.9 }), face: g('canvas', null, [176, 132, 104], { rough: 0.9 }), leather: g('canvas', 'canvas', [62, 48, 37], { rough: 0.9 }), glass: g('glass', null, [160, 178, 184], { rough: 0.04, alpha: 0.24 }) };
}
