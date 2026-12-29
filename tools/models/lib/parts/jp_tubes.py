"""日軍魚雷發射管：九二式 61 公分四連裝。原點＝座的中心、管口朝 −z，整座一起轉，沒有俯仰。"""
import math
from lib.geom import box, crew, cyl, prism, revolve, slab
from lib.session import CINE

R, GAP, Y = 0.37, 0.78, 1.0   # 管外半徑、管距、管中心高
XS = [(k - 1.5) * GAP for k in range(4)]


def tubes(mb, r):
    """r：shield 有沒有防盾（不寫＝有）、front／rear 管口與管尾離中心多遠。"""
    zf, zr = -r.get("front", 4.5), r.get("rear", 4.0)
    cyl(mb, (0, 0, 0), (0, 0.22, 0), 1.45, "steel2", 28, True, 1.4); cyl(mb, (0, 0.22, 0), (0, 0.34, 0), 1.75, "steel2", 28)       # 座圈、旋轉盤
    for z in (-2.7, -0.9, 0.9, 2.6): box(mb, (0, 0.5, z), (4 * GAP + 0.1, 0.24, 0.3), "steel2")                                   # 托架橫樑
    for sg in (-1, 1): box(mb, (sg * 1.1, 0.38, 0), (0.26, 0.2, 5.8), "steel2")                                                   # 縱樑
    for x in XS:
        revolve(mb, [(0, R), (-zf + zr - 0.5, R)], (x, Y, zr - 0.5), (0, 0, -1), "steel", 14)                                      # 管身
        revolve(mb, [(0, R + 0.05), (0.18, R + 0.05)], (x, Y, zf + 0.2), (0, 0, -1), "steel2", 14)                                 # 管口加強圈
        revolve(mb, [(0.02, R - 0.05), (0.03, R - 0.05)], (x, Y, zf), (0, 0, -1), "dark", 14)                                      # 管口（深色）
        revolve(mb, [(-0.1, R - 0.09), (0.06, R - 0.12), (0.14, 0.12), (0.16, 0.03)], (x, Y, zf), (0, 0, -1), "steel2", 12)        # 魚雷頭略露出來
        revolve(mb, [(0, R + 0.04), (0.42, R + 0.04), (0.5, R - 0.12), (0.56, 0.1)], (x, Y, zr - 0.52), (0, 0, 1), "steel2", 14)   # 後蓋
        for z in (-3.2, -1.7, 2.9): revolve(mb, [(0, R + 0.025), (0.12, R + 0.025)], (x, Y, z), (0, 0, -1), "steel2", 14)          # 管箍
        cyl(mb, (x, Y + R - 0.02, zr - 0.95), (x, Y + R + 0.32, zr - 0.95), 0.12, "steel2", 8)                                     # 發射藥室
    if r.get("shield", True):   # 防盾：包住中段與操作員，前後都是斜面，管子從前後穿出
        W, z0, z1, y0, y1 = 1.86, -1.55, 2.35, Y + 0.12, 2.35; ring = lambda y, w, a, b, ch: (y, [(-w + ch, a), (w - ch, a), (w, a + ch), (w, b - ch), (w - ch, b), (-w + ch, b), (-w, b - ch), (-w, a + ch)])
        prism(mb, (0, 0, 0), [ring(0.42, W, z0, z1, 0.35), ring(1.75, W, z0, z1, 0.35), ring(y1, W - 0.4, z0 + 0.7, z1 - 0.35, 0.3)], "steel")
        for sg in (-1, 1): box(mb, (sg * 0.95, y1 + 0.09, z0 + 1.15), (0.5, 0.2, 0.42), "steel2"); box(mb, (sg * 0.95, y1 + 0.1, z0 + 0.93), (0.34, 0.1, 0.04), "lens")   # 照準窗
        cyl(mb, (0, y1 - 0.02, z1 - 1.3), (0, y1 + 0.12, z1 - 1.3), 0.33, "steel2", 12)                                           # 頂部艙口
        for sg in (-1, 1): box(mb, (sg * (W + 0.02), 1.1, 1.5), (0.06, 1.15, 0.62), "steel2")                                      # 側門
    if CINE:
        for x in XS:
            for k in range(8):   # 管口法蘭螺栓、後蓋扣件
                a_ = 2 * math.pi * k / 8; dx, dy = math.cos(a_) * (R + 0.045), math.sin(a_) * (R + 0.045)
                cyl(mb, (x + dx, Y + dy, zf + 0.22), (x + dx, Y + dy, zf + 0.27), 0.02, "dark", 5); box(mb, (x + dx, Y + dy, zr - 0.3), (0.07, 0.07, 0.16), "dark", 0)
            cyl(mb, (x - 0.22, Y, zr + 0.06), (x + 0.22, Y, zr + 0.06), 0.025, "dark", 5)                                         # 後蓋把手
            cyl(mb, (x, Y + R + 0.32, zr - 0.95), (x, Y + R + 0.36, zr - 0.95), 0.14, "dark", 8)
            cyl(mb, (x + 0.2, Y + R - 0.05, zf + 0.6), (x + 0.2, Y + R - 0.05, z_end(r)), 0.02, "dark", 4)                         # 沿管的空氣管路
        for a_ in range(0, 360, 15): q = math.radians(a_); cyl(mb, (1.62 * math.sin(q), 0.34, 1.62 * math.cos(q)), (1.62 * math.sin(q), 0.38, 1.62 * math.cos(q)), 0.03, "dark", 5)
        if r.get("shield", True):
            for sg in (-1, 1):
                for i in range(4): box(mb, (sg * (1.86 + 0.05), 0.6 + 0.36 * i, 0.55), (0.09, 0.03, 0.34), "dark")                 # 踏階
                for z in (-0.8, 0.2, 2.0): cyl(mb, (sg * 1.875, 0.46, z), (sg * 1.875, 1.72, z), 0.025, "steel2", 4)               # 板縫
                cyl(mb, (sg * 0.9, 2.37, 0.0), (sg * 0.9, 2.37, 1.6), 0.02, "dark", 4)
                box(mb, (sg * 1.9, 1.12, 1.27), (0.05, 0.1, 0.06), "dark")
        else:
            for sg in (-1, 1): crew(mb, (sg * 0.5, Y + R, 0.4), 0.0, 1)


def z_end(r): return -1.6 if r.get("shield", True) else r.get("rear", 4.0) - 1.1
