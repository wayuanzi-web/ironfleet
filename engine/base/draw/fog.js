// 霧：貼著地面的一層霧，加整片的薄霧。沿著視線把濃度積分，所以從高空往下看、從霧裡往上看都對。模型用這一支，海與天由 `world/` 用同一條算式自己接。
import { Color } from 'three';
/** 一層：每公尺多濃、多高的時候剩 37% @typedef {{ density: number, topM: number }} FogLayer */
/** @typedef {{ color: readonly [number, number, number], layers: readonly FogLayer[] }} Fog */

/** 從 y0 到 y1、長度 L 公尺的一條線，一共多濃（0 以上）。算式和下面給顯示卡的一字對一字，測試拿它核對 @param {readonly FogLayer[]} layers @param {number} y0 @param {number} y1 @param {number} L */
export function fogDepth(layers, y0, y1, L) {
  const F = (/** @type {number} */ y, /** @type {number} */ h) => (y < 0 ? y : h * (1 - Math.exp(-y / h)));
  let sum = 0;
  for (const { density, topM } of layers) sum += density * L * (Math.abs(y1 - y0) > 0.1 ? (F(y1, topM) - F(y0, topM)) / (y1 - y0) : Math.exp(-Math.max(y0, 0) / topM));
  return sum;
}
export const fogGlsl = /* glsl */`
uniform vec3 uFogColor; uniform vec4 uFogLayers; uniform float uFogEye;
float fogArea(float y, float h) { return y < 0.0 ? y : h * (1.0 - exp(-y / h)); }
float fogMean(float y0, float y1, float h) { return abs(y1 - y0) > 0.1 ? (fogArea(y1, h) - fogArea(y0, h)) / (y1 - y0) : exp(-max(y0, 0.0) / h); }
// ray：從鏡頭到那一點（世界方向，公尺）
float fogAmount(vec3 ray) {
  float y1 = uFogEye + ray.y;
  float d = uFogLayers.x * fogMean(uFogEye, y1, uFogLayers.y) + uFogLayers.z * fogMean(uFogEye, y1, uFogLayers.w);
  return 1.0 - exp(-d * length(ray));
}`;

export function makeFog() {
  // 全部的材質指到同一份，改一次全部跟著
  const uniforms = { uFogColor: { value: new Color(0.6, 0.7, 0.8) }, uFogLayers: { value: /** @type {[number, number, number, number]} */ ([0, 1, 0, 1]) }, uFogEye: { value: 0 } };
  return {
    uniforms,
    /** @param {Fog} fog */
    set(fog) { uniforms.uFogColor.value.setRGB(fog.color[0], fog.color[1], fog.color[2]); const v = uniforms.uFogLayers.value; for (let i = 0; i < 2; i++) { v[i * 2] = fog.layers[i]?.density || 0; v[i * 2 + 1] = Math.max(1, fog.layers[i]?.topM || 1); } },
    /** 畫之前告訴它鏡頭多高 @param {number} y */
    eye(y) { uniforms.uFogEye.value = y; },
    /**
     * 接到一種內建材質上。`cut`：這一份要會「點狀溶接」與「挖掉一段」（只有正在換層的才用，因為它會讓「被擋住就不算」失效）
     * @param {any} material @param {boolean} [cut]
     */
    patch(material, cut = false) {
      const was = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey.bind(material) : () => was.toString();
      material.onBeforeCompile = (/** @type {any} */ s, /** @type {any} */ r) => {
        was.call(material, s, r); Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFogRay;${cut ? '\nattribute float aFade; attribute vec4 aRow; attribute vec4 aCut; varying vec4 vCut; varying vec2 vFade;' : ''}`)
          .replace('#include <project_vertex>', `#include <project_vertex>\nvFogRay = mvPosition.xyz * mat3(viewMatrix);${cut ? '\nvCut = aCut; vFade = vec2(aFade, dot(aRow, vec4(position, 1.0)));' : ''}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFogRay;${fogGlsl}${cut ? '\nvarying vec4 vCut; varying vec2 vFade;' : ''}`)
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogAmount(vFogRay));');
        // 0–1＝正在出現；2–3＝正在消失（和出現的那一份剛好互補）；兩段前後範圍裡的讓給近景
        if (cut) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if ((vFade.y >= vCut.x && vFade.y < vCut.y) || (vFade.y >= vCut.z && vFade.y < vCut.w)) discard;
float dots = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
if (vFade.x < 1.5 ? dots >= vFade.x : dots < vFade.x - 2.0) discard;`);
      };
      material.customProgramCacheKey = () => `${own()}|air${cut ? '-cut' : ''}`;
      return material;
    },
  };
}
