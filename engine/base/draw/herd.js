// 一大群一起畫：同一個模型的同一層，不管來幾台，每一片網格只交一次。正在換層的另外一份，會點狀溶接、會挖掉近景那一段。
import { BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere } from 'three';
import { poseMovers } from './gltf.js';
import { spinKey } from './pose.js';
/** @typedef {import('./gltf.js').Level} Level */
/** @typedef {import('./gltf.js').Piece} Piece */
/** 兩段前後範圍（模型的 z），不畫 @typedef {readonly [number, number, number, number]} Cut */
export const NOCUT = /** @type {Cut} */ ([1, 0, 1, 0]);
/** 沒有受損資料的一台 */
const CLEAN = [-1, 0, 0, 0];
/** @typedef {{ mesh: InstancedMesh, n: number, piece: Piece, fade: InstancedBufferAttribute | null, row: InstancedBufferAttribute | null, cut: InstancedBufferAttribute | null, body: InstancedBufferAttribute[] | null, mark: InstancedBufferAttribute | null }} Lane */
/** 裁切自己算；不給一顆現成的，它會想從已經丟掉的網格重算 */
const NOWHERE = new Sphere();
const M = new Matrix4(), S = new Matrix4(), TURN = new Matrix4();
/** 轉盤與讓開的槳葉各出現幾成。沒有人給轉速就是停著；還不知道（`NaN`）兩個都不畫 @param {NonNullable<Piece['spin']>} s @param {Record<string, number>} parts */
export function shown(s, parts) { const v = parts[spinKey(s.of)] ?? 0; if (Number.isNaN(v)) return 0; const w = Math.min(1, Math.max(0, (v - s.from) / (s.full - s.from))); return s.disc ? w : 1 - w; }
/** 這兩種網格不准自己收：網格是模型的，這裡只是借 @param {BufferGeometry} g */
function letGo(g) { for (const k of Object.keys(g.attributes)) if (!/^a(Fade|Row|Cut|Mark|Body[XYZ])$/.test(k)) g.deleteAttribute(k); g.setIndex(null); g.dispose(); }

/**
 * @param {{ layer: number, twin: (m: any) => any, shadowOnly?: boolean, marked?: boolean }} o `layer`＝這一群畫在哪一趟；`twin`＝拿「會溶接」的那一份材質；`shadowOnly`＝只丟影子，畫面上不畫；`marked`＝每一份多帶「模型座標」與「受損」，給 `look/` 用
 */
