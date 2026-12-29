"""日本戰艦的塔型艦橋與後部艦橋。照參數做：塔身幾段收縮、走道、窗帶、防空指揮所、射擊指揮所、測距儀、電探。
參數的意思寫在 docs/howto/models/format.md 的「上層構造」。別種艦橋（巡洋艦的箱形、美軍的）另開一個 bridge_*.py。"""
import math
from types import SimpleNamespace
from lib import glass
from lib.geom import binoc, blk, box, compass, cyl, horn, mattress, oct_ring, prism, revolve, slab, vladder, wdoor
from lib.session import CINE
from lib.templates.ship_super import rail_loop

def tower(mb, T):
    """塔型艦橋。回傳 body(y) → 塔身在那個高度的 (寬, 前緣 z, 後緣 z)、flag：Z 旗的掛點。"""
    WALK = T["walkways"]; YT = WALK[-1]; k_ = T["rf"] / 15.0
    def tring(w, zf, za, ch=None):
        ch = w * 0.3 if ch is None else ch; zc = (zf + za) / 2
        return [(x, z + zc) for x, z in oct_ring(w, za - zf, ch)]
    def tbody(y):
        bd = T["body"]
        for (ya, wa, fa, aa), (yb, wb, fb, ab) in zip(bd, bd[1:]):
            if ya <= y <= yb and yb > ya:
                t = (y - ya) / (yb - ya); return wa + (wb - wa) * t, fa + (fb - fa) * t, aa + (ab - aa) * t
        return bd[-1][1], bd[-1][2], bd[-1][3]
    if "glaze" in T:   # B1 艦橋玻璃窗：塔身在窗帶處切開成真的窗（窗框、內縮玻璃、淺室內）；見 tools/cine/work_glass/tower_glaze.py
        glass.build(mb, T, tbody, tring)
    else:
        prism(mb, (0, 0, 0), [(y, tring(w, zf, za)) for y, w, zf, za in T["body"]], "steel")
    for y in WALK:   # 塔周圍的走道平台
        w, zf, za = tbody(y - 0.01)
        gp = tring(w + 1.6, zf - 0.8, za + 0.8 + (T.get("rearPlat", {}).get("extra", 0.0) if abs(y - T.get("rearPlat", {}).get("y", -1)) < 0.05 else 0.0))
        prism(mb, (0, 0, 0), [(y - 0.2, gp), (y, gp)], "steel2"); rail_loop(mb, gp, y)
    if "glaze" not in T:
        for y, h in T.get("bands", [[T["bridgeY"], 0.75]]):   # 窗帶 [窗台高, 窗高]
            w, zf, za = tbody(y + h / 2)
            g = tring(w + 0.08, zf - 0.04, za + 0.04); prism(mb, (0, 0, 0), [(y, g), (y + h, g)], "glass", 0, False, False)
            if CINE:   # 窗框：直櫺每 0.8 m、上下窗台、上方遮陽簷
                g2 = tring(w + 0.16, zf - 0.08, za + 0.08)
                for (xa_, za_), (xb_, zb_) in zip(g2, g2[1:] + g2[:1]):
                    Le = math.hypot(xb_ - xa_, zb_ - za_); ang = math.atan2(xb_ - xa_, zb_ - za_); nm_ = max(1, int(Le / 0.8))
                    for i in range(nm_ + 1): t = i / nm_; box(mb, (xa_ + (xb_ - xa_) * t, y + h / 2, za_ + (zb_ - za_) * t), (0.07, h, 0.07), "steel2", ang)
                    cm_ = ((xa_ + xb_) / 2, 0, (za_ + zb_) / 2)
                    box(mb, (cm_[0], y + 0.03, cm_[2]), (0.14, 0.06, Le), "steel2", ang)
                    # 3：遮陽簷改成往外下斜的板（每面一片，0.55 m 深），下方每 1.6 m 一支三角托架；窗台下一道雨水溝
                    ex, ez = (xb_ - xa_) / max(Le, 1e-6), (zb_ - za_) / max(Le, 1e-6); nx, nz = ez, -ex
                    if nx * cm_[0] + nz * (cm_[2] - (zf + za) / 2) < 0: nx, nz = -nx, -nz
                    dv = 0.55 if y == T["bridgeY"] else 0.42; y_ = y + h + 0.1
                    slab(mb, [(xa_, y_, za_), (xb_, y_, zb_), (xb_ + nx * dv, y_ - 0.16, zb_ + nz * dv), (xa_ + nx * dv, y_ - 0.16, za_ + nz * dv)], 0.035, "steel")
                    for i in range(1, max(2, int(Le / 1.6))):
                        t = i / max(2, int(Le / 1.6)); px_, pz_ = xa_ + (xb_ - xa_) * t, za_ + (zb_ - za_) * t
                        cyl(mb, (px_, y_ - 0.3, pz_), (px_ + nx * dv * 0.8, y_ - 0.12, pz_ + nz * dv * 0.8), 0.02, "steel", 3, False)
                    box(mb, (cm_[0] + nx * 0.12, y - 0.04, cm_[2] + nz * 0.12), (0.1, 0.06, Le), "steel", ang)
    # 第一艦橋頂：防空指揮所（開放平台、帆布防風幕、雙眼望遠鏡）、兩翼
    cy = T["cmdY"]; c0, c1, cw = T["cmd"]
    gp = tring(cw, c0, c1, 2.6); prism(mb, (0, 0, 0), [(cy - 0.35, gp), (cy, gp)], "steel2")
    prism(mb, (0, 0, 0), [(cy, gp), (cy + 1.15, gp)], "canvas", 0, False, False)
    # 稽核／瞭望：原本 10 支柱＋柱頂上方 0.01 m 懸空、橫向（沿防風幕切線）擺的一截圓柱——看不出是望遠鏡、也不能用。
    # 改成 wiki 記載的「中央羅針儀＋周圍 20 cm 雙眼望遠鏡 8 具」：台座在防風幕內 0.75 m，鏡筒徑向朝外、物鏡越過防風幕頂（cy+1.15）往外看。
    for k in range(8):
        a_ = 2 * math.pi * (k + 0.5) / 8; ex_ = (cw / 2 - 0.75); ez_ = ((c1 - c0) / 2 - 0.75)
        x, z = ex_ * math.sin(a_), (c0 + c1) / 2 + ez_ * math.cos(a_)
        binoc(mb, (x, cy, z), math.atan2(-x, -(z - (c0 + c1) / 2)), True, CINE)
    compass(mb, (0, cy, (c0 + c1) / 2 - 0.6), CINE)
    WY = T.get("wingY", T["bridgeY"])   # B1：兩翼甲板＝第一艦橋地板高（原本在 bridgeY，翼板穿過窗帶中段）
    if "glaze" in T:   # 翼板只在塔外（原本一塊橫貫塔身，從窗看進去會看到）
        wt_ = tbody(WY + 0.1)[0] / 2 - 0.05
        for sg in (-1, 1): box(mb, (sg * (wt_ + T["wing"] / 2) / 2, WY + 0.1, c0 + 1.8), (T["wing"] / 2 - wt_, 0.25, 2.4), "steel2")
    else: box(mb, (0, WY + 0.1, c0 + 1.8), (T["wing"], 0.25, 2.4), "steel2")                       # 艦橋兩翼
    for sg in (-1, 1):   # 稽核／瞭望：兩翼見張所＝12 cm 雙眼望遠鏡 2 具（翼端前緣、朝前外 30°／側 75°）；原本兩翼上沒有瞭望設備
        for dz_, a_ in ((0.85, 0.5), (-0.1, 1.3)): binoc(mb, (sg * (T["wing"] / 2 - 1.9), WY + 0.225, c0 + 1.8 + dz_ - 0.6), -sg * a_, False, CINE)
    for sg in (-1, 1):
        box(mb, (sg * T["wing"] / 2, WY + 0.6, c0 + 1.8), (0.06, 0.9, 2.4), "dark")
        cyl(mb, (sg * (T["wing"] / 2 - 0.8), WY + 0.25, c0 + 1.5), (sg * (T["wing"] / 2 - 0.8), WY + 1.45, c0 + 1.5), 0.45, "dark", 8)
    YD = T.get("yard", 9.0); box(mb, (0, cy + 0.6, c1 - 0.3), (YD, 0.16, 0.16), "dark")                                        # 信號桁
    ZYARD = (T.get("zflagX", 4.15), cy + 0.6 - 0.08, c1 - 0.3)   # 旗幟：Z 旗揚索在艦橋信號桁右舷端（Alexpl 1945-04-07）
    if CINE:   # 3：艦橋兩翼的 60 cm 信號燈（橫置燈筒＋鏡面＋百葉）、信號旗箱（格櫃）、信號桁兩端的桁端燈、兩翼欄杆
        for sg in (-1, 1):
            xl = sg * (T["wing"] / 2 - 0.8); zl = c0 + 1.5; yl = WY + 1.62
            cyl(mb, (xl, yl, zl + 0.4), (xl, yl, zl - 0.38), 0.34, "steel2", 12, False); cyl(mb, (xl, yl, zl + 0.4), (xl, yl, zl + 0.39), 0.34, "steel2", 12)   # B1：燈筒前端開口
            revolve(mb, [(0.0, 0.05), (0.15, 0.24), (0.32, 0.33)], (xl, yl, zl + 0.36), (0, 0, -1), "refl", 8, False)
            mb.f([mb.v(*(xl + 0.32 * math.cos(2 * math.pi * k / 12), yl + 0.32 * math.sin(2 * math.pi * k / 12), zl - 0.33)) for k in range(12)], "glassW")
            for k in range(-2, 3): box(mb, (xl + k * 0.11, yl, zl - 0.4), (0.025, 0.5, 0.02), "dark")
            box(mb, (xl, yl - 0.22, zl), (0.5, 0.06, 0.5), "dark")
            xb = sg * (T["wing"] / 2 - 2.4); blk(mb, (xb, WY + 0.22, c0 + 2.6), 1.1, 0.75, 1.6, "steel2", 0.05)
            for i in range(1, 4): box(mb, (xb, WY + 0.22 + 0.75 * i / 4, c0 + 2.6 - 0.81), (1.0, 0.025, 0.02), "dark")
            for i in range(1, 6): box(mb, (xb - 0.55 + 1.1 * i / 6, WY + 0.6, c0 + 2.6 - 0.81), (0.02, 0.7, 0.02), "dark")
            box(mb, (sg * YD / 2, cy + 0.6, c1 - 0.3), (0.2, 0.26, 0.2), "white"); box(mb, (sg * YD / 2, cy + 0.42, c1 - 0.3), (0.12, 0.12, 0.12), "lens")
    # 主射擊指揮所（底座＋頂罩）、15 m 測距儀（橫貫兩舷）、21 號電探
    d0, d1, df, da, dw = T["dir"]
    prism(mb, (0, 0, 0), [(d0, tring(dw, df, da, 1.4)), (d1, tring(dw * 0.94, df + 0.2, da - 0.2, 1.3))], "steel")
    h0, h1, hf, ha_, hw = T["hood"]
    prism(mb, (0, 0, 0), [(h0, tring(hw, hf, ha_, 1.2)), (h0 + 1.5, tring(hw, hf - 0.3, ha_, 1.2)), (h1, tring(hw * 0.82, hf + 0.4, ha_ - 0.2, 0.9))], "steel")
    if CINE and "glaze" in T:   # B1：射擊指揮所前窗 4 面＝外框（窗櫺 4 支）＋內縮玻璃 glassW＋窗後深色內壁＋眉板（頂罩前面往後傾：y 高 1.5 m 內後退 0.3 m）
        for k in range(4):
            xw_, yw_ = (k - 1.5) * 1.1, h0 + 1.05; zw_ = hf - 0.3 * (yw_ - h0) / 1.5 - 0.02
            for dx_, dy_, sx_, sy_ in ((-0.38, 0, 0.07, 0.46), (0.38, 0, 0.07, 0.46), (0, 0.2, 0.83, 0.07), (0, -0.2, 0.83, 0.07)): box(mb, (xw_ + dx_, yw_ + dy_, zw_ - 0.06), (sx_, sy_, 0.14), "steel2")
            box(mb, (xw_, yw_, zw_ + 0.005), (0.7, 0.34, 0.02), "dark"); box(mb, (xw_, yw_, zw_ - 0.1), (0.7, 0.34, 0.012), "glassW")
            box(mb, (xw_, yw_ - 0.03, zw_ - 0.04), (0.14, 0.16, 0.08), "winIn")                                   # 窗後：照準望遠鏡接眼部（剪影）
            slab(mb, [(xw_ - 0.45, yw_ + 0.25, zw_ - 0.02), (xw_ + 0.45, yw_ + 0.25, zw_ - 0.02), (xw_ + 0.45, yw_ + 0.2, zw_ - 0.3), (xw_ - 0.45, yw_ + 0.2, zw_ - 0.3)], 0.03, "steel")
    else:
        for k in range(4): box(mb, ((k - 1.5) * 1.1, h0 + 1.05, hf - 0.32), (0.7, 0.32, 0.06), "glass")
    ry, rz = T["rfY"], T["rfZ"]
    cyl(mb, (-T["rf"] / 2, ry, rz), (T["rf"] / 2, ry, rz), 0.62, "steel", 14)
    for sg in (-1, 1):
        box(mb, (sg * (T["rf"] / 2 - 0.35), ry, rz), (0.9, 1.6, 1.7), "steel2"); box(mb, (sg * (T["rf"] / 2 + 0.12), ry, rz), (0.05, 0.6, 0.6), "lens")
        box(mb, (sg * (T["rf"] / 2 * 0.55), ry - 0.75, rz), (0.3, 0.9, 0.3), "steel2")                 # 測距儀支架
    yR = h1
    box(mb, (0, yR + 0.15, rz - 0.2), (4.2, 0.12, 0.3), "dark"); box(mb, (0, yR + 1.35, rz - 0.2), (4.2, 0.12, 0.3), "dark")
    for i in range(7): box(mb, (-2.0 + i * 4.0 / 6, yR + 0.75, rz - 0.2), (0.08, 1.2, 0.25), "dark")
    if CINE:
        for i in range(13): box(mb, (-2.0 + i * 4.0 / 12, yR + 0.75, rz - 0.28), (0.025, 1.2, 0.025), "dark")
        for j in range(7): box(mb, (0, yR + 0.2 + j * 1.1 / 6, rz - 0.28), (4.2, 0.025, 0.025), "dark")
    box(mb, (0, yR + 0.75, rz - 0.2), (4.2, 0.08, 0.25), "dark")
    cyl(mb, (0, yR - 0.1, rz + 0.3), (0, yR + 3.0, rz + 0.3), 0.1, "dark", 6)                                 # 頂桿
    box(mb, (0, yR + 2.2, rz + 0.3), (6.4, 0.1, 0.1), "dark")                                         # 3：頂桿橫桁（天線與揚索的起點）
    if CINE:   # 3：15 m 測距儀（補強環、兩端裝甲罩＋前向鏡窗與遮板、頂部扶手）、射擊指揮所（側面觀測縫、頂部潛望鏡罩、頂緣扶手、後門）
        R_ = T["rf"] / 2
        for xk in (-5.0 * k_, -2.6 * k_, 2.6 * k_, 5.0 * k_): cyl(mb, (xk - 0.07, ry, rz), (xk + 0.07, ry, rz), 0.7, "steel2", 14)
        for sg in (-1, 1):
            xe = sg * (R_ - 0.35)
            slab(mb, [(xe - 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.95, rz + 0.75), (xe - 0.5, ry + 0.95, rz + 0.75)], 0.06, "steel2")   # 罩頂（前低後高）
            box(mb, (xe, ry + 0.05, rz - 0.86), (0.62, 0.48, 0.04), "dark")                                      # 前向鏡窗（B1：窗框外伸 0.1、玻璃 glassW 內縮、後方物鏡）
            for dx_, dy_, sx_, sy_ in ((-0.28, 0, 0.06, 0.48), (0.28, 0, 0.06, 0.48), (0, 0.21, 0.62, 0.06), (0, -0.21, 0.62, 0.06)): box(mb, (xe + dx_, ry + 0.05 + dy_, rz - 0.93), (sx_, sy_, 0.1), "steel2")
            box(mb, (xe, ry + 0.05, rz - 0.95), (0.5, 0.36, 0.012), "glassW")
            cyl(mb, (xe, ry + 0.05, rz - 0.88), (xe, ry + 0.05, rz - 0.895), 0.2, "dark", 12); cyl(mb, (xe, ry + 0.05, rz - 0.895), (xe, ry + 0.05, rz - 0.9), 0.14, "lensB", 12)
            slab(mb, [(xe - 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.52, rz - 1.25), (xe - 0.38, ry + 0.52, rz - 1.25)], 0.03, "steel2")   # 遮板（半開）
            box(mb, (sg * (R_ + 0.05), ry - 0.45, rz), (0.06, 0.5, 0.9), "steel")                        # 端部檢修蓋
            for dz in (-0.3, 0.3): box(mb, (sg * (R_ + 0.09), ry - 0.45, rz + dz), (0.04, 0.08, 0.08), "dark")
        for i in range(9):
            x_ = (-5.6 + i * 1.4) * k_; cyl(mb, (x_, ry + 0.6, rz), (x_, ry + 1.05, rz), 0.022, "dark", 4)
        cyl(mb, (-5.6 * k_, ry + 1.05, rz), (5.6 * k_, ry + 1.05, rz), 0.022, "dark", 4)
        hw2 = hw / 2
        for sg in (-1, 1):
            box(mb, (sg * (hw2 + 0.005), h0 + 1.0, (hf + ha_) / 2), (0.04, 0.22, 1.6), "dark"); box(mb, (sg * (hw2 + 0.06), h0 + 1.0, (hf + ha_) / 2), (0.012, 0.2, 1.56), "glassW")   # 側面觀測縫（B1：深色縫底＋外框＋玻璃）＋眉板
            for dy_ in (-0.12, 0.12): box(mb, (sg * (hw2 + 0.04), h0 + 1.0 + dy_, (hf + ha_) / 2), (0.08, 0.04, 1.66), "steel2")
            box(mb, (sg * (hw2 + 0.04), h0 + 1.16, (hf + ha_) / 2), (0.1, 0.05, 1.8), "steel")
            revolve(mb, [(0, 0.42), (0.28, 0.42), (0.48, 0.3), (0.56, 0.02)], (sg * 1.25, h1, (hf + ha_) / 2 + 0.6), (0, 1, 0), "steel2", 10)   # 潛望鏡罩
            box(mb, (sg * 1.25, h1 + 0.25, (hf + ha_) / 2 + 0.18), (0.36, 0.1, 0.06), "glassW")
        rail_loop(mb, tring(hw * 0.8, hf + 0.5, ha_ - 0.3, 0.8), h1, True)
        wdoor(mb, (0, d0, da + 0.02), (0, 1), 1.7, 0.7)
        vladder(mb, (1.6, d0, da), (1.6, h1 + 0.9, ha_ - 0.25), (0, 0, 1))
    # 22 號電探：塔兩側兩組喇叭
    for sg in (-1, 1) if "radar22" in T else ():   # radar22：[下面一組的高, 上下差]
        for dy in (0.0, T["radar22"][1]):
            y = T["radar22"][0] + dy; w, zf, za = tbody(y); x = sg * (w / 2 + 0.35)
            box(mb, (x, y, zf + 2.4), (0.9, 0.9, 0.9), "steel2")
            # 3：22 號電探是角錐形電磁喇叭（矩形口），原本的圓錐改成矩形截面；近景加波導管與托架
            horn(mb, (x + sg * 0.3, y, zf + 2.0), (sg * 0.5, 0, -1), (0.26, 0.2), (1.05, 0.78), 1.7)
            if CINE:
                cyl(mb, (x, y - 0.3, zf + 2.4), (x, y - 0.3, zf + 3.6), 0.07, "steel2", 6); box(mb, (x, y - 0.55, zf + 2.0), (0.1, 0.5, 0.1), "steel")
                box(mb, (x + sg * 0.47, y, zf + 2.4), (0.04, 0.6, 0.5), "steel")   # 機箱檢修蓋
    # 塔側的機砲台（圓筒防彈圍）、塔前斜梯、側面通風筒（線圖：塔正面與兩側有多層半圓突出台）
    def tub(c, r, h=1.0):
        x, y, z = c
        revolve(mb, [(0, r), (h, r)], (x, y, z), (0, 1, 0), "steel2", 16, False); revolve(mb, [(0, r - 0.12), (h, r - 0.12)], (x, y, z), (0, 1, 0), "steel2", 16, False)
        revolve(mb, [(h, r - 0.12), (h, r)], (x, y, z), (0, 1, 0), "steel2", 16, False); cyl(mb, (x, y - 0.25, z), (x, y, z), r, "steel2", 16)
        cyl(mb, (x, y - 1.6, z), (x, y - 0.25, z), r * 0.7, "steel", 12, False, r)                       # 下方漏斗形托座
    TUBS = T.get("tubs", [])   # [高, 離塔側多遠, 半徑, z（不寫＝塔後緣往前 1.8）]
    STEPS = [T["body"][0][0], *WALK]
    for sg in (-1, 1):
        for yt, xo, r_, zt in TUBS: w, zf, za = tbody(yt); tub((sg * (w / 2 + xo), yt, za - 1.8 if zt is None else zt), r_)
        for y, yc, h_ in T.get("trunks", []):
            w, zf, za = tbody(y)
            for zz_ in (zf + 3.0, za - 2.5): box(mb, (sg * (w / 2 + 0.35), yc, zz_), (0.7, h_, 1.4), "steel")   # 側面通風筒／電纜管
    w, zf, za = tbody(YT + 0.4)
    for sgx in (-1, 1):
        for y0_, y1_ in zip(STEPS, STEPS[1:]):
            cyl(mb, (sgx * 0.45, y0_, zf - 1.9), (sgx * 0.45, y1_, zf - 0.6), 0.05, "dark", 4)
    for y0_, y1_ in zip(STEPS, STEPS[1:]):
        n = int((y1_ - y0_) / 0.32)
        for i in range(1, n): t = i / n; cyl(mb, (-0.45, y0_ + (y1_ - y0_) * t, zf - 1.9 + 1.3 * t), (0.45, y0_ + (y1_ - y0_) * t, zf - 1.9 + 1.3 * t), 0.03, "dark", 3, False)
    if CINE:   # 3：塔身細部——塔側機砲台的欄杆與防彈マントレット、各層側面直梯、水密門、外露電纜管、塔後上段直梯、小舷窗
        for sg in (-1, 1):
            for yt, xo, r_, zc_ in TUBS:
                w_, zf_, za_ = tbody(yt); zc_ = za_ - 1.8 if zc_ is None else zc_; cx = sg * (w_ / 2 + xo)
                ring_ = [(cx + (r_ - 0.06) * math.cos(a), zc_ + (r_ - 0.06) * math.sin(a)) for a in [math.radians(d) for d in range(0, 361, 30)] if sg * math.cos(a) > -0.55]
                mattress(mb, ring_, yt + 1.0, 0.17, 1); rail_loop(mb, ring_, yt + 1.0, False)
            for y0_, y1_, zl in zip(STEPS, STEPS[1:], T.get("ladderZ", [])):
                wa, _, _ = tbody(y0_ + 0.01); wb, _, _ = tbody(y1_ - 0.01)
                vladder(mb, (sg * wa / 2, y0_, zl), (sg * wb / 2, y1_ + 0.9, zl), (sg, 0, 0))
            for yd, zd in T.get("doors", []):
                wa, _, _ = tbody(yd + 0.9); wdoor(mb, (sg * wa / 2, yd, zd), (sg, 0))
            for zp, rp in T.get("cables", []):   # 外露電纜管（塔側，由底到頂）
                pts_ = [(sg * (tbody(y)[0] / 2 + 0.12), y, zp) for y in (STEPS[0] + 0.1, (STEPS[0] + YT - 1.1) / 2, YT - 0.1)]
                for p_a, p_b in zip(pts_, pts_[1:]): cyl(mb, p_a, p_b, rp, "steel2", 5)
                for p_ in pts_[:-1]: box(mb, (p_[0], p_[1] + 0.6, zp), (0.26, 0.08, 0.3), "steel")
            for yw in T.get("portY", []):   # 小舷窗（塔側下段）
                for zw in T["portZ"]:
                    xw = sg * (tbody(yw)[0] / 2 + 0.02); cyl(mb, (xw, yw, zw), (xw + sg * 0.05, yw, zw), 0.18, "steel2", 8); cyl(mb, (xw + sg * 0.05, yw, zw), (xw + sg * 0.055, yw, zw), 0.13, "glass", 8)
        for sx in (-1.6, 1.6):
            vladder(mb, (sx, YT, tbody(YT + 0.1)[2]), (sx, T["bridgeY"], tbody(T["bridgeY"])[2]), (0, 0, 1))
        w_, zf_, za_ = tbody(YT + 0.1); mattress(mb, [(-w_ / 2 - 0.5, zf_ - 0.5), (w_ / 2 + 0.5, zf_ - 0.5)], YT, 0.16, 2)   # 第二艦橋前の防弾マントレット
    # 探照燈管制器、雙眼望遠鏡、小型探照燈（最上面那圈走道）
    for sg in (-1, 1):
        w, zf, za = tbody(YT + 1.0)
        cyl(mb, (sg * (w / 2 - 0.5), YT, za - 1.2), (sg * (w / 2 - 0.5), YT + 1.2, za - 1.2), 0.6, "steel2", 10); cyl(mb, (sg * (w / 2 - 0.5), YT + 1.2, za - 1.2), (sg * (w / 2 - 0.5), YT + 1.4, za - 1.2), 0.45, "dark", 10)
        if "post" not in T: continue   # post：[望遠鏡 x, z, 探照燈 x, z]
        x = sg * T["post"][0]; z = T["post"][1]
        binoc(mb, (x, YT, z), -sg * 0.35, False, CINE)   # 稽核：原本柱頂上方 0.2 m 懸空兩支細管 → 12 cm 雙眼望遠鏡（台座＋鏡筒＋接眼）
        cyl(mb, (sg * T["post"][2], YT + 1.0, T["post"][3]), (sg * T["post"][2], YT + 1.0, T["post"][3] - 1.2), 0.75, "steel2", 12)                     # 小型探照燈
    return SimpleNamespace(body=tbody, flag=ZYARD)
