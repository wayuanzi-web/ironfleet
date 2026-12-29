"""艦船參數檔 → Blender（沒有視窗）建模 → 貼圖 → .glb。

用法：python ship.py <模型資料夾> <輸出.glb> <game｜close｜wreck｜audit｜audit-close>
節點：
  LOD0／hull        靜態艦體與上層結構（合併，數種材質）
  LOD0／T1…T3、S1、S2   砲塔旋轉樞紐（空節點，原點＝旋轉中心，繞 y 轉）→ 子節點 ＊m（砲塔殼）＋ ＊g0..2（砲管樞紐，繞 x 轉仰角）→ ＊g0m…
  AA25、HA127       機砲座／高角砲座原型（遊戲端用 InstancedMesh 依 LOD0 extras「mounts」擺放，可個別擊毀）
  LOD1、LOD2        遠距用的合併減面版（含機砲座）
LOD0 的 extras「layout」帶損傷分區要用的位置（JSON 字串）。
"""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # 用 python -I 跑時不會自己找旁邊的模組
import bpy, bmesh, json, math, random
from PIL import ImageFilter
from mathutils import Vector
from types import SimpleNamespace
from lib import audit, shade, wreck
from lib.export import measure, report, save
from lib.geom import MB, blk, box, crew, cyl, empty, finish, lifebuoy, loft, nodes, oct_ring, prism, revolve, slab, statics, vladder, xf
from lib.lod import flat_copy, join, make, place_copies, tri
from lib.parts import SMALL, TURRET, jp_boats, jp_deck, jp_guns, jp_plane
from lib.session import AUDIT, B, CINE, Gm, KIND, P, TEXD, part
from lib.textures import paint, tiles
from lib.templates import bow_jp, bridge_jp, ship_deck, ship_hull, ship_super

if CINE: tiles()

# ---------------- 船殼 ----------------
hull_ = ship_hull.hull(CINE); FW, FK, hb, stem_z = hull_.FW, hull_.FK, hull_.hb, hull_.stem_z; deckY, halfDeck = hull_.FY, hull_.FD; ZS = hull_.ZS
PROWS = P["hull"]["portholes"]   # 舷窗列（相對舷側甲板高 dy、z 範圍、間距）：隨舷弧，近景的幾何與舷側貼圖共用
mb = MB(); hull_.body(mb, foredeck=CINE); finish(mb, "hull_body", sharp=55)
mb = MB(); hull_.bulb(mb); finish(mb, "bulb")

# ---------------- 艦首（完美復刻）：艏柱頭舷牆＋導索孔、菊花紋章、錨鏈孔＋外凸緣、收妥的主錨、錨鏈管甲板口、錨鏈、制鎖器、揚錨機、錨鎖管、絞盤、繫纜樁、旗桿 ----------------
# 依據 tools/cine/bow_refs.md：水平位置＝Alexpl 1945 線圖（平面／側面）；配置＝大和ミュージアム 1/10 模型、1942 武藏艦首照片；紋章直徑 1.0 m＝2016 呉市潜水調査；
# 主錨 15 t、全高 5.47 m、全幅 2.83 m＝呉市複製錨；錨鏈管甲板口凸出甲板＝大和ミュージアム館長ノート。參數：yamato.json「bow」。
BOW = bow_jp.build(hull_, P["bow"], "anchor" if "anchor" in P["colors"] else "chain")

# ---------------- 甲板配件：繫纜樁、通風口、導纜器、艙口蓋（艦首的舷牆、紋章、錨、錨鏈、揚錨機、絞盤、旗桿見上 bow_parts） ----------------
mb = MB()
BOW.parts(mb, CINE)
FT = P["fittings"]
ship_deck.bitts(mb, hull_, FT["bitts"]); ship_deck.vents(mb, hull_, FT["vents"]); ship_deck.chocks(mb, hull_, FT["chocks"]); ship_deck.hatches(mb, hull_, FT["hatches"]); ship_deck.gangways(mb, hull_, FT["gangways"])
box(mb, (0, deckY(129.0) + 0.3, 128.6), (0.2, 0.2, 4.6), "dark")   # 艦艉旗桿（航行中收倒）、艉燈
box(mb, (0, deckY(130.6) + 0.15, 130.8), (0.6, 0.3, 0.4), "steel2")
ship_deck.props(mb, FT["props"]); ship_deck.rudders(mb, FT["rudders"])
if CINE:
    ship_deck.clutter(mb, hull_, FT["clutter"]); hull_.portholes(mb, PROWS)   # 舷窗位置同舷側貼圖的那幾列
    ship_deck.bitts_close(mb, hull_, FT["bitts"], FT["bittsClose"]); ship_deck.vents_close(mb, hull_, FT["ventsClose"]); ship_deck.hatches_close(mb, hull_, FT["hatches"])
