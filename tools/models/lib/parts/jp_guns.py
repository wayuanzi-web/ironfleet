"""日軍小口徑砲：25 mm 三聯裝三型、單裝，12.7 cm 連裝高角砲兩型。每一個都把網格加進給它的 mb，原點＝座的中心、砲口朝 −z。"""
import math
import numpy as np
from mathutils import Vector
from lib.geom import box, crew, cyl, mattress, oct_ring, prism, revolve, slab, xf
from lib.session import CINE

def mount25(mb, c, rot, scale=1.0, small=True):
    """九六式 25 mm 三聯裝機砲：底座、旋轉座、搖架、三管、消焰器、射手座、小防盾（small＝False：箱形防盾型，不做小防盾）。"""
    s = scale
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.55 * s, 0), c, rot), 0.7 * s, "steel2", 8)
    box(mb, xf((0, 0.95 * s, 0.1 * s), c, rot), (1.25 * s, 0.75 * s, 1.5 * s), "steel", rot)
    for k in (-1, 0, 1):
        cyl(mb, xf((k * 0.32 * s, 1.15 * s, -0.3 * s), c, rot), xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), 0.07 * s, "dark", 5)
        cyl(mb, xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), xf((k * 0.32 * s, 1.37 * s, -3.3 * s), c, rot), 0.12 * s, "dark", 5)
    for sg in (-1, 1):
        box(mb, xf((sg * 0.9 * s, 0.75 * s, 0.6 * s), c, rot), (0.56 * s, 0.12 * s, 0.6 * s), "dark", rot)                    # 射手座（稽核：原本懸在搖架外 0.1 m 空中；內緣延伸接到砲架＝座椅托架一體，不加面數）
        box(mb, xf((sg * 0.72 * s, 1.15 * s, 0.35 * s), c, rot), (0.08 * s, 0.4 * s, 0.25 * s), "dark", rot)                    # 照準器
        # 稽核：原本 small 型有「側防盾」小板（懸空、無依據：九六式三連裝本身沒有砲盾，無防盾型靠圓形防彈圍）——刪除
    # 稽核：正面小防盾同上刪除
    for k in (-1, 0, 1): box(mb, xf((k * 0.32 * s, 1.15 * s, 0.55 * s), c, rot), (0.18 * s, 0.32 * s, 0.4 * s), "dark", rot)   # 彈匣
    box(mb, xf((0, 0.3 * s, 1.55 * s), c, rot), (1.3 * s, 0.6 * s, 0.55 * s), "steel2", rot)                                   # 待用彈藥箱
    box(mb, xf((0, 0.62 * s, 1.55 * s), c, rot), (1.34 * s, 0.05 * s, 0.6 * s), "dark", rot)
    if CINE:   # 近景：槍管散熱套、錐形消焰器、手輪、環形照準器、射手座椅背、彈匣斜置
        for k in (-1, 0, 1):
            cyl(mb, xf((k * 0.32 * s, 1.17 * s, -0.4 * s), c, rot), xf((k * 0.32 * s, 1.23 * s, -1.3 * s), c, rot), 0.1 * s, "dark", 8)
            cyl(mb, xf((k * 0.32 * s, 1.37 * s, -3.3 * s), c, rot), xf((k * 0.32 * s, 1.39 * s, -3.55 * s), c, rot), 0.09 * s, "dark", 8, False, 0.13 * s)
            box(mb, xf((k * 0.32 * s, 1.42 * s, 0.45 * s), c, rot), (0.2 * s, 0.38 * s, 0.32 * s), "dark", rot)
        for sg in (-1, 1):
            cen = Vector(xf((sg * 0.78 * s, 0.85 * s, 0.25 * s), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0)); fw_ = ax_.cross(up_)
            pts_ = [cen + (up_ * math.cos(2 * math.pi * k / 10) + fw_ * math.sin(2 * math.pi * k / 10)) * 0.22 * s for k in range(10)]
            for k in range(10): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 10]), 0.025 * s, "dark", 4, False)
            box(mb, xf((sg * 0.95 * s, 1.05 * s, 0.85 * s), c, rot), (0.42 * s, 0.5 * s, 0.06 * s), "dark", rot)
        cen = Vector(xf((0.55 * s, 1.75 * s, -0.2 * s), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0))
        pts_ = [cen + (ax_ * math.cos(2 * math.pi * k / 12) + up_ * math.sin(2 * math.pi * k / 12)) * 0.2 * s for k in range(12)]
        for k in range(12): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 12]), 0.012 * s, "dark", 3, False)
        cyl(mb, xf((0.55 * s, 1.3 * s, -0.2 * s), c, rot), tuple(cen - up_ * 0.2 * s), 0.02 * s, "dark", 4)
