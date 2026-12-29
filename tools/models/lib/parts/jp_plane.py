"""放在船上的日軍水上機（低多邊形，停放中）。會飛的那一架是 models/air/ 的模型。"""
import math
from lib.geom import box, cyl, revolve, xf
from lib.session import CINE


def e13a(mb, c, rot):
    """零式水上偵察機（E13A，低多邊形）：低單翼、長座艙罩、雙浮筒、星型發動機。原點＝浮筒底；rot＝0 時機首朝 −z。"""
    P_ = lambda p: xf(p, c, rot); D_ = xf((0, 0, 1), (0, 0, 0), rot)
    revolve(mb, [(0, 0.15), (0.3, 0.62), (1.2, 0.68), (3.0, 0.62), (6.0, 0.42), (9.4, 0.12)], P_((0, 2.9, -4.2)), D_, "plane", 10 if CINE else 8)   # 機身
    cyl(mb, P_((0, 2.9, -4.25)), P_((0, 2.9, -4.0)), 0.66, "dark", 10)                                # 發動機罩前緣
    box(mb, P_((0, 3.55, -0.6)), (0.62, 0.42, 4.6), "glass", rot)                                     # 長座艙罩
    if CINE:
        for k in range(5): box(mb, P_((0, 3.58, -2.6 + k * 1.0)), (0.66, 0.46, 0.06), "plane", rot)
    wing = [(-7.25, 0.9), (-2.0, 2.0), (2.0, 2.0), (7.25, 0.9)]
    for (x0, c0), (x1, c1) in zip(wing, wing[1:]):                                                     # 主翼（梯形）
        zc0, zc1 = -1.4 + (2.0 - c0) * 0.35, -1.4 + (2.0 - c1) * 0.35
        v_ = [mb.v(*P_((x0, 2.45, zc0 - c0 / 2))), mb.v(*P_((x1, 2.45, zc1 - c1 / 2))), mb.v(*P_((x1, 2.45, zc1 + c1 / 2))), mb.v(*P_((x0, 2.45, zc0 + c0 / 2)))]
        w_ = [mb.v(*P_((x0, 2.6, zc0 - c0 / 2))), mb.v(*P_((x1, 2.6, zc1 - c1 / 2))), mb.v(*P_((x1, 2.6, zc1 + c1 / 2))), mb.v(*P_((x0, 2.6, zc0 + c0 / 2)))]
        mb.f(v_[::-1], "plane"); mb.f(w_, "plane"); mb.f((v_[0], v_[1], w_[1], w_[0]), "plane"); mb.f((v_[2], v_[3], w_[3], w_[2]), "plane")
    for s_ in (-1, 1):
        cyl(mb, P_((s_ * 4.2, 2.62, -1.6)), P_((s_ * 4.2, 2.63, -1.6)), 0.36, "red", 10)              # 日之丸（翼上）
    box(mb, P_((0, 3.0, 4.6)), (4.4, 0.1, 1.2), "plane", rot)                                         # 水平尾翼
    box(mb, P_((0, 3.8, 4.8)), (0.1, 1.7, 1.5), "plane", rot)                                         # 垂直尾翼
    for s_ in (-1, 1):
        revolve(mb, [(0, 0.05), (0.7, 0.4), (2.6, 0.46), (5.6, 0.12)], P_((s_ * 1.7, 0.45, -3.6)), D_, "plane", 8 if CINE else 6)   # 浮筒
        for dz in (-2.2, -0.4): cyl(mb, P_((s_ * 1.7, 0.85, dz)), P_((s_ * 0.6, 2.45, dz + 0.2)), 0.06, "dark", 4)
    if not CINE:   # 螺旋槳（停放中：三片槳葉；原本的轉動盤在近景距離看是一塊黑圓板——近景模式也沿用 LOD0 的 planes 節點）
        for k in range(3): a_ = 2 * math.pi * k / 3 + 0.3; cyl(mb, P_((0.12 * math.cos(a_), 2.9 + 0.12 * math.sin(a_), -4.5)), P_((1.4 * math.cos(a_), 2.9 + 1.4 * math.sin(a_), -4.5)), 0.08, "dark", 4)
        cyl(mb, P_((0, 2.9, -4.4)), P_((0, 2.9, -4.75)), 0.2, "dark", 6, True, 0.05)
    if CINE:
        for k in range(14): a_ = 2 * math.pi * k / 14; cyl(mb, P_((0.52 * math.cos(a_), 2.9 + 0.52 * math.sin(a_), -4.1)), P_((0.6 * math.cos(a_), 2.9 + 0.6 * math.sin(a_), -4.15)), 0.1, "dark", 4)   # 汽缸頭
        revolve(mb, [(0, 0.02), (0.15, 0.2), (0.4, 0.22)], P_((0, 2.9, -4.85)), D_, "dark", 10)   # 槳轂
        for k in range(3):
            a_ = 2 * math.pi * k / 3 + 0.3; d_ = (math.cos(a_), math.sin(a_))
            cyl(mb, P_((d_[0] * 0.15, 2.9 + d_[1] * 0.15, -4.5)), P_((d_[0] * 1.4, 2.9 + d_[1] * 1.4, -4.5)), 0.07, "dark", 4)
