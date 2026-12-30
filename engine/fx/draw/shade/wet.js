// 硬碎片、薄殼、水、光柱怎麼上色。變數和 hot.js 同一組。
export const CHIP = /* glsl */`
    if (abs(vQ.x + vQ.y * (seed - 0.5) * 0.7) > 0.45 + 0.3 * seed || abs(vQ.y + vQ.x * (fract(seed * 7.0) - 0.5) * 0.6) > 0.85) discard; c = vRgb.rgb * (uUp + uSunC * (0.25 + 0.6 * abs(sin(seed * 40.0 + u * 23.0)))); c += burn(heat) * step(0.15, heat);`;
/** 衝擊波：只有邊緣看得到 */
export const SHELL = /* glsl */`
    float e = smoothstep(0.80, 0.965, r) * smoothstep(1.0, 0.975, r); cover *= e; if (cover < 0.004) discard; c = uUp + uSunC * 0.6; add = 0.3;`;
/** 水：直紋、白、背光面偏暗 */
export const WATER = /* glsl */`
    vec2 p = vec2(vQ.x * 0.42, vQ.y * 0.16 / max(1.0, vLong * 0.4)) + vec2(seed * 5.7, seed * 9.1); float n = no(p) * 0.6 + no(p * 2.7 + 0.2) * 0.4; cover *= smoothstep(1.0, 0.25, r + (0.5 - n) * 1.15); if (cover < 0.006) discard;
    float ndl = dot(vec3(vQ * vec2(1.0, 0.3), sqrt(max(0.0, 1.0 - r * r))), vSun); c = vRgb.rgb * (uUp + uDn * 0.6 + uSunC * clamp(0.5 + 0.5 * ndl, 0.0, 1.0) + vGlow * 0.6) * (0.78 + 0.35 * n);`;
/** 水霧：打碎的水懸在空中，沒有一團一團的邊，看得穿 */
export const MIST = /* glsl */`
    vec2 p = vQ * 0.24 + vec2(seed * 5.7, seed * 9.1 + u * 0.10); float n = no(p) * 0.6 + no(p * 2.9 + 0.3) * 0.4; cover *= soft / max(vSoft.x, 1e-3) * smoothstep(1.05, 0.05, r + (0.5 - n) * 1.3 + 0.35 * u); if (cover < 0.004) discard;
    float ndl = dot(vec3(vQ, sqrt(max(0.0, 1.0 - r * r))), vSun); c = vRgb.rgb * (uUp + uDn * 0.5 + uSunC * clamp(0.55 + 0.45 * ndl, 0.0, 1.0) + vGlow * 0.6) * (0.72 + 0.36 * n);`;
export const BEAM = /* glsl */`
    float a = 1.0 - (vQ.y * 0.5 + 0.5), w = 0.12 + 0.88 * (1.0 - a); cover *= smoothstep(1.0, 0.0, abs(vQ.x) / w) * a * a * step(abs(vQ.x), w); if (cover < 0.003) discard; c = vRgb.rgb * 1.4; add = 1.0;`;
