"""艦首甲板與錨具的樣板（日本軍艦）：艏柱頭舷牆與導索孔、菊花紋章、錨鏈孔、收妥的主錨、錨鏈、制鎖器、揚錨機、絞盤、繫纜樁、旗桿。

build(h, BW) 收船殼（ship_hull.hull 的結果）與參數 bow，回傳 parts(mb, cine) 畫全部、jack 旗桿頂、end 舷牆末端的 z（欄杆從這裡接）。
船形全部從 h 問，這裡不寫任何一艘船的位置；每一格的意思在 docs/howto/models/format.md 的「艦首」。
"""
import math
from types import SimpleNamespace
from mathutils import Vector
from lib.geom import blk, box, cyl, loft, oct_ring, revolve
from lib.session import B, Gm


RATIO = ("fluke", "roll", "yaw", "swing", "pin", "pose", "bell", "base")   # 不是長度的格


def build(h, BW, anchor_color="chain"):
    """scale：整組的大小，大和＝1。錨、鏈、絞盤的大小是照大和寫的，別艘船照錨重或船長給倍數；參數一律寫實際的公尺。
    做法是把船殼與參數一起除以 scale、照大和的大小做完，再整組乘回來。"""
    k = BW.get("scale", 1)
    if k == 1: return _build(h, BW, anchor_color)
    small = lambda v, key="": v if key in RATIO or isinstance(v, str) else {n: small(x, n) for n, x in v.items()} if isinstance(v, dict) else [small(x) for x in v] if isinstance(v, list) else v / k
    s = SimpleNamespace(FY=lambda z: h.FY(z * k) / k, FD=lambda z: h.FD(z * k) / k, hb=lambda z, y: h.hb(z * k, y * k) / k, stem_z=lambda y: h.stem_z(y * k) / k, ZS=[z / k for z in h.ZS], camber=h.camber / k)
    b = _build(s, {n: small(v, n) for n, v in BW.items() if n != "scale"}, anchor_color)
    def parts(mb, cine):
        have = set(mb.bm.verts); b.parts(mb, cine)
        for v in mb.bm.verts:
            if v not in have: v.co *= k
    return SimpleNamespace(parts=parts, hawse=(b.hawse[0] * k, b.hawse[1] * k), jack=tuple(c * k for c in b.jack), end=b.end * k, deckH=lambda x, z: b.deckH(x / k, z / k) * k)