for f_ in mb.bm.faces:   # 艦首：gold 改成紋章金箔色後，推進器（青銅，z > 90）用頂點色乘回 v0.40 的青銅色（線性 0.71/0.39/0.033 ÷ 新金色 0.81/0.59/0.23）
    if mb.ml[f_.material_index] == "gold" and Gm(f_.calc_center_median())[2] > 90: mb.tint(f_, (0.88, 0.66, 0.14))
finish(mb, "fittings")

# ---------------- 上層結構（依 Yamato1945 線圖）：甲板室寫在 params.json 的 blocks，艦橋、煙囪、桅寫在 super ----------------
SU = P["super"]; BR = SU["bridge"]; FU = SU["funnels"][0]; MT = SU["masts"][0]; HA = P["ha"]; GLZ = "glaze" in BR; HOUSES = [b for b in P["blocks"] if b["shape"] == "deckhouse"]; mb = MB()
ship_super.houses(mb, HOUSES); ship_super.platforms(mb, SU["plats"])
for x, y, z in HA["pos"]:
    for sg in (-1, 1): jp_guns.ring127(mb, (sg * x, y, z))
br_ = bridge_jp.tower(mb, BR); tbody = br_.body
ship_super.funnel(mb, FU); ship_super.searchlights(mb, SU["plats"][0]["y"], SU["searchlights"]["z"], SU["searchlights"]["x"], GLZ)
ms_ = ship_super.mast(mb, MT); mpt, qy, q2 = ms_.at, ms_.yard, ms_.top
bridge_jp.aft(mb, SU["aft"], GLZ)
if CINE: ship_super.wall_ladders(mb, HOUSES, SU["ladders"])
bridge_jp.directors(mb, SU["directors"])
# 艇庫（第一層後段兩舷的開口，內有內火艇）
for sg in (-1, 1):
    for z0, z1 in ((24.5, 29.5), (30.0, 35.0)):
        x = sg * 15.02; zc = (z0 + z1) / 2
        box(mb, (x, 9.9, zc), (0.06, 2.9, z1 - z0), "dark")
        for dz in (-1, 1): box(mb, (x + sg * 0.08, 9.9, zc + dz * (z1 - z0) / 2), (0.16, 3.1, 0.2), "steel2")
        box(mb, (x + sg * 0.08, 11.4, zc), (0.16, 0.2, z1 - z0 + 0.2), "steel2")
        jp_boats.bay_boat(mb, (sg * 14.6, 8.6, zc), z1 - z0 - 0.6, 2.2, "steel2", z0 < 30)
finish(mb, "super")

# ---------------- 艦艉：彈射器、起重機、飛機甲板（軌道、轉車台、紅褐長條）、艦艉繫纜裝置、旗桿；水上機另成節點 planes ----------------
# 第 5 輪（依 Alexpl 1945 平面／側面線圖逐項量測＋1/10 模型 u1／u7；查證見 tools/cine/bow_refs.md §7）：
#  彈射器＝呉式二號五型（火藥式）：平時沿艦軸收置、射出端朝艦艉；旋轉台（旋回盤）在前端算起 1/3 處（線圖 z 114.3、x ±9.85、樑長 17.8 m）；
#  台座是倒圓錐（線圖側面：上寬下窄），桁架樑高 1.25 m（Warren 斜撐）、頂部兩條滑走軌道＋滑走車；射出端有緩衝架。
#  起重機（揚收用）＝中線柱座＋迴轉室（線圖 z 121.6–125.2）、格子吊臂往前收置（吊臂端 z 104.8，仰角很小）、後方斜撐架＋變幅索。
#  飛機甲板：搬運軌道（黑色雙軌，軌距約 0.95 m）、轉車台 5 座（z 100 四座、z 87 中線一座）、紅褐色長條 2 道（中有一條軌）——位置由線圖描出（tools/cine/work_r5m/trace_stern.py）。
Sn = P["stern"]; mb = MB()
CATR = part(P["parts"]["catapult"])["recipe"]; CATP, CATX = Sn["catP"], Sn["catX"]
for sg in (-1, 1): jp_deck.catapult(mb, (sg * CATX, deckY(CATP), CATP), sg * Sn["catAng"], CATR, sg)
# 起重機（線圖：柱座＋迴轉室 z 121.6–125.2、格子吊臂往前收置到 z 104.8、吊臂端高約 y 11.0；迴轉室後方一道斜撐架）
jp_deck.crane(mb, (0, deckY(Sn["craneZ"]), Sn["craneZ"]), part(P["parts"]["crane"])["recipe"])
# 飛機甲板：轉車台（甲板上的圓盤＋十字軌）；軌道與紅褐長條畫在甲板貼圖（tex_deck），近景另做凸起的實體軌道
for z_, x_, r_ in Sn.get("turntables", []):
    jp_deck.turntable(mb, (x_, deckY(z_), z_), r_)