def tub25(mb):
    """圓形防彈圍：直徑約 5 m 的大圓筒，舷邊的會伸出甲板外（1945 線圖俯視）。"""
    AR = 2.5
    revolve(mb, [(0, AR), (1.15, AR)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
    revolve(mb, [(0, AR - 0.13), (1.15, AR - 0.13)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
    revolve(mb, [(1.15, AR - 0.13), (1.15, AR)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
    cyl(mb, (0, -0.02, 0), (0, 0.04, 0), AR, "steel2", 18)                                              # 台面
    cyl(mb, (0, -0.9, 0), (0, -0.02, 0), AR * 0.55, "steel2", 12, False, AR)                           # 下方漏斗形托座（伸出甲板外的不懸空）
    if CINE:   # 3：機砲座內的待用彈藥櫃（沿防彈圍內壁、砲後半圈 4 個，蓋縫＋扣環）、防彈圍頂緣捲邊、圍外踏階
        for a_ in (-1.35, -0.6, 0.6, 1.35):
            c_ = (1.95 * math.sin(a_), 0.0, 1.95 * math.cos(a_))
            box(mb, xf((0, 0.42, 0), c_, a_), (1.0, 0.8, 0.45), "steel2", a_)
            box(mb, xf((0, 0.7, -0.235), c_, a_), (0.98, 0.025, 0.02), "dark", a_)
            for sx in (-0.3, 0.3): box(mb, xf((sx, 0.55, -0.24), c_, a_), (0.08, 0.1, 0.03), "dark", a_)
        revolve(mb, [(1.12, AR + 0.03), (1.2, AR + 0.03), (1.2, AR - 0.16)], (0, 0, 0), (0, 1, 0), "steel", 18, False)
        for a_ in (2.6, 3.68):
            box(mb, xf((0, 0.35, AR + 0.15), (0, 0, 0), a_), (0.6, 0.06, 0.3), "dark", a_); box(mb, xf((0, 0.75, AR + 0.05), (0, 0, 0), a_), (0.5, 0.05, 0.12), "dark", a_)
        # 3（劇照比對 #10）：防彈吊床捆（白灰帆布，沿防彈圍頂緣、避開砲口正前方 ±27°）、機砲員 3 名（射手 2 蹲、裝填手 1 站）
        for f0, f1 in ((0.5, 0.85), (1.15, 1.5)):
            mattress(mb, [((AR - 0.1) * math.sin(math.pi * f), (AR - 0.1) * math.cos(math.pi * f)) for f in np.linspace(f0, f1, 5)], 1.15, 0.17, 1, "hammock")
        crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.3, 0.05, 1.95), 0.4, 0)
# 箱形防盾（爆風避盾）型：非防彈，擋主砲發砲的爆風。竣工時 8 基全部有；1944 增設於遮蔽甲板的是背較高的另一型；1944-11 以後舷側 5 基是天井外周有邊緣的簡易型。
# 這裡做成一型：寬 2.9、高 2.0、深 2.75 m 的箱，正面略後傾、開一道橫向槍口＋兩側照準窗，背面開放；坐在低台座上，沒有 1.15 m 高的防彈圍。
def shield25(mb, cine, tall=False):
    X, Y0, Y1, R, Zf, Zr, lean, t = 1.42, 0.12, 1.98, 0.42, -1.2, 1.5, 0.2, 0.05   # 半寬、底、頂、頂角圓弧半徑、正面（底）、背面、正面頂部後退、板厚
    if tall: Y1, R, Zr = 2.36, 0.5, 1.6   # 第 5 輪：遮蔽甲板型（1944 增設，背較高）：箱高 +0.38 m、深 +0.1 m，背面上半封閉（見下）
    zf = lambda y: Zf + lean * (y - Y0) / (Y1 - Y0)
    yb = lambda y: y - 0.1 * (y - Y0) / (Y1 - Y0)                        # 背緣：頂部略低（天井微向後傾）
    NA = 5 if cine else 2
    prof = [(-X, Y0), (-X, Y1 - R)] + [(-X + R - R * math.cos(math.pi / 2 * i / NA), Y1 - R + R * math.sin(math.pi / 2 * i / NA)) for i in range(1, NA + 1)]
    prof += [(-x_, y_) for x_, y_ in prof[::-1]]                          # ∩ 形斷面（正面看）：兩側直立、頂角圓弧、天井
    def inner(i):   # 往內偏移 t
        x_, y_ = prof[i]; a_ = prof[max(0, i - 1)]; b_ = prof[min(len(prof) - 1, i + 1)]; tx, ty = b_[0] - a_[0], b_[1] - a_[1]; L_ = math.hypot(tx, ty) or 1
        nx_, ny_ = ty / L_, -tx / L_                                       # 右手法線（∩ 由左下到右下走：朝外）
        if nx_ * x_ + ny_ * (y_ - (Y0 + Y1) / 2) < 0: nx_, ny_ = -nx_, -ny_
        return (x_ - nx_ * t, y_ - ny_ * t)
    PI = [inner(i) for i in range(len(prof))]
    OF = [mb.v(x_, y_, zf(y_)) for x_, y_ in prof]; OB = [mb.v(x_, yb(y_), Zr) for x_, y_ in prof]
    IF = [mb.v(x_, y_, zf(y_) + t) for x_, y_ in PI]; IB = [mb.v(x_, yb(y_), Zr) for x_, y_ in PI]
    for i in range(len(prof) - 1):
        mb.f((OF[i], OF[i + 1], OB[i + 1], OB[i]), "steel2"); mb.f((IF[i + 1], IF[i], IB[i], IB[i + 1]), "steel2"); mb.f((OB[i], OB[i + 1], IB[i + 1], IB[i]), "steel2")
    for i in (0, len(prof) - 1): mb.f((OF[i], OB[i], IB[i], IF[i]), "steel2")
    # 正面板（槍口橫向開口＋兩側照準窗以外的部分）：下段、兩側、上段（沿 ∩ 外形），各為封閉薄板
    sy0, sy1, sx = 0.9, 1.52, 1.0
    def plate(pts2):
        fr = [mb.v(x_, y_, zf(y_) - 0.002) for x_, y_ in pts2]; bk = [mb.v(x_, y_, zf(y_) + t) for x_, y_ in pts2]
        mb.f(fr, "steel2"); mb.f(bk[::-1], "steel2")
        for i in range(len(pts2)): j = (i + 1) % len(pts2); mb.f((fr[j], fr[i], bk[i], bk[j]), "steel2")
    plate([(-X, Y0), (X, Y0), (X, sy0), (-X, sy0)])
    for sg in (-1, 1): plate([(sg * sx, sy0), (sg * X, sy0), (sg * X, sy1), (sg * sx, sy1)][::sg])
    plate([(-X, sy1), (X, sy1)] + [p_ for p_ in prof[::-1] if p_[1] > sy1 + 1e-3])
    if cine:   # 天井外周邊緣（簡易型的特徵：前、後緣一道圓條）、照準窗遮簷、側面觀測窗、槍口下緣擋板、背面上緣補強
        for zz, yf_ in ((None, 0), (Zr, 1)):
            pts_ = [(x_, (yb(y_) if yf_ else y_) + 0.02, (Zr if yf_ else zf(y_)) - (0 if yf_ else 0.02)) for x_, y_ in prof[1:-1]]
            for p0, p1 in zip(pts_, pts_[1:]): cyl(mb, p0, p1, 0.035, "steel", 4, False)
        for sg in (-1, 1):
            xw = sg * 0.6; yw = 1.66
            slab(mb, [(xw - 0.22, yw + 0.12, zf(yw + 0.12) - 0.02), (xw + 0.22, yw + 0.12, zf(yw + 0.12) - 0.02), (xw + 0.22, yw + 0.12, zf(yw + 0.12) - 0.24), (xw - 0.22, yw + 0.12, zf(yw + 0.12) - 0.24)], 0.03, "steel2")
            box(mb, (sg * (X + 0.01), 1.45, 0.2), (0.03, 0.15, 0.48), "dark")
            for zz in (-0.4, 0.6): box(mb, (sg * (X + 0.025), 0.9, zz), (0.03, 1.5, 0.06), "steel2")
        slab(mb, [(-sx, sy0 - 0.04, zf(sy0) - 0.02), (sx, sy0 - 0.04, zf(sy0) - 0.02), (sx, sy0 - 0.04, zf(sy0) - 0.28), (-sx, sy0 - 0.04, zf(sy0) - 0.28)], 0.03, "steel2")
        box(mb, (0, yb(Y1) - 0.1, Zr - 0.03), (2 * X - 0.3, 0.1, 0.06), "steel2")
    if tall:   # 背面上半封閉（後方主砲／高角砲爆風）：上段板＋兩側窄板，中間留 1.1 m 寬的出入口；背板外側兩道補強
        yc_ = 1.35; bp_ = [p_ for p_ in prof if p_[1] > yc_ + 1e-3]
        bq_ = [(x_, yb(y_) if y_ > yc_ else y_) for x_, y_ in [(-X, yc_)] + bp_ + [(X, yc_)]]
        fr = [mb.v(x_, y_, Zr - 0.002) for x_, y_ in bq_]; bk = [mb.v(x_, y_, Zr - t) for x_, y_ in bq_]
        mb.f(fr, "steel2"); mb.f(bk[::-1], "steel2")
        for sg in (-1, 1): box(mb, (sg * (X - 0.35), (Y0 + yc_) / 2, Zr - t / 2), (0.62, yc_ - Y0, t), "steel2")
        if cine:
            for sg in (-1, 1): box(mb, (sg * 0.62, (yc_ + Y1) / 2, Zr + 0.03), (0.08, Y1 - yc_ - 0.2, 0.06), "steel2")
            box(mb, (0, yc_ - 0.03, Zr + 0.03), (2 * X - 0.1, 0.08, 0.08), "steel")
    cyl(mb, (0, -0.02, 0), (0, 0.06, 0), 2.5, "steel2", 18)                                        # 台座（與無防盾型同徑 5 m：Alexpl 平面上防盾型也是同大的圓）
    revolve(mb, [(0, 2.5), (0.32, 2.5), (0.32, 2.38), (0.06, 2.38)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)   # 低圍緣
    cyl(mb, (0, -0.9, 0), (0, -0.02, 0), 2.5 * 0.55, "steel2", 12, False, 2.5)                     # 托座（伸出甲板外的不懸空）
def aa25(mb, shield=None):
    """一整座三聯裝：砲＋圍或盾＋彈藥櫃＋砲員。shield：不寫＝圓形防彈圍、box＝箱形防盾、tall＝背較高的遮蔽甲板型、open＝什麼都不圍（船上自己有圍、或地方不夠放 5 公尺圓圍的地方）。"""
    if shield == "open":
        mount25(mb, (0, 0, 0), 0.0); box(mb, (0, 0.06, 0.95), (0.5, 0.12, 1.2), "steel2")   # 底座往後伸，接住待用彈藥箱（有圍的型式是圍裡的台面接住）
        if CINE:   # 沒有圍也就沒有彈藥櫃與吊床，只有砲員
            crew(mb, (-0.95, 0.0, 0.75), 0.0, 1); crew(mb, (0.95, 0.0, 0.75), 0.0, 1)
        return
    if not shield: mount25(mb, (0, 0, 0), 0.0); return tub25(mb)
    mount25(mb, (0, 0, 0), 0.0, small=False); shield25(mb, CINE, tall=shield == "tall")
    if CINE:   # 背後的待用彈藥櫃 2 個、射手 2 名（從開放的背面看得到）、裝填手 1 名
        for a_ in (-0.75, 0.75):
            c_ = (2.0 * math.sin(a_), 0.0, 0.15 + 2.0 * math.cos(a_)); box(mb, xf((0, 0.42, 0), c_, a_), (1.0, 0.8, 0.45), "steel2", a_); box(mb, xf((0, 0.7, -0.235), c_, a_), (0.98, 0.025, 0.02), "dark", a_)
        crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.4, 0.05, 2.0), 0.3, 0)
def single25(mb, c, rot, sand=True):
    """25 mm 單裝機砲。sand：外面一圈沙包（直徑 3.5 公尺）；False＝直接裝在甲板上，只有底盤。"""
    x, y, z = c
    if sand:
        revolve(mb, [(0, 1.75), (0.85, 1.55)], (x, y, z), (0, 1, 0), "sand", 14, False)
        revolve(mb, [(0, 1.25), (0.85, 1.25)], (x, y, z), (0, 1, 0), "sand", 14, False)
        for k in range(14):   # 沙包頂（一圈小凸塊）
            a_ = 2 * math.pi * k / 14; box(mb, (x + 1.5 * math.cos(a_), y + 0.92, z + 1.5 * math.sin(a_)), (0.55, 0.18, 0.4), "sand", -a_)
    else: revolve(mb, [(0, 0.5), (0.06, 0.5), (0.12, 0.3), (0.5, 0.18)], (x, y, z), (0, 1, 0), "steel2", 12)
    cyl(mb, (x, y, z), (x, y + 0.9, z), 0.18, "steel2", 8)
    box(mb, xf((0, 1.1, 0.1), c, rot), (0.45, 0.4, 0.9), "steel", rot)
    cyl(mb, xf((0, 1.2, -0.3), c, rot), xf((0, 1.32, -2.6), c, rot), 0.06, "dark", 5)
    box(mb, xf((0, 1.25, -0.5), c, rot), (0.9, 0.7, 0.05), "steel2", rot)
    box(mb, xf((0, 1.42, 0.2), c, rot), (0.18, 0.3, 0.4), "dark", rot)
def ha127(mb, c, rot, joined=False):
    """八九式 12.7 cm 連裝高角砲（A1 型防盾）：圓頂防盾、雙管、旋轉座。joined：近景把尾栓接回砲管（零件庫用；大和的建模腳本照舊，才和基準相同）。"""
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.6, 0), c, rot), 1.5, "steel2", 12)
    prism(mb, c, [(0.6, oct_ring(3.6, 4.6, 1.2)), (2.5, oct_ring(3.3, 4.0, 1.2)), (3.0, oct_ring(2.4, 2.8, 0.9))], "steel", rot)
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.7, -1.9), c, rot), xf((k, 1.95, -6.6), c, rot), 0.14, "dark", 8)
        cyl(mb, xf((k, 1.7, -1.9), c, rot), xf((k, 1.75, -2.8), c, rot), 0.26, "steel2", 8)
    box(mb, xf((0, 1.6, 2.2), c, rot), (1.2, 1.2, 0.3), "dark", rot)
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.95, -6.6), c, rot), xf((k, 1.96, -6.75), c, rot), 0.19, "dark", 8)         # 砲口
        box(mb, xf((k * 1.8, 1.7, -2.36), c, rot), (0.5, 0.6, 0.06), "dark", rot)                   # 防盾砲眼
        cyl(mb, xf((k, 1.93, -2.2), c, rot), xf((k, 1.98, -3.4), c, rot), 0.1, "steel2", 6)           # 駐退機（稽核：原本離砲管頂 0.2 m 懸空，改貼在砲管上方）
    for sg in (-1, 1):
        box(mb, xf((sg * 1.82, 1.6, 0.4), c, rot), (0.06, 1.0, 0.8), "dark", rot)                   # 側門
        box(mb, xf((sg * 0.9, 3.05, 0.2), c, rot), (0.35, 0.3, 0.35), "steel2", rot)                # 頂部照準口
    box(mb, xf((0, 1.0, 2.6), c, rot), (2.2, 0.8, 0.8), "steel2", rot)                              # 信管測合機／彈藥台
    for sg in (-1, 1): box(mb, xf((sg * 2.2, 0.5, 1.6), c, rot), (0.8, 1.0, 1.4), "steel2", rot)     # 待用彈藥箱
    if CINE:   # 近景：防盾頂吊環、側面通風口、照準望遠鏡、尾栓、扶手、砲管箍
        for sg in (-1, 1):
            cyl(mb, xf((sg * 1.2, 3.0, -0.6), c, rot), xf((sg * 1.2, 3.35, -0.6), c, rot), 0.12, "dark", 6)
            for k in range(3): box(mb, xf((sg * 1.75, 1.2 + k * 0.28, -0.6), c, rot), (0.06, 0.12, 0.8), "dark", rot)
            cyl(mb, xf((sg * 0.9, 3.05, 0.0), c, rot), xf((sg * 0.9, 3.05, -0.9), c, rot), 0.08, "dark", 6)
            box(mb, xf((sg * 0.55, 1.75, 0.9), c, rot), (0.45, 0.45, 0.6), "dark", rot)
            if joined: cyl(mb, xf((sg * 0.55, 1.7, -1.9), c, rot), xf((sg * 0.55, 1.75, 0.65), c, rot), 0.2, "steel2", 8)   # 砲身後段：接住尾栓（原本尾栓離砲管 2.5 公尺，懸在防盾裡）
            cyl(mb, xf((sg * 1.85, 1.0, 1.3), c, rot), xf((sg * 1.85, 2.3, 1.3), c, rot), 0.03, "dark", 4)
        for k in (-0.55, 0.55):
            for t in (0.35, 0.7): cyl(mb, xf((k, 1.7 + 0.25 * t, -1.9 - 4.7 * t), c, rot), xf((k, 1.71 + 0.25 * t, -2.0 - 4.7 * t), c, rot), 0.18, "steel2", 8)
