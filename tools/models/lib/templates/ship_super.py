"""軍艦上層構造的樣板：甲板室、平台、探照燈、煙囪、桅。只看參數，不寫任何一艘船的數字；艦橋另在 bridge_*.py。
每個函式都把東西加進給它的 mb。參數的意思寫在 docs/howto/models/format.md 的「上層構造」。"""
import math, random
from types import SimpleNamespace
from mathutils import Vector
from lib.geom import blk, box, cyl, loft, oct_ring, prism, revolve, slab, vladder
from lib.session import B, CINE, Gm

def mirror_pts(pts, grow=0.0):
    """右舷 [x,z]（前→後）→ 封閉凸多邊形；grow＝往外擴（甲板外伸、欄杆用）。"""
    R = [(x + grow, z) for x, z in pts]
    R[0] = (R[0][0], R[0][1] - grow); R[-1] = (R[-1][0], R[-1][1] + grow)
    return R + [(-x, z) for x, z in R[::-1]]
def rail_loop(mb, pts, y, closed=True, m="dark"):
    seq = pts + (pts[:1] if closed else [])
    for (x0, z0), (x1, z1) in zip(seq, seq[1:]):
        Lr = math.hypot(x1 - x0, z1 - z0)
        if Lr < 0.05: continue
        ang = math.atan2(x1 - x0, z1 - z0); c = ((x0 + x1) / 2, 0, (z0 + z1) / 2)
        n = max(1, int(Lr / 2.0))
        if CINE:   # 近景：圓管支柱（頂端球頭）＋兩道微垂的扶手索
            for i in range(n + 1):
                t = i / n; px_, pz_ = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
                cyl(mb, (px_, y, pz_), (px_, y + 1.0, pz_), 0.028, m, 5); box(mb, (px_, y + 1.0, pz_), (0.07, 0.06, 0.07), m)
            for hh, sg_ in ((0.97, 0.025), (0.52, 0.035)):
                for i in range(n):
                    a_ = (x0 + (x1 - x0) * i / n, y + hh, z0 + (z1 - z0) * i / n); b_ = (x0 + (x1 - x0) * (i + 1) / n, y + hh, z0 + (z1 - z0) * (i + 1) / n)
                    mid = ((a_[0] + b_[0]) / 2, y + hh - sg_, (a_[2] + b_[2]) / 2)
                    cyl(mb, a_, mid, 0.016, m, 4, False); cyl(mb, mid, b_, 0.016, m, 4, False)
            continue
        box(mb, (c[0], y + 0.95, c[2]), (0.05, 0.05, Lr), m, ang); box(mb, (c[0], y + 0.5, c[2]), (0.04, 0.04, Lr), m, ang)
        for i in range(n + 1):
            t = i / n; box(mb, (x0 + (x1 - x0) * t, y + 0.48, z0 + (z1 - z0) * t), (0.05, 0.96, 0.05), m)
