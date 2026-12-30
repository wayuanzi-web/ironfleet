// 團塊（煙、塵、火球）、火舌、光暈、火星怎麼上色。每一段收到同一組變數，寫好 `c` 顏色、`cover` 濃度、`add`（1＝純加亮）。
import { COLS, LINES, THICK } from '../bake.js';
/** 六個方向的明暗圖：`d` 是光從哪邊來（貼片自己的右、上、前） */
export const PUFF_TOOLS = /* glsl */`
float six(vec3 d, vec3 pos, vec3 neg) { vec3 w = d * d; return dot(w, mix(neg, pos, step(0.0, d))); }`;
export const PUFF = /* glsl */`
    // 每一片挑一團，邊緣用雜訊慢慢捲；越老捲得越散
    float pick = floor(fract(seed * 91.7) * ${COLS * LINES}.0); vec2 cell = vec2(mod(pick, ${COLS}.0), floor(pick / ${COLS}.0));
    vec2 roll = vec2(texture2D(tNoise, vQ * 0.17 + vec2(seed * 3.7, u * 0.22)).r, texture2D(tNoise, vQ * 0.17 + vec2(0.5 - u * 0.19, seed * 5.3)).r) - 0.5;
    vec2 q = clamp(vQ * 0.94 + roll * (0.34 + 0.5 * u), -0.985, 0.985), at = (cell + q * 0.5 + 0.5) / vec2(${COLS}.0, ${LINES}.0); vec4 A = texture2D(tPuffA, at), B = texture2D(tPuffB, at);
    vec2 p = vQ * 0.34 + vec2(seed * 7.3, seed * 3.1 + u * 0.16); float n = no(p) * 0.55 + no(p * 3.1 + 0.37) * 0.45, thick = A.a * A.a * ${THICK}.0;
    // 變淡＝變薄，不是整片變透明：邊緣先破、中間後散
    float torn = smoothstep(-0.25, 0.30, n - 0.55 * u * u - 0.12 + min(thick, 2.0) * 0.18 * (1.0 - u)); cover = (1.0 - exp(-thick * torn * -log(1.0 - min(vRgb.a, 0.985)) * 1.15)) * soft * smoothstep(1.0, 0.86, max(abs(vQ.x), abs(vQ.y))); if (cover < 0.004) discard;
    float pale = dot(vRgb.rgb, vec3(0.333)), bend = mix(1.10, 0.62, smoothstep(0.02, 0.7, pale)), dent = 1.0 - 0.55 * B.a * (1.0 - 0.6 * pale);
    float lit = pow(six(vSun, A.rgb, B.rgb), bend) * 1.12, sky = six(vUp, A.rgb, B.rgb), sea = six(-vUp, A.rgb, B.rgb);
    c = vRgb.rgb * (uUp * (0.28 + 0.78 * sky) + uDn * 0.6 * sea + uSunC * lit) * dent * (0.82 + 0.36 * n);
    float near = dot(vGlowDir, vGlowDir); if (near > 1e-6) c += vRgb.rgb * vGlow * (0.22 + 0.95 * six(vGlowDir / sqrt(near), A.rgb, B.rgb)) * dent;
    // 還熱的：表面先冷成黑煙，縫裡還是紅的
    float blaze = smoothstep(0.15, 1.3, heat), h = heat * (mix(0.40 + 0.80 * B.a, 0.92, 0.55 * blaze) + (0.75 + 0.35 * blaze) * (n - 0.5)) - 0.05; cover *= mix(1.0, smoothstep(0.02, 1.5, thick * (0.55 + 0.9 * n)), 0.85 * blaze); /* 還在燒的邊緣是散的，一團和一團才融得在一起 */ if (heat > 0.03 && h > 0.06) c = mix(c, coal(h), smoothstep(0.06, 0.34, h));`;
export const FLAME = /* glsl */`
    // 火舌：下面寬、上面尖，邊緣被往上捲的氣流撕開；看得穿，所以多半是加亮
    float y = vQ.y * 0.5 + 0.5, rise = u * 1.6 + seed * 9.0; vec2 p = vec2(vQ.x * 0.26 + seed * 5.1, y * 0.30 - rise * 0.55); float n = no(p) * 0.6 + no(p * vec2(2.7, 2.1) - vec2(0.0, rise * 0.5)) * 0.4;
    float sway = (no(vec2(seed * 3.0, y * 0.22 - rise * 0.4)) - 0.5) * 0.9 * y, wide = mix(0.80, 0.16, y * y) * smoothstep(-0.10, 0.22, y), body = 1.0 - abs(vQ.x - sway) / max(wide + (n - 0.5) * 0.75, 0.02);
    float f = smoothstep(0.0, 0.85, body) * smoothstep(0.0, 0.30, n + 0.42 - y * 0.95) * vRgb.a * soft; if (f < 0.01) discard;
    float h = heat * (0.38 + 0.50 * f * (1.0 - 0.45 * y) + 0.40 * (n - 0.5)); c = coal(h) * (0.45 + 0.55 * f); cover = f * 0.85; add = 0.45;`;
export const GLOW = /* glsl */`
    float g = max(0.0, 1.0 - r); cover = vRgb.a * vSoft.x * g * g * g * (0.14 + 0.86 * g * g) * smoothstep(0.0, 0.55, g) * smoothstep(0.0, 0.3, g) * min(1.0, heat); if (cover * max(1.0, heat) < 0.0004) discard; /* 亮度換成螢幕的顏色以後，很小的值也看得到，所以邊緣要收到真的沒有 */ c = mix(vRgb.rgb, vec3(dot(vRgb.rgb, vec3(0.333))), 0.35 * g) * max(1.0, heat) * 1.5; add = 1.0;`;
export const SPARK = /* glsl */`
    // 火星：頭亮尾暗，冷下來由白黃變紅。濃度給超過 1 的是「蓋得住」的火星：白天在亮的海面前不會被加成全白，淡掉以後和別的一樣
    float along = clamp(vQ.y * 0.5 + 0.5, 0.0, 1.0), core = smoothstep(1.0, 0.0, abs(vQ.x)); cover = min(1.0, vRgb.a) * core * core * smoothstep(0.0, 0.9, along) * smoothstep(1.0, 0.93, along); if (cover < 0.01) discard; float cold = clamp(heat * 0.22, 0.0, 1.0); c = mix(vRgb.rgb * vec3(1.0, 0.55, 0.35), vRgb.rgb * vec3(1.1, 1.25, 1.6), cold) * max(heat * 0.95, 0.12); add = 0.75 - 0.65 * clamp(vRgb.a - 1.0, 0.0, 1.0);`;
