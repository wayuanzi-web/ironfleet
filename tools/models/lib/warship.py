"""給管線用的入口：params.json → 船殼與上層構造的三角形（JSON）。templates/warship.mjs 會叫它，不必自己跑。

用法：python warship.py <放 params.json 的資料夾> <輸出.json> <body｜body-close>
輸出：{ "hull": { 顏色: [x, y, z, …每三點一個三角形] }, "super": { 同上 }, "fine": { 同上，舷窗 } }，座標同參數檔。
"""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, bmesh, json   # bpy 要第一個載入
from lib import geom
from lib.geom import MB, triangles
from lib.session import CINE, OUT, P
from lib.templates import bridge_jp, ship_hull, ship_super

geom.TEXM = geom.AnyColor()   # 每一種顏色都分開交給管線；對應的材質寫在 recipe.mjs 的 LOOK
BRIDGE = {"jp-tower": bridge_jp.tower}
def add(mb, out):
    bmesh.ops.remove_doubles(mb.bm, verts=mb.bm.verts[:], dist=1e-4); bmesh.ops.recalc_face_normals(mb.bm, faces=mb.bm.faces[:]); triangles(mb.bm, mb.ml, out)


hull, sup, fine = {}, {}, {}; h = ship_hull.hull(CINE); mb = MB(); h.body(mb, foredeck=True); add(mb, hull)
if h.bulb: mb = MB(); h.bulb(mb, cap=True); add(mb, hull)
if P["hull"].get("portholes"): mb = MB(); h.portholes(mb, P["hull"]["portholes"], CINE); add(mb, fine)
S = P.get("super", {}); houses = [b for b in P.get("blocks", []) if b["shape"] == "deckhouse"]; plats = S.get("plats", []); br = S.get("bridge"); glazed = bool(br and "glaze" in br); mb = MB()
ship_super.houses(mb, houses); ship_super.platforms(mb, plats)
if br and br["make"] not in BRIDGE: sys.exit("不認得的艦橋 %s；有：%s" % (br["make"], "、".join(BRIDGE)))
if br: BRIDGE[br["make"]](mb, br)
for f in S.get("funnels", []): ship_super.funnel(mb, f)
if "searchlights" in S: ship_super.searchlights(mb, S["searchlights"].get("y", plats[0]["y"] if plats else 0), S["searchlights"]["z"], S["searchlights"]["x"], glazed)
for m in S.get("masts", []): ship_super.mast(mb, m)
if "aft" in S: bridge_jp.aft(mb, S["aft"], glazed)
if CINE: ship_super.wall_ladders(mb, houses, S.get("ladders", []))
bridge_jp.directors(mb, S.get("directors", [])); add(mb, sup)
json.dump({"hull": hull, "super": sup, "fine": fine}, open(OUT, "w"), separators=(",", ":")); print("done")
