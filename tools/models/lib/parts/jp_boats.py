"""日軍的艦載艇：內火艇、カッター。"""
import math
from lib.geom import blk, box, cyl, loft, prism, revolve
from lib.session import B as B_, CINE


def bay_boat(mb, c, Lb, Bb, col="canvas", cab=True):
    """艇庫開口裡只看得到一小段的艇：簡單的圓身加艙罩。大和用。"""
    x, y, z = c
    prof = [(0, 0.05), (Lb * 0.07, Bb * 0.33), (Lb * 0.22, Bb * 0.48), (Lb * 0.7, Bb * 0.5), (Lb * 0.92, Bb * 0.42), (Lb, Bb * 0.25)]
    revolve(mb, prof, (x, y, z - Lb / 2), (0, 0, 1), "steel", 12)
    box(mb, (x, y + Bb * 0.42, z), (Bb * 0.92, 0.12, Lb * 0.72), "deckwood")
    if cab: blk(mb, (x, y + Bb * 0.42, z - Lb * 0.08), Bb * 0.6, Bb * 0.42, Lb * 0.28, col, 0.3, 0.05)


SHAPE = [(0, 0.03), (0.05, 0.24), (0.12, 0.46), (0.22, 0.71), (0.35, 0.91), (0.5, 1.0), (0.65, 0.98), (0.82, 0.86), (1, 0.66)]   # 舷緣半寬：沿船長的比例


def _shell(mb, L, B, D, sheer, col, n=9):
    """木造小艇的船殼：尖艏、方艉、往首尾翹的舷弧，內外兩層做成有厚度的開口殼。回傳 (舷緣半寬, 舷緣高, 底高) 三個看 t（0＝艏、1＝艉）的函式。"""
    hb = lambda t: B / 2 * next(a + (b - a) * (t - p) / (q - p) for (p, a), (q, b) in zip(SHAPE, SHAPE[1:]) if t <= q)
    gy = lambda t: D + sheer * (max(0.0, 0.55 - t) / 0.55) ** 2 + sheer * 0.35 * (max(0.0, t - 0.6) / 0.4) ** 2
    ky = lambda t: D * 0.62 * max(0.0, 1 - t / 0.16) ** 2 + D * 0.12 * max(0.0, (t - 0.8) / 0.2) ** 2
    def ring(t, inset):
        z = -L / 2 + t * L + (inset * 1.5 if t == 0 else -inset if t == 1 else 0); w = max(0.02, hb(t) - inset); g, k = gy(t), ky(t) + inset * 1.6; k = min(k, g - 0.12)
        pts = [(1.0, g), (0.97, k + (g - k) * 0.62), (0.8, k + (g - k) * 0.26), (0.42, k + (g - k) * 0.05), (0.0, k)]
        return [mb.v(w * a, y, z) for a, y in pts] + [mb.v(-w * a, y, z) for a, y in pts[-2::-1]]
    ts = [i / n for i in range(n + 1)] if CINE else [0, 0.08, 0.22, 0.42, 0.66, 0.86, 1]
    out = [ring(t, 0.0) for t in ts]; inn = [ring(t, 0.05) for t in ts]
    for a, b in zip(out, out[1:]):
        for k in range(len(a) - 1): mb.f((a[k], b[k], b[k + 1], a[k + 1]), col)
    for a, b in zip(inn, inn[1:]):
        for k in range(len(a) - 1): mb.f((a[k], a[k + 1], b[k + 1], b[k]), "deckwood")
    for o, i, rev in ((out[0], inn[0], False), (out[-1], inn[-1], True)):   # 艏柱與艉板
        q = (lambda f: f[::-1]) if rev else (lambda f: f); mb.f(q(tuple(o)), col); mb.f(q(tuple(i[::-1])), "deckwood")
    for o, i in zip(zip(out, out[1:]), zip(inn, inn[1:])):   # 舷緣
        mb.f((o[0][0], i[0][0], i[1][0], o[1][0]), "deckwood"); mb.f((o[0][-1], o[1][-1], i[1][-1], i[0][-1]), "deckwood")
    for o, i, s in ((out[0], inn[0], 1), (out[-1], inn[-1], -1)): mb.f((o[0], o[-1], i[-1], i[0])[::s], "deckwood")
    return hb, gy, ky


