"""給管線用的入口：params.json → 船殼的三角形（JSON）。templates/warship.mjs 會叫它，不必自己跑。

用法：python warship.py <放 params.json 的資料夾> <輸出.json> <body｜body-close>
輸出：{ 材質: [x, y, z, …每三點一個三角形] }，座標同參數檔。
"""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, bmesh, json
from lib.geom import MB, TEXM
from lib.session import CINE, Gm, OUT
from lib.templates import ship_hull


def triangles(mb, out):
    bmesh.ops.recalc_face_normals(mb.bm, faces=mb.bm.faces[:]); bmesh.ops.triangulate(mb.bm, faces=mb.bm.faces[:])
    for f in mb.bm.faces:
        if f.calc_area() > 1e-9: out.setdefault(mb.ml[f.material_index], []).extend(round(c, 4) + 0.0 for v in f.verts for c in Gm(v.co))


def weld(mb): bmesh.ops.remove_doubles(mb.bm, verts=mb.bm.verts[:], dist=1e-4)


TEXM[:] = ["hull", "deck", "deckS", "steel"]   # 每一種都分開交給管線，不合成頂點色
out = {}; h = ship_hull.hull(CINE); mb = MB(); h.body(mb, foredeck=True); weld(mb); triangles(mb, out)
if h.bulb: mb = MB(); h.bulb(mb, cap=True); weld(mb); triangles(mb, out)
json.dump(out, open(OUT, "w"), separators=(",", ":")); print("done")
