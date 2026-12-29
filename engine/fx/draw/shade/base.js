// 著色器共用的幾段：雜訊、火的顏色、把線性的光變成螢幕的顏色、混色的方式。
import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three';
/** 加亮的（光）和遮住的（煙）放在同一次繪製裡：顏色先乘好濃度，濃度填 0 就是純加亮 */
export const BLEND = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
export const TOOLS = /* glsl */`
float no(vec2 p) { return clamp((texture2D(tNoise, p).r - 0.5) * 1.6 + 0.53, 0.0, 1.0); }
// 熱度 → 顏色：暗紅、橘、黃、白
vec3 burn(float h) { return mix(vec3(0.30, 0.022, 0.003), mix(mix(vec3(1.35, 0.22, 0.018), vec3(3.0, 1.02, 0.13), smoothstep(0.50, 0.95, h)), vec3(6.0, 3.9, 1.5), smoothstep(1.0, 1.75, h)), smoothstep(0.10, 0.55, h)); }
vec3 show(vec3 c) { gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  return gl_FragColor.rgb; }`;