def ha127o(mb, c, rot):
    """3：八九式 12.7 cm 連裝高角砲 露天型（1944 增設的 6 座無防盾）：基座、旋轉台、兩側砲架、搖架、雙管、射手座與手輪、信管測合機、待用彈藥箱。"""
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.6, 0), c, rot), 1.2, "steel2", 12)
    cyl(mb, xf((0, 0.6, 0), c, rot), xf((0, 0.72, 0), c, rot), 2.0, "steel2", 16)                    # 旋轉台
    for sg in (-1, 1):
        prism(mb, c, [(0.72, [(sg * 0.95, -1.0), (sg * 1.15, -1.0), (sg * 1.15, 1.2), (sg * 0.95, 1.2)]), (2.1, [(sg * 0.95, -0.5), (sg * 1.15, -0.5), (sg * 1.15, 0.5), (sg * 0.95, 0.5)])], "steel", rot)   # 砲架側板
        box(mb, xf((sg * 1.75, 1.2, 0.5), c, rot), (0.45, 0.1, 0.5), "dark", rot); box(mb, xf((sg * 1.75, 1.45, 0.75), c, rot), (0.4, 0.5, 0.06), "dark", rot)   # 射手座
        cen = Vector(xf((sg * 1.3, 1.75, 0.1), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0)); fw_ = ax_.cross(up_)
        pts_ = [cen + (up_ * math.cos(2 * math.pi * k / 10) + fw_ * math.sin(2 * math.pi * k / 10)) * 0.25 for k in range(10)]
        for k in range(10): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 10]), 0.025, "dark", 4, False)   # 手輪
        cyl(mb, xf((sg * 1.07, 2.18, -0.2), c, rot), xf((sg * 1.07, 2.23, -1.1), c, rot), 0.08, "dark", 6)   # 照準望遠鏡（稽核：原本在砲架側板外 0.15 m 懸空，移到側板頂）
        box(mb, xf((sg * 2.2, 0.5, 1.6), c, rot), (0.8, 1.0, 1.4), "steel2", rot)                     # 待用彈藥箱
    box(mb, xf((0, 1.95, 0.0), c, rot), (1.7, 0.8, 1.6), "steel", rot)                               # 搖架
    cyl(mb, xf((-1.2, 1.95, 0.0), c, rot), xf((1.2, 1.95, 0.0), c, rot), 0.16, "steel2", 5)           # 稽核：砲耳軸（搖架原本懸在兩側板之間，沒有東西撐）
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.95, -0.6), c, rot), xf((k, 2.15, -6.6), c, rot), 0.14, "dark", 8)
        cyl(mb, xf((k, 1.95, -0.6), c, rot), xf((k, 2.0, -2.4), c, rot), 0.26, "steel2", 8)            # 砲身根部
        cyl(mb, xf((k, 2.15, -6.6), c, rot), xf((k, 2.16, -6.75), c, rot), 0.19, "dark", 8)
        cyl(mb, xf((k, 2.4, -0.4), c, rot), xf((k, 2.45, -2.6), c, rot), 0.1, "steel2", 6)            # 駐退機
        box(mb, xf((k, 1.95, 1.0), c, rot), (0.45, 0.55, 0.7), "dark", rot)                           # 尾栓
        box(mb, xf((k, 1.75, 1.75), c, rot), (0.3, 0.08, 0.9), "steel2", rot)                         # 裝填盤
    box(mb, xf((0, 1.0, 2.6), c, rot), (2.2, 0.8, 0.8), "steel2", rot)                               # 信管測合機
    if CINE:
        for k in (-0.55, 0.55):
            for t in (0.35, 0.7): cyl(mb, xf((k, 1.95 + 0.2 * t, -0.6 - 6.0 * t), c, rot), xf((k, 1.96 + 0.2 * t, -0.7 - 6.0 * t), c, rot), 0.18, "steel2", 8)
        for a_ in range(0, 360, 30):
            r_ = math.radians(a_); cyl(mb, xf((1.95 * math.sin(r_), 0.72, 1.95 * math.cos(r_)), c, rot), xf((1.95 * math.sin(r_), 0.8, 1.95 * math.cos(r_)), c, rot), 0.05, "dark", 4)
        for p_, r_, ps in (((-1.75, 0.72, 0.5), 0.0, 1), ((1.75, 0.72, 0.5), 0.0, 1), ((0.0, 0.72, 2.0), 3.1, 0), ((-0.9, 0.72, 2.3), 2.6, 0)): crew(mb, xf(p_, c, rot), rot + r_, ps)
