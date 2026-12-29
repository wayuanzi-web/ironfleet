"""甲板小零件的樣板：繫纜樁、通風筒、導纜器、艙口、舷梯、推進器與舵、欄杆、浮器、斜梯、線纜。
船形從 h（ship_hull.hull 的結果）問，位置都由呼叫的人給，這裡不寫任何一艘船的數字。只寫一舷的，左右對稱各放一份。
每一格的意思在 docs/howto/models/format.md 的「甲板小零件」。"""
import bpy, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from lib.geom import blk, box, cyl, revolve
from lib.session import B, CINE, Gm


def bitts(mb, h, zs):
    """舷邊的雙柱繫纜樁：zs＝前後位置。"""
    for sg in (-1, 1):
        for z in zs:
            x = sg * (h.FD(z) - 1.0); y = h.FY(z)
            for dz in (-0.45, 0.45): cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)


def bitts_close(mb, h, zs, more=()):
    """近景：底座板、帽緣、中環。more＝只有近景才有的幾組。"""
    for sg in (-1, 1):
        for z in [*zs, *more]:
            x = sg * (h.FD(z) - 1.0); y = h.FY(z)
            box(mb, (x, y + 0.04, z), (0.75, 0.08, 1.55), "steel2")
            for dz in (-0.45, 0.45):
                if z in more: cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
                cyl(mb, (x, y + 0.7, z + dz), (x, y + 0.78, z + dz), 0.29, "dark", 10); cyl(mb, (x, y + 0.3, z + dz), (x, y + 0.36, z + dz), 0.25, "dark", 10)


def vents(mb, h, pts):
    """菇形通風筒：pts＝[x, z]。"""
    for x, z in pts:
        for sg in (-1, 1):
            cyl(mb, (sg * x, h.FY(z), z), (sg * x, h.FY(z) + 1.2, z), 0.45, "steel2", 10)
            revolve(mb, [(0, 0.5), (0.25, 0.75), (0.5, 0.62), (0.62, 0.05)], (sg * x, h.FY(z) + 1.15, z), (0, 1, 0), "steel2", 10)


def vents_close(mb, h, pts):
    """只有近景才有的小號通風筒。"""
    for x, z in pts:
        for sg in (-1, 1):
            y = h.FY(z); cyl(mb, (sg * x, y, z), (sg * x, y + 0.9, z), 0.32, "steel2", 10)
            revolve(mb, [(0, 0.36), (0.2, 0.55), (0.4, 0.46), (0.5, 0.04)], (sg * x, y + 0.85, z), (0, 1, 0), "steel2", 10)
            box(mb, (sg * x, y + 0.05, z), (0.9, 0.1, 0.9), "steel2")


def chocks(mb, h, zs):
    """甲板邊緣的導纜器。"""
    for sg in (-1, 1):
        for z in zs:
            x = sg * (h.FD(z) - 0.35); y = h.FY(z)
            box(mb, (x, y + 0.3, z), (0.5, 0.6, 1.4), "steel2"); box(mb, (x, y + 0.36, z), (0.52, 0.3, 0.7), "dark")


def hatches(mb, h, items):
    """艙口蓋：items＝[x, z, 寬, 長]，不會自動對稱。"""
    for x, z, w, l in items:
        blk(mb, (x, h.FY(z) + 0.05, z), w, 0.35, l, "steel2", 0.2, 0.08)
        box(mb, (x + (w / 2 - 0.15) * (1 if x > 0 else -1), h.FY(z) + 0.42, z), (0.08, 0.1, l * 0.6), "dark")   # 鉸鏈


def hatches_close(mb, h, items):
    """近景：艙口蓋的扣件與把手。"""
    for x, z, w, l in items:
        y = h.FY(z) + 0.4
        for dx, dz in ((-1, -0.3), (-1, 0.3), (1, -0.3), (1, 0.3), (0, -1), (0, 1)):
            box(mb, (x + dx * (w / 2 + 0.02), y - 0.05, z + (dz * (l / 2 + 0.02) if dx == 0 else dz * l)), (0.1 if dx else 0.18, 0.08, 0.18 if dx else 0.1), "dark")
        cyl(mb, (x - 0.2, y + 0.02, z), (x + 0.2, y + 0.02, z), 0.04, "dark", 4)


def gangways(mb, h, zs, y=5.2):
    """收起的舷梯，靠舷側斜放。y＝梯子中間的高度。"""
    for sg in (-1, 1):
        for z in zs:
            x = sg * (h.FW(z) + (h.FD(z) - h.FW(z)) * 0.5 + 0.2)
            box(mb, (x, y, z), (0.25, 0.35, 9.0), "steel2", 0, 0.32)
            box(mb, (x, h.FY(z) - 0.3, z - 3.6), (0.3, 1.0, 0.8), "steel2")


