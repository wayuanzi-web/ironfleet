"""日軍的飛行機作業設備：彈射器、揚收起重機、轉車台。"""
import math
from mathutils import Vector
from lib.geom import blk, box, cyl, revolve, slab, vladder, xf
from lib.session import CINE


def catapult(mb, c0, a, r, sg=1):
    """彈射器（火藥式）：倒圓錐台座、旋轉台、桁架樑、兩條滑走軌道、滑走車。原點＝旋轉台中心的甲板；樑沿 z，+z 是射出端。
    r：len 樑長、fwd 旋轉台到後端、h 甲板到桁架底（至少 0.9）。sg：直梯在哪一邊（1＝左、−1＝右）。"""
    CATL, CATF, CH0 = r["len"], r["fwd"], r["h"]; cx, y0, CATP = c0
    P_ = lambda x, y, z: xf((x, y, z), c0, a)                         # 局部：z＝沿樑往艦艉（射出端）、原點＝旋轉台中心、y＝甲板起算
    zf, za = -CATF, CATL - CATF; yb, yt, hw = CH0 + 0.12, CH0 + 1.37, 0.62
    # 台座：倒圓錐（線圖側面上寬下窄）＋旋轉台
    revolve(mb, [(0, 0.95), (0.4, 0.98), (CH0 - 0.35, 1.75), (CH0 - 0.12, 1.95), (CH0, 1.95)], c0, (0, 1, 0), "steel2", 16 if CINE else 10)
    cyl(mb, P_(0, CH0 - 0.12, 0), P_(0, CH0 + 0.12, 0), 2.0, "steel", 20 if CINE else 12)
    # 桁架：兩側各上下弦材＋Warren 斜撐、橫材；頂板＋兩條滑走軌道
    nb = 14 if CINE else 7
    for s_ in (-hw, hw):
        for yy in (yb, yt): box(mb, P_(s_, yy, (zf + za) / 2), (0.16, 0.16, CATL), "steel2", a)
        for i in range(nb):
            z0_, z1_ = zf + CATL * i / nb, zf + CATL * (i + 1) / nb; ya_, yb_ = (yb, yt) if i % 2 == 0 else (yt, yb)
            if CINE: cyl(mb, P_(s_, ya_, z0_), P_(s_, yb_, z1_), 0.055, "steel2", 4)
            else: box(mb, P_(s_, (yb + yt) / 2, (z0_ + z1_) / 2), (0.08, math.hypot(CATL / nb, 1.25), 0.1), "steel2", a, (1 if i % 2 else -1) * math.atan2(CATL / nb, 1.25))
        if CINE:
            for i in range(nb + 1): box(mb, P_(s_, (yb + yt) / 2, zf + CATL * i / nb), (0.1, 1.25, 0.1), "steel2", a)   # 豎材
    for i in range(nb + 1 if CINE else 4):
        z_ = zf + CATL * i / (nb if CINE else 3); box(mb, P_(0, yb, z_), (2 * hw, 0.1, 0.1), "steel2", a)
    box(mb, P_(0, yt + 0.1, (zf + za) / 2), (1.05, 0.06, CATL), "steel2", a)                    # 頂板
    for s_ in (-0.3, 0.3): box(mb, P_(s_, yt + 0.19, (zf + za) / 2), (0.1, 0.12, CATL - 0.3), "dark", a)   # 滑走軌道
    box(mb, P_(0, yt + 0.36, zf + 1.6), (1.2, 0.34, 1.9), "dark", a)                              # 滑走車（射出位置＝前端）
    if CINE:
        for i in range(0, nb, 2):   # 下弦 X 形水平斜撐
            z0_, z1_ = zf + CATL * i / nb, zf + CATL * (i + 2) / nb
            cyl(mb, P_(-hw, yb, z0_), P_(hw, yb, z1_), 0.035, "steel2", 4); cyl(mb, P_(hw, yb, z0_), P_(-hw, yb, z1_), 0.035, "steel2", 4)
        for s_ in (-1, 1):   # 滑走車：叉形托架＋夾具
            box(mb, P_(s_ * 0.42, yt + 0.75, zf + 2.2), (0.12, 0.5, 0.25), "dark", a); box(mb, P_(s_ * 0.42, yt + 0.68, zf + 0.9), (0.12, 0.35, 0.2), "dark", a)
        cyl(mb, P_(0, yb - 0.25, zf + 1.0), P_(0, yb - 0.25, zf + 5.5), 0.28, "steel", 10)          # 火藥射出筒（樑下）
        for s_ in (-1, 1):   # 射出端緩衝架（線圖平面的叉形端）、旋轉台扶手
            box(mb, P_(s_ * 0.45, yt + 0.25, za - 0.35), (0.14, 0.55, 0.7), "steel", a)
            cyl(mb, P_(s_ * 1.85, CH0 + 0.12, -0.6), P_(s_ * 1.85, CH0 + 1.05, -0.6), 0.03, "dark", 4); cyl(mb, P_(s_ * 1.85, CH0 + 1.05, -0.6), P_(s_ * 1.85, CH0 + 1.05, 0.9), 0.03, "dark", 4)
            cyl(mb, P_(s_ * 1.85, CH0 + 0.12, 0.9), P_(s_ * 1.85, CH0 + 1.05, 0.9), 0.03, "dark", 4)
        for k in range(10):   # 台座加強肋
            t_ = 2 * math.pi * k / 10; ca, sa = math.cos(t_), math.sin(t_)
            slab(mb, [(cx + 0.97 * ca, y0 + 0.4, CATP + 0.97 * sa), (cx + 1.88 * ca, y0 + CH0 - 0.2, CATP + 1.88 * sa), (cx + 1.6 * ca, y0 + CH0 - 0.2, CATP + 1.6 * sa), (cx + 0.9 * ca, y0 + 0.4, CATP + 0.9 * sa)], 0.05, "steel2")
        vladder(mb, (cx - sg * 1.3, y0, CATP + 1.2), (cx - sg * 1.3, y0 + CH0 + 0.1, CATP + 1.2), (-sg, 0, 0), 0.45)


