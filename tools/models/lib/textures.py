"""貼圖：近景平鋪的鋼板、木甲板、帆布（tiles，和船形無關），以及照船形畫的整張甲板與舷側（paint）。全部用程式算，亂數種子固定。"""
import math, os, random
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from lib.materials import CT, TILE, mat
from lib.session import CINE, L, P, TEXD, Z0

# ---------------- 近景平鋪貼圖（法線、粗糙度、髒污；不依賴幾何） ----------------
def _nrm_from_h(h, s):
    gy, gx = np.gradient(h)
    n = np.dstack((-gx * s, gy * s, np.ones_like(h))); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))
def _orm(rough, metal):
    r = np.clip(rough, 0, 1); return Image.fromarray(np.dstack((np.full_like(r, 255), r * 255, np.full_like(r, metal * 255))).astype(np.uint8))
def _blur(a, r):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a.astype(np.float32), r, mode="wrap")
def _noise(n, k, seed):
    rs = np.random.RandomState(seed); a = rs.rand(k, k).astype(np.float32)
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)).astype(np.float32) / 255.0
def _rivets(h, mask_rows, mask_cols, N, m_per_px, pitch=0.11, r=0.016, amp=0.5):
    """沿指定的列（橫線）與欄（縱線）打鉚釘（半球凸點）。"""
    rp = max(1, int(round(r / m_per_px))); st = max(2, int(round(pitch / m_per_px)))
    yy, xx = np.mgrid[-rp:rp + 1, -rp:rp + 1]; dome = np.clip(1 - (xx ** 2 + yy ** 2) / (rp * rp + 1e-6), 0, 1) ** 0.5 * amp
    def stamp(cy, cx):
        y0, x0 = cy - rp, cx - rp
        if y0 < 0 or x0 < 0 or y0 + dome.shape[0] > N or x0 + dome.shape[1] > N: return
        h[y0:y0 + dome.shape[0], x0:x0 + dome.shape[1]] = np.maximum(h[y0:y0 + dome.shape[0], x0:x0 + dome.shape[1]], dome)
    for row in mask_rows:
        for cx in range(st // 2, N, st): stamp(int(row), cx)
    for col in mask_cols:
        for cy in range(st // 2, N, st): stamp(cy, int(col))
def tiles():
    N = 1024; out = {}
    # 艦體：9.6 m 見方；縱向對接縫每 2.4 m、橫向列板縫每 1.6 m（搭接：一側高一階）、縫兩側雙排鉚釘、板面微凹（瘦馬）
    mpp = TILE["hull"] / N; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    u = xx * mpp; v = (N - yy) * mpp
    h = np.zeros((N, N), np.float32)
    # 3：列板高 2.4 m（v）、板長 9.6 m、相鄰列板的對接縫錯開 4.8 m；肋骨間距 1.2 m 的板面微凹（瘦馬）；內外列板交錯段差；縫兩側雙排鉚釘（對接縫只在該列板內）
    #    （v0.40：板長 2.4、列板 1.6 m 的方格，近看像格子布）
    sk = np.floor(v / 2.4).astype(np.int32); fv = (v % 2.4) / 2.4; fu = (u % 1.2) / 1.2
    h -= 0.2 * np.sin(np.pi * fu) * np.sin(np.pi * fv)                         # 板面微凹（肋骨間）
    h += 0.14 * (sk % 2)                                                         # 內外列板段差
    h -= np.where((v % 2.4) < 1.5 * mpp, 0.3, 0.0)                               # 列板縫
    ub = (u - (sk % 2) * 4.8) % 9.6; h -= np.where((ub < 1.5 * mpp) | (ub > 9.6 - 1.5 * mpp), 0.25, 0.0)   # 對接縫（錯開）
    seamr = [int(N - k * 2.4 / mpp) for k in range(5)]
    _rivets(h, [r_ + d for r_ in seamr for d in (-6, 6)], [], N, mpp, amp=0.6)
    rp = max(1, int(round(0.016 / mpp))); st = max(2, int(round(0.11 / mpp))); yy_, xx_ = np.mgrid[-rp:rp + 1, -rp:rp + 1]; dome = np.clip(1 - (xx_ ** 2 + yy_ ** 2) / (rp * rp + 1e-6), 0, 1) ** 0.5 * 0.6
    for k in range(4):
        c0 = int(((k % 2) * 4.8) / mpp); rows_ = range(int(N - (k + 1) * 2.4 / mpp) + 8, int(N - k * 2.4 / mpp) - 8, st)
        for cc in (c0 - 6, c0 + 6):
            for cy_ in rows_:
                for cx_ in ((cc % N),):
                    if rp <= cx_ < N - rp - 1 and rp <= cy_ < N - rp - 1: h[cy_ - rp:cy_ + rp + 1, cx_ - rp:cx_ + rp + 1] = np.maximum(h[cy_ - rp:cy_ + rp + 1, cx_ - rp:cx_ + rp + 1], dome)
    h += 0.05 * _noise(N, 64, 1)
    out["hull_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.2)
    out["hull_orm"] = _orm(0.62 + 0.16 * _noise(512, 24, 2) + 0.06 * np.where(_noise(512, 128, 3) > 0.6, 1, 0), 0.12)
    # 木甲板：5.76 m 見方；木條寬 0.36 m（16 條，對齊色貼圖），條間填縫凹槽、端接縫、木紋
    mpp = TILE["deck"] / N; xm = (N - yy) * mpp; zm = xx * mpp
    fx = ((xm + 20.0) % 0.36) / 0.36; pl = np.floor((xm + 20.0) / 0.36)
    h = np.zeros((N, N), np.float32)
    h -= np.where((fx < 0.035) | (fx > 0.965), 1.0, 0.0)
    off = (np.sin(pl * 12.9898) * 43758.5453) % 1.0 * 5.76
    h -= np.where(np.abs(((zm + off) % 5.76) - 0.02) < 0.02, 0.8, 0.0)
    grain = np.asarray(Image.fromarray((np.random.RandomState(4).rand(N // 32, N) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)).astype(np.float32) / 255.0
    h += 0.12 * grain + 0.08 * np.sin(pl * 3.1)[...]
    out["deck_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.2)
    pr = (np.sin(np.floor(((N - np.mgrid[0:512, 0:512][0]) * (TILE["deck"] / 512) + 20.0) / 0.36) * 7.1) * 0.5 + 0.5)
    out["deck_orm"] = _orm(0.78 + 0.1 * pr + 0.06 * _noise(512, 32, 5), 0.0)
    # 上層結構鋼板：6 m 見方；2 m×1.5 m 焊接板（焊道凸起）、少量鉚釘列、輕微凹痕
    mpp = TILE["vc"] / N; u = xx * mpp; v = (N - yy) * mpp
    h = np.zeros((N, N), np.float32); fu, fv = (u % 2.0) / 2.0, (v % 1.5) / 1.5
    h -= 0.18 * np.sin(np.pi * fu) * np.sin(np.pi * fv)
    for c_ in [int(k * 2.0 / mpp) for k in range(3)]: h[:, max(0, c_ - 2):c_ + 2] += 0.35
    for r_ in [int(N - k * 1.5 / mpp) for k in range(4)]: h[max(0, r_ - 2):r_ + 2, :] += 0.35
    _rivets(h, [int(N - 0.75 / mpp)], [], N, mpp, pitch=0.12, amp=0.6)
    h += 0.06 * _noise(N, 48, 6)
    out["vc_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.5)
    out["vc_orm"] = _orm(0.6 + 0.2 * _noise(512, 20, 7), 0.15)
    # 髒污（乘在頂點色上）——3：電影劇照比對後加重（v0.40 平均 241、標準差 4.5，看不出來）：乘法範圍 0.55–1.0（yamato.json grime.vcMin）。
    #   垂直流痕 240 條（長 0.4–3.3 m、寬 0.05–0.2 m，帶鏽的約 2 成）、底部 1 m 往下漸暗（甲板積水線）、低頻斑駁、鏽點 sRGB 118,66,35 約 2%。
    #   這張平鋪在 6 m 上；朝上的面（UV1 放大 6 倍）只剩柔和的大塊斑駁，不會出現直條。
    vmin = P.get("grime", {}).get("vcMin", 0.55); g = np.ones((N, N, 3), np.float32); rs = np.random.RandomState(8)
    Sx = np.zeros((N, N), np.float32); Rx = np.zeros((N, N), np.float32)
    for _ in range(240):
        x0 = rs.randint(0, N); y0 = rs.randint(0, N); ln = rs.randint(60, 560); w = rs.randint(2, 18); a = rs.uniform(0.1, 0.42)
        ys = np.arange(y0, y0 + ln) % N; t = (np.arange(ln) / ln); fall = (1 - t) ** 1.4 * (0.65 + 0.35 * np.sin(t * 11 + rs.rand() * 6) ** 2)
        prof = np.hanning(2 * w + 3)[1:-1]; xs = (np.arange(x0 - w, x0 + w + 1)) % N
        tgt = Rx if rs.rand() < 0.18 else Sx
        tgt[np.ix_(ys, xs)] = np.maximum(tgt[np.ix_(ys, xs)], a * fall[:, None] * prof[None, :])
    Sx, Rx = _blur(Sx, 1.5), _blur(Rx, 1.5)
    blot = _noise(N, 12, 9) * 0.6 + _noise(N, 40, 10) * 0.4
    base = 1.0 - (1 - vmin) * 0.35 * np.clip((blot - 0.35) / 0.65, 0, 1)                      # 斑駁（最多 −16%）
    base *= 1.0 - 0.12 * np.clip(1 - (N - np.arange(N)[:, None]) / (N / 6.0), 0, 1)           # 平鋪底部（每 6 m 一次，牆腳）略暗
    m_ = np.clip(base * (1 - Sx) * (1 - 0.5 * Rx), vmin, 1.0)
    rc = np.array([118, 66, 35], np.float32) / 255 / 0.47                                          # 鏽色（相對灰漆 0.47）
    rr = np.clip(Rx * 0.9, 0, 0.45)[..., None]
    g = m_[..., None] * ((1 - rr) + rr * rc[None, None, :])
    sp = (_noise(N, 256, 11) > 0.95) & (_noise(N, 64, 12) > 0.6)                                   # 鏽點
    g[sp] = g[sp] * 0.5 + 0.5 * rc * 0.75
    g = np.clip(g, vmin * 0.9, 1.0)
    out["vc_grime"] = Image.fromarray(np.clip(g * 255, 0, 255).astype(np.uint8))
    deckS_tiles(out); canvas_tiles(out)
    for k, im in out.items():
        pth = os.path.join(TEXD, "_yamato_c_%s.png" % k); im.save(pth); CT[k] = pth
def deckS_tiles(out):
    """艦首：近景艦艏鋼甲板（大和ミュージアム 1/10 模型與 1942 武藏照片：錨甲板是菱形防滑紋鋼板，不是木甲板）。
    一塊平鋪＝沿 z 6.4 m × 沿 x 2.4 m（Alexpl 平面圖的甲板鋼板縫：橫縫約每 6.3 m、縱縫約每 2.4 m）。
    法線：防滑紋＝每 32 mm 一個長 26 mm、寬 8 mm 的凸粒，±45° 交錯（菱形花紋鋼板）；板縫焊道；少量凹痕。
    色：灰漆磨耗（凸粒頂磨亮、凹處積污）、板塊色差 ±5%、鏽點；粗糙度：凸粒頂 0.45、凹處 0.75。"""
    Lz, Lx = TILE["deckS"]; NZ, NX = 2048, 768; mpp = Lz / NZ                      # 3.125 mm/px（兩向相同）
    yy, xx = np.mgrid[0:NX, 0:NZ].astype(np.float32); u = xx * mpp; v = (NX - yy) * mpp   # u 沿 z、v 沿 x（公尺）
    pt = 0.032; iu = np.floor(u / pt); iv = np.floor(v / pt); fu = (u / pt - iu) - 0.5; fv = (v / pt - iv) - 0.5
    sgn = np.where((iu + iv) % 2 == 0, 1.0, -1.0); c45 = 0.7071
    a_ = (fu + sgn * fv) * c45; b_ = (fu - sgn * fv) * c45                      # 旋轉 ±45°
    lug = np.clip(1 - ((a_ / 0.41) ** 2 + (b_ / 0.125) ** 2), 0, 1) ** 0.6     # 凸粒（長 26 mm、寬 8 mm）
    h = 0.55 * lug
    sz = (u % Lz); sx = (v % 1.2)                                               # 板縫：橫縫每 6.4 m（平鋪邊）、縱縫每 1.2 m（平鋪內再分一道）
    dz_ = np.minimum(sz, Lz - sz); dx_ = np.minimum(sx, 1.2 - sx)
    weld = np.clip(1 - np.minimum(dz_, dx_) / 0.009, 0, 1)
    h = np.where(np.minimum(dz_, dx_) < 0.02, 0.0, h) + 0.35 * weld              # 焊道兩側 2 cm 沒有凸粒
    rs = np.random.RandomState(21); dent = np.zeros_like(h)
    for _ in range(40):                                                          # 凹痕（錨鏈拖過、落物）
        cz, cx, r = rs.uniform(0, Lz), rs.uniform(0, Lx), rs.uniform(0.05, 0.25)
        dent += 0.25 * np.exp(-(((u - cz) ** 2 + (v - cx) ** 2) / (r * r)))
    h -= dent
    out["deckS_nrm"] = _nrm_from_h(_blur(h, 0.6), 3.0)
    # 色（乘在頂點色上，1.0＝原色）：凸粒頂磨亮、凹處積污、板塊色差、錨鏈走道（x 約 ±5）磨亮與鏽、鏽點
    pid = np.floor(u / Lz) + 7 * np.floor(v / 1.2); hsh = (np.sin(pid * 12.9898) * 43758.5453) % 1.0
    m = 0.92 + 0.05 * (hsh - 0.5) + 0.12 * (lug - 0.35)
    blot = np.asarray(Image.fromarray((rs.rand(12, 32) * 255).astype(np.uint8)).resize((NZ, NX), Image.BICUBIC)).astype(np.float32) / 255
    m *= 0.96 + 0.06 * blot
    col = np.dstack([m, m, m * 1.01])
    rc = np.array([118, 66, 35], np.float32) / 255 / 0.41
    sp = (rs.rand(NX, NZ) > 0.9993); sp = _blur(sp.astype(np.float32), 2.5) > 0.02
    col[sp] = col[sp] * 0.45 + 0.55 * rc * 0.8
    col = np.clip(col, 0.5, 1.15) / 1.15
    out["deckS_col"] = Image.fromarray((col * 255).astype(np.uint8)).resize((1024, 384), Image.LANCZOS)
    r_ = 0.74 - 0.28 * lug + 0.05 * blot
    out["deckS_orm"] = _orm(np.asarray(Image.fromarray((np.clip(r_, 0, 1) * 255).astype(np.uint8)).resize((1024, 384), Image.BILINEAR)).astype(np.float32) / 255, 0.0)
def canvas_tiles(out):
    """砲衣帆布平鋪（1.2 m 見方）：帆布織紋（約 4 mm 經緯）＋細皺褶（低頻斜向）＋少量污點；粗糙度 0.86–0.95。"""
    N = 1024; mpp = TILE["canvasB"] / N; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); u = xx * mpp; v = yy * mpp
    wv = 0.25 * (np.sin(2 * np.pi * u / 0.004) * np.sign(np.sin(2 * np.pi * v / 0.008)) + np.sin(2 * np.pi * v / 0.004) * np.sign(np.sin(2 * np.pi * u / 0.008)))
    cr = 0.0
    rs = np.random.RandomState(7)
    for k in range(9):   # 斜向細皺褶（可平鋪：整數週期）
        a_, b_ = rs.randint(1, 5), rs.randint(-4, 5); ph = rs.uniform(0, 6.28)
        cr = cr + (0.9 / (k + 1)) * np.sin(2 * np.pi * (a_ * u + b_ * v) / TILE["canvasB"] + ph) ** 3
    h = 0.35 * wv + 1.6 * cr + 0.6 * _blur(_noise(N, 24, 3), 2)
    out["canvasB_nrm"] = _nrm_from_h(h, 0.9)
    r_ = 0.9 + 0.04 * (_noise(N, 16, 5) - 0.5)
    out["canvasB_orm"] = _orm(np.asarray(Image.fromarray((np.clip(r_, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.BILINEAR)).astype(np.float32) / 255, 0.0)

# ---------------- 整船貼圖（甲板、舷側） ----------------
DK0, DK1, DK2 = (150, 141, 114), (96, 88, 68), (108, 99, 78)   # 1945 狀態：偏灰暗的卡其木甲板（線圖俯視取樣約 154,146,120）
def tex_deck(s, path, W=4096, Hh=1024):
    """木甲板與鋼甲板（俯視投影）：木條、鋼板接縫、錨鏈走道、飛機軌道、污漬，最後乘上烘好的甲板陰影 s.deck_ao。"""
    halfDeck, M_S, S_S, Sn = s.halfDeck, s.M_S, s.S_S, s.Sn
    img = Image.new("RGB", (W, Hh), DK0); dr = ImageDraw.Draw(img); rnd = random.Random(3)
    px = lambda z, x: ((z - Z0) / L * W, (1 - (x + 20) / 40) * Hh)
    pw = 0.36; n = int(40 / pw)
    for i in range(n):   # 木條：每條色差、錯開的端接縫
        x0 = -20 + i * pw; base = rnd.uniform(0.9, 1.08)
        z = Z0; off = rnd.uniform(0, 8)
        while z < -Z0:
            ln = rnd.uniform(6.0, 9.0); k = base * rnd.uniform(0.95, 1.05)
            c = tuple(int(v * k) for v in DK0)
            a, b = px(z + off * 0, x0), px(z + ln, x0 + pw)
            dr.rectangle([a[0], b[1], b[0], a[1]], fill=c)
            dr.line([px(z, x0), px(z, x0 + pw)], fill=DK1, width=1)
            z += ln
        dr.line([px(Z0, x0), px(-Z0, x0)], fill=DK2, width=1)
    steel = (104, 108, 110); steel2 = (88, 92, 94)
    # 鋼質區：艦艏錨甲板、主砲座周圍、艦艉飛機甲板（含軌道）
    def poly_steel(zs, xs_):
        dr.polygon([px(z, x) for z, x in zip(zs, xs_)], fill=steel)
    zE_, zC_ = P["bow"]["steelZ"]   # 艦首：艦艏鋼甲板與木甲板分界＝舷側 z −84.5、中線 −86.5 的 V 形（Alexpl 平面；1/10 模型中線往前凸）
    xs_ = [-20 + i * 0.5 for i in range(81)]
    dr.polygon([px(Z0 - 1, -20), px(Z0 - 1, 20)] + [px(zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0), x) for x in xs_[::-1]], fill=steel)
    for sg in (-1, 1):   # 艦首：錨鏈走道（錨鏈拖磨的鋼板帶）：甲板口 → 制鎖器 → 揚錨機（Alexpl 鏈道 x ±4.6…5.4）
        ch = P["bow"]["chain"] + [[P["bow"]["gypsy"][0], P["bow"]["gypsy"][1] + 0.8]]
        dr.polygon([px(z, sg * (x + 0.6)) for z, x in ch] + [px(z, sg * (x - 0.6)) for z, x in ch[::-1]], fill=steel2)
    for z in [-128.5 + 6.35 * k for k in range(8)]:   # 鋼板接縫：橫縫約每 6.35 m、縱縫每 2.4 m（Alexpl 平面）
        if z < zE_: dr.line([px(z, -halfDeck(z)), px(z, halfDeck(z))], fill=(92, 96, 98), width=1)
    for x in [-14.4 + 2.4 * k for k in range(13)]:
        dr.line([px(Z0 + 0.5, x), px(zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0), x)], fill=(94, 98, 100), width=1)
    for t in P["main"] + P["sec"]:
        r = (M_S if t in P["main"] else S_S)["barbR"] + 1.2; a, b = px(t["z"] - r, -r), px(t["z"] + r, r)
        dr.ellipse([a[0], b[1], b[0], a[1]], fill=steel2)
    zz = [69.4 + i * 0.5 for i in range(int((-Z0 - 69.4) * 2))]   # 三號砲塔後方起為鋼甲板（線圖）
    dr.polygon([px(z, halfDeck(z) + 0.5) for z in zz] + [px(z, -halfDeck(z) - 0.5) for z in zz[::-1]], fill=steel)
    if Sn.get("rails"):   # 第 5 輪：飛機甲板依 Alexpl 平面描線——紅褐色長條（中有一條軌）、搬運軌道（黑色雙軌）、轉車台
        for (za_, xa_), (zb_, xb_), wd_ in Sn.get("strips", []):
            a_ = math.atan2(xb_ - xa_, zb_ - za_); nx_, nz_ = math.cos(a_) * wd_ / 2, -math.sin(a_) * wd_ / 2
            dr.polygon([px(za_ + nz_, xa_ + nx_), px(zb_ + nz_, xb_ + nx_), px(zb_ - nz_, xb_ - nx_), px(za_ - nz_, xa_ - nx_)], fill=(112, 72, 58))
            dr.line([px(za_, xa_), px(zb_, xb_)], fill=(46, 40, 38), width=3)
        for z0_, x0_, z1_, x1_ in Sn["rails"]: dr.line([px(z0_, x0_), px(z1_, x1_)], fill=(36, 37, 38), width=3)
        for z_, x_, r_ in Sn.get("turntables", []):
            a, b = px(z_ - r_ - 0.1, x_ - r_ - 0.1), px(z_ + r_ + 0.1, x_ + r_ + 0.1); dr.ellipse([a[0], b[1], b[0], a[1]], fill=(70, 72, 74))
        for z in range(70, 128, 4): dr.line([px(z, -halfDeck(z) + 0.6), px(z, halfDeck(z) - 0.6)], fill=(92, 96, 98), width=1)   # 鋼板橫縫
        for x in range(-12, 13, 2): dr.line([px(70, x), px(-Z0 - 1, x)], fill=(94, 98, 100), width=1)                              # 鋼板縱縫
    else:
        for x in (-1.2, 1.2):   # 飛機搬運軌道
            dr.line([px(P["hull"].get("railZ0", P["hull"]["stepZ"]) + 2, x), px(-Z0 - 4, x)], fill=(40, 40, 42), width=3)
        for sg in (-1, 1):
            dr.line([px(96, sg * 1.2), px(110, sg * Sn["catX"])], fill=(40, 40, 42), width=3)
        for z in range(80, 128, 4): dr.line([px(z, -8), px(z, 8)], fill=(80, 84, 86), width=1)
    # 甲板邊緣排水溝（深色細線）
    for sg in (-1, 1):
        dr.line([px(z, sg * (halfDeck(z) - 0.25)) for z in [Z0 + i for i in range(int(L) + 1)]], fill=(70, 70, 70), width=3)
    rn = random.Random(9)   # 木甲板釘孔列（每 1.2 m 一排橫樑位置的小黑點）、上層結構周圍的污漬
    for z in [Z0 + 30 + i * 1.2 for i in range(int((L - 60) / 1.2))]:
        if P["hull"].get("railZ0", P["hull"]["stepZ"]) < z: break
        for x in [-19 + k * 0.36 for k in range(106)]:
            if abs(x) < halfDeck(z) - 0.6 and rn.random() < 0.8 and z > zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0):   # 艦首：鋼甲板區不畫木釘孔
                a = px(z, x + 0.18); dr.point((a[0], a[1]), fill=DK2)
    ov = Image.new("RGBA", (W, Hh), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for _ in range(260):
        z = rn.uniform(-60, 75); x = rn.uniform(-15, 15); r = rn.uniform(0.6, 2.5); a, b = px(z - r, x - r), px(z + r, x + r)
        od.ellipse([a[0], b[1], b[0], a[1]], fill=(70, 60, 50, rn.randint(10, 35)))
    img = Image.alpha_composite(img.convert("RGBA"), ov.filter(ImageFilter.GaussianBlur(3))).convert("RGB"); dr = ImageDraw.Draw(img)
    img = img.filter(ImageFilter.GaussianBlur(0.5))
    noise = Image.effect_noise((W // 2, Hh // 2), 30).resize((W, Hh)).convert("RGB")
    img = Image.blend(img, noise, 0.05)
    # 低頻明暗（磨損走道、日曬不均）＋烘焙的甲板 AO（砲塔、上層結構、機砲座周圍的接觸陰影）
    a = np.asarray(img).astype(np.float32)
    lf = np.asarray(Image.effect_noise((64, 16), 60).resize((W, Hh), Image.BICUBIC)).astype(np.float32) / 255.0
    a *= (0.94 + 0.12 * lf)[..., None]
    ao_ = np.asarray(Image.fromarray((s.deck_ao * 255).astype(np.uint8)).resize((W, Hh), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255.0
    a *= ao_[..., None]
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path)
def hull_side(s, W=4096, Hh=512, cine=False, seed=5):
    """舷側（側視投影）：灰漆、水線帶、紅色船底、舷窗、吃水標、鏽痕。"""
    deckY, ZA, YA, PROWS = s.deckY, s.ZA, s.YA, s.PROWS
    img = Image.new("RGB", (W, Hh)); dr = ImageDraw.Draw(img); rnd = random.Random(seed)
    py = lambda y: (1 - (y + 11) / 23) * Hh; pz = lambda z: (z - Z0) / L * W
    grey = (122, 128, 132)
    dr.rectangle([0, 0, W, py(0.9)], fill=grey)
    RT = P.get("grime", {}).get("redTop", -0.7)   # 3：紅色船底上緣（v0.40 −0.7；劇照比對：水線露出粉紅帶 → 下移到水面下 2.6 m（浪谷也不露），中間是黑色水線帶）
    dr.rectangle([0, py(0.9), W, py(RT)], fill=(30, 30, 32))               # 水線帶（黑）
    dr.rectangle([0, py(RT), W, Hh], fill=(118, 44, 38))                    # 水線下防污漆（紅）
    if cine:   # 3：近景：列板縫每 2.4 m、對接縫每 9.6 m 且相鄰列板錯開 4.8 m（與法線貼圖一致；淡色線，只補遠一點時法線看不到的部分）
        for k in range(6):
            y0_, y1_ = 2.4 * k, 2.4 * (k + 1)
            for i in range(int(L / 9.6) + 2):
                z = (k % 2) * 4.8 + i * 9.6 + (Z0 // 9.6) * 9.6; dr.line([(pz(z), py(min(y1_, 13))), (pz(z), py(max(y0_, 1.2)))], fill=(116, 122, 126), width=1)
            if 1.2 < y1_ < 13: dr.line([(0, py(y1_)), (W, py(y1_))], fill=(115, 121, 125), width=1)
    else:
        for i in range(int(L / 2.2)):   # 船殼板接縫
            z = Z0 + i * 2.2; dr.line([(pz(z), py(13)), (pz(z), py(1.2))], fill=(113, 119, 123), width=1)
        for y in (3.2, 6.0): dr.line([(0, py(y)), (W, py(y))], fill=(113, 119, 123), width=1)
    B_ = P["hull"]["belt"]   # 舷側裝甲帶：稍深的一條
    dr.rectangle([pz(B_["z0"]), py(B_["y1"]), pz(B_["z1"]), py(0.9)], fill=(115, 121, 125))
    for dy_, z0, z1, stp in PROWS:
        z = z0
        while z < z1:
            if rnd.random() > 0.12 and not cine:   # 近景模型的舷窗是實體幾何（含眉板），貼圖不畫
                x, y = pz(z), py(deckY(z) + dy_); dr.ellipse([x - 3.2, y - 3.2, x + 3.2, y + 3.2], fill=(80, 86, 90)); dr.ellipse([x - 2.2, y - 2.2, x + 2.2, y + 2.2], fill=(28, 30, 32))
            z += stp
    # 吃水標記（艦艏、艦艉，白色刻度：每 1 m 一格）
    for zm in (P["bow"]["draftZ"], 125.5):   # 艦首：艏吃水標移到 z −121（Alexpl；v0.40 在 −127.5＝艏柱前方，水線下沒有船體）
        for yy in range(-10, 1):
            y = py(yy); x = pz(zm); dr.rectangle([x - 3, y - 2, x + 3, y + 2], fill=(205, 205, 200))
            if yy % 2 == 0: dr.rectangle([x + 5, y - 2, x + 9, y + 2], fill=(205, 205, 200))
    # 舷側排水口（甲板下緣）、舷窗上方雨眉
    for i in range(int(L / 6)):
        z = Z0 + 4 + i * 6; dr.rectangle([pz(z) - 2, py(deckY(z) - 0.4), pz(z) + 2, py(deckY(z) - 0.7)], fill=(40, 42, 44))   # 隨舷弧
    for dy_, z0, z1, stp in PROWS:
        dr.line([(pz(z), py(deckY(z) + dy_ + 0.35)) for z in [z0 + (z1 - z0) * k / 24 for k in range(25)]], fill=(109, 115, 119), width=1)
    ov = Image.new("RGBA", (W, Hh), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for z in (ZA,):   # 錨鏈孔下方鏽痕（艦首：隨新錨鏈孔位置）
        for k in range(6): od.line([(pz(z) + k * 2 - 5, py(YA - 1.0)), (pz(z) + k * 2 - 5 + rnd.uniform(-2, 2), py(rnd.uniform(YA - 5.5, YA - 3.5)))], fill=(90, 58, 38, 90), width=2)
    for i in range(int(L / 6)):   # 排水口下方水漬
        z = Z0 + 4 + i * 6; od.line([(pz(z), py(deckY(z) - 0.7)), (pz(z), py(deckY(z) - rnd.uniform(2.3, 4.6)))], fill=(60, 58, 52, 40), width=2)
    for _ in range(160):   # 鏽痕與水漬
        z = rnd.uniform(Z0, -Z0); y = rnd.uniform(2, 9); od.line([(pz(z), py(y)), (pz(z) + rnd.uniform(-2, 2), py(y - rnd.uniform(1, 4)))], fill=(70, 55, 45, rnd.randint(20, 60)), width=rnd.randint(1, 3))
    if cine:   # 近景：水線汙漬帶、藤壺／海藻帶（水線下 0.2–1.6 m）、錨鏈孔與排水口較長的鏽流、艦艏浪花磨損
        for _ in range(900):
            z = rnd.uniform(Z0, -Z0); y = rnd.uniform(-1.8, -0.5); r = rnd.uniform(0.8, 3.0)
            od.ellipse([pz(z) - r, py(y) - r * 0.6, pz(z) + r, py(y) + r * 0.6], fill=(rnd.randint(40, 70), rnd.randint(52, 70), rnd.randint(30, 44), rnd.randint(40, 110)))
        for _ in range(500):
            z = rnd.uniform(Z0, -Z0); od.line([(pz(z), py(1.6)), (pz(z) + rnd.uniform(-1, 1), py(rnd.uniform(0.4, 1.0)))], fill=(70, 66, 58, rnd.randint(30, 80)), width=rnd.randint(1, 3))
        for i in range(int(L / 6)):
            z = Z0 + 4 + i * 6
            if rnd.random() < 0.5: od.line([(pz(z) + 1, py(deckY(z) - 0.7)), (pz(z) + rnd.uniform(-2, 2), py(deckY(z) - rnd.uniform(3.1, 6.1)))], fill=(104, 64, 40, rnd.randint(40, 90)), width=2)
        for zc in (ZA,):
            for k in range(14): od.line([(pz(zc) + rnd.uniform(-9, 9), py(YA - 1.0)), (pz(zc) + rnd.uniform(-12, 12), py(rnd.uniform(YA - 7.0, YA - 4.5)))], fill=(96, 56, 34, 110), width=rnd.randint(2, 4))
    img = Image.alpha_composite(img.convert("RGBA"), ov.filter(ImageFilter.GaussianBlur(1))).convert("RGB")
    if cine: img = hull_grime(s, img, W, Hh, py, pz, seed)
    return img
def hull_grime(s, img, W, Hh, py, pz, seed):
    """3：近景舷側髒污（乘法 0.55–1.0）：水線上方深色帶、板塊色差 ±6%、舷窗／排水口／錨鏈孔／舷梯下方垂直流痕（長 2–6 m、寬 0.2–0.6 m）、
    鏽點與鏽流（sRGB 118,66,35，約 2%）。左右舷用不同亂數種子。電影劇照比對：陰面 p90/p10 目標 ≥2.5。"""
    deckY, ZA, YA, PROWS = s.deckY, s.ZA, s.YA, s.PROWS
    G = P.get("grime", {}); rs = np.random.RandomState(seed + 100); a = np.asarray(img).astype(np.float32)
    ppm_z, ppm_y = W / L, Hh / 23.0; rows = np.arange(Hh)[:, None]; yv = 12 - (rows + 0.5) / Hh * 23   # 每列的 y（公尺）
    M = np.ones((Hh, W), np.float32)
    db0, db1, dk = G.get("darkBand", [0.9, 2.4, 0.72])            # 水線上方深色帶（往上漸淡）
    M *= np.where((yv > db0) & (yv < db1), dk + (1 - dk) * np.clip((yv - db0) / (db1 - db0), 0, 1) ** 1.5, 1.0)
    zz = Z0 + (np.arange(W)[None, :] + 0.5) / W * L                # 每欄的 z
    sk = np.floor(np.clip(yv, 0, 20) / 2.4); pid = np.floor((zz - (sk % 2) * 4.8) / 9.6)   # 板塊色差
    hsh = np.sin(pid * 12.9898 + sk * 78.233 + seed * 3.1) * 43758.5453; M *= np.where(yv > 0.9, 1 + 0.12 * ((hsh - np.floor(hsh)) - 0.5), 1.0)
    mot = np.asarray(Image.fromarray((rs.rand(12, 96) * 255).astype(np.uint8)).resize((W, Hh), Image.BICUBIC)).astype(np.float32) / 255   # 大塊斑駁（日曬／補漆不均）
    M *= np.where(yv > 0.9, 0.84 + 0.2 * mot, 1.0)
    S = np.zeros((Hh, W), np.float32); R = np.zeros((Hh, W), np.float32)
    def streak(z, ytop, ln, wd, k, rust=False):
        x0 = int(pz(z)); w2 = max(1, int(wd * ppm_z / 2)); r0, r1 = int(py(ytop)), int(py(ytop - ln))
        r0, r1 = max(0, r0), min(Hh, r1)
        if r1 <= r0 or x0 < 0 or x0 >= W: return
        t = (np.arange(r0, r1) - r0) / max(1, r1 - r0); f = (1 - t) ** 1.3 * (0.6 + 0.4 * np.sin(t * 9 + rs.rand() * 6) ** 2)
        xs = slice(max(0, x0 - w2), min(W, x0 + w2 + 1)); prof = np.hanning(xs.stop - xs.start + 2)[1:-1]
        (R if rust else S)[r0:r1, xs] = np.maximum((R if rust else S)[r0:r1, xs], (1 - k) * f[:, None] * prof[None, :])
    for dy_, z0, z1, stp in PROWS:                                 # 舷窗下方
        z = z0
        while z < z1:
            if rs.rand() < 0.55: streak(z + rs.uniform(-0.1, 0.1), deckY(z) + dy_ - 0.25, rs.uniform(1.5, 5.0), rs.uniform(0.15, 0.4), rs.uniform(0.55, 0.8), rs.rand() < 0.25)
            z += stp
    for i in range(int(L / 6)):                                    # 排水口下方（長、多半帶鏽）
        z = Z0 + 4 + i * 6; streak(z, deckY(z) - 0.7, rs.uniform(2.5, 6.0), rs.uniform(0.25, 0.6), rs.uniform(0.55, 0.8), rs.rand() < 0.6)
    for _ in range(G.get("streaks", 1400)):                        # 一般水痕（細、淡）
        z = rs.uniform(Z0 + 3, -Z0 - 3); yt = rs.uniform(2.0, deckY(z) - 0.3); streak(z, yt, rs.uniform(1.0, 4.0), rs.uniform(0.08, 0.3), rs.uniform(0.75, 0.92), rs.rand() < 0.15)
    for dz in np.linspace(-1.6, 1.6, 9): streak(ZA + dz, YA - 0.9, rs.uniform(3.0, 6.5), 0.4, 0.55, True)   # 錨鏈孔下方鏽流
    for zl in (-8.0, 40.0):                                        # 舷梯收置處
        for dz in np.linspace(-4.5, 4.5, 7): streak(zl + dz, 5.0, rs.uniform(1.5, 3.5), 0.3, 0.7, True)
    S = gaussian_blur_np(S, 1.2); R = gaussian_blur_np(R, 1.2)
    M *= 1 - S
    a *= M[..., None]
    rc = np.array([118, 66, 35], np.float32); rr = np.clip(R * 1.6, 0, 0.85)[..., None]; a = a * (1 - rr) + rc * (0.55 + 0.45 * (1 - rr)) * rr
    nsp = int(G.get("rust", 0.02) * W * Hh / 60)                     # 鏽點（甲板邊、水線附近較多）
    for _ in range(nsp):
        yy = rs.choice([rs.uniform(0.9, 3.0), rs.uniform(3, 12)], p=None); z = rs.uniform(Z0, -Z0)
        cy_, cx_ = int(py(yy)), int(pz(z)); r_ = rs.randint(1, 4)
        if 0 <= cy_ < Hh and 0 <= cx_ < W and yy < deckY(z): a[max(0, cy_ - r_):cy_ + r_, max(0, cx_ - r_):cx_ + r_] = a[max(0, cy_ - r_):cy_ + r_, max(0, cx_ - r_):cx_ + r_] * 0.4 + rc * 0.6
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def gaussian_blur_np(a, r):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a, r)
def tex_hull(s, path, W=4096, Hh=512, cine=False):
    if cine:   # 3：近景：左右舷各一半（上半＝左舷、下半＝右舷；uv_of 依面法線分）
        im = Image.new("RGB", (W, Hh * 2)); im.paste(hull_side(s, W, Hh, True, 7), (0, 0)); im.paste(hull_side(s, W, Hh, True, 5), (0, Hh)); im.save(path)
    else: hull_side(s, W, Hh, False).save(path)
def paint(s):
    """畫整船的兩張貼圖（甲板、舷側）並接上材質。s 要有：deckY、halfDeck（甲板高與半寬）、PROWS（舷窗列）、ZA、YA（錨鏈孔）、M_S、S_S（砲塔）、Sn（艦艉）、deck_ao。"""
    TP_D = os.path.join(TEXD, "_yamato_deck.png"); TP_H = os.path.join(TEXD, "_yamato_c_hull.png" if CINE else "_yamato_hull.png")
    tex_deck(s, TP_D); tex_hull(s, TP_H, Hh=1024 if CINE else 512, cine=CINE)
    for nm, pth in (("deck", TP_D), ("hull", TP_H)):
        mat(nm); bi = bpy.data.images[nm]; bi.filepath = pth; bi.source = "FILE"; bi.reload()
