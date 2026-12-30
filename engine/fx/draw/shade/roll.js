// 火球的貼圖序列怎麼上色。兩格之間照「往哪裡動」互相推過去再混，看不出一格一格；冷的地方是煙，和團塊吃同一套光。
import { DEPTH, THICK } from '../roll.js';
import { ACROSS, FRAMES } from '../sheets.js';
const A = `${ACROSS}.0`;
export const ROLL_TOOLS = /* glsl */`
// 熱 → 顏色；和 roll.js 的 ember() 同一條公式
vec3 ember(float h) { return burn(h) * smoothstep(0.0, 0.22, h); }
vec2 cellOf(float f, vec2 q) { return (vec2(mod(f, ${A}), floor(f / ${A})) + clamp(q, 0.004, 0.996)) / ${A}; }`;
export const ROLL = /* glsl */`
    float layer = floor(k - 8.5), last = ${(FRAMES - 1).toFixed(1)}, f = pow(u, uRoll[int(layer)].x) * last, f0 = min(floor(f), last - 1.0), mixed = f - f0; vec2 q = vQ * 0.5 + 0.5; // 底板比圖大三成：輪廓扭出去時不會被底板的直邊切掉
    vec2 p = vQ * 0.9 + vec2(seed * 7.3, seed * 3.1); float n = no(p + u * 0.2) * 0.55 + no(p * 2.9 + 0.37) * 0.45;
    // 每一顆的輪廓各自拉長、鼓出幾瓣：同一段看起來不是同一顆。用繞一圈的波，不用方格雜訊，才不會扭成方塊
    float a = r > 1e-3 ? atan(vQ.y, vQ.x) : 0.0; q = 0.5 + vQ * 0.5 * (1.0 + 0.10 * sin(2.0 * a + seed * 40.0) + 0.07 * sin(3.0 * a + seed * 97.0) + 0.05 * sin(5.0 * a + seed * 23.0));
    // 剛炸開時外緣再碎一點，不然一團白光只剩輪廓
    q += (vec2(n, no(p * 1.7 + 0.61)) - 0.5) * 0.018 + (vec2(no(p * 0.4), no(p * 0.4 + 0.37)) - 0.5) * 0.12 * exp(-u * 9.0);
    vec2 go = (texture(tMove, vec3(cellOf(f0, q), layer)).rg - 0.502) * 2.0 * uRoll[int(layer)].y; vec2 qa = cellOf(f0, q - go * mixed), qb = cellOf(f0 + 1.0, q + go * (1.0 - mixed));
    float melt = 3.0 * exp(-u * 12.0); // 剛炸開時看糊一點的那一層：太亮，表面不該有一條一條的線
    vec2 fire = mix(texture(tFire, vec3(qa, layer), melt).rg, texture(tFire, vec3(qb, layer), melt).rg, mixed); vec4 L = mix(texture(tLight, vec3(qa, layer)), texture(tLight, vec3(qb, layer)), mixed);
    float thick = fire.g * fire.g * ${THICK}.0; cover = (1.0 - exp(-thick * 1.15 * -log(1.0 - min(vRgb.a, 0.985)))) * soft; if (cover < 0.004) discard;
    // 照四個方向拍的；從下面、後面來的光用旁邊的與厚度推
    float side = (L.r + L.g) * 0.5, under = side * 0.75, behind = exp(-thick * 0.6); vec3 s2 = vSun * vSun, t2 = vUp * vUp;
    float pale = dot(vRgb.rgb, vec3(0.333)), bend = mix(1.10, 0.62, smoothstep(0.02, 0.7, pale));
    float lit = pow(dot(s2, vec3(vSun.x > 0.0 ? L.r : L.g, vSun.y > 0.0 ? L.b : under, vSun.z > 0.0 ? L.a : behind)), bend) * 1.12, sky = dot(t2, vec3(vUp.x > 0.0 ? L.r : L.g, vUp.y > 0.0 ? L.b : under, vUp.z > 0.0 ? L.a : behind));
    vec3 skin = vRgb.rgb * 0.62; c = skin * (uUp * (0.28 + 0.78 * sky) + uDn * 0.6 * under + uSunC * lit) * (0.86 + 0.28 * n); float near = dot(vGlowDir, vGlowDir); if (near > 1e-6) c += skin * vGlow * (0.10 + 0.40 * side);
    // 還在燒的地方幾乎不反光，不然太陽一照就變粉紅；最早一瞬間亮到看不出表面
    float h = fire.r * ${DEPTH} * heat * (0.95 + 0.10 * n); h = mix(h, 1.9, exp(-u * 18.0) * 0.85);
    c = c * (1.0 - 0.96 * smoothstep(0.02, 0.30, h)) + ember(h);`;
