// 世界的「畫」那一半：天空、海、雲、雨、煙幕、地面、碎浪、建物與樹。只讀快照與查詢那一半的同一份資料來演，不寫回任何東西；拿掉它，模擬的結果不變。
import * as THREE from 'three';
import { N, setClouds } from '../clouds.js';
import { skyOf } from '../index.js';
import { newSky } from '../sky.js';
import { scaleOf, SWELL } from '../waves.js';
import { windAt } from '../wind.js';
import { clamp, smooth, table } from '../num.js';
import { AREAS, uniforms } from './glsl.js';
import { lookAt, newLook } from './looks.js';
import { foamTable, puffs, ripples } from './noise.js';
import { FINE, makeSea } from './sea.js';
import { makeSky } from './sky.js';
import { makeVeil, SOFTNESS } from './veil.js';
import { makeRain } from './rain.js';
import { makeEarth, PUT } from './ground.js';
import { makeThings } from './things.js';
import { tierAt } from './rings.js';
import { makeRegions } from '../regions.js';

/** 海況 → 細紋多陡、白浪占海面幾成【預設】 */
const RIPPLE = [[0, .22], [1, .42], [2, .66], [3, .85], [4, 1], [6, 1.25]], WHITE = [[1.5, 0], [3, .006], [4, .02], [5, .055], [6, .12]];

/**
 * @param {{ kit: import('../index.js').Kit, setup: any, land?: boolean, rings?: import('./rings.js').Rings, tier?: string, skip?: (part: string) => boolean, details?: { list: readonly (readonly [number, number])[], open: (i: number, j: number, signal: AbortSignal) => Promise<{ object: THREE.Object3D, bytes: number, free: () => void }> } | null, note?: (what: string, detail: unknown) => void }} o `kit`＝`makeWorld()` 給的那一份；`rings`＝上限檔的 `view.sceneRings`，有場景就要給，沒給就不畫地面並在主控台說一聲；`tier`＝畫質檔；`land: false`＝地面由別人畫；`skip`＝這一種零件有專屬模型，不用替身；`details`＝近處的細節有哪幾塊、怎麼開，走近才載、記憶體不夠才放
 */