if CINE:
    def rail_seg(z0, x0, z1, x1, w=0.08, h=0.06, m="dark"):
        L_ = math.hypot(z1 - z0, x1 - x0); n_ = max(1, int(L_ / 3.0)); a_ = math.atan2(x1 - x0, z1 - z0)
        for i in range(n_):
            za_, xa_ = z0 + (z1 - z0) * (i + 0.5) / n_, x0 + (x1 - x0) * (i + 0.5) / n_
            box(mb, (xa_, deckY(za_) + h / 2, za_), (w, h, L_ / n_ + 0.01), m, a_)
    for z0, x0, z1, x1 in Sn.get("rails", []): rail_seg(z0, x0, z1, x1)
    for st in Sn.get("strips", []):   # 紅褐長條：薄板（每 3 m 一段貼甲板）＋中央一條軌
        (za_, xa_), (zb_, xb_), wd_ = st[0], st[1], st[2]
        L_ = math.hypot(zb_ - za_, xb_ - xa_); n_ = max(1, int(L_ / 3.0)); a_ = math.atan2(xb_ - xa_, zb_ - za_)
        for i in range(n_):
            zc_, xc_ = za_ + (zb_ - za_) * (i + 0.5) / n_, xa_ + (xb_ - xa_) * (i + 0.5) / n_
            box(mb, (xc_, deckY(zc_) + 0.015, zc_), (wd_, 0.03, L_ / n_ + 0.01), "redS", a_)
        rail_seg(za_, xa_, zb_, xb_, 0.1, 0.07)
# 艦艉繫纜裝置（線圖平面：雙柱繫纜樁 4 組、舷邊導索器）、舵機室艙口（橢圓艙口蓋）、圓形艙口、通風筒
for z_, x_ in Sn.get("bitts", []):
    yy = deckY(z_)
    for dz in (-0.42, 0.42): cyl(mb, (x_, yy, z_ + dz), (x_, yy + 0.65, z_ + dz), 0.21, "dark", 8); cyl(mb, (x_, yy + 0.65, z_ + dz), (x_, yy + 0.72, z_ + dz), 0.27, "dark", 10)
    box(mb, (x_, yy + 0.03, z_), (0.7, 0.06, 1.5), "steel2")
for z_, x_ in Sn.get("chocks", []):
    yy = deckY(z_); xe = math.copysign(halfDeck(z_) - 0.35, x_)
    for dz in (-0.35, 0.35): box(mb, (xe, yy + 0.25, z_ + dz), (0.3, 0.5, 0.2), "steel2")
    box(mb, (xe, yy + 0.47, z_), (0.3, 0.08, 0.9), "steel2")
if "hangar" in Sn:   # 格納庫昇降口蓋（線圖平面：起重機吊臂下的深色梯形，z 104.8–112.9、前寬後窄）
    (zA_, wA_), (zB_, wB_) = Sn["hangar"]; yh_ = deckY((zA_ + zB_) / 2)
    hp_ = [(-wA_, zA_), (wA_, zA_), (wB_, zB_), (-wB_, zB_)]
    prism(mb, (0, 0, 0), [(yh_ - 0.05, hp_), (yh_ + 0.12, [(x_ * 0.985, z_ + (0.08 if z_ < (zA_ + zB_) / 2 else -0.08)) for x_, z_ in hp_])], "steel2")
    if CINE:
        for k in range(1, 4): zq_ = zA_ + (zB_ - zA_) * k / 4; wq_ = wA_ + (wB_ - wA_) * k / 4; box(mb, (0, yh_ + 0.13, zq_), (2 * wq_ - 0.2, 0.02, 0.05), "dark")
        box(mb, (0, yh_ + 0.13, (zA_ + zB_) / 2), (0.05, 0.02, abs(zB_ - zA_) - 0.2), "dark")
hz_, hx_, hl_, hw_ = Sn.get("steerHatch", [118.0, 3.05, 2.2, 1.0])
yy = deckY(hz_); blk(mb, (hx_, yy, hz_), hw_ + 0.2, 0.42, hl_ + 0.2, "steel2", 0.45)                  # 舵機室艙口（橢圓圍緣＋蓋）
blk(mb, (hx_, yy + 0.42, hz_), hw_ + 0.05, 0.06, hl_ + 0.05, "steel", 0.4)
if CINE:
    for dz in (-0.6, 0.6): box(mb, (hx_ + 0.62, yy + 0.3, hz_ + dz), (0.08, 0.12, 0.2), "dark")   # 鉸鏈
    for k in range(6): a_ = 2 * math.pi * k / 6; box(mb, (hx_ + 0.62 * math.cos(a_), yy + 0.46, hz_ + 1.15 * math.sin(a_)), (0.1, 0.05, 0.1), "dark")   # 扣具
