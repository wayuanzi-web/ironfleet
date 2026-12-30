// 一片材質穿上它該有的樣子：質感照材質表，紋路用共用材質，細節與受損用著色器片段接上去。模型檔不動。
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { BARREL, finishOf } from './materials.js';
import { CHAR, FLAG, FRAG, HURT, LIGHTS, PANEL, RELIEF, SKINS, VERT, VERT_MAIN } from './glsl.js';
/** 共用材質的一份：配方加三張圖的清單
 * @typedef {{ id: string, tileM: number, color: number[], metal: number, env: number, normalScale?: number, tex: { half?: Record<string, import('../draw/textures.js').FileRow>, full?: Record<string, import('../draw/textures.js').FileRow> } }} Lib */
const flat = (/** @type {number[]} */ c, srgb = false) => { const t = new DataTexture(new Uint8Array([...c, 255]), 1, 1); if (srgb) t.colorSpace = SRGBColorSpace; t.needsUpdate = true; return t; };
const FLAT = { nrm: flat([128, 128, 255]), orm: flat([255, 205, 0]), col: flat([255, 255, 255], true) };

/** 共用材質的圖：有人用才抓，最後一個不用了就放 @param {{ lib?: (id: string) => Lib | null | undefined | Promise<Lib | null | undefined>, textures: any, full: () => boolean, note: (what: string, detail: unknown) => void }} o */
export function makeLibrary({ lib, textures, full, note }) {
  /** @type {Map<string, { refs: number, tiles: any, took: any[], dead: boolean }>} */ const all = new Map(), ORDER = /** @type {const} */ (['col', 'nrm', 'orm']);
  const SEEN = { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter };
  /** @param {string} id */
  function open(id) {
    const e = { refs: 0, dead: false, took: /** @type {any[]} */ ([]), tiles: { uTile: { value: FLAT.col }, uTileN: { value: FLAT.nrm }, uTileO: { value: FLAT.orm }, uDiv: { value: new Color(1, 1, 1) }, uRep: { value: 1 }, env: { value: 0 }, metal: 0, tileM: 1 } };
    all.set(id, e);
    void (async () => {
      const row = await lib?.(id); if (!row || e.dead) return; const T = e.tiles, got = await Promise.all(ORDER.map(k => textures.take({ half: row.tex.half?.[`${id}-${k}`] || null, full: row.tex.full?.[`${id}-${k}`] || null }, SEEN, 3)));
      e.took = got; if (e.dead) return free(e); got[0].colorSpace = SRGBColorSpace; const sheets = got.map(t => textures.use(t)); for (const s of sheets) await textures.warm(s); if (e.dead) return;
      T.uDiv.value.setRGB(row.color[0], row.color[1], row.color[2], SRGBColorSpace); T.uTile.value = got[0]; T.uTileN.value = got[1]; T.uTileO.value = got[2]; T.uRep.value = 1 / row.tileM;
      if (full()) for (const s of sheets) await textures.swap(s, 'full', 6);
    })().catch(err => { if (!e.dead) note('look', err); });
    return e;
  }
  const free = (/** @type {any} */ e) => { for (const t of e.took) { textures.leave(t); textures.drop(t); } e.took = []; };
  return {
    all,
    /** @param {string} id @param {any} material 這片材質不用了就還 */
    use(id, material) { const e = all.get(id) || open(id); e.refs++; let on = true; material.addEventListener('dispose', () => { if (!on) return; on = false; if (--e.refs <= 0) { e.dead = true; if (all.get(id) === e) all.delete(id); free(e); } }); return e.tiles; },
  };
}

/** 需要清漆的材質換成有清漆的那一種。在材質登記之前叫，換掉的那一片沒有人用過 @param {any} m @param {[number, number]} coat */
export function coated(m, coat) {
  if (m.isMeshPhysicalMaterial) return m; const p = new MeshPhysicalMaterial(); Object.getPrototypeOf(MeshPhysicalMaterial.prototype).copy.call(p, m); p.defines = { STANDARD: '', PHYSICAL: '' }; p.clearcoat = coat[0]; p.clearcoatRoughness = coat[1]; p.name = m.name; p.userData = { ...m.userData }; return p;
}

/**
 * 穿上去。同一片只穿一次；`dress` 以後不要再加減貼圖（會多編一次著色器）
 * @param {any} m @param {{ sheet: import('./body.js').Sheet, shared: any, library: ReturnType<typeof makeLibrary>, metre: number, tier: number }} o `metre`＝第一組貼圖座標一公尺幾個單位
 */
