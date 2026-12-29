"""日軍艦載電探的天線：21 號（格子平面）、22 號（電磁喇叭）、13 號（梯形）。都朝 −z。"""
from lib.geom import box, cyl, horn
from lib.session import CINE


def radar21(mb, c, w=4.2, h=1.2):
    """21 號：兩層振子的長方形格子天線。原點＝天線底邊中點；w 寬、h 兩條橫樑的中心距。"""
    x, y, z = c; e = w - 0.2
    box(mb, (x, y + 0.15, z), (w, 0.12, 0.3), "dark"); box(mb, (x, y + 0.15 + h, z), (w, 0.12, 0.3), "dark")
    for i in range(7): box(mb, (x - e / 2 + i * e / 6, y + 0.15 + h / 2, z), (0.08, h, 0.25), "dark")
    if CINE:
        for i in range(13): box(mb, (x - e / 2 + i * e / 12, y + 0.15 + h / 2, z - 0.08), (0.025, h, 0.025), "dark")
        for j in range(7): box(mb, (x, y + 0.2 + j * (h - 0.1) / 6, z - 0.08), (w, 0.025, 0.025), "dark")
    box(mb, (x, y + 0.15 + h / 2, z), (w, 0.08, 0.25), "dark")


def horn22(mb, c, sg, out=0.5):
    """22 號的一個喇叭：機箱、角錐形電磁喇叭（矩形口）、近景加波導管與托架。原點＝機箱中心；sg 哪一舷（1／−1）、out 往外偏多少（0＝正前方）。"""
    x, y, z = c
    box(mb, (x, y, z), (0.9, 0.9, 0.9), "steel2")
    horn(mb, (x + sg * 0.3 * (1 if out else 0), y, z - 0.4), (sg * out, 0, -1), (0.26, 0.2), (1.05, 0.78), 1.7)
    if CINE:
        cyl(mb, (x, y - 0.3, z), (x, y - 0.3, z + 1.2), 0.07, "steel2", 6); box(mb, (x, y - 0.55, z - 0.4), (0.1, 0.5, 0.1), "steel")
        box(mb, (x + sg * 0.47, y, z), (0.04, 0.6, 0.5), "steel")   # 機箱檢修蓋


def radar22(mb, r):
    """22 號一組：上下兩個喇叭（一發一收）裝在同一根立柱上。gap 上下差、h 下面那一個離地多高、out 同 horn22。"""
    h, g = r.get("h", 1.2), r.get("gap", 1.3)
    cyl(mb, (0, 0, 0.62), (0, h + g + 0.55, 0.62), 0.11, "steel2", 8)
    for y in (h, h + g):
        horn22(mb, (0, y, 0), r.get("side", 1), r.get("out", 0))
        box(mb, (0, y, 0.52), (0.4, 0.3, 0.2), "steel2")   # 機箱接立柱


def radar13(mb, c, extra=False):
    """13 號：上窄下寬的梯形格子天線，高 4.8 公尺。原點＝天線底邊中點。extra：近景加斜撐與饋線接頭（大和的檔照舊沒有）。"""
    x, y, z = c
    for dx in (-0.4, 0.4): box(mb, (x + dx, y + 2.4, z), (0.07, 4.8, 0.07), "dark")
    for i in range(10): box(mb, (x, y + 0.2 + i * 0.48, z), (0.86 - i * 0.03, 0.05, 0.05), "dark")
    box(mb, (x, y + 2.4, z), (0.04, 4.6, 0.04), "dark")
    if extra and CINE:
        for i in range(9):   # 反射網的交叉細桿
            y0, y1 = y + 0.2 + i * 0.48, y + 0.2 + (i + 1) * 0.48
            for sg in (-1, 1): cyl(mb, (x + sg * 0.38, y0, z + 0.03), (x - sg * 0.38, y1, z + 0.03), 0.012, "dark", 4, False)
            box(mb, (x, y0, z - 0.05), (0.09, 0.09, 0.08), "dark")