mz_, mx_ = Sn.get("manhole", [120.3, -2.8]); yy = deckY(mz_)
cyl(mb, (mx_, yy, mz_), (mx_, yy + 0.25, mz_), 0.6, "steel2", 14 if CINE else 8); cyl(mb, (mx_, yy + 0.25, mz_), (mx_, yy + 0.3, mz_), 0.52, "steel", 14 if CINE else 8)
vz_, vx_ = Sn.get("vent", [120.9, 3.05]); yy = deckY(vz_)
cyl(mb, (vx_, yy, vz_), (vx_, yy + 0.9, vz_), 0.22, "steel2", 8); revolve(mb, [(0, 0.26), (0.15, 0.4), (0.3, 0.33), (0.38, 0.03)], (vx_, yy + 0.85, vz_), (0, 1, 0), "steel2", 8)
# 艦艉旗桿（線圖 1945-04-07：直立、甲板上約 10 m、頂端略後傾，前方一支斜撐；航行中軍艦旗掛在主桅斜桁，旗桿上不掛旗——旗桿頂兼天線引線端）
FS = Sn.get("flagstaff", {"z": 130.4, "h": 10.0, "rake": 0.8, "brace": [129.0, 5.2]})
yF = deckY(FS["z"]); FST = (0, yF + FS["h"], FS["z"] + FS["rake"])
cyl(mb, (0, yF, FS["z"]), FST, 0.11, "dark", 8, True, 0.05)
cyl(mb, (0, yF, FS["brace"][0]), (0, yF + FS["brace"][1], FS["z"] + FS["rake"] * FS["brace"][1] / FS["h"]), 0.06, "dark", 6)
blk(mb, (0, yF, FS["z"]), 0.7, 0.18, 0.7, "steel2", 0.2)
box(mb, (0, deckY(130.6) + 0.15, 130.9), (0.6, 0.3, 0.3), "steel2")                                   # 艉燈座
if CINE:
    cyl(mb, (0, yF + 0.9, FS["z"] + 0.07), (0, yF + 0.9, FS["z"] + 0.42), 0.04, "dark", 4); box(mb, (0, yF + 0.9, FS["z"] + 0.45), (0.12, 0.2, 0.06), "dark")   # 揚旗索栓
    revolve(mb, [(0, 0.1), (0.12, 0.13), (0.22, 0.03)], FST, (0, 1, 0), "dark", 8)                   # 旗桿頂球
finish(mb, "stern")
# 水上機（另成節點 planes，掛在 LOD0／CINE 下；index.html 可整個隱藏）：1945-04-07 06:00 大和唯一搭載的零式水上偵察機已發進、往指宿基地（ja.wikipedia〈坊ノ岬沖海戦〉），
# 所以戰鬥時（12:30 起）艦上沒有飛機；這裡只放「出擊前（4/6 德山出港〜4/7 06:00）」的 1 架零式水偵（E13A）在右舷彈射器上，機首朝射出端（艦艉）
pmb = MB(); mb = pmb
for sg, zl_ in Sn.get("planesOn", [[1, 2.4]]):   # [舷, 機身中心距旋轉台（沿樑往射出端）]
    a = sg * Sn["catAng"]; c = xf((0, CATR["h"] + 1.37 + 0.55, zl_), (sg * CATX, deckY(CATP), CATP), a); jp_plane.e13a(mb, c, a + math.pi)
mb = MB()   # 之後的程式另開

# ---------------- 主砲塔、副砲塔（可動節點） ----------------
LOD0 = empty("CINE" if CINE else "LOD0", (0, 0, 0))
if len(pmb.bm.faces): PLN = finish(pmb, "planes", static=False); PLN.parent = LOD0   # 第 5 輪：水上機另成節點（index.html 依時段整個隱藏／顯示）
MAIN, SEC = part(P["parts"]["main"])["recipe"], part(P["parts"]["sec"])["recipe"]; M_S, S_S = MAIN["shape"], SEC["shape"]
for r, list_ in ((MAIN, P["main"]), (SEC, P["sec"])):
    for t in list_: TURRET[r["make"]](t, r, LOD0)