export function dress(m, { sheet, shared, library, metre, tier }) {
  const x = m.userData || {}, f = finishOf(m.name, x.from, sheet.ship), libId = x.lib && x.lib !== 'far' ? x.lib : null, tiles = libId ? library.use(libId, m) : null, barrel = x.barrel === true, skin = SKINS[f.skin || 'plain'], S = sheet.uniforms;
  // 自己的：頂點色不是漆色時是三張遮罩（R 接觸陰影、G 髒污、B 磨損），由讀檔那一邊關掉 `vertexColors`
  const wear = x.wear === true && !m.vertexColors, own = !!m.map;
  if (!libId) { if (f.metal !== undefined) m.metalness = f.metal; if (f.rough !== undefined) m.roughness = barrel ? BARREL.rough : f.rough; } else { m.metalness = 1; m.roughness = 1; }
  // 顏色：貼圖或頂點已經畫了漆色的不換
  if (f.color && !own && !libId && (!m.vertexColors || m.name === 'glass')) m.color.setRGB(f.color[0], f.color[1], f.color[2]);
  m.envMapIntensity = f.env ?? .4;
  const see = m.transparent || f.clear; if (see) { m.transparent = tier > 0 || !f.clear; m.opacity = m.transparent ? f.opacity ?? m.opacity : 1; m.depthWrite = !m.transparent; }
  const char = wear && !see; // 斷口燻黑看頂點色第四格；透明的那一格是模型自己的深淺，不能當燻黑
  if (f.cloth) m.side = 2;
  const night = { value: new Color(0, 0, 0) }, glow = f.glow ? new Color(f.glow[0], f.glow[1], f.glow[2]) : null, relief = f.relief && own && !libId, panel = f.skin === 'plane' && own, key = [f.skin || 'plain', wear, own, !!tiles, !!f.cloth, !!f.clear, relief, panel, !!glow, !!f.bounce, char].join();
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (/** @type {any} */ s, /** @type {any} */ r) => {
    base.call(m, s, r); Object.assign(s.uniforms, shared, S, { uRelief: { value: f.relief || 0 }, uGlow: { value: glow || night.value }, uGlowN: { value: f.glowNight || 1 }, uMetre: { value: metre } });
    if (tiles) for (const k of ['uTile', 'uTileN', 'uTileO', 'uDiv', 'uRep']) s.uniforms[k] = tiles[k];
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>${VERT}${tiles ? 'uniform float uRep,uMetre;varying vec2 vTile;' : ''}${wear ? 'attribute vec4 color;varying vec4 vWear;' : ''}${f.cloth ? 'uniform vec3 uWind;uniform float uTime;vec3 flagTo;\n#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\n' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${f.cloth ? FLAG : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${f.cloth ? '\ntransformed+=flagTo;' : ''}${VERT_MAIN}${tiles ? 'vTile=uv*uRep/uMetre;' : ''}${wear ? 'vWear=color;' : ''}`);
    const marks = `${skin.main}\n${wear ? 'if(uQ>.5){diffuseColor.rgb*=mix(1.,vWear.r,.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.096,.078,.06),vWear.g*.35);}' : ''}${HURT}${char ? CHAR : ''}`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n#define LOOK_BOUNCE ${f.bounce ? '1.' : '0.'}\n${FRAG}${skin.head || ''}uniform float uRelief,uGlowN;uniform vec3 uGlow;uniform float uNight;${tiles ? 'uniform sampler2D uTile,uTileN,uTileO;uniform vec3 uDiv;varying vec2 vTile;' : ''}${wear ? 'varying vec4 vWear;' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${tiles ? '\ndiffuseColor.rgb*=texture2D(uTile,vTile).rgb/uDiv;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${marks}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${tiles ? '\nvec3 orm=texture2D(uTileO,vTile).rgb;roughnessFactor*=orm.g;' : ''}\nroughnessFactor=dR<-5.?.07:clamp(roughnessFactor+dR,.03,1.);roughnessFactor=mix(roughnessFactor,.95,burn);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${tiles ? '\nmetalnessFactor*=orm.b;' : ''}\nmetalnessFactor*=1.-burn;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief ? RELIEF : ''}${panel ? PANEL : ''}${tiles ? TILED : ''}{float gl=length(dG);if(gl>1e-4)normal=normalize(normal+normalize(turn(vBQ,dG))*gl*faceDirection);}\nlookShV=1.-abs(dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uGlow*mix(1.,uGlowN,uNight);totalEmissiveRadiance+=vec3(1.,.17,.018)*glowK*1.5+vec3(.5,.28,.05)*glowK*glowK;`);
    if (f.clear) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{float gC=clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);diffuseColor.a=mix(diffuseColor.a,1.,.04+.96*pow(1.-gC,5.));}\n#include <opaque_fragment>');
    for (const [a, b] of Object.entries(LIGHTS)) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  m.customProgramCacheKey = () => `look-${key}`; m.needsUpdate = true;
  return f;
}
/** 共用材質的法線：沒有切線，用畫面上的變化率湊一組 */
const TILED = `{vec3 t=texture2D(uTileN,vTile).xyz*2.-1.;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec2 ux=dFdx(vTile),uy=dFdy(vTile);vec3 a=cross(dy,normal),b=cross(normal,dx);vec3 T=a*ux.x+b*uy.x,B=a*ux.y+b*uy.y;float k=max(dot(T,T),dot(B,B));k=k==0.?0.:faceDirection*inversesqrt(k);normal=normalize(T*(t.x*k)+B*(t.y*k)+normal*t.z);}
`;