def houses(mb, list_):
    """甲板室：一層一筆 { y0, y1, pts：右舷外形 [x, z] 由前往後 }。側壁自動放舷窗、水密門、通風口，頂上一圈欄杆。"""
    for lv_ in list_:
        y0, y1 = lv_["y0"], lv_["y1"]; pts = mirror_pts(lv_["pts"])
        prism(mb, (0, 0, 0), [(y0 - 0.3, pts), (y1 - 0.2, pts)], "steel")
        gp = mirror_pts(lv_["pts"], 0.35)
        prism(mb, (0, 0, 0), [(y1 - 0.2, gp), (y1, gp)], "steel2")                                   # 甲板外伸
        rail_loop(mb, gp, y1)
        for sg in (-1, 1):   # 側壁：舷窗、水密門、補強
            for (x0, z0), (x1, z1) in zip(lv_["pts"], lv_["pts"][1:]):
                if abs(x1 - x0) > 0.05 or z1 - z0 < 4: continue
                n = int((z1 - z0 - 2) / 2.4)
                for i in range(n):
                    z = z0 + 1.6 + i * 2.4
                    if random.random() < 0.3: continue
                    if CINE:   # 圓形舷窗（外框＋玻璃＋眉板）
                        yw = y0 + (y1 - y0) * 0.62
                        cyl(mb, (sg * (x0 - 0.02), yw, z), (sg * (x0 + 0.05), yw, z), 0.21, "steel2", 8); cyl(mb, (sg * (x0 + 0.05), yw, z), (sg * (x0 + 0.055), yw, z), 0.16, "glass", 8)
                        box(mb, (sg * (x0 + 0.07), yw + 0.3, z), (0.12, 0.04, 0.55), "steel")
                    else: box(mb, (sg * (x0 + 0.02), y0 + (y1 - y0) * 0.62, z), (0.08, 0.42, 0.42), "dark")
                for i in range(int((z1 - z0) / 9)):
                    z = z0 + 4.5 + i * 9; box(mb, (sg * (x0 + 0.03), y0 + 1.0, z), (0.08, 1.9, 0.85), "steel2")
                    if CINE:   # 水密門：門框、把手、扣件（dogs）、門前踏板；旁邊垂直電纜管
                        for dz in (-0.48, 0.48): box(mb, (sg * (x0 + 0.06), y0 + 1.0, z + dz), (0.06, 2.0, 0.08), "steel")
                        box(mb, (sg * (x0 + 0.06), y0 + 2.02, z), (0.06, 0.08, 1.04), "steel")
                        for dy in (0.45, 1.0, 1.55): box(mb, (sg * (x0 + 0.1), y0 + dy, z + 0.36), (0.08, 0.06, 0.12), "dark")
                        cyl(mb, (sg * (x0 + 0.12), y0 + 1.05, z - 0.3), (sg * (x0 + 0.12), y0 + 1.05, z - 0.05), 0.025, "dark", 4)
                        cyl(mb, (sg * (x0 + 0.1), y0, z + 1.4), (sg * (x0 + 0.1), y1 - 0.25, z + 1.4), 0.07, "steel2", 6)
                        box(mb, (sg * (x0 + 0.1), y0 + 0.3, z + 2.4), (0.2, 0.6, 0.9), "steel2")   # 消防水帶箱
                if CINE:   # 3：門與門之間的百葉通風口（5 道葉片）＋上方電纜托架
                    for i in range(int((z1 - z0 - 3) / 9)):
                        z = z0 + 8.6 + i * 9
                        if z > z1 - 1.0: continue
                        yv = y0 + (y1 - y0) * 0.3; box(mb, (sg * (x0 + 0.08), yv, z), (0.16, 0.8, 1.2), "steel2")
                        for k in range(5): box(mb, (sg * (x0 + 0.17), yv - 0.3 + k * 0.15, z), (0.03, 0.05, 1.05), "dark")
                        box(mb, (sg * (x0 + 0.1), y1 - 0.55, z), (0.2, 0.06, 2.2), "steel")
def platforms(mb, list_):
    """立柱撐起的開放平台（探照燈台、機砲台）：{ y, pts }。"""
    for pl in list_:
        gp = mirror_pts(pl["pts"]); y = pl["y"]
        prism(mb, (0, 0, 0), [(y - 0.25, gp), (y, gp)], "steel2"); rail_loop(mb, gp, y)
        for x, z in pl["pts"][1:-1]:
            for sg in (-1, 1): cyl(mb, (sg * (x - 0.6), y - 2.3, z), (sg * (x - 0.6), y - 0.2, z), 0.18, "steel", 6)