def _cradle(mb, L, B, ky):
    """甲板上的艇架：兩道木墊與斜撐。"""
    for t in (0.26, 0.74):
        z = -L / 2 + t * L; box(mb, (0, 0.06, z), (B * 0.95, 0.12, 0.22), "steel2")
        for sg in (-1, 1): box(mb, (sg * B * 0.3, 0.3, z), (0.12, 0.42, 0.18), "deckwood"); box(mb, (sg * B * 0.42, 0.42, z), (0.1, 0.66, 0.14), "steel2")


def boat(mb, r):
    """一艘停放在甲板上的艇，艏朝 −z，原點＝甲板。r：kind launch（內火艇：艙罩、駕駛位、螺旋槳）｜cutter（カッター：無甲板、橫座板、槳）；L、B、D 長寬深；cover 蓋帆布；cradle 艇架（不寫＝有）。"""
    L, B, D, kind = r["L"], r["B"], r["D"], r.get("kind", "launch"); lift = 0.32 if r.get("cradle", True) else 0.0
    hb, gy, ky = _shell(mb, L, B, D, r.get("sheer", 0.28), "steel2"); Z = lambda t: -L / 2 + t * L
    box(mb, (0, 0.0, Z(0.56)), (0.09, 0.14, L * 0.72), "dark")                                            # 龍骨
    if kind == "launch":
        # 前段甲板、艙罩（前後斜面、側窗）、後段乘員位
        def deck(t0, t1, k=6):
            ts = [t0 + (t1 - t0) * i / k for i in range(k + 1)]
            for y, m in ((-0.03, "deckwood"),):
                rr = [[(-hb(t) + 0.05, gy(t) + y, Z(t)), (hb(t) - 0.05, gy(t) + y, Z(t))] for t in ts]
                top = [[mb.v(*p) for p in q] for q in rr]; bot = [[mb.v(p[0], p[1] - 0.06, p[2]) for p in q] for q in rr]
                for a, b, c_, d_ in zip(top, top[1:], bot, bot[1:]):
                    mb.f((a[0], b[0], b[1], a[1]), m); mb.f((c_[0], c_[1], d_[1], d_[0]), m); mb.f((a[0], c_[0], d_[0], b[0]), m); mb.f((a[1], b[1], d_[1], c_[1]), m)
                mb.f((top[0][0], top[0][1], bot[0][1], bot[0][0]), m); mb.f((top[-1][1], top[-1][0], bot[-1][0], bot[-1][1]), m)
        deck(0.03, 0.3); deck(0.86, 0.985, 3)
        w, z0, z1, y, h = B * 0.36, Z(0.24), Z(0.52), gy(0.4) - 0.05, r.get("cabin", 0.85)
        prism(mb, (0, 0, 0), [(y, [(-w, z0), (w, z0), (w, z1), (-w, z1)]), (y + h * 0.75, [(-w * 0.94, z0 + 0.22), (w * 0.94, z0 + 0.22), (w * 0.94, z1), (-w * 0.94, z1)]), (y + h, [(-w * 0.7, z0 + 0.42), (w * 0.7, z0 + 0.42), (w * 0.7, z1 - 0.05), (-w * 0.7, z1 - 0.05)])], "steel2")
        for sg in (-1, 1):
            for k in range(3): box(mb, (sg * w * 0.985, y + h * 0.42, z0 + 0.75 + k * (z1 - z0 - 1.2) / 2), (0.05, 0.26, 0.42), "glass")
        for k in (-0.45, 0.45): box(mb, (k * w, y + h * 0.42, z0 + 0.08), (0.34, 0.24, 0.05), "glass")
        cyl(mb, (0, y, Z(0.56)), (0, y + 0.75, Z(0.56)), 0.05, "dark", 6)                                  # 舵輪柱
        for t in (0.62, 0.72, 0.8): box(mb, (0, D * 0.55, Z(t)), (2 * hb(t) * 0.88 - 0.08, 0.06, 0.3), "deckwood")
        cyl(mb, (0, y + h, z1 - 0.5), (0, y + h + 0.75, z1 - 0.42), 0.07, "dark", 8)                        # 排煙管
        cyl(mb, (0, ky(0.9) + 0.02, Z(0.86)), (0, ky(0.9) - 0.04, Z(0.985)), 0.035, "dark", 6)              # 軸與螺旋槳
        for k in range(3): a = 2 * math.pi * k / 3; box(mb, (0.13 * math.sin(a), ky(0.9) - 0.04 + 0.13 * math.cos(a), Z(0.985)), (0.1, 0.1, 0.03), "dark")
        box(mb, (0, D * 0.4, Z(1.0) + 0.06), (0.05, D * 0.8, 0.2), "steel2")                               # 舵
        if r.get("cover"):
            pts = [Z(0.54), Z(0.86)]; wk = B * 0.4
            prism(mb, (0, 0, 0), [(gy(0.6) - 0.02, [(-wk, pts[0]), (wk, pts[0]), (wk, pts[1]), (-wk, pts[1])]), (gy(0.6) + 0.55, [(-0.08, pts[0] + 0.05), (0.08, pts[0] + 0.05), (0.08, pts[1] - 0.05), (-0.08, pts[1] - 0.05)])], "canvas")
    else:
        for t in (0.18, 0.32, 0.46, 0.6, 0.74, 0.88): box(mb, (0, D * 0.68, Z(t)), (2 * hb(t) - 0.16, 0.05, 0.24), "deckwood")   # 橫座板
        for sg in (-1, 1): box(mb, (sg * B * 0.17, D * 0.68 + 0.09, Z(0.52)), (0.3, 0.09, L * 0.6), "deckwood")            # 收好的槳
        box(mb, (0, D * 0.5, Z(1.0) + 0.05), (0.04, D * 0.95, 0.24), "deckwood")
        if r.get("cover"):
            ts = [0.03, 0.2, 0.4, 0.6, 0.8, 0.98]; rr = [[mb.v(-hb(t) * 1.02, gy(t) + 0.02, Z(t)), mb.v(0, gy(t) + (0.16 if 0.1 < t < 0.9 else 0.04), Z(t)), mb.v(hb(t) * 1.02, gy(t) + 0.02, Z(t)), mb.v(0, gy(t) - 0.02, Z(t))] for t in ts]
            loft(mb, rr, "canvas")
    if CINE:
        for t in ((0.12, 0.3, 0.45, 0.6, 0.75, 0.9)):   # 肋骨與舷緣護木
            for sg in (-1, 1): box(mb, (sg * (hb(t) * 0.97 - 0.09), gy(t) - D * 0.19, Z(t)), (0.05, D * 0.34, 0.06), "deckwood")
        ts = [i / 12 for i in range(13)]
        for a, b in zip(ts, ts[1:]):
            for sg in (-1, 1): cyl(mb, (sg * (hb(a) + 0.015), gy(a) - 0.06, Z(a)), (sg * (hb(b) + 0.015), gy(b) - 0.06, Z(b)), 0.035, "deckwood", 5)
        for t in (0.1, 0.93): cyl(mb, (0, gy(t) - 0.05, Z(t)), (0, gy(t) + 0.16, Z(t)), 0.035, "dark", 6)   # 吊索眼
        if kind == "launch":
            for sg in (-1, 1): cyl(mb, (sg * w * 0.78, y + h + 0.06, z0 + 0.6), (sg * w * 0.78, y + h + 0.06, z1 - 0.2), 0.018, "dark", 4)
            for k in range(8): a = 2 * math.pi * k / 8; b = 2 * math.pi * (k + 1) / 8; q = lambda u: (0.19 * math.cos(u), y + 0.75 + 0.19 * math.sin(u), Z(0.56) + 0.03); cyl(mb, q(a), q(b), 0.014, "dark", 4)
    if lift:
        for v in list(mb.bm.verts): v.co += B_(0, lift, 0)
        _cradle(mb, L, B, ky)