export function makeWorldView({ kit, setup, land = true, rings, tier = 'auto', skip, details = null, note }) {
  const U = uniforms(), object = new THREE.Group(), look = newLook(), sky = newSky(), latLon = kit.latLon(setup), field = setup.env.cloud || setup.events?.length ? kit.cloudsOf(setup) : null, tide = typeof setup.world?.tideM === 'number' ? setup.world.tideM : 0;
  object.name = 'world'; let time = 0, env = setup.env, areas = /** @type {readonly any[]} */ ([]); const wind = { x: 0, y: 0, z: 0 }, own = /** @type {THREE.Texture[]} */ ([]);
  const keep = (/** @type {any} */ t) => { own.push(t); return t; };
  U.tRip.value = keep(ripples()); const foam = foamTable(U.tRip.value.image.data); U.tPuff.value = keep(puffs());
  const map = keep(new THREE.DataTexture(field ? field.map : new Uint8Array(1), field ? N : 1, field ? N : 1, THREE.RedFormat)); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true; U.tCloud.value = map;
  const s = kit.shoal(tide), two = new Uint8Array(s ? s.n * s.n * 2 : 2).fill(255);
  if (s && kit.ground) for (let j = 0, i = 0; j < s.n; j++) for (let k = 0; k < s.n; k++, i++) { two[i * 2] = s.v[i]; two[i * 2 + 1] = Math.round(255 * Math.sqrt(clamp((tide - kit.ground.bare(k * s.step - s.half, j * s.step - s.half)) / 40, 0, 1))); }
  U.tShoal.value = keep(new THREE.DataTexture(two, s ? s.n : 1, s ? s.n : 1, THREE.RGFormat)); U.tShoal.value.unpackAlignment = 1; U.tShoal.value.needsUpdate = true;

  /** 換一個鏡頭：和鏡頭位置有關的都在這裡，同一格畫兩個鏡頭也不會混在一起 */
  function eye(/** @type {THREE.Camera} */ c) {
    const p = U.uCam.value.setFromMatrixPosition(c.matrixWorld), T = SWELL.tile, W = 2 * Math.PI, x = p.x, z = p.z;
    const ph = SWELL.d.map((d, i) => { const a = (x * d[0] + z * d[1]) * SWELL.k - time * SWELL.w[i] + SWELL.ph[i]; return a - W * Math.floor(a / W); }); U.uPh.value.set(ph[0], ph[1], ph[2], ph[3]);
    U.uSeaO.value.set(x - T * Math.floor(x / T), z - T * Math.floor(z / T)); if (s) U.uShoal.value.set(s.n, s.step, x + s.half, z + s.half);
    if (field) { const M = N * 80; U.uClO.value.set(mod(x - field.ox, M), mod(z - field.oz, M)); let n = 0; for (let i = 0; i < field.count; i++) U.uHoles.value[n++].set(field.holes[i].x + field.ox - x, field.holes[i].z + field.oz - z, field.holes[i].r); for (const a of areas) if (a.kind === 'cloud-hole' && n < U.uHoles.value.length) U.uHoles.value[n++].set(a.at[0] - x, a.at[2] - z, a.radiusM); U.uHoleN.value = n; }
  }
  const mod = (/** @type {number} */ a, /** @type {number} */ m) => a - m * Math.floor(a / m);

  const dome = makeSky(U, eye), sea = makeSea(U, eye), veil = makeVeil(U, eye), rain = makeRain(U, eye), show = land && kit.ground; if (show && !rings) console.warn('世界：有場景但沒給 rings（上限檔的 view.sceneRings），地面不畫');
  const earth = show && rings && kit.ground ? makeEarth({ U, eye, ground: kit.ground, tide, rings, tier }) : null, things = earth && kit.ground ? makeThings({ U, eye, ground: kit.ground, put: PUT, tier, skip }) : null;
  sea.mat.uniforms.uTide.value = tide; object.add(sea.mesh, dome, veil.object, rain.mesh); if (earth && things) object.add(earth.object, things.object);
  const regions = earth && rings && details ? makeRegions({ near: rings.nearLoad, reachM: rings.outM.near[tierAt(tier)], list: details.list, note, open: (i, j, signal) => details.open(i, j, signal).then(d => { object.add(d.object); return { bytes: d.bytes, free() { object.remove(d.object); d.free(); } }; }) }) : null, was = { x: 0, z: 0, t: NaN, vx: 0, vz: 0 };

  /**
   * 每一格叫一次，在畫之前
   * @param {number} t 這一段打了幾秒，含兩步之間的內插 @param {THREE.Camera} camera 主鏡頭 @param {{ env?: any, areas?: readonly any[], world?: any, worldRev?: number, full?: boolean, finest?: boolean, player?: { x: number, z: number, vx?: number, vz?: number } }} [now] 這一刻的環境（時間表會改）、遮蔽區、核心手上會變的那一份（彈坑與建物三態，只讀）與它的版本號；沒給照開場、沒有。`full`＝看得到的地面這一格就全部算齊，載入頁用；`finest: false`＝最細的那一份給了別人，近圈照中圈畫；`player`＝玩家在哪、多快，近處細節照它先載，沒給照鏡頭
   */
  function frame(t, camera, now = {}) {
    time = t; env = now.env ?? setup.env; areas = now.areas ?? []; skyOf(env, latLon, t, sky);
    const p = tmp.setFromMatrixPosition(camera.matrixWorld), k = env.cloud; lookAt(sky, k ? k.cover * (1 - smooth((k.baseM + k.topM) / 2, k.topM, p.y)) : 0, env.visibilityKm ?? 20, look, Math.max(0, p.y));
    const L = look, S = (/** @type {{ value: THREE.Vector3 }} */ u, /** @type {number[]} */ a, k = 1) => u.value.set(a[0] * k, a[1] * k, a[2] * k);
    S(U.uSunL, L.sunDir); S(U.uSunC, L.sunColor, L.sunPower); S(U.uUp, L.skyUp); S(U.uDn, L.skyDown); S(U.uZen, L.zen); S(U.uMid, L.mid); S(U.uHor, L.hor); S(U.uDeep, L.sea); S(U.uSun, L.sun); S(U.uMoon, L.moon); S(U.uFogC, L.fog.color);
    U.uNight.value.set(L.night, L.moonGlow, L.lit, L.over); U.uFogB.value.set(L.fog.layers[0].density, L.fog.layers[1].density); U.uFogH.value.set(L.fog.layers[0].topM, L.fog.layers[1].topM); U.uMist.value = L.mist; U.uT.value = t;
    const sea6 = env.sea ?? 2, white = table(WHITE, sea6); U.uSea.value.set(scaleOf(sea6), table(RIPPLE, sea6), foam[Math.min(99, Math.floor(white * 200))] * (1 - white * 200 % 1) + foam[Math.min(99, Math.floor(white * 200)) + 1] * (white * 200 % 1), white);
    if (field) { setClouds(field, env.cloud, t); U.uCl.value.set(field.base, Math.max(1, field.top - field.base), Math.min(field.thr, 1), 0); if (field.thr >= 1) U.uCl.value.z = 1; } else U.uCl.value.set(0, 1, 1, 0);
    veil.areas(areas);
    let wet = 0; for (const a of areas) if (a.kind === 'rain' && p.y < a.topM && p.y > -1) wet = Math.max(wet, smooth(0, 1, (a.radiusM - Math.hypot(p.x - a.at[0], p.z - a.at[2])) / Math.min(60, a.radiusM / 2))); windAt(env.wind ?? [], Math.max(0, p.y), wind); rain.set(wet, wind);
    if (earth && things) { const planes = earth.frame(t, camera, now); things.frame(p, planes, earth.live.props, earth.live.rev);
      if (regions && now.finest !== false) { const dt = t - was.t; if (dt > .05 || dt < 0 || dt !== dt) { if (dt > 0 && dt < 2) { was.vx = (p.x - was.x) / dt; was.vz = (p.z - was.z) / dt; } was.x = p.x; was.z = p.z; was.t = t; } regions.frame(now.player ?? { x: p.x, z: p.z, vx: was.vx, vz: was.vz }); } }
  }
  const tmp = new THREE.Vector3(), most = FINE.length - 1 + SOFTNESS.length - 1;
  /** 讓路：海與雲輪流，先讓雲（省最多、最不顯眼）。輪廓與看不看得穿不變 */
  let given = 0; const apply = () => { const v = Math.ceil(given / 2), w = Math.floor(given / 2); if (veil.level() !== v) veil.set(v); if (sea.level() !== w) sea.set(w); };
  /** @type {import('../../public.d.ts').QualityKnob} */
  const knob = { id: 'ocean', step: 1, left: () => most - given, give() { if (given >= most) return false; given++; apply(); return true; }, takeBack() { if (!given) return 'full'; given--; apply(); return 'done'; } };
  /** 一小步一小步讓：`set` 收第幾步，0＝全開 @param {string} id @param {number} step @param {number} most @param {(n: number) => void} set @returns {import('../../public.d.ts').QualityKnob} */
  const dial = (id, step, most, set) => { let n = 0; return { id, step, left: () => most - n, give() { if (n >= most) return false; set(++n); return true; }, takeBack() { if (!n) return 'full'; set(--n); return 'done'; } }; };
  const knobs = [knob, ...(earth && things ? [dial('scene-near', 5, 4, n => { earth.give.near = 1 - n * .15; }), dial('plants', 5, 4, n => { things.give.plants = 1 - n * .125; }), dial('scene-mid', 6, 1, n => { earth.give.finest = !n; })] : [])];
  const texBytes = () => own.reduce((n, t) => { const i = /** @type {any} */ (t).image, d = i.data?.byteLength ?? 0; return n + d * (t.generateMipmaps ? 4 / 3 : 1); }, 0);
  return {
    /** 共用的著色器參數：要自己寫材質、又要吃同一份霧與雲影的（地面、測試）用 */ shared: U,
    object, light: /** @type {import('./looks.js').Light} */ (look), frame, knob, knobs, /** 地面現在的樣子：看法、幾格、幾個三角形；沒有場景是 null */ ground: earth, things, regions,
    /** 現在是不是貼著地面看，而且眼前真的有地 */ near: () => !!earth && !!rings && earth.stat.look === 'ground' && earth.stat.near < rings.outM.near[tierAt(tier)],
    /** 記憶體不夠：放掉已經離開很遠的近處細節，回傳放了多少 */ shed: (/** @type {number} */ need) => regions?.shed(need) ?? 0,
    /** 顯示卡記憶體大約多少位元組 */ bytes: () => Math.round(texBytes() + veil.bytes() + (sea.mesh.geometry.index?.count ?? 0) * 4 + sea.mesh.geometry.attributes.position.count * 12 + (earth?.bytes() ?? 0) + (things?.bytes() ?? 0) + (regions?.stat.bytes ?? 0)),
    /** 圖形環境中斷回來：海與天的貼圖由 three.js 重新上傳；地面那一疊沒有留底，整疊重算 */ restore() { earth?.restore(); },
    dispose() { regions?.close(); for (const t of own) t.dispose(); sea.mesh.geometry.dispose(); sea.mat.dispose(); dome.geometry.dispose(); /** @type {THREE.Material} */ (dome.material).dispose(); veil.dispose(); rain.dispose(); earth?.dispose(); things?.dispose(); },
  };
}
export { AREAS };