def props(mb, items):
    """推進器、軸、V 字軸支架：items＝[x, y, z, 半徑（不寫＝2.5）]，每一具都要寫。三葉；葉片沿半徑四段，節距角往葉尖遞減。"""
    for px_, py_, pz_, *R in items:
        sg = 1 if px_ > 0 else -1; k_ = (R[0] if R else 2.5) / 2.5; up, back = 2.2 * k_, 30 * k_
        cyl(mb, (px_ * 0.55, py_ + up, pz_ - back), (px_, py_, pz_ - 1.2 * k_), 0.42 * k_, "steel2", 8)                 # 軸
        revolve(mb, [(0, 0.05 * k_), (0.3 * k_, 0.55 * k_), (1.6 * k_, 0.75 * k_), (2.4 * k_, 0.3 * k_)], (px_, py_, pz_ - 1.6 * k_), (0, 0, 1), "gold", 10)   # 轂（青銅）
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.4; d = Vector((math.cos(a), math.sin(a), 0)); pp = Vector((-math.sin(a), math.cos(a), 0)); zz = Vector((0, 0, 1)); hub = Vector((px_, py_, pz_ - 0.7 * k_))
            top, bot = [], []
            for rr, wd, pit in ((0.6, 0.9, 0.9), (1.3, 1.25, 0.75), (1.9, 1.15, 0.6), (2.5, 0.35, 0.5)):
                c = hub + d * (rr * k_); t_ = (pp * math.cos(pit) * sg + zz * math.sin(pit)) * (wd * k_) / 2
                for lst, off in ((top, 0.05), (bot, -0.05)):
                    n_ = zz * math.cos(pit) - pp * math.sin(pit) * sg
                    lst.append((mb.v(*(c + t_ + n_ * off)), mb.v(*(c - t_ + n_ * off))))
            for (a0, b0), (a1, b1) in zip(top, top[1:]): mb.f((a0, a1, b1, b0), "gold")
            for (a0, b0), (a1, b1) in zip(bot, bot[1:]): mb.f((b0, b1, a1, a0), "gold")
        S0, S1 = Vector((px_ * 0.55, py_ + up, pz_ - back)), Vector((px_, py_, pz_ - 1.2 * k_))
        for f_ in (0.55, 0.92):
            q = S0 + (S1 - S0) * f_
            for dx in (-0.9 * k_, 0.9 * k_): cyl(mb, tuple(q), (q.x * 0.8 + dx, q.y + 3.2 * k_, q.z), 0.16 * k_, "steel2", 6)
            cyl(mb, tuple(q - Vector((0, 0, 0.7 * k_))), tuple(q + Vector((0, 0, 0.7 * k_))), 0.55 * k_, "steel2", 8)


def rudders(mb, items):
    """中線上的舵：items＝[z, 上緣 y, 下緣 y, 前後長, 厚（不寫＝0.7）]。"""
    for zr, y0, y1, ch, *w in items: blk(mb, (0, y1, zr), w[0] if w else 0.7, y0 - y1, ch, "hull", 0.3)


def clutter(mb, h, items):
    """近景的甲板雜件：items＝[種類, z]，種類 pipe 鵝頸通風管、reel 纜繩捲盤、box 儲物箱。每一處旁邊各有一支消防栓。"""
    for sg in (-1, 1):
        for kind, z in items:
            x = sg * (h.FD(z) - 2.2); y = h.FY(z)
            if kind == "pipe":
                cyl(mb, (x, y, z), (x, y + 0.9, z), 0.16, "steel2", 8); cyl(mb, (x, y + 0.9, z), (x + sg * 0.25, y + 1.15, z), 0.16, "steel2", 8); cyl(mb, (x + sg * 0.25, y + 1.15, z), (x + sg * 0.45, y + 1.05, z), 0.17, "steel2", 8, True, 0.2)
            elif kind == "reel":
                for dz in (-0.35, 0.35): cyl(mb, (x - sg * 0.6, y + 0.6, z + dz), (x + sg * 0.6, y + 0.6, z + dz), 0.06, "steel2", 6)
                cyl(mb, (x, y + 0.6, z - 0.42), (x, y + 0.6, z + 0.42), 0.55, "dark", 12); cyl(mb, (x, y, z - 0.38), (x, y + 0.4, z - 0.38), 0.06, "steel2", 4); cyl(mb, (x, y, z + 0.38), (x, y + 0.4, z + 0.38), 0.06, "steel2", 4)
            else:
                blk(mb, (x, y, z), 1.0, 0.7, 1.6, "steel2", 0.08); box(mb, (x + sg * 0.51, y + 0.45, z), (0.04, 0.08, 0.3), "dark")
            cyl(mb, (sg * (h.FD(z) - 3.4), y, z + 1.8), (sg * (h.FD(z) - 3.4), y + 0.7, z + 1.8), 0.08, "red" if z < 0 else "steel2", 6)