def crane(mb, c, r):
    """揚收起重機：柱座＋迴轉室、格子吊臂（朝 −z）、後方斜撐架與變幅索。原點＝柱座中心的甲板，只能放在中線（要放別處就當零件擺）。
    r：h 柱座高、jib 吊臂端離中心、rise 吊臂端比根部高多少、back 斜撐架頂［比甲板高, 在中心後面多遠］。"""
    CH, CJ, CR = r["h"], r["jib"], r["rise"]; y, cz = c[1], c[2]
    cyl(mb, (0, y, cz), (0, y + CH, cz), 1.15, "steel", 14 if CINE else 10)
    blk(mb, (0, y + CH, cz + 0.3), 2.7, 2.1, 3.3, "steel", 0.5)                                      # 迴轉室
    J0 = Vector((0, y + CH + 0.9, cz - 1.2));   # 稽核：吊臂根由迴轉室前 0.15 m 的空中移進迴轉室（原本吊臂懸空）
    J1 = Vector((0, y + CH + 0.9 + CR, cz - CJ))            # 吊臂根（迴轉室前）→ 吊臂端
    jw = lambda t: 0.62 * (1 - t) + 0.28 * t; jh = lambda t: 0.75 * (1 - t) + 0.32 * t                 # 吊臂斷面半寬、半高（往端漸細）
    NJ = 16 if CINE else 6
    for dx, dy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):                                                # 四根弦材
        p0 = J0 + Vector((dx * jw(0), dy * jh(0), 0)); p1 = J1 + Vector((dx * jw(1), dy * jh(1), 0))
        cyl(mb, tuple(p0), tuple(p1), 0.075 if CINE else 0.07, "steel", 4)   # 稽核：遊戲版原本用只繞 x 轉的方塊，忽略斷面漸細的 x 偏移，兩端離開迴轉室與滑輪箱
    for i in range(NJ):
        t0, t1 = i / NJ, (i + 1) / NJ; q0, q1 = J0 + (J1 - J0) * t0, J0 + (J1 - J0) * t1
        for dx in (-1, 1):   # 側面斜撐（Warren）
            a_ = q0 + Vector((dx * jw(t0), (1 if i % 2 else -1) * jh(t0), 0)); b_ = q1 + Vector((dx * jw(t1), (-1 if i % 2 else 1) * jh(t1), 0))
            if CINE: cyl(mb, tuple(a_), tuple(b_), 0.04, "steel", 4)
            elif i % 2 == 0: box(mb, tuple((a_ + b_) / 2), (0.08, 0.08, (b_ - a_).length), "steel", 0, -math.atan2(b_.y - a_.y, -(b_.z - a_.z)))
        if CINE:   # 上下面斜撐
            for dy in (-1, 1): cyl(mb, tuple(q0 + Vector((-jw(t0), dy * jh(t0), 0))), tuple(q1 + Vector((jw(t1), dy * jh(t1), 0))), 0.035, "steel", 4)
    blk(mb, tuple(J1 + Vector((0, -0.55, -0.3))), 0.9, 1.1, 1.2, "steel2", 0.2)                         # 吊臂端滑輪箱
    cyl(mb, tuple(J1 + Vector((-0.5, 0, -0.45))), tuple(J1 + Vector((0.5, 0, -0.45))), 0.45, "steel2", 12)
    cyl(mb, tuple(J1 + Vector((0, -0.4, -0.5))), tuple(J1 + Vector((0, -2.2, -0.5))), 0.03, "dark", 4)   # 吊鉤索
    box(mb, tuple(J1 + Vector((0, -2.45, -0.5))), (0.35, 0.5, 0.3), "dark")
    AF0 = Vector((0, y + CH + 2.1, cz + 1.4)); AF1 = Vector((0, y + r["back"][0], cz + r["back"][1]))   # 後方斜撐架（線圖側面：迴轉室頂 → 艦艉上方）
    for dx in (-0.55, 0.55):
        p0 = AF0 + Vector((dx, 0, 0)); p1 = AF1 + Vector((dx * 0.4, 0, 0))
        cyl(mb, tuple(p0), tuple(p1), 0.09 if CINE else 0.08, "steel", 6 if CINE else 4)
    cyl(mb, tuple(AF1 + Vector((-0.4, 0, 0))), tuple(AF1 + Vector((0.4, 0, 0))), 0.18, "steel2", 8)
    for dx in (-1, 1):   # 稽核：斜撐架頂原本懸在空中（只靠變幅索）；Alexpl 側面的格子吊臂由艦艉端連續到前端 → 加吊臂尾段上弦（斜撐架頂 → 吊臂根上弦）
        p0 = AF1 + Vector((dx * 0.4, 0, 0)); p1 = J0 + Vector((dx * jw(0), jh(0), 0))
        cyl(mb, tuple(p0), tuple(p1), 0.075 if CINE else 0.07, "steel", 4)
    for t_ in ((0.33, 0.66) if CINE else ()):
        q = AF0 + (AF1 - AF0) * t_; cyl(mb, tuple(q + Vector((-0.5, 0, 0))), tuple(q + Vector((0.5, 0, 0))), 0.05, "steel", 4)
    for dx in (-0.25, 0.25): cyl(mb, tuple(AF1 + Vector((dx, 0, 0))), tuple(J1 + Vector((dx, 0.2, 0))), 0.03, "dark", 4)   # 變幅索（斜撐架頂 → 吊臂端）
    box(mb, (0, y + CH + 1.2, cz - 1.25), (1.6, 0.7, 0.06), "glass")                                    # 迴轉室前窗
    blk(mb, (0, y + CH - 0.25, cz), 3.0, 0.25, 3.0, "steel2", 0.8)
    if CINE:
        for k in range(3): box(mb, (1.36, y + CH + 0.6 + 0.4 * k, cz + 0.3), (0.04, 0.06, 2.8), "steel2")   # 迴轉室側面通風百葉
        vladder(mb, (0, y, cz + 1.2), (0, y + CH + 2.1, cz + 1.95), (0, 0, 1), 0.45)


def turntable(mb, c, r_, full=False):
    """甲板上的飛機轉車台：圓盤、外圈、兩條軌。full：平常版也有外圈與軌（大和的平常版只有圓盤，軌畫在貼圖上）。"""
    x_, yy, z_ = c
    cyl(mb, (x_, yy - 0.02, z_), (x_, yy + 0.05, z_), r_, "steel2", 20 if CINE else 12)
    if CINE or full:
        revolve(mb, [(0.05, r_ + 0.06), (0.07, r_ + 0.06), (0.07, r_), (0.05, r_)], (x_, yy, z_), (0, 1, 0), "dark", 24, False)
        cyl(mb, (x_, yy + 0.05, z_), (x_, yy + 0.09, z_), 0.18, "dark", 8)
        for s_ in (-0.47, 0.47): box(mb, (x_ + s_, yy + 0.09, z_), (0.08, 0.06, 2 * r_ - 0.1), "dark")