def ring127(mb, c):
    """高角砲座的圓形防盾圍（砲本體另放）。"""
    x, y, z = c
    revolve(mb, [(0, 3.0), (1.2, 3.0)], (x, y, z), (0, 1, 0), "steel2", 20, False)
    revolve(mb, [(0, 2.85), (1.2, 2.85)], (x, y, z), (0, 1, 0), "steel2", 20, False)
    revolve(mb, [(1.2, 2.85), (1.2, 3.08)], (x, y, z), (0, 1, 0), "steel", 20, False)          # 頂緣（俯視才看得到圓筒：線圖的大圓）
    cyl(mb, (x, y, z), (x, y + 0.05, z), 2.95, "steel2", 20)
    cyl(mb, (x, y - 1.0, z), (x, y - 0.02, z), 2.0, "steel", 16, False, 3.0)                 # 下方托座
def ha76(mb, c, rot):
    """九八式 8 公分連裝高角砲：圓底座、旋轉台、前面傾斜、後面敞開的防盾、雙管（0 度）、尾栓與裝填盤、射手座。"""
    X, TY, TZ, G = 1.42, 1.55, -0.35, 0.42                                   # 防盾半寬、砲耳高、砲耳前後、兩管中心到中線
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.32, 0), c, rot), 1.25, "steel2", 18, True, 1.15)
    cyl(mb, xf((0, 0.32, 0), c, rot), xf((0, 0.42, 0), c, rot), 1.62, "steel2", 20)                     # 旋轉台
    prof = [(-1.62, 0.42), (-1.36, 1.7), (-0.75, 2.42), (0.85, 2.5), (0.95, 0.42)]                      # 側面輪廓 (z, y)
    for sg in (-1, 1):   # 兩側板：有厚度的封閉板
        A = [mb.v(*xf((sg * X, y, z), c, rot)) for z, y in prof]; I = [mb.v(*xf((sg * (X - 0.05), y, z), c, rot)) for z, y in prof]; n = len(prof)
        mb.f(A, "steel"); mb.f(I[::-1], "steel")
        for i in range(n): j = (i + 1) % n; mb.f((A[i], A[j], I[j], I[i]), "steel")
    for (z0, y0), (z1, y1) in ((prof[0], prof[1]), (prof[1], prof[2]), (prof[2], prof[3])):               # 正面下段、上斜面、頂板
        Ln = math.hypot(z1 - z0, y1 - y0); nz, ny = (y1 - y0) / Ln * 0.05, -(z1 - z0) / Ln * 0.05
        for x0, x1 in ((-X, -G - 0.24), (-G + 0.24, G - 0.24), (G + 0.24, X)) if (z0, y0) != prof[2] else ((-X, X),):   # 正面留兩道砲槽
            q = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)]; o = [mb.v(*xf(p, c, rot)) for p in q]; i_ = [mb.v(*xf((x, y + ny, z + nz), c, rot)) for x, y, z in q]
            mb.f(o, "steel"); mb.f(i_[::-1], "steel")
            for i in range(4): j = (i + 1) % 4; mb.f((o[i], o[j], i_[j], i_[i]), "steel")
        if (z0, y0) == prof[0]:   # 砲槽下段的擋板（砲管以下）
            for k in (-G, G): box(mb, xf((k, 0.82, -1.5), c, rot), (0.5, 0.8, 0.05), "steel2", rot)
    for sg in (-1, 1): prism(mb, c, [(0.42, [(sg * 0.98, -0.95), (sg * 1.1, -0.95), (sg * 1.1, 0.35), (sg * 0.98, 0.35)]), (TY + 0.18, [(sg * 0.98, TZ - 0.28), (sg * 1.1, TZ - 0.28), (sg * 1.1, TZ + 0.28), (sg * 0.98, TZ + 0.28)])], "steel2", rot)   # 砲架側板
    cyl(mb, xf((-1.06, TY, TZ), c, rot), xf((1.06, TY, TZ), c, rot), 0.13, "steel2", 8)                  # 砲耳軸
    for k in (-G, G):
        box(mb, xf((k, TY, TZ + 0.15), c, rot), (0.42, 0.46, 1.5), "steel2", rot)                         # 搖架
        cyl(mb, xf((k, TY, TZ - 0.5), c, rot), xf((k, TY, TZ - 1.5), c, rot), 0.15, "steel2", 10)         # 砲身根部
        cyl(mb, xf((k, TY, TZ - 1.5), c, rot), xf((k, TY, TZ - 3.55), c, rot), 0.1, "steel", 10, True, 0.072)
        cyl(mb, xf((k, TY, TZ - 3.5), c, rot), xf((k, TY, TZ - 3.6), c, rot), 0.085, "dark", 10)
        cyl(mb, xf((k, TY + 0.26, TZ + 0.4), c, rot), xf((k, TY + 0.26, TZ - 1.0), c, rot), 0.075, "steel2", 8)   # 駐退復進機
        box(mb, xf((k, TY, TZ + 1.05), c, rot), (0.34, 0.4, 0.42), "dark", rot)                           # 尾栓
        box(mb, xf((k, TY - 0.17, TZ + 1.55), c, rot), (0.22, 0.05, 0.7), "steel2", rot)                  # 裝填盤
    for sg in (-1, 1):
        box(mb, xf((sg * 1.24, 0.85, 0.1), c, rot), (0.26, 0.08, 0.36), "dark", rot); cyl(mb, xf((sg * 1.24, 0.42, 0.1), c, rot), xf((sg * 1.24, 0.85, 0.1), c, rot), 0.05, "dark", 6)   # 射手座
    if CINE:
        for sg in (-1, 1):
            cen = Vector(xf((sg * 1.2, 1.3, -0.55), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)); up_ = Vector((0, 1, 0)); fw_ = ax_.cross(up_)
            pts_ = [cen + (up_ * math.cos(2 * math.pi * k / 12) + fw_ * math.sin(2 * math.pi * k / 12)) * 0.2 for k in range(12)]
            for k in range(12): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 12]), 0.02, "dark", 4, False)   # 手輪
            for k in (0, 6): cyl(mb, tuple(pts_[k]), tuple(cen), 0.016, "dark", 4, False)
            cyl(mb, tuple(cen), tuple(cen - ax_ * sg * 0.12), 0.03, "dark", 6)
            cyl(mb, xf((sg * 1.2, 1.95, -0.3), c, rot), xf((sg * 1.2, 1.95, -1.05), c, rot), 0.055, "dark", 8)   # 照準望遠鏡
            box(mb, xf((sg * 1.2, 1.82, -0.6), c, rot), (0.06, 0.24, 0.12), "dark", rot)
            for zz, yy in ((-1.1, 0.9), (0.2, 0.9), (-0.7, 1.9), (0.5, 1.9)): box(mb, xf((sg * (X + 0.01), yy, zz), c, rot), (0.04, 0.05, 0.5), "steel2", rot)   # 側板補強條
            for i in range(4): box(mb, xf((sg * (X + 0.05), 0.65 + 0.4 * i, 0.72), c, rot), (0.09, 0.03, 0.3), "dark", rot)       # 踏階
            crew(mb, xf((sg * 0.55, 0.42, 1.25), c, rot), rot, 0)
        for k in (-G, G):
            for t in (0.3, 0.62): cyl(mb, xf((k, TY, TZ - 1.5 - 2.0 * t), c, rot), xf((k, TY, TZ - 1.58 - 2.0 * t), c, rot), 0.112, "steel2", 10)
        for a_ in range(0, 360, 20): r_ = math.radians(a_); cyl(mb, xf((1.52 * math.sin(r_), 0.42, 1.52 * math.cos(r_)), c, rot), xf((1.52 * math.sin(r_), 0.46, 1.52 * math.cos(r_)), c, rot), 0.035, "dark", 5)
        for zz in (-0.4, 0.45): cyl(mb, xf((-X + 0.1, 2.5, zz), c, rot), xf((X - 0.1, 2.52, zz), c, rot), 0.02, "steel2", 4)      # 頂板接縫
