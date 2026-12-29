"""給管線用的入口：零件庫裡 recipe 型的零件 → 三角形（JSON）。recipe.mjs 會叫它，不必自己跑。

用法：python part.py <零件的資料夾> <輸出.json> <part｜part-close>
輸出：{ "body": { 顏色: [x, y, z, …每三點一個三角形] }, "guns": [{ "at": 俯仰樞紐, "mesh": { 顏色: […] } }] }，座標同零件的 params.json。
小砲整座在 body（砲管 0 度）；砲塔的砲管各自一份，座標從樞紐算起。
"""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, bmesh, json
from lib import geom
from lib.session import Gm, OUT, P
from lib.parts import SMALL, TURRET

COLORS = ["steel", "steel2", "dark", "lens", "canvas", "canvasB", "hammock", "rope", "sand", "crew", "crewH", "skin"]   # 和 recipe.mjs 的 LOOK 同一份；每一種都分開交給管線，不合成頂點色
geom.TEXM[:] = COLORS


def triangles(bm, names, out):
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for f in bm.faces:
        if f.calc_area() > 1e-9: out.setdefault(names[f.material_index], []).extend(round(c, 4) + 0.0 for v in f.verts for c in Gm(v.co))
    return out


def of_object(ob, out):
    bm = bmesh.new(); bm.from_mesh(ob.data); triangles(bm, [m.name for m in ob.data.materials], out); bm.free(); return out


r = P["recipe"]; body, guns = {}, []
if r["make"] in SMALL:
    mb = geom.MB(); SMALL[r["make"]](mb, r); bmesh.ops.remove_doubles(mb.bm, verts=mb.bm.verts[:], dist=1e-4); bmesh.ops.recalc_face_normals(mb.bm, faces=mb.bm.faces[:]); triangles(mb.bm, mb.ml, body)
elif r["make"] in TURRET:
    TURRET[r["make"]]({"name": "T", "y": 0, "z": 0, "rot": 0, "barbH": r.get("barbH", 0.6)}, r, None); of_object(geom.nodes["Tm"], body); k = 0
    while f"Tg{k}m" in geom.nodes:
        m = of_object(geom.nodes[f"Tg{k}m"], {})
        if f"Tg{k}b" in geom.nodes: of_object(geom.nodes[f"Tg{k}b"], m)
        guns.append({"at": [round(c, 4) + 0.0 for c in Gm(geom.nodes[f"Tg{k}m"].parent.location)], "mesh": m}); k += 1
else: sys.exit("不認得的做法 %s；有：%s" % (r["make"], "、".join([*SMALL, *TURRET])))
bad = {c for g in [body, *(g["mesh"] for g in guns)] for c in g if c not in COLORS}
if bad: sys.exit("這些顏色沒有對應的材質：%s" % "、".join(sorted(bad)))
json.dump({"body": body, "guns": guns}, open(OUT, "w"), separators=(",", ":")); print("done")