def funnel(mb, F):
    """煙囪：橢圓斷面、可後傾，基座外擴、頂罩、格柵、蒸汽管、汽笛。"""
    k_ = F["w1"] / 6.0   # 頂部格柵、蒸汽管、汽笛的大小跟著煙囪寬
    def fsec(t):
        y = F["y0"] + (F["y1"] - F["y0"]) * t; zz = F["z"] + (y - F["y0"]) * F["rake"]
        fl = F.get("flare", 2.0); w = F["w0"] + (F["w1"] - F["w0"]) * t + (0.8 * fl * (1 - t) ** 3); l = F["l0"] + (F["l1"] - F["l0"]) * t + (fl * (1 - t) ** 3)
        return y, zz, w, l
    def fring(t, k=1.0):
        y, zz, w, l = fsec(t); return [mb.v(k * w / 2 * math.cos(2 * math.pi * i / 32), y, zz + k * l / 2 * math.sin(2 * math.pi * i / 32)) for i in range(32)]
    F_NV0 = len(mb.bm.verts)   # 煙囪頂斜切：之後建立的頂點（煙囪本體、頂罩、格柵、蒸汽管、汽笛）上段依 z 往後降低
    rs = [fring(i / 14) for i in range(15)]
    loft(mb, rs, "steel", False, False)
    loft(mb, [fring(0.84, 1.035), fring(1.0, 1.035)], "steel2", False, False)                          # 頂部外罩
    ty, tzf, tw_, tl_ = fsec(1.0)
    inner = [mb.v(tw_ / 2 * 0.9 * math.cos(2 * math.pi * k / 32), ty - 0.3, tzf + tl_ / 2 * 0.9 * math.sin(2 * math.pi * k / 32)) for k in range(32)]
    loft(mb, [fring(1.0, 1.035), inner], "steel2", False, True)
    for f in mb.bm.faces:
        if f.verts[0] in inner and len(f.verts) == 32: f.material_index = mb.mi("dark")
    for i in range(7):   # 稽核：原本間距 tw×0.8/3，7 支裡有 3 支落在煙囪外的空中
        xg_ = -tw_ / 2 * 0.8 + i * tw_ * 0.8 / 6; box(mb, (xg_, ty + 0.02, tzf), (0.12, 0.2, tl_ * 1.02 * math.sqrt(max(0.05, 1 - (xg_ / (tw_ / 2 * 1.02)) ** 2))), "dark")   # 稽核：格柵縱條伸到頂罩緣（原本兩端懸空）
    for i in range(5): zg_ = -tl_ * 0.4 + i * tl_ * 0.2; box(mb, (0, ty + 0.14, tzf + zg_), (tw_ * 1.02 * math.sqrt(max(0.05, 1 - (zg_ / (tl_ / 2 * 1.02)) ** 2)), 0.12, 0.12), "dark")
    for sx in F.get("pipes", [-1.3 * k_, 0.0, 1.3 * k_]):   # 蒸汽管（煙囪後緣，貼著往上，頂端略高出頂罩）
        pts = []
        for i in range(8):
            t = 0.1 + i * 0.13; y, zc, wt, lt = fsec(min(t, 1.0))
            pts.append((sx, y, zc + lt / 2 * 1.035 * math.sqrt(max(0.0, 1 - (sx / (wt / 2)) ** 2)) + 0.25))
        pts[-1] = (sx, F["y1"] + 0.5, pts[-1][2])
        for p0, p1 in zip(pts, pts[1:]): cyl(mb, p0, p1, 0.24 if sx == 0 else 0.18, "steel2", 6)
    y_, z_, w_, l_ = fsec(F.get("whistleT", 0.72)); wx_ = 0.7 * k_; blk(mb, (0, y_, z_ - l_ / 2 - 0.9), 3.0 * k_, 0.2, 1.6, "steel2", 0.4)
    for sg in (-1, 1): revolve(mb, [(0, 0.15), (0.9, 0.15), (1.3, 0.3)], (sg * wx_, y_ + 0.2, z_ - l_ / 2 - 0.9), (0, 1, 0), "gold", 8)   # 汽笛
    if CINE:   # 3：煙囪頂細格柵（0.45×0.6 m 格）、三道加強環、左舷直梯、汽笛台欄杆與汽笛蒸汽管
        ex_, ez_ = tw_ / 2 * 0.9, tl_ / 2 * 0.9
        for i in range(1, int(2 * ex_ / 0.45)):
            x_ = -ex_ + i * 0.45; hz_ = ez_ * math.sqrt(max(0.0, 1 - (x_ / ex_) ** 2))
            if hz_ > 0.2: box(mb, (x_, ty + 0.04, tzf), (0.05, 0.14, 2 * hz_), "dark")
        for i in range(1, int(2 * ez_ / 0.6)):
            z_g = -ez_ + i * 0.6; hx_ = ex_ * math.sqrt(max(0.0, 1 - (z_g / ez_) ** 2))
            if hx_ > 0.2: box(mb, (0, ty + 0.1, tzf + z_g), (2 * hx_, 0.06, 0.05), "dark")
        for tb in (0.3, 0.52, 0.72):
            loft(mb, [fring(tb - 0.005, 1.0), fring(tb - 0.005, 1.02), fring(tb + 0.005, 1.02), fring(tb + 0.005, 1.0)], "steel2", False, False)
        pl_ = []
        for tb in (0.1, 0.96):
            yb, zb, wb, lb = fsec(tb); zo = 0.8; pl_.append((-(wb / 2) * math.sqrt(max(0.0, 1 - (zo / (lb / 2)) ** 2)), yb, zb + zo))
        # 稽核：直梯改成沿煙囪外殼分 3 段（原本一條直線，中段離外殼 0.3 m 以上、固定腳懸空）
        pl_ = []
        for tb in (0.1, 0.38, 0.67, 0.96):
            yb, zb, wb, lb = fsec(tb); zo = 0.8; pl_.append((-(wb / 2) * math.sqrt(max(0.0, 1 - (zo / (lb / 2)) ** 2)), yb, zb + zo))
        for a_, b_ in zip(pl_, pl_[1:]): vladder(mb, a_, b_, (-1, 0, 0))
        wz0 = z_ - l_ / 2 - 0.9; rail_loop(mb, [(1.5 * k_, wz0 + 0.3), (1.5 * k_, wz0 - 0.8), (-1.5 * k_, wz0 - 0.8), (-1.5 * k_, wz0 + 0.3)], y_ + 0.2, False)
        for sg in (-1, 1): cyl(mb, (sg * wx_, y_ + 0.2, z_ - l_ / 2 - 0.9), (sg * wx_, y_ - 2.6, z_ - l_ / 2 + 0.1), 0.06, "steel2", 5)
    if CINE and F.get("rearHood"):   # 第 5 輪：煙囪頂後部格柵（Alexpl 平面：頂罩後端半圓形護罩＋同心弧格條；u1 由艦艉看是黑色頂罩後緣的格柵）
        yR_, zR_, wR_, lR_ = fsec(1.0)
        for k in range(5):
            rr_ = (0.6 + k * 0.33) * k_; pts_ = [(rr_ * math.cos(math.pi * (0.15 + 0.7 * i / 8)), zR_ + lR_ / 2 * 0.5 + rr_ * math.sin(math.pi * (0.15 + 0.7 * i / 8)) * 0.8) for i in range(9)]
            for (xa_, za_), (xb_, zb_) in zip(pts_, pts_[1:]): cyl(mb, (xa_, yR_ + 0.28, za_), (xb_, yR_ + 0.28, zb_), 0.05, "dark", 4, False)
        for i in range(-3, 4): cyl(mb, (i * 0.3 * k_, yR_ + 0.28, zR_ + lR_ / 2 * 0.5), (i * 0.55 * k_, yR_ + 0.28, zR_ + lR_ / 2 * 0.5 + 1.9 * 0.8 * k_), 0.05, "dark", 4, False)
        hood_ = [(2.1 * k_ * math.cos(math.pi * i / 10), zR_ + lR_ / 2 * 0.5 + 2.1 * k_ * math.sin(math.pi * i / 10) * 0.8) for i in range(11)]
        for (xa_, za_), (xb_, zb_) in zip(hood_, hood_[1:]):
            Le_ = math.hypot(xb_ - xa_, zb_ - za_); box(mb, ((xa_ + xb_) / 2, yR_ + 0.15, (za_ + zb_) / 2), (0.06, 0.6, Le_ + 0.03), "steel2", math.atan2(xb_ - xa_, zb_ - za_))
    if F.get("capSlope"):   # 2B：線圖煙囪頂前緣 31.2、後緣約 29.5（頂部前高後低）；只動 y0+60% 以上，往上漸增
        ty_, tz_, tw__, tl__ = fsec(1.0); zf0 = tz_ - tl__ / 2; ys0 = F["y0"] + 0.6 * (F["y1"] - F["y0"])
        mb.bm.verts.ensure_lookup_table()
        for v in [mb.bm.verts[i] for i in range(F_NV0, len(mb.bm.verts))]:
            g = Gm(v.co)
            if g[1] > ys0:
                k = min(1.0, (g[1] - ys0) / (F["y1"] - ys0)); v.co = B(g[0], g[1] - F["capSlope"] * max(0.0, g[2] - zf0) * k, g[2])
