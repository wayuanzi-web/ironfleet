// 殘骸切段：一段一個檔，斷在哪一刀就載那一刀兩邊的兩段；六段都載就是完整的一份。零件一個不少，只是分開放。
// 照殘骸檔自己寫的分段切：根節點 WRECK 的附加資料 wreck.segs = { 代號: { z: [前, 後] } }，每一段是節點 wreck_<代號>。
// 由 process.mjs 的 finish() 呼叫。說明在 docs/howto/models/format.md「產物」。
import { cloneDocument } from '@gltf-transform/functions';
import { bbox, extra, find, nodes, primTris, roots, triangles } from './doc.mjs';
import { cm } from './util.mjs';
const kill = (n) => { n.listChildren().forEach(kill); n.dispose(); };
const SHARED = 'templates'; // 破口樣板：哪一段都可能用到，每個檔都帶
const count = (n) => { let t = 0; const go = (x) => { for (const p of x.getMesh()?.listPrimitives() || []) t += primTris(p); x.listChildren().forEach(go); }; go(n); return t; };

/** 殘骸自己寫的分段，由船頭往船尾：[{ seg, z0, z1 }]。沒有寫就是 null（不能分檔） */
export function wreckRanges(doc) {
  const segs = extra(roots(doc).find((n) => n.getName() === 'WRECK') || doc.createNode(), 'wreck')?.segs; if (!segs) return null;
  const list = Object.entries(segs).map(([seg, v]) => ({ seg, z0: cm(v.z[0]), z1: cm(v.z[1]) })).sort((a, b) => a.z0 - b.z0);
  const gap = list.findIndex((q, i) => i && Math.abs(q.z0 - list[i - 1].z1) > 0.01); if (gap > 0) throw new Error(`殘骸的分段沒有接起來：${list[gap - 1].seg} 到 ${list[gap - 1].z1}，${list[gap].seg} 從 ${list[gap].z0} 開始`);
  const names = new Set([...nodes(doc)].map((n) => n.name)); const miss = list.filter((q) => !names.has(`wreck_${q.seg}`)); if (miss.length) throw new Error(`殘骸寫了分段，卻沒有節點 ${miss.map((q) => `wreck_${q.seg}`).join('、')}`);
  return list.length > 1 ? list : null;
}

/** 殘骸 → 一段一份文件：[{ seg, z0, z1, doc }]。別段掛在底下的（鉸鏈後面那一截）分出去，上一層留空節點，位置才對 */
export function wreckSegments(doc) {
  const list = wreckRanges(doc); if (!list) return null; const homes = new Map(list.map((q) => [`wreck_${q.seg}`, q.seg]));
  const holds = (n) => homes.has(n.getName()) || n.listChildren().some(holds);
  const at = (n) => { const b = bbox(triangles(n, { deep: true })); const z = b ? (b.lo[2] + b.hi[2]) / 2 : n.getWorldTranslation()[2]; return (list.find((q) => z < q.z1) || list.at(-1)).seg; };
  const out = list.map((q) => {
    const d = cloneDocument(doc); const W = find(d, 'WRECK');
    // of 是上面哪一段的；還沒進到任何一段的（碎塊、樣板）照位置分
    const go = (n, of) => {
      const mine = homes.get(n.getName()) || of;
      if (holds(n)) { n.listChildren().forEach((c) => go(c, mine)); if (mine !== q.seg) n.setMesh(null); if (n !== W && !n.getMesh() && !n.listChildren().length && homes.get(n.getName()) !== q.seg) n.dispose(); return; }
      if (mine) { if (mine !== q.seg) kill(n); return; }
      if (n.getName() === SHARED) return;
      if (!n.getMesh() && n.listChildren().length) { n.listChildren().forEach((c) => { if (at(c) !== q.seg) kill(c); }); if (!n.listChildren().length) n.dispose(); return; }
      if (at(n) !== q.seg) kill(n);
    };
    go(W, null); return { ...q, doc: d };
  });
  const T = roots(doc).flatMap((r) => r.listChildren()).filter((n) => n.getName() === SHARED).reduce((t, n) => t + count(n), 0); const all = (d) => roots(d).reduce((t, n) => t + count(n), 0);
  const got = out.reduce((t, q) => t + all(q.doc) - T, 0); const want = all(doc) - T; if (got !== want) throw new Error(`殘骸分段前後三角形數不同：${want} → ${got}`);
  return out;
}

/**
 * 要載哪幾段。cuts 是斷掉的切面位置（公尺）：每一刀載兩邊，重複的只載一次，由船頭往船尾。
 * 沒有斷（翻覆、平沉）就是空的：不載殘骸，照平常版或沉沒版演
 */
export function wreckLoad(list, cuts) {
  const want = new Set(); for (const z of cuts) { const i = list.findIndex((q, k) => k && Math.abs(q.z0 - z) < 0.5); if (i < 0) throw new Error(`殘骸沒有切在 ${z}，只能斷在 ${list.slice(1).map((q) => q.z0).join('、')}`); want.add(i - 1).add(i); }
  return list.filter((_, i) => want.has(i));
}
