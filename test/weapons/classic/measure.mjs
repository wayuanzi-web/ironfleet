// 量經典版：把它的彈道函式原封不動從 index.html 取出來跑，不開網頁、不改它的檔。
//   node test/weapons/classic/measure.mjs <經典版資料夾> > test/weapons/classic/baseline.json
// 提交固定用 3c6898f7f90b3d157f15098b6219c9a53b3dcd20。這支只在重量基準時手動跑，平常的測試讀 baseline.json。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { next } from '../../../engine/core/rng.js';
import { KINDS, N, DT, RING, scene, foeAt, sum } from '../cases.mjs';

const src = fs.readFileSync(path.join(process.argv[2], 'index.html'), 'utf8');
/** 從 `from` 開始取到括號配對完 */
function block(from) {
  const a = src.indexOf(from); if (a < 0) throw new Error(`經典版裡找不到 ${from}`); let n = 0;
  for (let i = src.indexOf('{', a); i < src.length; i++) { const c = src[i]; if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i) + 1; else if (c === '/' && src[i + 1] === '/') i = src.indexOf('\n', i); else if (c === "'" || c === '`') { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; } else if (c === '{') n++; else if (c === '}' && !--n) return src.slice(a, i + 1); }
  throw new Error(from);
}
const line = (from) => { const a = src.indexOf(from); if (a < 0) throw new Error(`經典版裡找不到 ${from}`); return src.slice(a, src.indexOf('\n', a)); };
const between = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`經典版裡找不到 ${a}`); return src.slice(i, j); };

let dice = [1, 2, 3, 4];
const quiet = 'scene mslMesh whoosh mvLaunch say beep syncBtns puff boom mslRes guHit guKill splash mslSnd hitFx hitMark eneDie sparks gunSnd trailPt hurt die aaaSet ymBullet'.split(' ');
const M4 = Object.assign(Object.create(null), Object.fromEntries(Object.getOwnPropertyNames(Math).map((k) => [k, Math[k]])), { random: () => next(dice) });
const parts = [
  'const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,G0=9.81,V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),fwd=V3(),t1=V3(),groundH=()=>-30,TOD=0,losClear=()=>true;',
  'const P={pos:V3(),vel:V3(),q:new THREE.Quaternion(),state:"fly",ammo:578,fireCd:0,simT:0},M={mode:"combat",diff:1},WPN={rage:false},inp={fire:true,keys:{}},LOOK={q:0},ST={},AAA=[],GU=[],FLR_R=3000;',
  'const bullets={items:[],n:400},shells={items:[],n:400},GA={msl:[]},CB={ene:[],msl:[],flr:[],shot:0},ARN={gun:()=>1,wh:()=>1},PLT={ev(){}},ENE={},ETY={zero:{hp:30}},TP=P;P.isP=true;',
  'const YM={on:false,ships:[],st:{hpnF:0,hpnH:0,hpnSD:0}},CAMP={S:{}},PUFF={S:1};',
  line('const DF={eneDecoy').replace(/\/\*.*$/, '') + block('samN:[').slice(0, 0) + 'samN:[1,2,3],decoy:[.45,.32,.2],mdmg:[45,65,100]};',
  line('const bAt='), line('const _bp=V3(),_bv'), block('function impactT('), line('const _gd=V3()'), 'const _bp0=V3(),_bpr=V3(),_bep=V3();',
  line('const _r=V3(),_vr=V3()'), 'const _b=V3();', block('function segDist('), block('function guAlive('),
  block('function detonate('), block('function stepMsl('), block('function stepAgm('),
  line('const _y1=V3(),_y2'), line('const gauss='), line('const YDF='), line('const YDK0='), block('function ydk('), block('function yIn('), line('const ymW=(S'), 'function ymAA(){return 0}', 'const _won=[];function ymHit(){return ""}', block('function stepHpn('),
  `function guns(dt){${between('const nB=Math.max(1', '  // 炸彈\n')}}`,
  'return {P,M,CB,GA,YM,ETY,bullets,bAt,impactT,guns,stepMsl,stepAgm,stepHpn,YDK0,V3};',
];
const no = () => {}, C = new Function('THREE', 'Math', ...quiet, parts.join('\n'))(THREE, M4, ...quiet.map((k) => (k === 'scene' ? { add: no, remove: no } : k === 'mslMesh' ? () => ({ m: new THREE.Object3D() }) : no)));
const { V3 } = C, v = (a) => V3(...a), mesh = () => new THREE.Object3D(), far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const pf = { mesh: mesh(), plume: mesh(), glow: mesh() };
const put = (o, f, t) => { const x = foeAt(f, t); o.pos.set(...x.pos); o.vel.set(...x.vel); };

