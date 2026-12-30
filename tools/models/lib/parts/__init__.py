"""零件庫裡用 Blender 做的零件。每個零件的資料在 packs/<包>/models/parts/<代號>/params.json，recipe.make 寫這裡的名字。"""
from lib.parts import jp_boats, jp_deck, jp_guns, jp_plane, jp_radar, jp_tubes, jp_turret

O = (0, 0, 0)
# 小砲：把網格加進 mb。r＝零件的 recipe
SMALL = {
    "jp-25mm-triple": lambda mb, r: jp_guns.aa25(mb, r.get("shield")),
    "jp-25mm-single": lambda mb, r: jp_guns.single25(mb, O, 0.0, r.get("sand", True)),
    "jp-127mm-twin": lambda mb, r: jp_guns.ha127o(mb, O, 0.0) if r.get("open") else jp_guns.ha127(mb, O, 0.0, joined=r.get("joined", True)),
    "jp-76mm-twin": lambda mb, r: jp_guns.ha76(mb, O, 0.0),
    "jp-61cm-tubes": jp_tubes.tubes,
    "jp-catapult": lambda mb, r: jp_deck.catapult(mb, O, 0.0, r),
    "jp-stern-crane": lambda mb, r: jp_deck.crane(mb, O, r),
    "jp-turntable": lambda mb, r: jp_deck.turntable(mb, O, r["r"], True),
    "jp-e13a": lambda mb, r: jp_plane.e13a(mb, O, 0.0),
    "jp-boat": jp_boats.boat,
    "jp-radar-21": lambda mb, r: jp_radar.radar21(mb, O, r.get("w", 4.2), r.get("h", 1.2)),
    "jp-radar-22": jp_radar.radar22,
    "jp-radar-13": lambda mb, r: jp_radar.radar13(mb, O, True),
}
# 砲塔：自己有樞紐，砲管另成節點。t＝這一座的位置與朝向
TURRET = {"jp-turret-3": lambda t, r, root: jp_turret.turret(t, r["shape"], root)}
TURRET["jp-turret"] = TURRET["jp-turret-3"]   # 幾管看 shape.n
