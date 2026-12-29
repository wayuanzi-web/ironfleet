"""給管線用的入口：params.json → 船殼與上層構造的三角形（JSON）。templates/warship.mjs 會叫它，不必自己跑。

用法：python warship.py <放 params.json 的資料夾> <輸出.json> <body｜body-close>
輸出：{ "hull": { 顏色: [x, y, z, …每三點一個三角形] }, "super": { 同上 }, "fine": { 同上：舷窗、艦首、甲板小零件 }, "wires": [天線與揚索的折線] }，座標同參數檔。
"""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, bmesh, json   # bpy 要第一個載入
from lib import geom
from lib.geom import MB, triangles
from lib.session import CINE, OUT, P
from lib.templates import bow_jp, bridge_jp, ship_deck, ship_hull, ship_super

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
masts = [ship_super.mast(mb, m) for m in S.get("masts", [])]
if "aft" in S: bridge_jp.aft(mb, S["aft"], glazed)
if CINE: ship_super.wall_ladders(mb, houses, S.get("ladders", []))
bridge_jp.directors(mb, S.get("directors", [])); add(mb, sup)

bow = bow_jp.build(h, P["bow"]) if "bow" in P else None; FT = P.get("fittings", {}); WIRES = []
if bow: mb = MB(); bow.parts(mb, CINE); add(mb, fine)
if FT:
    mb = MB(); D = ship_deck; of = lambda k: FT.get(k, [])
    D.bitts(mb, h, of("bitts")); D.vents(mb, h, of("vents")); D.chocks(mb, h, of("chocks")); D.hatches(mb, h, of("hatches")); D.gangways(mb, h, of("gangways"), FT.get("gangwayY", 5.2))
    if CINE: D.clutter(mb, h, of("clutter")); D.bitts_close(mb, h, of("bitts"), of("bittsClose")); D.vents_close(mb, h, of("ventsClose")); D.hatches_close(mb, h, of("hatches"))
    if "railTo" in FT: D.rails(mb, h, FT.get("railFrom", bow.end + 0.35 if bow else h.ZS[0] + 0.5), FT["railTo"])
    D.rafts(mb, of("rafts")); D.gun_directors(mb, of("gunDirectors")); D.ladders(mb, of("ladders"))
    # 線纜的兩端：[x, y, z]，或 [名字, dx, dy, dz]：jack 艦首旗桿頂；mast0.top／yard／gaff／peak 第幾根桅（0 起）的上桁、信號桁、斜桁端、桅頂
    spot = {"jack": bow.jack} if bow else {}
    for i, m in enumerate(masts): spot.update({f"mast{i}.top": m.top, f"mast{i}.yard": m.yard, f"mast{i}.gaff": m.gaff, f"mast{i}.peak": m.at(m.y1)})
    def at(p, sg):
        if not isinstance(p[0], str): return (sg * p[0], *p[1:])
        if p[0] not in spot: sys.exit("線纜接到 %s，這艘船沒有；有：%s" % (p[0], "、".join(spot)))
        a = spot[p[0]]; dx, dy, dz = p[1:] or (0, 0, 0); return (a[0] + sg * dx, a[1] + dy, a[2] + dz)
    wire = D.wires(mb, WIRES, snap=False)
    for w in of("wires"):
        for sg in (1, -1) if w.get("both") else (1,): wire(at(w["from"], sg), at(w["to"], sg), w.get("sag", 0.4), 6)
    add(mb, fine)
json.dump({"hull": hull, "super": sup, "fine": fine, "wires": WIRES}, open(OUT, "w"), separators=(",", ":")); print("done")