def _build(h, BW, anchor_color):
    deckY, halfDeck, hb, stem_z, ZS = h.FY, h.FD, h.hb, h.stem_z, h.ZS
    BWK = BW["bulwark"]; HW = BW["hawse"]
    ZA = HW["z"]; YA = deckY(ZA) + HW["dy"]   # 舷側錨鏈孔中心（Alexpl 側面：z −124.6、甲板下約 2.0 m；v0.40 為 z −123.5、甲板下 2.4 m）
    def deckH(x, z):
        """甲板面高（含拱度）。"""
        hd = max(halfDeck(z), 0.05); return deckY(z) + h.camber * (1 - min(1.0, (x / hd) ** 2))
    def hull_pt(sg, z, y, off=0.0):
        """艦體表面點（sg 舷、站 z、高 y）與外法線；off＝沿外法線離開艦體的距離。"""
        e = 0.02; gy = (hb(z, y + e) - hb(z, y - e)) / (2 * e); gz = (hb(z + e, y) - hb(z - e, y)) / (2 * e)
        n = Vector((sg * 1.0, -gy, -gz)).normalized()
        return Vector((sg * hb(z, y), y, z)) + n * off, n
    def obox(mb, c, ax, s, m):
        """任意方向的長方體：c 中心、ax＝三個單位向量、s＝三向尺寸。"""
        c = Vector(c); a0, a1, a2 = [Vector(a).normalized() for a in ax]; vs = []
        for d2 in (-1, 1):
            for d1 in (-1, 1):
                for d0 in (-1, 1): vs.append(mb.v(*(c + a0 * (d0 * s[0] / 2) + a1 * (d1 * s[1] / 2) + a2 * (d2 * s[2] / 2))))
        for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)): mb.f([vs[i] for i in q], m)
    def sweep(mb, path, prof, m, cap=True, up=Vector((0, 1, 0))):
        """沿折線 path 掃掠截面 prof（[(橫, 縱)]，局部：橫＝路徑法向、縱＝up 方向）。"""
        path = [Vector(p) for p in path]; rings = []
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); sd = t.cross(up).normalized(); uu = sd.cross(t).normalized()
            rings.append([mb.v(*(p + sd * a + uu * b)) for a, b in prof])
        loft(mb, rings, m, cap, cap)

    # ---- 艏柱頭舷牆（1942 武藏照片、1/10 模型、Alexpl 側面：艏端一圈短舷牆，左右各一個橢圓導索孔；高度取 Alexpl 1.0 m 與 1/10 模型 1.5–2.0 m 之間）----
    def bw_path(step=0.02):
        zt = ZS[0]; pts = [(0.0, zt)]; z = zt
        while halfDeck(z) < BWK["xEnd"]: pts.append((halfDeck(z), z)); z += step
        pts.append((BWK["xEnd"], z))
        full = [(-x, z_) for x, z_ in pts[::-1]] + pts[1:]
        S = [0.0]
        for a, b in zip(full, full[1:]): S.append(S[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        return full, S, S[len(pts) - 1]
    BWP, BWS, BWC = bw_path(); BWL = BWS[-1]
    def bw_at(u):
        """舷牆路徑上弧長 u 處：(x, z, 外法線 nx, nz)。"""
        u = min(max(u, 0.0), BWL); i = max(0, min(len(BWS) - 2, next((k for k in range(len(BWS) - 1) if BWS[k + 1] >= u), len(BWS) - 2)))
        a, b = BWP[i], BWP[i + 1]; L_ = max(1e-6, BWS[i + 1] - BWS[i]); t = (u - BWS[i]) / L_
        tx, tz = (b[0] - a[0]) / L_, (b[1] - a[1]) / L_
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tz, -tx
    def bw_h(u):
        if "gable" not in BWK:
            s = (u - BWC) / (BWL - BWC) if u >= BWC else (u - BWC) / BWC; a = abs(s)
            h = BWK["h1"] + (BWK["h0"] - BWK["h1"]) * math.cos(math.pi / 2 * min(1.0, a)) ** 2
            if a > 0.8: f_ = (a - 0.8) / 0.2; h *= 1 - 0.85 * (f_ * f_ * (3 - 2 * f_))   # 末端圓順收到甲板
            return h
        # 照片（尾道佈景特寫、1/10 模型正面）：頂緣中央山形（紋章上方尖頂、兩側直線斜下）→ 導索器上方圓拱 → 末端圓順收到甲板
        hc, hv, hr = BWK["gable"]; x = abs(bw_at(u)[0]); xr = BWK["chockX"]; xe = BWK["xEnd"]
        h = hc - (hc - hv) * min(1.0, math.sqrt(x * x + 0.02) / 1.3)
        d_ = (x - xr) / 0.78
        if abs(d_) < 1.0: h = max(h, hv + (hr - hv) * math.cos(math.pi / 2 * d_) ** 2)
        x0 = xr + 0.42
        if x > x0: f_ = min(1.0, (x - x0) / (xe - x0)); h *= 1 - 0.85 * (f_ * f_ * (3 - 2 * f_))
        return h
    def bw_pt(u, v, inner=False):
        x, z, nx, nz = bw_at(u); lean = BWK["lean"] * v / BWK["h0"]; t = BWK["t"] if inner else 0.0
        return Vector((x + nx * (lean - t), deckY(z) - 0.06 + v, z + nz * (lean - t)))
    CHK = []   # 導索孔：(弧長中心, 高度中心)
    for sgx in (-1, 1):
        tgt = sgx * BWK["chockX"]; uu_ = min(range(len(BWP)), key=lambda k: abs(BWP[k][0] - tgt)); CHK.append((BWS[uu_], BWK["chockDy"] + 0.06))
    def bulwark(mb, cine):
        a_, b_ = BWK["chockW"] / 2, BWK["chockH"] / 2
        us = [0.0]; st_ = 0.2 if cine else 0.42
        while us[-1] < BWL: us.append(min(BWL, us[-1] + st_))
        if cine:
            for uc, _ in CHK: us = [u for u in us if abs(u - uc) > 0.43] + [uc + d * 0.06 for d in range(-7, 8)]
        us = sorted(set(round(u, 4) for u in us))
        fr = [0, 0.12, 0.24, 0.32, 0.37, 0.42, 0.47, 0.52, 0.57, 0.62, 0.67, 0.72, 0.78, 0.86, 1.0] if cine else [0, 1.0]
        def inside(u, v): return any(((u - uc) / a_) ** 2 + ((v - vc) / b_) ** 2 < 1.0 for uc, vc in CHK)
        for inner in (False, True):
            G_ = [[mb.v(*bw_pt(u, f * bw_h(u), inner)) for f in fr] for u in us]
            for i in range(len(us) - 1):
                for j in range(len(fr) - 1):
                    if cine and inside((us[i] + us[i + 1]) / 2, (fr[j] + fr[j + 1]) / 2 * bw_h((us[i] + us[i + 1]) / 2)): continue
                    q = (G_[i][j], G_[i + 1][j], G_[i + 1][j + 1], G_[i][j + 1])
                    mb.f(q[::-1] if inner else q, "steel")   # 外面也用鋼板（vc）：hull 材質的貼圖座標依 z 展開，在朝前的艏柱頭正面會拉成條紋
            if not inner: OUT_ = G_
            else: IN_ = G_
        for i in range(len(us) - 1): mb.f((OUT_[i][-1], OUT_[i + 1][-1], IN_[i + 1][-1], IN_[i][-1]), "steel")   # 頂面
        for i, sgn in ((0, 1), (len(us) - 1, -1)):                                                                  # 兩端
            for j in range(len(fr) - 1):
                q = (OUT_[i][j], OUT_[i][j + 1], IN_[i][j + 1], IN_[i][j]); mb.f(q if sgn > 0 else q[::-1], "steel")
        if cine:   # 頂緣圓管扶手、導索孔鑄造唇口（橢圓環，蓋住切口）
            top = [bw_pt(u, bw_h(u) + 0.03) * 0.5 + bw_pt(u, bw_h(u) + 0.03, True) * 0.5 for u in us[::2] + [us[-1]]]
            for p0, p1 in zip(top, top[1:]): cyl(mb, tuple(p0), tuple(p1), 0.065, "steel", 6, False)
            for uc, vc in CHK:
                K = 18; ring = []
                for k in range(K + 1):
                    ph = 2 * math.pi * k / K; u = uc + (a_ + 0.015) * math.cos(ph); v = vc + (b_ + 0.015) * math.sin(ph)
                    ring.append((bw_pt(u, v) + bw_pt(u, v, True)) * 0.5)
                cen = (bw_pt(uc, vc) + bw_pt(uc, vc, True)) * 0.5; nrm = (bw_pt(uc, vc) - bw_pt(uc, vc, True)).normalized()
                rings = []
                for k in range(K):
                    p = ring[k]; rd = (p - cen); rd = (rd - nrm * rd.dot(nrm)).normalized()
                    rings.append([mb.v(*(p + rd * (0.07 * math.cos(2 * math.pi * j / 6)) + nrm * (0.085 * math.sin(2 * math.pi * j / 6)))) for j in range(6)])
                for k in range(K):
                    ra, rb = rings[k], rings[(k + 1) % K]
                    for j in range(6): mb.f((ra[j], ra[(j + 1) % 6], rb[(j + 1) % 6], rb[j]), "steel2")
        if "ringTube" in BWK:   # 照片（尾道佈景、1/10 模型）：導索器＝從舷牆外凸、厚實圓滾的管狀圓環（內孔＝導索孔，可穿纜）
            for uc, vc in CHK: fairlead_ring(mb, uc, vc, cine)
        if not cine:      # 遊戲：導索孔畫成內外兩面的深色橢圓
            for uc, vc in CHK:
                for inner, off in ((False, 0.012), (True, -0.012)):
                    c0 = bw_pt(uc, vc, inner); x, z, nx, nz = bw_at(uc); nv = Vector((nx, 0, nz)) * off
                    ring = [mb.v(*(bw_pt(uc + a_ * math.cos(2 * math.pi * k / 12), vc + b_ * math.sin(2 * math.pi * k / 12), inner) + nv)) for k in range(12)]
                    ce = mb.v(*(c0 + nv))
                    for k in range(12): mb.f((ce, ring[(k + 1) % 12], ring[k]) if not inner else (ce, ring[k], ring[(k + 1) % 12]), "dark")

    def fairlead_ring(mb, uc, vc, cine):
        """導索器圓環：內孔 chockW×chockH（橢圓），管半徑 ringTube；環心在舷牆板厚中面往外 ringOut，環軸＝舷牆法線。"""
        a_, b_, tr = BWK["chockW"] / 2, BWK["chockH"] / 2, BWK["ringTube"]
        mid = (bw_pt(uc, vc) + bw_pt(uc, vc, True)) * 0.5; n_ = (bw_pt(uc, vc) - bw_pt(uc, vc, True)).normalized()
        td = (bw_pt(uc + 0.05, vc) - bw_pt(uc - 0.05, vc)); td = (td - n_ * td.dot(n_)).normalized(); up_ = n_.cross(td).normalized()
        if up_.y < 0: up_ = -up_
        cen = mid + n_ * BWK["ringOut"]; K, J = (30, 12) if cine else (12, 6)
        rings = []
        for k in range(K):
            ph = 2 * math.pi * k / K; c_ = cen + td * ((a_ + tr) * math.cos(ph)) + up_ * ((b_ + tr) * math.sin(ph))
            rd = (td * ((a_ + tr) * math.cos(ph)) + up_ * ((b_ + tr) * math.sin(ph))).normalized()
            # 鑄件：外側（朝外的半圈）略厚，頂部略高——照片上像從舷牆鼓出的「眼睛」
            sc = 1.0 + (0.12 * max(0.0, math.sin(ph)) if cine else 0.0)
            rings.append([mb.v(*(c_ + (rd * math.cos(2 * math.pi * j / J) + n_ * math.sin(2 * math.pi * j / J)) * tr * sc)) for j in range(J)])
        for k in range(K):
            ra, rb = rings[k], rings[(k + 1) % K]
            for j in range(J): mb.f((ra[j], rb[j], rb[(j + 1) % J], ra[(j + 1) % J]), "steel2")

    def stem_hole(mb, cine):
        """艏柱正面中線圓孔（1/10 模型艦首正面：舷牆下方中線一個帶唇緣的圓孔；用途未查證，見 bow_refs.md §5）。"""
        SH = BW["stemHole"]; yh = deckY(ZS[0]) + SH["dy"]; zh = stem_z(yh)
        e = 0.05; a_ = Vector((0, yh + e, stem_z(yh + e))); b_ = Vector((0, yh - e, stem_z(yh - e)))
        tg = (a_ - b_).normalized(); n_ = Vector((1, 0, 0)).cross(tg).normalized()   # 艏柱線的法線（朝前下）
        if n_.z > 0: n_ = -n_
        c0 = Vector((0, yh, zh)); K = 28 if cine else 12
        r0, rr = SH["r"], SH["rim"]
        prof = ([(-0.55, r0), (0.06, r0), (0.12, r0 + 0.04), (0.14, (r0 + rr) / 2), (0.1, rr - 0.02), (-0.25, rr)] if cine else [(-0.35, r0), (0.1, r0), (0.12, rr - 0.05), (-0.2, rr)])
        u_ = Vector((1, 0, 0)); v_ = n_.cross(u_).normalized()
        R_ = [[mb.v(*(c0 + n_ * t + (u_ * math.cos(2 * math.pi * k / K) + v_ * math.sin(2 * math.pi * k / K)) * r)) for k in range(K)] for t, r in prof]
        for i in range(len(R_) - 1):
            for k in range(K):
                k1 = (k + 1) % K; mb.f((R_[i][k], R_[i][k1], R_[i + 1][k1], R_[i + 1][k]), "steel2" if i else "dark")
        cc = mb.v(*(c0 + n_ * -0.55))
        for k in range(K): mb.f((cc, R_[0][(k + 1) % K], R_[0][k]), "dark")

    def deck_bead(mb, cine):
        """甲板緣舷縁材（1/10 模型：艦首舷牆底下一道凸緣，沿甲板緣往後）。圓截面（半徑 r）一半埋進外板；艏端正面兩舷在中線接起來，一條連續掃掠。"""
        BD = BW["bead"]; r_ = BD["r"]; J = 8 if cine else 4
        zs = []; z = ZS[0] + 0.05
        while z < BD["z1"]: zs.append(z); z += (0.25 if z < -126 else 0.6) if cine else (0.6 if z < -126 else 2.0)
        zt = ZS[0]; yt = deckY(zt) + BD["dy"]; hw = hb(zt + 0.05, yt)
        for sg in (-1, 1):
            path = [Vector((sg * hw * k / 5, yt, zt - 0.035 - 0.04 * (1 - (k / 5) ** 2))) for k in range(5)]
            for z in zs:
                yb = deckY(z) + BD["dy"]; p0, nn = hull_pt(sg, z, yb)
                f_ = min(1.0, (BD["z1"] - z) / 4.0); path.append(p0 + nn * (0.03 * f_ - 0.04))
            sweep(mb, path, [(r_ * math.cos(2 * math.pi * j / J), r_ * math.sin(2 * math.pi * j / J)) for j in range(J)], "steel2", True)

    # ---- 菊花紋章（十六八重表菊：表 16 瓣＋裏 16 瓣＋中心圓；直徑 1.0 m＝2016 呉市潜水調査雷射量測；位置＝艏柱頭舷牆正面中央，Alexpl 平面圖艏端凸出約 0.15 m 的金色件）----
    # 材質 gold（金屬 1、粗糙 0.38）；凹處、瓣側、下半部鏽污用頂點色（乘法）
    def kiku(mb, cine):
        R = BW["crest"]["d"] / 2; yc = deckY(ZS[0]) + BW["crest"]["dy"]
        zf = ZS[0] - BWK["lean"] * BW["crest"]["dy"] / BWK["h0"] - 0.01            # 舷牆外面（紋章背面）
        P_ = lambda r, th, h: (r * math.cos(th), yc + r * math.sin(th), zf - h)          # 局部：半徑、角度、離背面的高度（往 −z）
        TAR = lambda y: (0.93, 0.89, 0.8) if y < yc - 0.25 * R else (1.0, 1.0, 1.0)       # 下半部：雨水鏽污（偏綠褐）
        def tint(fc, k, y=yc):
            t_ = TAR(y); mb.tint(fc, (k * t_[0], k * t_[1], k * t_[2]))
        if not cine:   # 遊戲：扇形圓盤＋花瓣起伏（約 250 面）
            N = 48; ctr = mb.v(*P_(0, 0, 0.14)); ou = []; mid = []; bk = []
            for k in range(N):
                th = math.pi / 2 + 2 * math.pi * k / N; f_ = ((th - math.pi / 2) * 16 / (2 * math.pi)) % 1.0; f_ = min(f_, 1 - f_)   # 0＝表瓣中線
                ro = R * (0.9 + 0.1 * math.sqrt(max(0.0, 1 - (2 * f_ / 0.7) ** 2)))
                ou.append(mb.v(*P_(ro, th, 0.09))); bk.append(mb.v(*P_(R * 0.98, th, 0.0))); mid.append(mb.v(*P_(R * 0.55, th, 0.12 if f_ < 0.25 else 0.095)))
            for k in range(N):
                k1 = (k + 1) % N; y_ = yc + R * math.sin(math.pi / 2 + 2 * math.pi * k / N)
                tint(mb.f((bk[k], bk[k1], ou[k1], ou[k]), "gold"), 0.62, y_)
                f_ = (k % 3); tint(mb.f((ou[k], ou[k1], mid[k1], mid[k]), "gold"), 0.95 if f_ == 0 else 0.8, y_)
                tint(mb.f((mid[k], mid[k1], ctr), "gold"), 1.0, y_)
            return
        ground = []; Ng = 64
        for k in range(Ng): ground.append(mb.v(*P_(R, 2 * math.pi * k / Ng, 0.045)))
        gc = mb.v(*P_(0, 0, 0.045)); back_ = [mb.v(*P_(R, 2 * math.pi * k / Ng, 0.0)) for k in range(Ng)]
        for k in range(Ng):
            y_ = yc + R * math.sin(2 * math.pi * k / Ng)
            tint(mb.f((ground[(k + 1) % Ng], ground[k], gc), "gold"), 0.5, y_)                       # 瓣間底面（暗）
            tint(mb.f((back_[k], back_[(k + 1) % Ng], ground[(k + 1) % Ng], ground[k]), "gold"), 0.6, y_)   # 外緣側面
        def petal(th, r0, r1, w0, h0, hr, kt, nr, ns):
            sw = math.sin(w0); rho = r1 * sw / (1 + sw); d = Vector((math.cos(th), math.sin(th))); p = Vector((-math.sin(th), math.cos(th)))
            def hw(r): return r * sw if r < r1 - rho else min(r * sw, math.sqrt(max(0.0, rho * rho - (r - (r1 - rho)) ** 2)))
            ts = [1 - (1 - i / nr) ** 1.35 for i in range(nr + 1)]
            G_ = []
            for t in ts:
                r = r0 + (r1 - r0) * t; row = []
                for j in range(ns + 1):
                    s = -1 + 2 * j / ns; q = d * r + p * (s * hw(r) * 0.98)
                    h = h0 + hr * (1 - s * s) ** 0.8 - 0.012 * t
                    row.append((mb.v(q.x, yc + q.y, zf - h), s, t, q.y))
                G_.append(row)
            for i in range(nr):
                for j in range(ns):
                    a, b, c, e = G_[i][j], G_[i][j + 1], G_[i + 1][j + 1], G_[i + 1][j]
                    s_ = (a[1] + b[1]) / 2; t_ = (a[2] + e[2]) / 2
                    tint(mb.f((a[0], e[0], c[0], b[0]), "gold"), kt * (0.86 + 0.14 * (1 - s_ * s_)) * (1 - 0.06 * t_), yc + a[3])
            edge = [G_[i][0] for i in range(nr + 1)] + [G_[nr][j] for j in range(1, ns + 1)] + [G_[i][ns] for i in range(nr - 1, -1, -1)]
            lo = []
            for e_ in edge: g = Gm(e_[0].co); lo.append(mb.v(g[0], g[1], zf - 0.045))   # 瓣側壁底緣（落到瓣間底面）
            for k in range(len(edge) - 1): tint(mb.f((edge[k][0], edge[k + 1][0], lo[k + 1], lo[k]), "gold"), 0.68, yc + edge[k][3])
        for k in range(16):   # 裏瓣（夾在表瓣之間，只露出瓣尖）
            petal(math.pi / 2 + 2 * math.pi * (k + 0.5) / 16, 0.32 * R, 0.975 * R, math.pi / 16 * 0.93, 0.07, 0.012, 0.74, 5, 4)
        for k in range(16):   # 表瓣
            petal(math.pi / 2 + 2 * math.pi * k / 16, 0.2 * R, 0.995 * R, math.pi / 16 * 0.97, 0.10, 0.03, 1.0, 9, 6)
        revolve(mb, [(0, 0.2 * R), (0.03, 0.2 * R), (0.05, 0.17 * R), (0.065, 0.1 * R), (0.072, 0.003)], (0, yc, zf - 0.1), (0, 0, -1), "gold", 16)   # 中心圓（略凸）
        revolve(mb, [(0.0, R + 0.035), (0.03, R + 0.035), (0.035, R + 0.005)], (0, yc, zf + 0.012), (0, 0, -1), "steel2", 24, False)   # 紋章座（略大一圈的底板）

    # ---- 錨鏈孔（舷側）＋外凸緣、錨鏈管、收妥的主錨（霍爾型無桿錨：錨柄進錨鏈管、錨冠在孔下、兩爪貼艦體外張）----
    BOL = BW.get("bolster")   # 錨唇／錨床（照片：錨冠與錨爪靠在錨鏈孔外的鑄造凸台上）
    BT = BOL["t"] if BOL else 0.0
    def hawse_side(mb, sg, cine):
        K = 24 if cine else 12; az, ay = 0.5, 0.85   # 孔：斜交艦體的錨鏈管（內徑約 0.96 m）在外板上的橢圓
        def ring(sc, off): return [hull_pt(sg, ZA + az * sc * math.cos(2 * math.pi * k / K), YA + ay * sc * math.sin(2 * math.pi * k / K), off)[0] for k in range(K)]
        # 鑄造外唇（艦首細節第三輪：加厚加寬——厚 0.13→0.24 m、外緣 1.36→1.5 倍孔徑，唇頂圓弧）
        prof = [(1.0, 0.03), (1.03, 0.16), (1.1, 0.23), (1.2, 0.245), (1.32, 0.2), (1.42, 0.09), (1.5, 0.0)] if cine else [(1.0, 0.1), (1.18, 0.2), (1.45, 0.0)]
        if HW.get("bell"):   # 第 5 輪：喇叭狀外唇（外伸姿態的錨柄斜著進孔）：唇口往外翻、內緣圓弧擴大，孔口有效徑 ×bell
            b_ = HW["bell"]
            prof = ([(1.0, -0.05), (1.04, 0.1), (1.0 + 0.25 * b_, 0.24), (1.0 + 0.45 * b_, 0.3), (1.0 + 0.62 * b_, 0.27), (1.0 + 0.76 * b_, 0.15), (1.0 + 0.86 * b_, 0.04), (1.0 + 0.9 * b_, 0.0)] if cine
                    else [(1.0, 0.05), (1.0 + 0.4 * b_, 0.28), (1.0 + 0.9 * b_, 0.0)])
        if BOL:   # 錨唇／錨床：孔周圍的鑄造凸台（下方延伸成錨床），外緣斜角收到外板；錨鏈孔外唇坐在凸台上
            a0, bt_, bb_ = BOL["w"] / 2, BOL["h"] * BOL.get("up", 0.38), BOL["h"] * (1 - BOL.get("up", 0.38))
            def pad_ring(sc, off, inner=False):
                pts = []
                for k in range(K):
                    ph = 2 * math.pi * k / K; c, s_ = math.cos(ph), math.sin(ph)
                    ce, se = math.copysign(abs(c) ** 0.6, c), math.copysign(abs(s_) ** 0.6, s_)   # 圓角方形
                    if inner: dz, dy = az * 1.5 * c, ay * 1.5 * s_
                    else: dz, dy = a0 * sc * ce, (bt_ if s_ > 0 else bb_) * sc * se
                    pts.append(hull_pt(sg, ZA + dz, YA + dy, off)[0])
                return pts
            PR = [pad_ring(1.0, -0.03), pad_ring(0.985, BT * 0.55), pad_ring(0.955, BT * 0.88), pad_ring(0.9, BT), pad_ring(0, BT, True)] if cine else [pad_ring(1.0, -0.03), pad_ring(0.92, BT), pad_ring(0, BT, True)]
            pr = [[mb.v(*p) for p in r_] for r_ in PR]
            for a, b in zip(pr, pr[1:]):
                for k in range(K):
                    q = (a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]); mb.f(q if sg > 0 else q[::-1], "steel")   # 錨床與外板同色（v0.43 淺灰 steel2 太搶眼）
            prof = [(sc, off + BT) for sc, off in prof]; prof[-1] = (prof[-1][0], BT)
        rr = [[mb.v(*p) for p in ring(sc, off)] for sc, off in prof]
        for a, b in zip(rr, rr[1:]):
            for k in range(K):
                q = (a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]); mb.f(q if sg > 0 else q[::-1], "steel")
        c0 = mb.v(*hull_pt(sg, ZA, YA, 0.02 + BT)[0]); r0 = rr[0]
        if BOL:   # 錨鏈管內壁（往內退 0.6 m 才是深色底）
            r1 = [mb.v(*p) for p in ring(1.0, BT - 0.6)]
            for k in range(K): q = (r0[k], r0[(k + 1) % K], r1[(k + 1) % K], r1[k]); mb.f(q if sg > 0 else q[::-1], "dark")
            c0 = mb.v(*hull_pt(sg, ZA, YA, BT - 0.6)[0]); r0 = r1
        for k in range(K): q = (c0, r0[(k + 1) % K], r0[k]); mb.f(q if sg > 0 else q[::-1], "dark")
    def _sect(c, ax, ay, w, t, n=8, e=0.35):
        """斷面環：中心 c、寬向 ax（寬 w）、厚向 ay（厚 t），超橢圓（e 越小越方）。"""
        out = []
        for k in range(n):
            ph = 2 * math.pi * (k + 0.5) / n; cc, ss = math.cos(ph), math.sin(ph)
            out.append(c + ax * (w / 2 * math.copysign(abs(cc) ** e, cc)) + ay * (t / 2 * math.copysign(abs(ss) ** e, ss)))
        return out
    def anchor(mb, sg, cine):
        """主錨（15 t 霍爾型無桿錨，全高 5.47 m、全幅 2.83 m＝呉市複製錨；外形依 Bsyamato 主錨圖）收妥在錨鏈孔：
        錨柄（方截面）沿錨鏈管軸伸出孔外 AN["out"] m 到錨冠，錨冠＋兩爪是一體鑄件，繞錨冠銷軸轉 AN["fluke"]° 讓爪尖靠上錨床。
        局部座標：X＝銷軸（沿艦體表面、垂直錨柄）、Y＝錨冠→爪尖、Z＝外法線。最後把所有頂點推出錨床表面外（不吃進艦體）。
        v0.43：錨冠 1.6×0.48×0.55 m 的扁盒、爪厚 0.14–0.3、錨柄 0.36×0.3，貼著艦體很薄，照片上的「大而外凸、錨冠與兩爪清楚」沒有出來。"""
        AN = BW["anchor"]; v0 = len(mb.bm.verts)
        H0, nH = hull_pt(sg, ZA, YA); H0 = H0 + nH * BT; DM = Vector((sg * HW["deckX"], deckH(sg * HW["deckX"], HW["deckZ"]) + 0.25, HW["deckZ"]))
        us = (DM - H0).normalized()                                        # 錨鏈管軸（孔口 → 艦內，往上、往內、往後）
        us0 = us.copy()
        if AN.get("pose") == "ext":   # 第 5 輪：外伸姿態（1/10 模型 u3／u5／u6）——錨柄不沿錨鏈管軸：先在艦體切面內往前轉 yaw（錨冠往艦首、正面看在孔的內下方），
            #                           再繞銷軸往外擺 swing（錨冠離開艦體、爪尖離開錨床，正面看得到爪與錨柄之間的空隙）；錨柄進孔的偏角由喇叭狀外唇吃掉
            d_ = -us; c_ = d_.dot(nH); t_ = d_ - nH * c_; al_ = math.atan2(t_.length, c_); t_ = t_.normalized()   # 錨柄（孔→錨冠）與艦體法線的夾角 al_
            w_ = nH.cross(t_).normalized()
            if w_.z > 0: w_ = -w_                                             # 切面內朝艦首的方向
            ya_ = math.radians(AN.get("yaw", 0.0)); t2 = (t_ * math.cos(ya_) + w_ * math.sin(ya_)).normalized()
            al2 = max(0.05, al_ - math.radians(AN.get("swing", 0.0)))          # swing：錨冠再往艦體法線方向擺（離艦體更遠）
            us = -(nH * math.cos(al2) + t2 * math.sin(al2)).normalized()
        bx = nH.cross(us).normalized()                                      # 錨冠銷軸（在艦體切面上、垂直錨柄）
        ps = math.radians(AN.get("roll", 0.0)); bx = (bx * math.cos(ps) + us.cross(bx) * math.sin(ps)).normalized()   # 繞錨柄轉 ψ：一爪靠錨床、一爪離開艦體（照片上錨明顯外凸、有立體感）
        if AN.get("pin"):   # 第 5 輪外伸姿態：銷軸（錨冠長向）指定方向（外舷為正）——1/10 模型正面看錨的長向由外上到內下約 30°、錨面大致朝前，看得到爪與錨柄之間的空隙
            tg_ = Vector((sg * AN["pin"][0], AN["pin"][1], AN["pin"][2])); bx = (tg_ - us * tg_.dot(us)).normalized()
        ph = math.radians(AN.get("fluke", 16.0)); ny = bx.cross(us).normalized()
        if ny.dot(nH) < 0: ny = -ny
        fy = (us * math.cos(ph) + ny * math.sin(ph)).normalized()          # 爪的方向：錨柄方向往外轉 φ（爪尖落在錨床上）
        fz = bx.cross(fy).normalized()
        if fz.dot(nH) < 0: fz = -fz
        C = H0 - us * AN.get("out", 1.3)                                    # 錨冠中心
        L = lambda x, y, z: C + bx * x + fy * y + fz * z
        m = anchor_color
        NS = 10 if cine else 4
        # 錨冠：一塊倒角方塊（沿銷軸 2.3、沿爪 0.72、厚 0.84 m），兩端收窄；底緣較寬（Bsyamato 圖的冠底）；兩面各一對翻轉掌（tripping palm）
        cr = [(-0.5, oct_ring(1.8, 0.74, 0.26 if cine else 0.0)), (-0.38, oct_ring(2.05, 0.94, 0.3 if cine else 0.0)), (0.3, oct_ring(2.0, 0.94, 0.3 if cine else 0.0)), (0.44, oct_ring(1.6, 0.78, 0.24 if cine else 0.0))]
        loft(mb, [[mb.v(*L(x_, y, z_)) for x_, z_ in pts] for y, pts in cr], m)
        if cine:   # 銷軸端（錨冠兩面圓凸）、翻轉掌、錨冠兩面加強筋
            for s_ in (-1, 1): cyl(mb, tuple(L(0, 0.02, s_ * 0.47)), tuple(L(0, 0.02, s_ * 0.55)), 0.21, m, 14)
            for s_ in (-1, 1):
                for xx in (-0.68, 0.68):
                    loft(mb, [[mb.v(*L(xx + dx_, y_, s_ * (0.47 + dz_))) for dx_, dz_ in ((-0.15, 0), (0.15, 0), (0.11, h_), (-0.11, h_))] for y_, h_ in ((-0.36, 0.2), (0.12, 0.04))], m)
                for xx in (-0.36, 0.36): obox(mb, L(xx, -0.04, s_ * 0.48), (bx, fy, fz), (0.08, 0.7, 0.06), m)
        # 兩爪：沿 Y 放樣，寬（X）、厚（Z）沿長度變化；爪面向外張 12°（外緣低）、整片略外移
        TT = [0.0, 0.12, 0.3, 0.5, 0.66, 0.8, 0.9, 0.97, 1.0] if cine else [0.0, 0.45, 0.85, 1.0]
        W_ = lambda t: 0.55 + 0.27 * math.sin(math.pi * t / 0.72) if t < 0.72 else max(0.04, 0.55 * ((1 - t) / 0.28) ** 0.8)   # 爪寬：根部 0.55 → 爪掌 0.82 → 爪尖（爪外緣全幅約 2.6 m）
        TH = lambda t: 0.48 - 0.32 * t
        for s_ in (-1, 1):
            rings = []
            for t in TT:
                y = 0.38 + 1.75 * t; cx = s_ * (0.86 + 0.06 * t); tl = math.radians(12) * s_
                ax_ = bx * math.cos(tl) - fz * math.sin(tl); az_ = fz * math.cos(tl) + bx * math.sin(tl)
                c_ = L(cx, y, -0.05 * t)
                rings.append([mb.v(*p) for p in _sect(c_, ax_, az_, W_(t), max(0.06, TH(t)), NS, 0.3 if cine else 1.0)])
            loft(mb, rings, m)
            if cine:   # 爪背中脊（鑄件稜）
                sweep(mb, [L(s_ * (0.86 + 0.06 * t), 0.38 + 1.75 * t, (TH(t) / 2 + 0.02) * 1.0 - 0.05 * t) for t in (0.05, 0.35, 0.65, 0.88)], [(-0.05, 0), (0.05, 0), (0, 0.05)], m, True, fz)
        # 推出錨床：每個頂點與艦體表面（＋錨床厚＋2 cm）比，吃進去就沿 x 推出
        mb.bm.verts.ensure_lookup_table()
        for v in mb.bm.verts[v0:]:
            g = Gm(v.co); hx = hb(g[2], g[1]); nx_ = hull_pt(sg, g[2], g[1])[1]
            lim = hx + (BT + 0.02) / max(0.3, abs(nx_.x))
            if g[0] * sg < lim: v.co = B(sg * lim, g[1], g[2])
        # 錨柄（推出步驟之後建，才能伸進錨鏈管）：方截面（倒角），自錨冠沿錨鏈管軸伸進孔內 1.2 m
        sx_ = bx; sz_ = us.cross(bx).normalized()
        if sz_.dot(nH) < 0: sz_ = -sz_
        sh = [C + us * d for d in (-0.1, AN.get("out", 1.3) + (1.2 if us.dot(us0) > 0.995 else AN.get("inPipe", 0.75)))]   # 外伸姿態：錨柄與管軸有偏角，只伸進孔內 0.75 m（不穿出管壁）
        loft(mb, [[mb.v(*p) for p in _sect(c_, sx_, sz_, 0.4, 0.4, 8, 0.25 if cine else 1.0)] for c_ in sh], m)
        if cine:   # 錨柄進錨冠處的頸圈
            revolve(mb, [(0, 0.29), (0.12, 0.29), (0.16, 0.25)], tuple(C + us * 0.3), tuple(us), m, 12, False)
    def deck_mouth(mb, sg, cine):
        """錨鏈管甲板口：凸出甲板的橢圓鑄造口（大和ミュージアム：大和的錨鏈管上端凸出甲板；Alexpl 平面 z −120.5…−124.5、x ±3.3…±6.5）。"""
        K = 32 if cine else 12; cx, cz = sg * HW["deckX"], HW["deckZ"]; Lz, Lx, Hh = HW["lensL"] / 2, HW["lensW"] / 2, HW["lensH"]
        def ring(sc, h, dz=0.0): return [mb.v(cx + Lx * sc * math.sin(2 * math.pi * k / K), deckH(cx + Lx * sc * math.sin(2 * math.pi * k / K), cz + dz + Lz * sc * math.cos(2 * math.pi * k / K)) + h, cz + dz + Lz * sc * math.cos(2 * math.pi * k / K)) for k in range(K)]
        prof = ([(1.0, -0.03), (0.97, 0.1), (0.86, 0.28), (0.7, Hh * 0.97), (0.6, Hh), (0.53, Hh - 0.04)] if cine else [(1.0, -0.03), (0.75, Hh * 0.9), (0.56, Hh)])
        rr = [ring(sc, h) for sc, h in prof]
        for a, b in zip(rr, rr[1:]):
            for k in range(K): mb.f((a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]) if sg > 0 else (b[k], b[(k + 1) % K], a[(k + 1) % K], a[k]), "steel2")
        fl = ring(0.5, 0.12, 0.15); c_ = mb.v(cx, deckH(cx, cz) + 0.08, cz + 0.15)
        for k in range(K):
            mb.f((rr[-1][k], rr[-1][(k + 1) % K], fl[(k + 1) % K], fl[k]) if sg > 0 else (fl[k], fl[(k + 1) % K], rr[-1][(k + 1) % K], rr[-1][k]), "dark")
            mb.f((fl[k], fl[(k + 1) % K], c_) if sg > 0 else (c_, fl[(k + 1) % K], fl[k]), "dark")

    # ---- 錨鏈（甲板口 → 制鎖器 → 揚錨機鏈輪繞半圈 → 錨鎖管）：Alexpl 平面的鏈道 x ±4.6…5.4、揚錨機 z −88.7、錨鎖管 z −92.6；1/10 模型同配置 ----
    def chain_path(sg):
        G = BW["gypsy"]; NV = BW["navel"]; gz, gx, rg = G[0], sg * G[1], G[2]
        p = [Vector((sg * HW["deckX"], deckH(sg * HW["deckX"], HW["deckZ"]) + 0.22, HW["deckZ"] + 0.35))]
        for z, x in BW["chain"][1:]:
            p.append(Vector((sg * x, deckH(sg * x, z) + 0.17, z)))
        for k in range(13):                                       # 鏈輪（垂直軸）外側進、繞艦艉側半圈、內側出
            a = math.pi * k / 12; x = gx + sg * rg * math.cos(a); z = gz + rg * math.sin(a)
            p.append(Vector((x, deckY(z) + 0.8, z)))
        p.append(Vector((sg * (NV[1] + 0.25), deckY(NV[0] + 1.2) + 0.55, NV[0] + 1.2)))
        p.append(Vector((sg * NV[1], deckY(NV[0]) + 0.3, NV[0])))
        p.append(Vector((sg * NV[1], deckY(NV[0]) - 0.6, NV[0])))
        # 往鏈輪的爬升：最後一個甲板點到鏈輪入口之間補兩點
        i0 = len(BW["chain"]); a0, b0 = p[i0 - 1], p[i0]
        p[i0:i0] = [a0 + (b0 - a0) * 0.45 + Vector((0, 0.1, 0)), a0 + (b0 - a0) * 0.8 + Vector((0, 0.45, 0))]
        return p
    def resample(path, step):
        out = [(path[0], (path[1] - path[0]).normalized())]; d = 0.0; i = 0; cur = path[0].copy()
        acc = 0.0
        seg = [(path[k], path[k + 1]) for k in range(len(path) - 1)]; Ltot = sum((b - a).length for a, b in seg)
        s = step
        while s < Ltot:
            r = s
            for a, b in seg:
                l_ = (b - a).length
                if r <= l_: out.append((a + (b - a) * (r / l_), (b - a).normalized())); break
                r -= l_
            s += step
        return out
    def chain(mb, sg, cine):
        pts = resample(chain_path(sg), 0.4 if cine else 0.6)   # 稽核：遊戲版鏈環間距 0.8→0.6（0.72 m 長的鏈環原本彼此不相接，鏈條斷成一節一節）
        for i, (c, t) in enumerate(pts):
            side = t.cross(Vector((0, 1, 0))); side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0)); upv = side.cross(t).normalized()
            w = upv if i % 2 else side   # 平放／立放交錯
            if cine:   # 有檔錨鏈（d≈0.1 m：長 0.6、寬 0.36、鏈條半徑 0.05、中間橫檔）
                K = 8; ring = [c + t * (0.25 * math.cos(2 * math.pi * k / K)) + w * (0.13 * math.sin(2 * math.pi * k / K)) for k in range(K)]
                for k in range(K):
                    a, b = ring[k], ring[(k + 1) % K]; ax = (b - a).normalized(); n1 = ax.cross(w).normalized()
                    tri_a = [mb.v(*(a + (n1 * math.cos(2 * math.pi * j / 3) + w * math.sin(2 * math.pi * j / 3)) * 0.05)) for j in range(3)]
                    tri_b = [mb.v(*(b + (n1 * math.cos(2 * math.pi * j / 3) + w * math.sin(2 * math.pi * j / 3)) * 0.05)) for j in range(3)]
                    for j in range(3): mb.f((tri_a[j], tri_a[(j + 1) % 3], tri_b[(j + 1) % 3], tri_b[j]), "chain")
                obox(mb, c, (w, t, w.cross(t)), (0.2, 0.05, 0.05), "chain")
            else:
                obox(mb, c + Vector((0, 0.02, 0)), (side, upv, t), (0.5, 0.16, 0.72) if i % 2 == 0 else (0.16, 0.5, 0.72), "chain")
    def stopper(mb, sg, cine):
        z = BW["stopperZ"]; x = sg * next(x_ for z_, x_ in BW["chain"] if z_ == z); y = deckH(x, z)
        if not cine: box(mb, (x, y + 0.25, z), (0.95, 0.5, 1.5), "steel2"); return
        blk(mb, (x, y, z), 1.1, 0.12, 1.9, "steel2", 0.1)                                   # 底座
        for s_ in (-1, 1): box(mb, (x + s_ * 0.33, y + 0.38, z), (0.14, 0.55, 1.6), "steel2")  # 兩側頰板
        cyl(mb, (x - 0.42, y + 0.62, z - 0.45), (x + 0.42, y + 0.62, z - 0.45), 0.07, "dark", 8)   # 鉸軸
        cyl(mb, (x, y + 0.62, z - 0.45), (x, y + 0.3, z + 0.25), 0.07, "dark", 6)                  # 壓鏈桿（扣住鏈環）
        box(mb, (x, y + 0.27, z + 0.3), (0.42, 0.12, 0.18), "dark")
        if "lash" not in BW: return
        za_ = BW["lash"]["z"]; a = Vector((x, deckH(x, za_) + 0.25, za_))
        for ex, zz in BW["lash"]["to"]:   # 錨固定索（鋼索＋螺旋扣 → 甲板眼板；Alexpl 平面兩條細線）
            ex *= sg; ey = deckH(ex, zz); b = Vector((ex, ey + 0.08, zz))
            m_ = (a + b) / 2; cyl(mb, tuple(a), tuple(b), 0.03, "dark", 4, False); cyl(mb, tuple(m_ - (b - a).normalized() * 0.3), tuple(m_ + (b - a).normalized() * 0.3), 0.07, "dark", 6)
            cyl(mb, (ex, ey, zz), (ex, ey + 0.1, zz), 0.14, "steel2", 8)
    def gypsy(mb, sg, cine):
        gz, gx = BW["gypsy"][0], sg * BW["gypsy"][1]; y = deckY(gz); S = 1.75 if cine else 1.0
        cyl(mb, (gx, y - 0.05, gz), (gx, y + 0.08, gz), 1.25, "steel2", 16)
        revolve(mb, [(0, 0.95), (0.35, 0.95), (0.42, 0.72), (0.62, 0.72), (0.68, 1.0), (0.76, 1.0), (0.8, 0.7), (0.92, 0.7), (0.96, 1.0), (1.04, 1.0), (1.1, 0.6), (1.32, 0.5), (1.4, 0.05)] if cine else
                [(0, 0.95), (0.42, 0.72), (0.7, 1.0), (1.04, 1.0), (1.4, 0.05)], (gx, y + 0.08, gz), (0, 1, 0), "steel2", 18)
        if cine:
            for k in range(10): a = 2 * math.pi * k / 10; box(mb, (gx + 0.86 * math.cos(a), y + 0.88, gz + 0.86 * math.sin(a)), (0.16, 0.2, 0.16), "dark", -a)   # 鏈輪齒（whelps）
            revolve(mb, [(0, 1.02), (0.13, 1.02)], (gx, y + 0.3, gz), (0, 1, 0), "dark", 18, False)        # 煞車帶
            ax_ = Vector((-sg * 0.55, 0, -0.85)).normalized(); p0 = Vector((gx, y + 0.37, gz)) + ax_ * 1.0
            cyl(mb, tuple(p0), tuple(p0 + ax_ * 1.3), 0.06, "dark", 6)                                         # 煞車桿
            q = p0 + ax_ * 1.3; cyl(mb, (q.x, y, q.z), (q.x, y + 0.95, q.z), 0.07, "steel2", 6)                  # 手輪柱
            pts_ = [(q.x + 0.35 * math.cos(2 * math.pi * k / 12), y + 1.0, q.z + 0.35 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
            for k in range(12): cyl(mb, pts_[k], pts_[(k + 1) % 12], 0.025, "dark", 4, False)
    def navel(mb, sg, cine):
        nz, nx = BW["navel"][0], sg * BW["navel"][1]; y = deckY(nz)
        revolve(mb, [(0, 0.62), (0.06, 0.62), (0.1, 0.46), (0.38, 0.44), (0.44, 0.52), (0.48, 0.5)] if cine else [(0, 0.62), (0.08, 0.5), (0.45, 0.5)], (nx, y - 0.02, nz), (0, 1, 0), "steel2", 16, False)
        cyl(mb, (nx, y + 0.3, nz), (nx, y + 0.31, nz), 0.44, "dark", 14)
    def capstan(mb, cine):
        cz, cx = BW["capstan"]; y = deckY(cz)
        if cine: blk(mb, (cx, y, cz + 0.4), 3.4, 0.04, 4.2, "steel2", 0.3)          # 1/10 模型：絞盤下一片稍高的鋼板
        revolve(mb, ([(0, 1.0), (0.08, 1.0), (0.12, 0.62), (0.45, 0.5), (0.8, 0.56), (0.9, 0.7), (1.0, 0.7), (1.08, 0.3), (1.12, 0.03)] if cine else
                     [(0, 1.0), (0.12, 0.6), (0.8, 0.55), (1.0, 0.7), (1.12, 0.03)]), (cx, y + 0.04, cz), (0, 1, 0), "steel2", 16)
        if cine:
            for k in range(8): a = 2 * math.pi * k / 8; box(mb, (cx + 0.55 * math.cos(a), y + 0.5, cz + 0.55 * math.sin(a)), (0.1, 0.62, 0.1), "steel2", -a)   # 絞纜齒
            for k in range(8): a = 2 * math.pi * (k + 0.5) / 8; box(mb, (cx + 0.6 * math.cos(a), y + 1.0, cz + 0.6 * math.sin(a)), (0.16, 0.12, 0.16), "dark", -a)   # 絞桿插孔
    def bitt(mb, x, z, cine):
        y = deckH(x, z)
        if cine: box(mb, (x, y + 0.04, z), (0.75, 0.08, 1.55), "steel2")
        for dz in (-0.45, 0.45):
            cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
            if cine: cyl(mb, (x, y + 0.7, z + dz), (x, y + 0.78, z + dz), 0.29, "dark", 10); cyl(mb, (x, y + 0.3, z + dz), (x, y + 0.36, z + dz), 0.25, "dark", 10)
    def jackstaff(mb, cine):
        J = BW["jack"]; z = J["z"]; y = deckH(0, z)
        cyl(mb, (0, y - 0.05, z), (0, y + 0.3, z), 0.16, "steel2", 8)
        cyl(mb, (0, y, z), (0, y + J["h"], z), 0.085, "dark", 8, True, 0.045)       # 旗桿（Alexpl：艏端後 1.6 m、甲板上約 5.4 m、垂直）
        cyl(mb, (0, y + J["h"], z), (0, y + J["h"] + 0.12, z), 0.07, "dark", 6)
        for s_ in (-1, 1):   # V 形斜撐：舷牆頂（x ±1.9）→ 旗桿 2.9 m 處（Alexpl 平面 V 字、側面斜撐）
            u = min(range(len(BWP)), key=lambda k: abs(BWP[k][0] - s_ * J["strutX"])); uu = BWS[u]
            a = bw_pt(uu, bw_h(uu) - 0.05) * 0.5 + bw_pt(uu, bw_h(uu) - 0.05, True) * 0.5
            cyl(mb, tuple(a), (0, y + J["strutDy"], z), 0.04, "dark", 5)
    jack = (0, deckH(0, BW["jack"]["z"]) + BW["jack"]["h"], BW["jack"]["z"])
    BOW_BITTS = []
    for z_, x_, kind in BW["bitts"]:
        for sg in (-1, 1): BOW_BITTS.append((sg * (x_ if kind == "c" else halfDeck(z_) - 0.9), z_))
    def rope_coil(mb, c, r0=0.42, turns=5, d=0.045, m="rope"):
        """捲纜（平放的繩圈，平面螺旋往外繞＋最上一圈略高）。"""
        x0, y0, z0 = c; K = 14; pts = []
        for i in range(turns * K + 1):
            a = 2 * math.pi * i / K; r = r0 * (0.55 + 0.45 * i / (turns * K)); pts.append((x0 + r * math.cos(a), y0 + d + 0.6 * d * (i // K), z0 + r * math.sin(a)))
        for p0, p1 in zip(pts, pts[1:]): cyl(mb, p0, p1, d, m, 4, False)
    def deck_items(mb, cine):
        """艦首細節第三輪（u7、Alexpl 平面）：艦首甲板的小物——艙口帆布罩（Alexpl 艙口畫成褐色方塊）、左舷小天窗、繫纜樁旁的捲纜。"""
        hz, hx = BW.get("cover") or (0, 0); y = deckY(hz) + 0.4
        if cine and BW.get("cover"):   # 帆布罩：比艙口大一圈、四邊垂下、頂面微鼓、四邊各兩道綁繩
            W_, L_ = 2.9, 2.5; N_ = 6
            top = [[mb.v(hx - W_ / 2 + W_ * i / N_, y + 0.06 + 0.06 * math.sin(math.pi * i / N_) * math.sin(math.pi * j / N_), hz - L_ / 2 + L_ * j / N_) for j in range(N_ + 1)] for i in range(N_ + 1)]
            for i in range(N_):
                for j in range(N_): mb.f((top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]), "canvas")
            ring = [top[i][0] for i in range(N_ + 1)] + [top[N_][j] for j in range(1, N_ + 1)] + [top[i][N_] for i in range(N_ - 1, -1, -1)] + [top[0][j] for j in range(N_ - 1, 0, -1)]
            low = []
            for v in ring:
                g = Gm(v.co); dx, dz = g[0] - hx, g[2] - hz; f_ = 1.07; low.append(mb.v(hx + dx * f_, deckY(hz) + 0.12, hz + dz * f_))
            for k in range(len(ring)): k1 = (k + 1) % len(ring); mb.f((ring[k], ring[k1], low[k1], low[k]), "canvas")
            for sx in (-0.7, 0.7):
                for sz in (-1, 1): cyl(mb, (hx + sx, y + 0.1, hz + sz * L_ / 2 * 1.02), (hx + sx * 1.05, deckY(hz) + 0.03, hz + sz * (L_ / 2 * 1.07 + 0.25)), 0.02, "rope", 3, False)
                for sz in (-1, 1): cyl(mb, (hx + sz * W_ / 2 * 1.02, y + 0.1, hz + sx * 0.8), (hx + sz * (W_ / 2 * 1.07 + 0.25), deckY(hz) + 0.03, hz + sx * 0.82), 0.02, "rope", 3, False)
        for sx_, sz_ in BW.get("skylights", []): skylight(mb, sx_, sz_, cine)
        if cine:
            for x_, z_, rr_ in BW.get("coils", []):   # 捲纜：中線繫纜樁後、舷側繫纜樁內側
                rope_coil(mb, (x_ if abs(x_) < 3 else math.copysign(halfDeck(z_) - 2.4, x_), deckH(x_, z_), z_), rr_)
    def skylight(mb, sx_, sz_, cine):
        ys = deckH(sx_, sz_)                       # 左舷小天窗（Alexpl 平面：鋼／木甲板分界前左舷一個圓角長方形）
        blk(mb, (sx_, ys, sz_), 1.0, 0.5, 1.6, "steel2", 0.35, 0.06)
        if cine:
            box(mb, (sx_, ys + 0.52, sz_), (0.7, 0.03, 1.2), "glass"); box(mb, (sx_ + 0.42, ys + 0.45, sz_), (0.06, 0.08, 1.0), "dark")
    def parts(mb, cine):
        bulwark(mb, cine)
        if "crest" in BW: kiku(mb, cine)
        jackstaff(mb, cine); capstan(mb, cine); deck_items(mb, cine)
        if "stemHole" in BW: stem_hole(mb, cine)
        if "bead" in BW: deck_bead(mb, cine)
        for sg in (-1, 1):
            hawse_side(mb, sg, cine); anchor(mb, sg, cine); deck_mouth(mb, sg, cine); chain(mb, sg, cine); stopper(mb, sg, cine); gypsy(mb, sg, cine); navel(mb, sg, cine)
        for x, z in BOW_BITTS: bitt(mb, x, z, cine)
    return SimpleNamespace(parts=parts, hawse=(ZA, YA), jack=jack, end=BWP[-1][1], deckH=deckH)