const RUN = {
  gun(s) {                                                                      // 一次＝扣扳機一瞬間射出的那一發
    const e = { pos: V3(), vel: V3(), alive: true, hp: 1e9, ty: 'zero' }; put(e, s.foe, 0); C.P.pos.set(...s.pos); C.P.vel.set(...s.vel); C.P.q.set(...s.rot); C.P.ammo = 578; C.P.fireCd = 0; C.CB.ene = [e]; C.bullets.items.length = 0;
    for (let i = 1; i < 200; i++) { C.guns(DT); C.P.ammo = 0; put(e, s.foe, i * DT); if (e.hp < 1e9) return { hit: true, sec: i * DT }; if (!C.bullets.items.length) return { hit: false, sec: i * DT }; } throw new Error('子彈沒有收掉');
  },
  bomb(s) { const p = v(s.pos).add(V3(0, -1, 0)), t = C.impactT(p, v(s.vel)), o = C.bAt(p, v(s.vel), t, V3()); return { hit: Math.hypot(...s.aim) < RING, sec: t, m: Math.hypot(o.x, o.z), at: [o.x, o.z] }; },
  air(s, x) {
    const T = { pos: V3(), vel: V3(), alive: true, hp: 1e9 }; put(T, s.foe, 0); const m = { ...pf, t: 0, alive: true, chk: 0, lost: false, mask: 0, ig: 0, vp: V3(), tr: { k: 0, pts: [] }, pos: v(s.pos), vel: v(s.vel), tgt: T, orig: T, owner: C.P, ...x };
    for (let i = 1; i < 6000; i++) { C.stepMsl(m, DT); put(T, s.foe, i * DT); if (!m.alive) return { hit: T.hp < 1e9, sec: m.t }; } throw new Error('飛彈沒有收掉');
  },
  ir: (s) => RUN.air(s, { seeker: 'ir', N: 4, maxG: 40, boost: 330, burn: 2.2, drag: 3e-5, life: 16, fuze: 10 }),
  radar: (s) => RUN.air(s, { seeker: 'active', N: 3.5, maxG: 30, boost: 240, burn: 4.5, drag: 2.2e-5, life: 35, fuze: 12 }),
  // 追的人每 1.2 秒丟一組干擾彈（一組兩顆），飛彈進 3 公里才開始；普通難度
  lure(s, x) {
    const T = { pos: V3(), vel: V3(), alive: true, hp: 1e9 }; put(T, s.foe, 0); C.CB.flr.length = 0; let cd = 0, sid = 0; const m = { ...pf, t: 0, alive: true, chk: 0, lost: false, mask: 0, ig: 0, vp: V3(), tr: { k: 0, pts: [] }, pos: v(s.pos), vel: v(s.vel), tgt: T, orig: T, owner: C.P, ...x };
    for (let i = 1; i < 6000; i++) {
      cd -= DT; if (cd <= 0 && m.pos.distanceTo(T.pos) < 3000) { cd = 1.2; sid++; const f = V3().copy(T.vel).normalize(), right = V3(-f.z, 0, f.x).normalize(); for (const sd of [-1, 1]) C.CB.flr.push({ pos: T.pos.clone().addScaledVector(right, sd * 2).add(V3(0, -1, 0)), vel: T.vel.clone().multiplyScalar(0.9).addScaledVector(right, sd * 25).add(V3(0, -8, 0)), age: 0, owner: T, sid }); }
      C.stepMsl(m, DT); put(T, s.foe, i * DT); for (const f of C.CB.flr) { f.age += DT; f.vel.multiplyScalar(Math.exp(-1.2 * DT)); f.vel.y -= 4 * DT; f.pos.addScaledVector(f.vel, DT); }
      C.CB.flr.splice(0, C.CB.flr.length, ...C.CB.flr.filter((f) => f.age <= 4.5)); if (!m.alive) return { hit: T.hp < 1e9, sec: m.t };
    } throw new Error('飛彈沒有收掉');
  },
  'ir-lure': (s) => RUN.lure(s, { seeker: 'ir', N: 4, maxG: 40, boost: 330, burn: 2.2, drag: 3e-5, life: 16, fuze: 10 }),
  'radar-lure': (s) => RUN.lure(s, { seeker: 'active', N: 3.5, maxG: 30, boost: 240, burn: 4.5, drag: 2.2e-5, life: 35, fuze: 12 }),
  ground(s) {
    const u = { pos: V3(), vel: V3(), alive: true, type: 'truck' }, n = v(s.nose); put(u, s.foe, 0); const m = { ...pf, pos: v(s.pos).add(V3(0, -1.6, 0)), vel: v(s.vel).addScaledVector(n, 10), tgt: u, t: 0, pf: 0 }; C.GA.msl = [m];
    for (let i = 1; i < 6000; i++) { C.stepAgm(DT / 2); C.stepAgm(DT / 2); put(u, s.foe, i * DT); if (!C.GA.msl.length) return { hit: m.pos.distanceTo(V3(u.pos.x, 1.5, u.pos.z)) < 12, sec: m.t }; } throw new Error('飛彈沒有收掉');
  },
  antiship(s) {
    const S = { pos: V3(), vel: V3(), alive: true, kind: 'bb', L: 263, B: 38.9, T: 10.4, dk: C.YDK0, boxes: [], aa: [], tilt: mesh(), inv: new THREE.Matrix4() }, sail = (t) => { put(S, s.foe, t); S.tilt.position.copy(S.pos); S.tilt.rotation.y = -Math.atan2(S.vel.x, -S.vel.z); S.tilt.updateMatrixWorld(true); S.inv.copy(S.tilt.matrixWorld).invert(); };
    sail(0); C.YM.st.hpnH = 0; const m = { ...pf, hq: true, pos: v(s.pos).add(V3(0, -1.2, 0)), vel: v(s.vel).add(V3(0, -6, 0)), tgt: S, zc: 0, t: 0, pf: 0, sp: Math.max(200, Math.hypot(...s.vel)), side: 0, aim: V3(), sdT: 0 }; C.GA.msl = [m];
    for (let i = 1; i < 20000; i++) { C.stepHpn(DT / 2); C.stepHpn(DT / 2); sail(i * DT); if (!C.GA.msl.length) return { hit: C.YM.st.hpnH > 0, sec: m.t }; } throw new Error('飛彈沒有收掉');
  },
};
const out = { commit: '3c6898f7f90b3d157f15098b6219c9a53b3dcd20', dt: DT };
for (const k of [...KINDS, 'ir-lure', 'radar-lure']) out[k] = sum(Array.from({ length: N }, (_, i) => { const s = scene(k.replace('-lure', ''), i); dice = s.dice; const r = RUN[k](s); return { m: s.foe ? far(s.pos, s.foe.pos) : 0, ...r }; }));
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