def searchlights(mb, yP, zs, x0=7.6, glazed=False):
    """煙囪兩側平台上的 150 cm 探照燈，每舷 len(zs) 具；glazed：近景做出反射鏡與前玻璃。"""
    for sg in (-1, 1):
        for z in zs:
            x = sg * x0; cyl(mb, (x, yP, z), (x, yP + 0.6, z), 0.5, "steel2", 8)
            if CINE and glazed:   # B1：燈筒前端開口、內有拋物面反射鏡（refl）＋中央電弧燈座、前玻璃 glassW 內縮 4 cm、前緣圓唇
                cyl(mb, (x, yP + 1.3, z - 0.2), (x + sg * 0.66, yP + 1.3, z - 0.2), 0.78, "steel2", 12, False)
                mb.f([mb.v(*(x, yP + 1.3 + 0.78 * math.sin(2 * math.pi * k / 21), z - 0.2 + 0.78 * math.cos(2 * math.pi * k / 21))) for k in range(21)][::sg], "steel2")   # 燈筒底（後蓋另有）
                revolve(mb, [(0.0, 0.1), (0.5, 0.76)], (x + sg * 0.04, yP + 1.3, z - 0.2), (sg, 0, 0), "refl", 12, False)
                box(mb, (x + sg * 0.22, yP + 1.3, z - 0.2), (0.24, 0.1, 0.1), "dialW")                                   # 電弧燈座
                mb.f([mb.v(*(x + sg * 0.62, yP + 1.3 + 0.76 * math.sin(2 * math.pi * k / 16), z - 0.2 + 0.76 * math.cos(2 * math.pi * k / 16))) for k in range(16)], "glassW")
                revolve(mb, [(0.06, 0.8), (0.06, 0.7)], (x + sg * 0.62, yP + 1.3, z - 0.2), (sg, 0, 0), "steel2", 12, False)   # 前緣唇（平環）
            else:
                cyl(mb, (x, yP + 1.3, z - 0.2), (x + sg * 0.6, yP + 1.3, z - 0.2), 0.78, "steel2", 12)
                cyl(mb, (x + sg * 0.6, yP + 1.3, z - 0.2), (x + sg * 0.66, yP + 1.3, z - 0.2), 0.7, "lens", 12)
            if CINE:
                for k in range(-3, 4): box(mb, (x + sg * 0.7, yP + 1.3, z - 0.2 + k * 0.19), (0.04, 1.3 * math.sqrt(max(0.05, 1 - (k / 3.6) ** 2)), 0.025), "dark")
                for dz in (-0.85, 0.85): box(mb, (x + sg * 0.2, yP + 1.0, z - 0.2 + dz), (0.12, 0.9, 0.1), "steel2")   # 耳軸架
                cyl(mb, (x - sg * 0.1, yP + 1.3, z - 0.2), (x - sg * 0.35, yP + 1.3, z - 0.2), 0.5, "steel2", 10)       # 後蓋
            box(mb, (x, yP + 0.75, z - 0.2), (0.6, 0.6, 0.6), "steel")
            if CINE:   # 第 5 輪（u1、Alexpl 平面）：探照燈周圍的半圓防風圍（開口朝舷外）＋頂緣圓條、平台下的斜撐肘板
                rs_ = 1.45; a0_ = math.pi * 0.5 if sg > 0 else -math.pi * 0.5
                ring_ = [(x - sg * 0.1 + rs_ * math.sin(a0_ + math.pi * (0.25 + 1.5 * k / 12)), z - 0.2 + rs_ * math.cos(a0_ + math.pi * (0.25 + 1.5 * k / 12))) for k in range(13)]
                for (xa_, za_), (xb_, zb_) in zip(ring_, ring_[1:]):
                    Le_ = math.hypot(xb_ - xa_, zb_ - za_); box(mb, ((xa_ + xb_) / 2, yP + 0.5, (za_ + zb_) / 2), (0.04, 1.0, Le_ + 0.02), "steel2", math.atan2(xb_ - xa_, zb_ - za_))
                    cyl(mb, (xa_, yP + 1.02, za_), (xb_, yP + 1.02, zb_), 0.03, "steel", 4, False)
                for dz in (-0.9, 0.9): slab(mb, [(sg * (x0 - 2.0), yP - 0.25, z + dz), (sg * (x0 + 1.2), yP - 0.25, z + dz), (sg * (x0 + 0.9), yP - 0.55, z + dz), (sg * (x0 - 2.0), yP - 2.0, z + dz)], 0.06, "steel2")
