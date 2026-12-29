// 近景只載一段，其他段用平常版補：引擎也照這樣做。seg 是 'A'、'B'…，空字串就還原。
// 平常版不會動的網格，附加資料 seg 記著每一段的索引範圍；小砲看位置在哪一段；整塊的（砲塔、倒塌分塊、會掉的零件）看載進來的那一段有沒有同名的。
export function patch(now, close, seg) {
  for (const f of now.undo || []) f(); now.undo = []; const i = seg ? seg.charCodeAt(0) - 65 : -1; if (!close[1] || !close[i]) return false;
  const here = (z) => close.slice(1).filter((s) => z >= s.z0).length === i; const save = (o, k, v) => { const old = o[k]; o[k] = v; now.undo.push(() => { o[k] = old; }); };
  const guns = (all, want) => { for (const im of all.children) if (im.userData.places) { const old = im.instanceMatrix.array.slice(); im.userData.places.list.forEach(([, at], k) => { if (here(at[2]) !== want) im.instanceMatrix.array.fill(0, k * 16, k * 16 + 16); }); im.instanceMatrix.needsUpdate = true; now.undo.push(() => { im.instanceMatrix.array.set(old); im.instanceMatrix.needsUpdate = true; }); } };
  const { CLOSE, LOD0 } = now.lod; guns(CLOSE, true); guns(LOD0, false); CLOSE.traverse((n) => { if (/^SEG_[A-Z]$/.test(n.name)) save(n, 'visible', n.name === `SEG_${seg}`); }); LOD0.visible = true;
  const id = (o) => o.userData.name || o.name; const mine = new Set(); CLOSE.traverse((n) => { if (n.name === `SEG_${seg}`) n.traverse((o) => mine.add(id(o))); }); const cut = (o) => { let y = false; o.traverse((q) => { y ||= Boolean(q.geometry?.userData.seg); }); return y; };
  const trim = (o) => { const g = o.geometry; const r = g.userData.seg; const ix = g.index; const a = ix.array; const part = new a.constructor(a.length - (r[i + 1] - r[i])); part.set(a.subarray(0, r[i])); part.set(a.subarray(r[i + 1]), r[i]); g.setIndex(new ix.constructor(part, 1)); now.undo.push(() => g.setIndex(ix)); };
  const walk = (o) => { if (o.geometry?.userData.seg) trim(o); else if (mine.has(id(o)) && !cut(o)) { save(o, 'visible', false); return; } o.children.forEach(walk); }; for (const root of LOD0.children) root.children.forEach(walk);
  return true;
}