# ---------------- 細件（只在 LOD0：欄杆、救命浮器、天線、軍艦旗、單裝機砲＋沙包、機銃射擊裝置、斜梯） ----------------
mb = MB()
ship_deck.rails(mb, hull_, BOW.end + 0.35, FT["railTo"])   # 甲板邊緣欄杆：從艏柱頭舷牆末端開始
ship_deck.rafts(mb, FT["rafts"])
# 天線線纜：艦橋信號桁 → 主桅信號桁；主桅斜桁 → 艦艉；主桅頂 → 艦橋頂
tz0 = BR["z"]; TY = BR["cmdY"] + 0.6; TZ = BR["cmd"][1] - 0.3
WIRES = []   # 天線線纜折線（遊戲座標）：LOD0 不做網格（細圓柱 300 m 外會閃成虛線），改寫進 extras「wires」由遊戲畫成隨距離淡出的抗鋸齒細線；近景模型才有實體線纜
wire = ship_deck.wires(mb, WIRES, skip=("AA25", "AA25s", "AA25t", "HA127", "HA127o"))
for sg in (-1, 1):
    wire((sg * 4.4, TY, TZ), (sg * 4.9, qy[1], qy[2]), 0.5)
    if "struts" in MT: wire((sg * MT["struts"][1][0], MT["struts"][1][1] + 0.1, MT["struts"][1][2]), FST, 1.6, 10)   # 第 5 輪：斜桿頂 → 艦艉旗桿頂（Alexpl 側面那條長線＝空中線）
    else: wire((sg * 4.9, qy[1], qy[2]), (sg * 9.0, deckY(124.0) + 1.0, 124.0), 1.4, 10)
wire(mpt(MT["y1"]), (0, BR["hood"][1] + 3.0, BR["rfZ"] + 1.2), 0.4)
# 稽核：原本「主桅上桁 → (±4, 26.5, 56)」兩條線，終點在 3 番砲塔前上方 10 m 的空中（無任何結構），刪除
# 3：主桅支索、信號旗揚索改成遊戲與近景都有（遊戲端畫成隨距離淡出的細線）；另加艦橋信號桁揚索、艦艏旗桿→塔頂的長天線、塔頂桁→主桅的平行天線
for sg in (-1, 1):
    wire(mpt(MT["y1"] - 4.8), (sg * 8.6, 19.6, 30.5), 0.05, 3); wire(mpt(MT["y1"] - 11.2), (sg * 5.0, 19.6, 33.5), 0.05, 3)
    for i in range(3): wire((sg * (1.2 + i * 1.6), qy[1], qy[2]), (sg * (4.0 + i * 1.2), 19.6, 27.0 + i * 1.5), 0.15, 3)
    for i in range(3): wire((sg * (2.0 + i * 1.2), TY, TZ), (sg * (5.0 + i * 0.6), 19.75, 13.0 + i * 1.8), 0.1, 3)   # 艦橋信號桁 → 探照燈台前緣
    wire((sg * 3.0, BR["hood"][1] + 2.2, BR["rfZ"] + 1.2), (sg * 2.2, q2[1], q2[2]), 0.35, 6)        # 塔頂桁 → 主桅上桁（平行兩條）
wire(BOW.jack, (0, BR["hood"][1] + 2.2, BR["rfZ"] + 1.2), 2.2, 16)              # 艦艏旗桿頂 → 塔頂（線圖；艦首：旗桿改 5.5 m、z −130）
for sg in (-1, 1):   # 塔頂桁 → 煙囪頂前緣兩側（天線引入線）、主桅中段平台 → 後部艦橋頂
    wire((sg * 3.0, BR["hood"][1] + 2.2, BR["rfZ"] + 1.2), (sg * 2.4, FU["y1"] - 0.3, FU["z"] + 4.2), 0.25, 6)
    wire(mpt(MT["y1"] - 11.2), (sg * 1.8, SU["aft"]["y1"], SU["aft"]["z"]), 0.1, 3)
# u1（1/10 模型：主桅與艦橋信號桁垂下大量信號揚索與支索）：補揚索與支索（遊戲＝隨距離淡出的細線，近景＝細圓柱＋礙子）
for sg in (-1, 1):
    for i, (dst, sag) in enumerate(((( sg * 6.5, 15.9, 38.6), 0.12), ((sg * 9.0, 12.4, 42.0), 0.15), ((sg * 11.5, 12.4, 36.0), 0.2), ((sg * 13.5, deckY(48.0) + 1.1, 48.0), 0.3))):
        wire((sg * (0.8 + i * 1.05), qy[1], qy[2]), dst, sag, 4)                                          # 主桅信號桁 → 後部艦橋／甲板室邊
    wire(mpt(ms_.y1 - 1.0), (sg * 12.8, deckY(44.0) + 1.1, 44.0), 0.35, 8)                                  # 主桅頂支索（左右）
    wire(mpt(ms_.y1 - 6.5), (sg * 14.0, 12.4, 24.0), 0.3, 8)
    for i in range(3): wire((sg * (1.0 + i * 1.1), TY, TZ), (sg * (7.2 + i * 0.9), 22.7, -3.0 + i * 1.6), 0.12, 4)   # 艦橋信號桁 → 第二艦橋兩翼
    wire((sg * 4.4, TY, TZ), (sg * 9.6, 15.9, -4.6), 0.2, 6)                                              # 艦橋信號桁端 → 前部甲板室