def mast(mb, Mt):
    """主桅：往後上傾的主柱＋兩支斜腳（legZ 負＝在前、正＝在後）、兩層平台、信號桁、斜桁；選用：13 號電探、後方斜桿、吊桿。回傳接纜索要用的點。"""
    q_k = Mt.get("scale", 1.0); mz = Mt["z"]; MY0, MY1, MZT = Mt["y0"], Mt["y1"], Mt["zt"]; rk = Mt.get("r", 0.55) / 0.55   # 主柱半徑；斜腳、頂桅照比例
    RX = Mt.get("radar13") or []; RX = [-2.0, 2.0] if RX is True else RX   # 13 號電探的橫向位置
    mpt = lambda y: (0, y, mz + (y - MY0) / (MY1 - MY0) * (MZT - mz))
    if "blackFrom" in Mt:   # u1（1/10 模型由艦艉望主桅）：主桅上段（煙囪頂 y 31.3 以上）與頂桅黑色
        yB_ = Mt["blackFrom"]; fB_ = (yB_ - MY0) / (MY1 - 5 * q_k - MY0)
        cyl(mb, mpt(MY0), mpt(yB_), 0.55 * rk, "steel", 10, True, (0.55 - 0.15 * fB_) * rk); cyl(mb, mpt(yB_), mpt(MY1 - 5 * q_k * q_k), (0.55 - 0.15 * fB_) * rk, "mastB", 10, True, 0.4 * rk)
        cyl(mb, mpt(MY1 - 5 * q_k * q_k), mpt(MY1), 0.22 * rk, "mastB", 8)                                                # 頂桅
    else:
        cyl(mb, mpt(MY0), mpt(MY1 - 5 * q_k * q_k), 0.55 * rk, "steel", 10, True, 0.4 * rk)
        cyl(mb, mpt(MY1 - 5 * q_k * q_k), mpt(MY1), 0.22 * rk, "steel", 8)                                               # 頂桅
    for sg in (-1, 1): q = mpt(MY1 - 11 * q_k); cyl(mb, (sg * Mt.get("legX", 3.4 * q_k), Mt.get("legY", MY0), mz + Mt.get("legZ", -2.4 * q_k)), (sg * 0.35 * rk, q[1], q[2]), 0.3 * rk, "steel", 8)
    q = mpt(MY1 - 11.2 * q_k); blk(mb, (0, q[1], q[2] + 0.3), 4.4 * q_k, 0.25, 3.6 * q_k, "steel2", 0.8 * q_k)                  # 中段平台
    q = mpt(MY1 - 8.0 * q_k); blk(mb, (0, q[1], q[2] + 0.2), 2.8 * q_k, 0.22, 2.4 * q_k, "steel2", 0.6 * q_k)                   # 雷達平台
    qy = mpt(MY1 - 4.8 * q_k); box(mb, (0, qy[1], qy[2]), (10.0 * q_k, 0.22, 0.22), "dark")                         # 信號桁
    q2 = mpt(MY1 - 2.0 * q_k); box(mb, (0, q2[1], q2[2]), (5.0 * q_k, 0.16, 0.16), "dark")
    for sg in (-1, 1):
        for i in range(4): box(mb, (sg * (1.2 + i * 1.1) * q_k, qy[1] + 0.15 - 0.25 * (i % 2), qy[2]), (0.1, 0.25, 0.1), "dark")
    ga_ = Mt.get("gaff", [7.2, 3.4, 6.0]); q = mpt(MY1 - ga_[0]); cyl(mb, q, (0, q[1] + ga_[1], q[2] + ga_[2]), 0.13, "dark", 6)   # 斜桁（往後上）
    GAFF = (0, q[1] + ga_[1], q[2] + ga_[2])
    for x in RX:                                                                                       # 13 號雷達（梯形格子天線）
        q = mpt(MY1 - 7.8 * q_k)
        for dx in (-0.4, 0.4): box(mb, (x + dx, q[1] + 2.4, q[2] + 0.9), (0.07, 4.8, 0.07), "dark")
        for i in range(10): box(mb, (x, q[1] + 0.2 + i * 0.48, q[2] + 0.9), (0.86 - i * 0.03, 0.05, 0.05), "dark")
        box(mb, (x, q[1] + 2.4, q[2] + 0.9), (0.04, 4.6, 0.04), "dark")
    if "struts" in Mt:   # 第 5 輪：主桅後方兩支黑色斜桿＝往後上、往兩舷張開的支柱（Alexpl 平面：由主桅腳 z 32 往後外伸到 z 43.2、x ±6.75；側面頂端 y 37.7；
        #                 1/10 模型 u1 由艦艉看是倒梯形：兩桿黑色、桿上有直梯、頂端一道橫桁、與主柱之間有斜撐、左紅右綠燈）。不是吊桿（沒有變幅索、不能放倒；桿上有梯）。
        SB_, STP_ = Mt["struts"]; mc_ = "mastB" if "blackFrom" in Mt else "steel"
        for sg in (-1, 1):
            b_ = Vector((sg * SB_[0], SB_[1], SB_[2])); t_ = Vector((sg * STP_[0], STP_[1], STP_[2]))
            cyl(mb, tuple(b_), tuple(t_), 0.3, mc_, 8, True, 0.17)
            for f_, yq in Mt.get("strutTies", []): cyl(mb, mpt(yq), tuple(b_ + (t_ - b_) * f_), 0.09, mc_, 5)   # 主柱 → 斜桿 斜撐
            cyl(mb, tuple(t_), mpt(MY1 - 1.5 * q_k), 0.04, "dark", 4)                                           # 頂索
            q_ = b_ + (t_ - b_) * 0.42; box(mb, tuple(q_ + Vector((sg * 0.32, 0, 0))), (0.22, 0.3, 0.22), "red" if sg < 0 else "green")   # 舷燈（左紅右綠）
        yw_ = Mt.get("strutYard", 7.4); cyl(mb, (-yw_, STP_[1] + 0.12, STP_[2]), (yw_, STP_[1] + 0.12, STP_[2]), 0.13, mc_, 6)   # 斜桿頂橫桁（空中線展張）
        for sg in (-1, 1): cyl(mb, (sg * (yw_ - 0.6), STP_[1] + 0.12, STP_[2]), (sg * yw_, STP_[1] + 0.55, STP_[2] + 0.2), 0.06, mc_, 4)
        B1_ = (0, STP_[1], STP_[2]); B0_ = (0, SB_[1], SB_[2])
    elif "boom" in Mt:
        B0_, B1_ = Mt["boom"]
        cyl(mb, B0_, B1_, 0.34, "steel", 8, True, 0.2)                                                       # 吊桿
        for t in (0.35, 0.65):
            a_ = [B0_[i] + (B1_[i] - B0_[i]) * t for i in range(3)]; q = mpt(a_[1] + 3.5); cyl(mb, a_, q, 0.1, "dark", 5)
        cyl(mb, B1_, mpt(MY1 - 1.5 * q_k), 0.05, "dark", 4)                                                         # 頂索
    if CINE:   # 3：主桅前面直梯、兩層平台欄杆、13 號電探饋線與偶極子端、桁端燈、吊桿滑車
        vladder(mb, Vector(mpt(MY0 + 1.0)) + Vector((0, 0, -0.5 * rk)), Vector(mpt(MY1 - 11.4 * q_k)) + Vector((0, 0, -0.42 * rk)), (0, 0, -1), 0.4)
        for dy_, ww, dd, dz in ((11.2, 4.4, 3.6, 0.3), (8.0, 2.8, 2.4, 0.2)):
            q = mpt(MY1 - dy_ * q_k); y_p = q[1] + 0.12; rp_ = [(x_, z_ + q[2] + dz) for x_, z_ in oct_ring(ww * q_k - 0.15, dd * q_k - 0.15, 0.5 * q_k)]
            rail_loop(mb, rp_, y_p, True)
        for sg in (-1, 1):
            q = mpt(MY1 - 7.8 * q_k)
            # 稽核：原本天線後方 0.15 m 一支細桿（上下兩端都沒接東西、看不出用途）——刪除
            for x in [x for x in RX if (x < 0) == (sg < 0)]:
                for i in range(10):
                    yy_ = q[1] + 0.2 + i * 0.48; hw_ = (0.86 - i * 0.03) / 2
                    for s2 in (-1, 1): box(mb, (x + s2 * hw_, yy_, q[2] + 0.9), (0.05, 0.09, 0.09), "white")
            box(mb, (sg * 5.0 * q_k, qy[1] - 0.12, qy[2]), (0.16, 0.2, 0.16), "white")
        if "struts" in Mt:   # 斜桿直梯（朝艦艉面）、桁端燈、斜撐節點板
            for sg in (-1, 1):
                b_ = Vector((sg * SB_[0], SB_[1], SB_[2])); t_ = Vector((sg * STP_[0], STP_[1], STP_[2])); d_ = (t_ - b_).normalized()
                o_ = Vector((0, 0, 1)) - d_ * d_.z; o_.normalize()
                vladder(mb, b_ + d_ * 1.0, t_ - d_ * 0.6, tuple(o_), 0.36, 0.3, "dark", 0.3)
                box(mb, (sg * yw_, STP_[1] + 0.0, STP_[2]), (0.16, 0.22, 0.16), "white")
        elif "boom" in Mt:
            for t in (0.4, 1.0):
                a_ = [B0_[i] + (B1_[i] - B0_[i]) * t for i in range(3)]; box(mb, (a_[0], a_[1] - 0.35, a_[2]), (0.25, 0.5, 0.18), "dark")
    return SimpleNamespace(at=mpt, yard=qy, top=q2, y1=MY1, gaff=GAFF)
def wall_ladders(mb, houses_, list_):
    """甲板室前後端牆面的直梯：[第幾層, x, 朝前 −1／朝後 1, z 微調]。"""
    for sg in (-1, 1):
        for i, x_, oz, dz in list_:
            h_ = houses_[i]; z_ = h_["pts"][-1 if oz > 0 else 0][1] + dz; vladder(mb, (sg * x_, h_["y0"] + 0.05, z_), (sg * x_, h_["y1"] + 0.9, z_), (0, 0, oz), 0.45)