def aft(mb, Af, glazed=False):
    """後部艦橋：八角塔＋測距儀（後部主砲射擊指揮所）。塔身粗細固定（約 5.4 公尺），只有位置、高度、測距儀長度看參數。"""
    az = Af["z"]
    if CINE and glazed:   # B1：後部艦橋窗帶＝真的窗（前方 3 面 10 格；窗台 y1−2.55、窗頂 y1−2.05；後方 1.2 m 淺室內＋燈）
        ar_ = lambda d: [(x_, z_) for x_, z_ in oct_ring(6.0 - 2 * d, 6.0 - 2 * d, max(0.05, 1.6 - 0.4142 * d))]
        ys_a, yt_a, yf_a, yc_a, Da, ta = Af["y1"] - 2.55, Af["y1"] - 2.05, Af["y1"] - 2.95, Af["y1"] - 1.65, 1.2, 0.1
        prism(mb, (0, 0, az), [(Af["y0"], oct_ring(5.4, 5.6, 1.5)), (Af["y1"] - 3.0, oct_ring(4.6, 4.8, 1.3)), (Af["y1"] - 3.0, ar_(0)), (ys_a, ar_(0))], "steel", 0, True, False)
        for (y0_, d0_), (y1_, d1_), m_ in (((ys_a, 0), (ys_a, ta), "steel"), ((ys_a, ta), (yf_a, ta), "winIn"), ((yf_a, ta), (yf_a, Da), "winFl"), ((yf_a, Da), (yc_a, Da), "winIn"),
                                           ((yc_a, Da), (yc_a, ta), "winCe"), ((yc_a, ta), (yt_a, ta), "winIn"), ((yt_a, ta), (yt_a, 0), "steel")):
            prism(mb, (0, 0, az), [(y0_, ar_(d0_)), (y1_, ar_(d1_))], m_, 0, False, False)
        prism(mb, (0, 0, az), [(yt_a, ar_(0)), (Af["y1"] - 1.6, ar_(0)), (Af["y1"] - 1.6, oct_ring(3.6, 3.6, 1.0))], "steel", 0, False, True)
        for k in range(8):
            r0_, rt_, rg_ = ar_(0), ar_(ta / 2), ar_(0.05); a_, b_ = r0_[k], r0_[(k + 1) % 8]; Lk_ = math.hypot(b_[0] - a_[0], b_[1] - a_[1]); ang_ = math.atan2(b_[0] - a_[0], b_[1] - a_[1])
            n_ = max(1, int(round(Lk_ / 0.75))); on_ = k in (7, 0, 6)
            P_ = lambda r, s_, y_: (r[k][0] + (r[(k + 1) % 8][0] - r[k][0]) * s_, y_, az + r[k][1] + (r[(k + 1) % 8][1] - r[k][1]) * s_)
            for i in range(n_):
                s0_, s1_ = i / n_, (i + 1) / n_
                if not on_: mb.f([mb.v(*P_(r0_, s0_, ys_a)), mb.v(*P_(r0_, s1_, ys_a)), mb.v(*P_(r0_, s1_, yt_a)), mb.v(*P_(r0_, s0_, yt_a))], "steel"); continue
                mb.f([mb.v(*P_(rg_, s0_, ys_a)), mb.v(*P_(rg_, s1_, ys_a)), mb.v(*P_(rg_, s1_, yt_a)), mb.v(*P_(rg_, s0_, yt_a))], "glassW")
                for s_ in ((s0_, s1_) if i == 0 else (s1_,)): box(mb, P_(rt_, s_, (ys_a + yt_a) / 2), (ta, yt_a - ys_a, 0.07), "steel2", ang_)
        for p_ in ((0, -2.2), (-1.8, -1.2), (1.8, -1.2)): box(mb, (p_[0], yc_a - 0.05, az + p_[1]), (0.26, 0.06, 0.26), "glassLamp")
        binn_z = az - 2.3; cyl(mb, (0, yf_a, binn_z), (0, yf_a + 0.7, binn_z), 0.16, "brassW", 8); revolve(mb, [(0, 0.22), (0.1, 0.22), (0.25, 0.08)], (0, yf_a + 0.7, binn_z), (0, 1, 0), "brassW", 10)
    else:
        prism(mb, (0, 0, az), [(Af["y0"], oct_ring(5.4, 5.6, 1.5)), (Af["y1"] - 3.0, oct_ring(4.6, 4.8, 1.3)), (Af["y1"] - 3.0, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(3.6, 3.6, 1.0))], "steel", 0, True, True)
    blk(mb, (0, Af["y1"] - 1.6, az), 3.6, 1.8, 3.4, "steel", 0.8, 0.2)
    cyl(mb, (-Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), 0.45, "steel", 12)
    for sg in (-1, 1):
        box(mb, (sg * Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (0.6, 1.1, 1.2), "steel2"); box(mb, (sg * (Af["rf"] / 2 + 0.31), Af["y1"] + 0.7, az + 0.4), (0.04, 0.5, 0.5), "lens")
    for k in range(0 if (CINE and glazed) else 6):
        a_ = -0.9 + k * 0.36; box(mb, (2.95 * math.sin(a_), Af["y1"] - 2.3, az - 2.95 * math.cos(a_)), (0.8, 0.35, 0.06), "glass", a_)
    if CINE and glazed:   # B1：窗台外的走道板改成環形（原本整片穿過室內）
        yp_, ro_ = Af["y1"] - 2.55, [(x_, z_) for x_, z_ in oct_ring(6.4, 6.2, 1.7)]
        prism(mb, (0, 0, az), [(yp_ - 0.03, ar_(0.0)), (yp_ - 0.03, ro_), (yp_ + 0.03, ro_), (yp_ + 0.03, ar_(0.0))], "steel2", 0, False, False)
    else: box(mb, (0, Af["y1"] - 2.55, az), (6.4, 0.06, 6.2), "steel2")
    if CINE:   # u1（由艦艉望後部艦橋）：10 m 測距儀兩端方形鏡箱＋朝艉 2×2 方窗（框＋玻璃色＋眉板）、鏡筒 3 道補強環；塔基一圈縱向肋板
        yR_, zR_ = Af["y1"] + 0.7, az + 0.4
        for sg in (-1, 1):
            xe_ = sg * (Af["rf"] / 2 + 0.05); box(mb, (xe_, yR_, zR_), (1.05, 1.2, 1.3), "steel2")
            box(mb, (xe_, yR_ + 0.64, zR_), (1.12, 0.08, 1.38), "steel")
            for fz in (1, -1):
                for gx in (-0.22, 0.22):
                    for gy in (-0.2, 0.2):
                        box(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.66), (0.3, 0.3, 0.03), "dark"); box(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.69), (0.22, 0.22, 0.012), "glassW"); cyl(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.675), (xe_ + gx, yR_ + gy, zR_ + fz * 0.68), 0.07, "lensB", 8)
                box(mb, (xe_, yR_ + 0.47, zR_ + fz * 0.72), (0.95, 0.04, 0.14), "steel")
            for t_ in (0.25, 0.5, 0.75): xr_ = sg * Af["rf"] / 2 * t_; cyl(mb, (xr_ - 0.05, yR_, zR_), (xr_ + 0.05, yR_, zR_), 0.49, "steel2", 12)
        for k in range(20):
            a_ = 2 * math.pi * k / 20; rx_, rz_ = 2.75 * math.sin(a_), 2.85 * math.cos(a_)
            box(mb, (rx_, Af["y0"] + 1.1, az + rz_), (0.07, 2.2, 0.35), "steel2", a_)
def directors(mb, list_):
    """94 式高射裝置（圓頂罩＋4.5 公尺測距儀臂）：[x, y, z]，左右各一。"""
    for hx, hy, hz in list_:
        for sg in (-1, 1):
            x = sg * hx
            blk(mb, (x, hy - 0.3, hz), 4.0, 0.3, 4.0, "steel2", 1.3)
            cyl(mb, (x - sg * 0.6, hy - 2.6, hz), (x, hy - 0.3, hz), 0.9, "steel", 10)
            revolve(mb, [(0, 1.5), (1.2, 1.5), (1.9, 1.15), (2.3, 0.4), (2.35, 0.05)], (x, hy, hz), (0, 1, 0), "steel", 14)
            cyl(mb, (x - 2.3, hy + 1.3, hz), (x + 2.3, hy + 1.3, hz), 0.24, "steel2", 8)
            for s2 in (-1, 1): box(mb, (x + s2 * 2.3, hy + 1.3, hz), (0.4, 0.6, 0.6), "steel2"); box(mb, (x + s2 * 2.52, hy + 1.3, hz), (0.04, 0.3, 0.3), "lens")
            box(mb, (x, hy + 1.2, hz - 1.35), (1.4, 0.35, 0.1), "glassW" if CINE else "glass")