# 旗幟：原本軍艦旗是烤死在 fine 網格裡的固定形狀（不會飄），改成獨立節點 flags（見下方 make_flags，index.html FLAG 區塊用頂點著色器飄動）
# 單裝 25 mm 機砲（甲板上，沙包圍）
for x, z in P["single25"]:
    for sg in (-1, 1): jp_guns.single25(mb, (sg * x, deckY(z), z), (0.9 if z < 0 else 2.4) * -sg)
# 九五式機銃射擊裝置（上層甲板四角）
ship_deck.gun_directors(mb, FT["gunDirectors"])
ship_deck.ladders(mb, FT["ladders"])   # 斜梯（上層結構各層之間）
if CINE:   # 3（劇照比對 #10）：近景人員（瞭望員、單裝機砲員、甲板應急班）、救生圈、錨鏈甲板管口
    Tw = BR
    for sg in (-1, 1):
        crew(mb, (sg * 5.6, Tw.get("wingY", Tw["bridgeY"]) + 0.225, Tw["cmd"][0] + 2.3), -sg * math.pi / 4, 2)                     # 艦橋兩翼瞭望
        for k in (4, 5, 6):
            a_ = 2 * math.pi * k / 10 * (1 if sg > 0 else -1); c0_, c1_, cw_ = Tw["cmd"]
            x, z = (cw_ / 2 - 1.2) * math.sin(a_), (c0_ + c1_) / 2 + ((c1_ - c0_) / 2 - 1.2) * math.cos(a_)
            if sg < 0 and k == 5: continue
            crew(mb, (x, Tw["cmdY"], z), math.atan2(-x, -(z - (c0_ + c1_) / 2) - 1e-6), 2)   # 防空指揮所（面向外）
        for x, z in P["single25"]:
            crew(mb, (sg * x + 0.0, deckY(z) + 0.05, z + 0.6), (0.9 if z < 0 else 2.4) * -sg, 1)
        for gx, gz, n_ in FT["crew"]:                 # 甲板應急班
            for i in range(n_): crew(mb, (sg * (gx + 0.7 * i), deckY(gz + 0.5 * i) + 0.02, gz + 0.5 * i), sg * (0.6 + 0.9 * i), 0)
        for z in (13.0, 26.0): lifebuoy(mb, (sg * 15.0, 9.2, z), (sg, 0))
        wt_ = tbody(25.39)[0]; lifebuoy(mb, (sg * ((wt_ + 1.6) / 2 + 0.02), 25.95, 6.5), (sg, 0))
        for z in (-60.0, 100.0): lifebuoy(mb, (sg * (halfDeck(z) - 0.05), deckY(z) + 0.55, z), (sg, 0))
fine = finish(mb, "fine", static=False, sharp=0); fine.parent = LOD0
# ---------------- 旗幟（會飄的旗：獨立節點 flags，index.html 的 FLAG 區塊以頂點著色器依視風飄動） ----------------
# 查證（tools/cine/bow_refs.md §9、docs/audit_yamato.md）：1945-04-07 出擊時
#   主桅斜桁＝軍艦旗（航海中常時掲揚於斜桁；出擊戰鬥時掲於後部マスト的軍艦旗即「戦闘旗」）——ja.wikipedia〈軍艦旗〉、Alexpl 線圖
#   主桅頂（頂桅頂）＝中將旗（第二艦隊旗艦）：白地八條旭日、上緣紅帶——Alexpl 線圖在主桅頂畫一面旭日系旗；意匠依 RMG 少將旗（上下紅邊）類推（中）
#   艦橋信號桁右舷端＝Z 旗（Alexpl 線圖；文字史料未找到，低～中）；艦首旗：航行中不掲（停泊時才掲），不做
# 網格：每面旗一個格子（遊戲 10×6、近景 24×14），靜止形狀＝由旗桿側（hoist）往 +z（艦艉，順艦速視風）平展；
# UV0＝圖集（1536×512，三格）、UV1＝(u 沿旗長 0–1, 旗長 m)：著色器用 hoist＝position − (0,0,u·L) 還原旗桿點再依風向轉、加波動。
FLAGS = [   # [名稱, hoist 頂點 (x,y,z), 旗長 L, 旗高 Hh, 圖集格]
    ["ensign", (ms_.gaff[0], ms_.gaff[1] - 0.06, ms_.gaff[2] + 0.03), 4.32, 2.88, 0],      # 八幅（一幅 36 cm，縱橫 2:3）
    ["vadm", (0, ms_.y1 - 0.25, mpt(ms_.y1)[2] + 0.12), 2.7, 1.8, 1],                # 中將旗（約五幅）
    ["zflag", br_.flag, 1.25, 1.0, 2]]