export function makeHerd({ layer, twin, shadowOnly = false, marked = false }) {
  const root = new Group(); root.matrixAutoUpdate = true;
  /** @type {Map<Level, { lanes: Lane[], soft: Lane[] | null, pose: Matrix4[] }>} */
  const all = new Map();
  let draws = 0, tris = 0;

  /** @param {Piece} piece @param {number} room @param {boolean} soft @returns {Lane} */
  function lane(piece, room, soft) {
    let geometry = piece.geometry, fade = null, row = null, cut = null, body = null, mark = null;
    if (soft || marked) {
      geometry = new BufferGeometry(); geometry.setIndex(piece.geometry.index);
      for (const k in piece.geometry.attributes) geometry.setAttribute(k, piece.geometry.attributes[k]);
    }
    if (marked) {
      const four = (/** @type {string} */ k) => { const a = new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage); geometry.setAttribute(k, a); return a; };
      body = [four('aBodyX'), four('aBodyY'), four('aBodyZ')]; mark = four('aMark');
    }
    if (soft) {
      geometry.setAttribute('aFade', fade = new InstancedBufferAttribute(new Float32Array(room), 1).setUsage(DynamicDrawUsage));
      geometry.setAttribute('aRow', row = new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage));
      geometry.setAttribute('aCut', cut = new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage));
    }
    const mesh = new InstancedMesh(geometry, soft ? twin(piece.material) : piece.material, room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.boundingSphere = NOWHERE; mesh.count = 0; mesh.receiveShadow = !shadowOnly; mesh.matrixAutoUpdate = false;
    mesh.layers.set(layer);
    if (shadowOnly) {
      // 影子那一趟才有數量，畫面那一趟是 0
      mesh.castShadow = true; mesh.layers.enable(1);
      mesh.onBeforeShadow = () => { mesh.count = mesh.userData.n || 0; }; mesh.onAfterShadow = () => { mesh.count = 0; };
    }
    root.add(mesh);
    return { mesh, n: 0, piece, fade, row, cut, body, mark };
  }
  /** @param {Lane} l */
  const end = l => { root.remove(l.mesh); l.mesh.dispose(); if (l.fade || l.mark) letGo(l.mesh.geometry); };
  /** @param {Lane[]} list @param {number} i @param {number} need */
  function grow(list, i, need) {
    const l = list[i], room = l.mesh.instanceMatrix.count; if (need <= room) return l;
    const b = lane(l.piece, Math.max(need, room * 2), !!l.fade); b.n = l.n;
    /** @type {any} */ (b.mesh.instanceMatrix.array).set(l.mesh.instanceMatrix.array);
    if (l.fade && b.fade) { b.fade.array.set(l.fade.array); b.row?.array.set(/** @type {any} */ (l.row).array); b.cut?.array.set(/** @type {any} */ (l.cut).array); }
    if (l.mark && b.mark) { b.mark.array.set(l.mark.array); l.body?.forEach((a, k) => /** @type {any} */ (b.body)[k].array.set(a.array)); }
    end(l); return list[i] = b;
  }
  /** 靜止時「頂點 → 模型公尺座標」：每一片算一次就好 @type {WeakMap<Piece, Float32Array>} */ const rests = new WeakMap();
  /** @param {Level} level @param {Piece} p */
  function restOf(level, p) {
    let r = rests.get(p); if (r) return r; const k = p.spots?.length || 1; rests.set(p, r = new Float32Array(k * 12));
    for (let j = 0; j < k; j++) { S.copy(p.local); if (p.spots) S.premultiply(p.spots[j].mat); for (let m = p.mover; m >= 0; m = level.movers[m].up) S.premultiply(level.movers[m].rest); const e = S.elements; for (let i = 0; i < 3; i++) r.set([e[i], e[4 + i], e[8 + i], e[12 + i]], j * 12 + i * 4); }
    return r;
  }
  /** @param {Level} level @param {number} [units] 先留幾個空位 */
  function ready(level, units = 1) {
    let b = all.get(level);
    if (!b) all.set(level, b = { lanes: level.pieces.map(p => lane(p, (p.spots?.length || 1) * units, false)), soft: null, pose: [] });
    else b.lanes.forEach((l, i) => grow(/** @type {any} */ (b).lanes, i, (l.piece.spots?.length || 1) * units));
    return b;
  }
  return {
    root, ready,
    /** 這一層在這一群裡的網格，預熱用 @param {Level} level */
    meshes: level => (all.get(level)?.lanes || []).map(l => l.mesh),
    /** 溶接的那一份也先準備好，換層那一刻才不會現編 @param {Level} level */
    soften(level) { const b = ready(level); return (b.soft ||= level.pieces.map(p => lane(p, p.spots?.length || 1, true))).map(l => l.mesh); },
    begin() { for (const b of all.values()) { for (const l of b.lanes) l.n = 0; if (b.soft) for (const l of b.soft) l.n = 0; } },
    /**
     * 放一台。`mat`＝相對這一群的原點；`parts`＝會動的部位；`fade`、`cut` 有寫才走溶接那一份
     * @param {Level} level @param {Matrix4} mat @param {Record<string, number>} parts @param {number} [fade] @param {Cut} [cut] @param {readonly number[]} [mark] 這一台的四個數字，`marked` 才用得到 @param {ReadonlySet<string> | null} [off] 這一台掉了哪幾件（節點或小砲的名字），不畫
     */
    put(level, mat, parts, fade = 1, cut = NOCUT, mark = CLEAN, off = null) {
      const b = ready(level), whole = fade !== 1 || cut[0] < cut[1], pose = level.movers.length ? poseMovers(level.movers, parts, b.pose) : b.pose;
      for (let i = 0; i < level.pieces.length; i++) {
        const p = level.pieces[i]; if ((shadowOnly && p.material.userData.flat) || (off && p.names?.some(n => off.has(n)))) continue;
        // 換到一半的轉盤與槳葉點狀溶接，兩邊剛好互補；影子、正在換層的那一台只挑一邊畫，轉盤沒有影子
        let part = p.spin ? shown(p.spin, parts) : 1; if (p.spin && (whole || shadowOnly)) part = part > 0.5 || (part === 0.5 && p.spin.disc) ? 1 : 0; if (part <= 0 || (shadowOnly && p.spin?.disc)) continue;
        const soft = whole || part < 1, much = part < 1 ? (p.spin?.disc ? part : 3 - part) : fade; if (soft) b.soft ||= level.pieces.map(q => lane(q, q.spots?.length || 1, true));
        const list = /** @type {Lane[]} */ (soft ? b.soft : b.lanes), k = p.spots?.length || 1, l = grow(list, i, list[i].n + k), rest = marked ? restOf(level, p) : null;
        M.copy(mat); if (p.mover >= 0) M.multiply(pose[p.mover]);
        for (let j = 0; j < k; j++) {
          const spot = p.spots?.[j]; if (spot && off?.has(spot.id)) continue; S.copy(M);
          if (spot) { S.multiply(spot.mat); const yaw = parts[spot.id]; if (yaw) S.multiply(TURN.makeRotationY(-yaw)); }
          S.multiply(p.local).toArray(l.mesh.instanceMatrix.array, l.n * 16);
          if (l.fade && l.row && l.cut) {
            l.fade.array[l.n] = much; l.cut.array.set(cut, l.n * 4);
            const e = p.local.elements, z = spot ? spot.z : p.mover >= 0 ? level.movers[p.mover].z : 0;
            l.row.array.set(spot || p.mover >= 0 ? [0, 0, 0, z] : [e[2], e[6], e[10], e[14]], l.n * 4);
          }
          if (rest && l.body && l.mark) { for (let q = 0, o = l.n * 4, s = j * 12; q < 3; q++) { const a = l.body[q].array; a[o] = rest[s++]; a[o + 1] = rest[s++]; a[o + 2] = rest[s++]; a[o + 3] = rest[s++]; } l.mark.array.set(mark, l.n * 4); }
          l.n++;
        }
      }
    },
    end() {
      draws = 0; tris = 0;
      for (const b of all.values()) for (const list of [b.lanes, b.soft]) if (list) for (const l of list) {
        const g = l.mesh; if (shadowOnly) { g.userData.n = l.n; g.visible = l.n > 0; } else { g.count = l.n; g.visible = l.n > 0; }
        if (!l.n) continue;
        // 只傳用到的那一段
        for (const a of [g.instanceMatrix, l.fade, l.row, l.cut, l.mark, ...l.body || []]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; }
        draws++; const q = g.geometry; tris += l.n * (q.index ? q.index.count : q.attributes.position.count) / 3;
      }
    },
    /** 這一層要放掉了 @param {Level} level */
    forget(level) { const b = all.get(level); if (!b) return; all.delete(level); for (const l of [...b.lanes, ...b.soft || []]) end(l); },
    get stat() { return { draws, tris: Math.round(tris), batches: all.size }; },
    /** 實例的緩衝區 */
    bytes() { let n = 0; for (const b of all.values()) for (const l of [...b.lanes, ...b.soft || []]) n += l.mesh.instanceMatrix.count * ((l.fade ? 100 : 64) + (l.mark ? 64 : 0)); return n; },
    /** 全部的網格都收掉；下一次要用再開 */
    clear() { for (const b of [...all.values()]) for (const l of [...b.lanes, ...b.soft || []]) end(l); all.clear(); },
    dispose() { this.clear(); root.removeFromParent(); },
  };
}