def rails(mb, h, z0, z1, step=2.4):
    """甲板邊緣欄杆：支柱每 step 公尺、上下兩道索；近景的索微垂。甲板高度突然跳一階的地方斷開。"""
    zs_ = []; z = z0
    while z < z1: zs_.append(z); z += step
    for sg in (-1, 1):
        pts_ = [(sg * (h.FD(z) - 0.12), h.FY(z), z) for z in zs_]
        for x, y, z in pts_:
            if CINE: cyl(mb, (x, y, z), (x, y + 1.0, z), 0.03, "dark", 5); box(mb, (x, y + 1.0, z), (0.07, 0.06, 0.07), "dark"); box(mb, (x - sg * 0.06, y + 0.04, z), (0.2, 0.08, 0.16), "dark")
            else: box(mb, (x, y + 0.5, z), (0.06, 1.0, 0.06), "dark")
        for (x0, y0, z0), (x1, y1, z1_) in zip(pts_, pts_[1:]):
            if abs(y1 - y0) > 0.6: continue
            Lr = math.hypot(x1 - x0, z1_ - z0); ang = math.atan2(x1 - x0, z1_ - z0)
            for hh in (0.98, 0.5):
                if CINE:
                    ya, yb = y0 + hh, y1 + hh; mid = ((x0 + x1) / 2, (ya + yb) / 2 - 0.05, (z0 + z1_) / 2)
                    cyl(mb, (x0, ya, z0), mid, 0.016, "dark", 4, False); cyl(mb, mid, (x1, yb, z1_), 0.016, "dark", 4, False)
                else: box(mb, ((x0 + x1) / 2, (y0 + y1) / 2 + hh, (z0 + z1_) / 2), (0.04, 0.04, Lr), "dark", ang)


def rafts(mb, items):
    """掛在側壁上的木製浮器：items＝[x, y, z, 疊幾層]。"""
    for sg in (-1, 1):
        for x, y, z, n in items:
            for k in range(n): box(mb, (sg * (x + k * 0.42), y, z), (0.38 if n > 1 else 0.4, 1.3, 2.6), "deckwood")


def gun_directors(mb, items):
    """九五式機銃射擊裝置：items＝[x, y, z]。"""
    for sg in (-1, 1):
        for x, y, z in items:
            x *= sg; cyl(mb, (x, y, z), (x, y + 1.0, z), 0.2, "steel2", 6)
            box(mb, (x, y + 1.2, z), (1.4, 0.3, 0.4), "steel"); box(mb, (x, y + 1.25, z - 0.21), (0.9, 0.18, 0.04), "lens")
            box(mb, (x, y + 0.04, z + 0.5), (0.6, 0.08, 0.5), "dark")   # 射手腳踏台（貼甲板）


def ladder(mb, p0, p1, wdt=0.7):
    """斜梯：p0 下端、p1 上端。"""
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; n = max(2, int(d.length / 0.3))
    side = Vector((0, 1, 0)).cross(d).normalized() * wdt / 2 if abs(d.x) + abs(d.z) > 0.01 else Vector((wdt / 2, 0, 0))
    for sgn in (-1, 1): cyl(mb, tuple(p0 + side * sgn), tuple(p1 + side * sgn), 0.05, "dark", 4)
    for i in range(1, n): q = p0 + d * (i / n); cyl(mb, tuple(q - side), tuple(q + side), 0.03, "dark", 3, False)


def ladders(mb, items):
    for sg in (-1, 1):
        for a, b in items: ladder(mb, (sg * a[0], *a[1:]), (sg * b[0], *b[1:]))


def wires(mb, out, skip=(), snap=True):
    """回傳 wire(p0, p1, 下垂, 段數)。折線記進 out，由遊戲畫成隨距離淡出的細線；近景另做實體細圓柱與礙子。
    snap：端點吸附到 3 公尺內最近的結構面，線頭才不會掛在空中；skip＝不拿來吸附的節點（原型）。"""
    tree = []
    def near(p):
        if not snap: return p
        if not tree:
            Vs, Fs = [], []
            for o in bpy.data.objects:
                if o.type != 'MESH' or o.name in skip: continue
                M = o.matrix_world; b0 = len(Vs); Vs += [M @ v.co for v in o.data.vertices]; Fs += [[b0 + i for i in f.vertices] for f in o.data.polygons]
            tree.append(BVHTree.FromPolygons(Vs, Fs))
        hit = tree[0].find_nearest(B(*p))
        return p if hit[0] is None or hit[3] < 0.05 or hit[3] > 3.0 else Vector(Gm(hit[0] + hit[1] * 0.03))
    def wire(p0, p1, sag=0.6, n=6):
        if CINE: n *= 2
        p0, p1 = near(Vector(p0)), near(Vector(p1)); pts = [p0 + (p1 - p0) * (i / n) - Vector((0, sag * math.sin(math.pi * i / n), 0)) for i in range(n + 1)]
        out.append([[round(c, 2) for c in q] for q in pts])
        if CINE:
            for a, b in zip(pts, pts[1:]): cyl(mb, tuple(a), tuple(b), 0.025, "rope", 4, False)
            for q in (pts[0], pts[-1]): box(mb, tuple(q), (0.12, 0.3, 0.12), "white")   # 礙子
    return wire