def flag_tex(path):
    from PIL import Image as _I, ImageDraw as _D
    W, H = 768, 512; out = _I.new("RGB", (1536, 512), (255, 255, 255))
    def sun(cx, cy_, r, rays, ray_r):
        im = _I.new("RGB", (W, H), (250, 250, 246)); d = _D.Draw(im)
        for k in range(rays):
            a0 = 2 * math.pi * (k - 0.25) / rays; a1 = 2 * math.pi * (k + 0.25) / rays
            d.polygon([(cx, cy_), (cx + ray_r * math.cos(a0), cy_ + ray_r * math.sin(a0)), (cx + ray_r * math.cos(a1), cy_ + ray_r * math.sin(a1))], fill=(190, 0, 28))
        d.ellipse([cx - r, cy_ - r, cx + r, cy_ + r], fill=(190, 0, 28)); return im, d
    im, d = sun(W / 3, H / 2, H / 4, 16, 2000)                 # 軍艦旗：日章直徑＝旗高 1/2、中心偏旗竿側 旗長 1/6、16 條光芒
    out.paste(im.resize((512, 512), _I.LANCZOS), (0, 0))
    im, d = sun(W / 2, H / 2 + H / 16, H / 4.4, 8, 2000)      # 中將旗：八條旭日置中、上緣紅帶（旗高 1/8）
    d.rectangle([0, 0, W, H / 8], fill=(190, 0, 28)); out.paste(im.resize((512, 512), _I.LANCZOS), (512, 0))
    im = _I.new("RGB", (W, H)); d = _D.Draw(im); c_ = (W / 2, H / 2)   # Z 旗：上黃、旗竿側黑、下紅、外側藍
    d.polygon([(0, 0), (W, 0), c_], fill=(245, 200, 0)); d.polygon([(0, 0), (0, H), c_], fill=(18, 18, 20)); d.polygon([(0, H), (W, H), c_], fill=(200, 16, 30)); d.polygon([(W, 0), (W, H), c_], fill=(20, 50, 160))
    out.paste(im.resize((512, 512), _I.LANCZOS), (1024, 0))
    out = out.filter(ImageFilter.GaussianBlur(0.6)); out.save(path); return path
def make_flags():
    path = flag_tex(os.path.join(TEXD, "_flag_atlas.png"))
    m = bpy.data.materials.new("flag"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.92; b.inputs["Metallic"].default_value = 0.0; m.use_backface_culling = False
    bm = bmesh.new(); uv0 = bm.loops.layers.uv.new("UVMap"); uv1 = bm.loops.layers.uv.new("UVFlag")
    NU, NV = (12, 7) if KIND == "wreck" else (18, 10) if CINE else (10, 6)   # 殘骸（沉沒過場）較粗
    for name, (hx, hy, hz), Lf, Hf, slot in FLAGS:
        g = [[bm.verts.new(B(hx, hy - Hf * j / NV, hz + Lf * i / NU)) for j in range(NV + 1)] for i in range(NU + 1)]
        for i in range(NU):
            for j in range(NV):
                f = bm.faces.new((g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]))
                for l in f.loops:
                    co = Gm(l.vert.co); u = (co[2] - hz) / Lf; v = (hy - co[1]) / Hf
                    l[uv0].uv = ((slot + u) / 3.0, 1.0 - v); l[uv1].uv = (u, Lf)
    me = bpy.data.meshes.new("flags"); bm.to_mesh(me); bm.free()
    for p_ in me.polygons: p_.use_smooth = True
    me.materials.append(m); ob = bpy.data.objects.new("flags", me); bpy.context.collection.objects.link(ob); ob.parent = LOD0
    ob["flags"] = json.dumps([[n, [round(c, 3) for c in h], L_, H_] for n, h, L_, H_, _ in FLAGS], ensure_ascii=False)
    nodes["flags"] = ob; return ob
FLAGN = make_flags()

# ---------------- 機砲座、高角砲座原型 ----------------
def proto(name, id):
    mb = MB(); r = part(id)["recipe"]; SMALL[r["make"]](mb, r); return finish(mb, name, static=False)
AAP, AAPS, AAPT = (proto(n, P["parts"]["aa25"][k]) for n, k in (("AA25", "o"), ("AA25s", "s"), ("AA25t", "t"))); AA_PROTO = {"o": AAP, "s": AAPS, "t": AAPT}
HAP, HAPO = (proto(n, P["parts"]["ha"][k]) for n, k in (("HA127", "s"), ("HA127o", "o")))

