// 測試用：把交給顯示卡的每一筆數字（每一片的資料、排好的先後、資料貼圖）抄出來比。不管資料放在哪一種格子裡都抄得到。
/** @param {any} scene @returns {string[]} */
export function drawn(scene) {
  const out = [], take = (/** @type {any} */ a, /** @type {number} */ n) => out.push(Buffer.from(a.buffer, a.byteOffset, Math.min(a.length, n) * a.BYTES_PER_ELEMENT).toString('base64'));
  scene.traverse((/** @type {any} */ m) => {
    if (!m.isMesh) return; const g = m.geometry, seen = new Set();
    for (const a of Object.values(g.attributes)) { const d = a.data ?? a; if (!(d.isInstancedInterleavedBuffer || d.isInstancedBufferAttribute) || seen.has(d)) continue; seen.add(d); take(d.array, g.instanceCount * (d.stride ?? d.itemSize)); }
    for (const u of Object.values(m.material.uniforms ?? {})) if (u.value?.isDataTexture && u.value.image.data instanceof Float32Array) take(u.value.image.data, Infinity);
  });
  return out;
}