mounts = {"aa": [], "ha": []}
snapY = lambda z, y: deckY(z) + 0.05 if y < 10.5 else y
for x, y, z, r, zn, *ty in P["aa25"]["mirror"]:   # 第 6 欄＝型式（o 無防盾／s 箱形防盾；艦首細節第三輪）；遊戲端舊版只用前 5 欄
    y = snapY(z, y); ty = ty[0] if ty else "o"
    mounts["aa"].append([x, y, z, -r, zn + "R" if zn == "M" else zn, ty]); mounts["aa"].append([-x, y, z, r, zn + "L" if zn == "M" else zn, ty])
for x, y, z, r, zn, *ty in P["aa25"]["center"]:
    y = snapY(z, y) + hull_.camber; mounts["aa"].append([x, y, z, r, zn, ty[0] if ty else "o"])
for x, y, z in HA["pos"]:   # 3：第 6 欄＝型式（s＝防盾型；o＝露天型，1944 增設、位於第一層甲板室頂 y 12.2）；遊戲端目前只用前 5 欄
    ty_ = "o" if y < HA.get("openBelow", 13.0) else "s"
    mounts["ha"].append([x, y, z, -math.pi / 2, "R", ty_]); mounts["ha"].append([-x, y, z, math.pi / 2, "L", ty_])
mounts["aa"] = [[round(v, 3) if isinstance(v, float) else v for v in m] for m in mounts["aa"]]
mounts["ha"] = [[round(v, 3) if isinstance(v, float) else v for v in m] for m in mounts["ha"]]

s = SimpleNamespace(deckY=deckY, halfDeck=halfDeck, M_S=M_S, S_S=S_S, Sn=Sn, PROWS=PROWS, ZA=BOW.hawse[0], YA=BOW.hawse[1], mounts=mounts, aa=AA_PROTO, ha=HAP, protos=(AAP, AAPS, AAPT, HAP, HAPO))
shade.bake(s); paint(s)

# ---------------- 組合、遠距層、輸出 ----------------
if AUDIT: audit.run(mounts, WIRES); sys.exit(0)
if KIND == "wreck": wreck.build(SimpleNamespace(FK=FK, FW=FW, camber=hull_.camber, M_S=M_S, deckY=deckY, halfDeck=halfDeck, hb=hb)); sys.exit(0)
hull = join(statics, "hull"); hull.parent = LOD0
layout = {"main": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["main"]], "sec": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["sec"]],
          "bridge": [0, 31.0, BR["z"]], "funnel": [0, 27.0, FU["z"] + 3.5], "mast": [0, 30.0, MT["z"] + 3],
          "mainBarrel": M_S["barrel"], "secBarrel": S_S["barrel"], "deck": [[round(z, 1), round(deckY(z), 2), round(halfDeck(z), 2), round(FW(z), 2)] for z in range(-130, 132, 4)]}
for k, v in (("layout", layout), ("mounts", mounts), ("wires", WIRES)): LOD0[k] = json.dumps(v, separators=(",", ":"))
bpy.context.view_layer.update()
mesh_nodes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ("AA25", "AA25s", "AA25t", "HA127", "HA127o", "fine")]
FINE = bpy.data.objects["fine"]; count = lambda ty: sum(1 for m in mounts["aa"] if m[5] == ty)
stats = {"hull": tri(hull), "fine": tri(FINE), "nodes": sum(tri(o) for o in mesh_nodes if o is not hull), **{o.name: tri(o) for o in (AAP, AAPS, AAPT, HAP, HAPO)}, "aaN": len(mounts["aa"]), "aaS": count("s"), "aaT": count("t"), "haN": len(mounts["ha"])}
stats["LOD0"] = stats["hull"] + stats["fine"] + stats["nodes"] + sum(tri(p) * count(ty) for ty, p in AA_PROTO.items()) + stats["HA127"] * stats["haN"]
for name, target in ({} if CINE else P["lods"]).items():   # 遠距層：旗與水上機不放（1.6 公里外看不到）；最遠一層連機砲也不放
    parts = [flat_copy(o) for o in mesh_nodes if o.name not in ("planes", "flags")]
    if name == "LOD1":
        for ty, p in AA_PROTO.items(): parts += place_copies(p, [m for m in mounts["aa"] if m[5] == ty])
    parts += place_copies(HAP, mounts["ha"]); stats[name] = tri(make(parts, name, target, drop=2.5 if name == "LOD2" else 0))
bpy.context.view_layer.update()
dims = measure(mesh_nodes, hull); save(); report(stats, dims)
