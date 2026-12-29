"""船殼樣板：站位表 → 放樣的船殼。一艘船只給數字（params.json 的 stations 與 hull），這個檔不寫任何一艘船的數字。

先算出每個高度的半寬 hb(z, y)，再沿船長放樣。可選的模組，參數裡沒寫就沒有：
  bow     艏柱外飄、圓鈍、沿船長抹平（沒寫就是單純的外飄曲線）
  bulb    球鼻：和船殼圓滑相接
  portholes 舷窗列
  belt    舷側裝甲帶的微凹　　bulge　防雷突出部　　foredeck　艏甲板的鋼板區
艉形由最後幾個站位決定：越縮越窄是巡洋艦艉；最後一站留寬度就是平艉，會自動封口。
座標：x 右舷、y 上（0＝水線）、z 往艦艉（艦艏在 −z）。每一格的意思在 docs/howto/models/format.md。
"""
import bmesh, math, random
from types import SimpleNamespace
from mathutils import Vector
from lib.geom import box, cyl, revolve
from lib.session import B, Gm, P, srgb


def pchip(xs, ys):
    n = len(xs); h = [xs[i + 1] - xs[i] for i in range(n - 1)]; dl = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n; m[0] = dl[0]; m[-1] = dl[-1]
    for i in range(1, n - 1):
        if dl[i - 1] * dl[i] <= 0: m[i] = 0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i])
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(n - 1) if xs[k] <= x); t = (x - xs[i]) / h[i]
        return (ys[i] * (2 * t ** 3 - 3 * t * t + 1) + h[i] * m[i] * (t ** 3 - 2 * t * t + t) + ys[i + 1] * (-2 * t ** 3 + 3 * t * t) + h[i] * m[i + 1] * (t ** 3 - t * t))
    return f


def defaults(H, ST):
    """沒寫的格子補預設值；位置照船長的比例、艏柱水線點由龍骨高算，站位表換了就跟著換。"""
    ZS = [s["z"] for s in ST]
    L = ZS[-1] - ZS[0]; at = lambda k: ZS[0] + k * L; bow = H.get("bow") or {}
    cross = next((a["z"] + (b["z"] - a["z"]) * a["keelY"] / (a["keelY"] - b["keelY"]) for a, b in zip(ST, ST[1:]) if a["keelY"] > 0 >= b["keelY"]), ZS[0])
    zWL = bow.get("zWL", cross); BF = {"zWL": zWL, "stemTo": at(0.08), "to": at(0.13), "dp": 0.0, "rt": 0.0, "re": 1.0, "ry0": 1.0, "ry": 9.3, "sg": 0.0, "sl": 1.6, "zf1": at(0.105), **bow}
    Bb = H.get("bulb"); Bb = Bb and {"nose": 5.5, "up": 1.45, "down": 0.62, "wide": 0.9, "join": zWL + 0.2, "neck": [Bb["z0"] + 0.95, max(zWL + 0.1, Bb["z0"] + 1.5), Bb["z0"] + 0.6 * (Bb["z1"] - Bb["z0"]), -0.15], **Bb}
    if Bb and not Bb["z0"] < Bb["neck"][0] < Bb["neck"][1] < Bb["neck"][2] <= Bb["z1"]: raise SystemExit("球鼻的 neck 要在 z0 和 z1 之間、由前往後排")
    SP = H.get("spacing") or {"game": {"bow": [[at(0.14), 1.4]], "mid": 2.4, "stern": [[at(0.88), 1.4]]}, "close": {"bow": [[at(0.05), 0.35], [at(0.215), 0.7]], "mid": 2.4, "stern": [[at(0.88), 1.4]]}}
    return BF, Bb, SP


def hull(close=False):
    """回傳一艘船的船形：FD 甲板半寬、FW 水線半寬、FY 甲板高、FK 龍骨高（都是 z 的函式）、hb(z, y) 半寬、stem_z(y) 艏柱位置，
    以及把網格做出來的 body(mb, foredeck)、bulb(mb, cap)。"""
    H, ST = P["hull"], P["stations"]; ZS = [s["z"] for s in ST]
    FD, FW, FY, FK, FF, FN = [pchip(ZS, [s.get(k, d) for s in ST]) for k, d in (("deck", 0.0), ("wl", 0.0), ("deckY", 0.0), ("keelY", 0.0), ("flat", 0.0), ("n", 2.0))]
    BF, Bb, SP = defaults(H, ST); SP = SP["close" if close else "game"]; Lb_ = Bb["z1"] - Bb["z0"] if Bb else 0.0; Bt = H.get("belt"); Bu = H.get("bulge"); SD = H.get("foredeck")
    STEM_P = 1.0 + 0.9 * (1.0 - 0.06)   # 艏柱在水線上的站（W＝0）的外飄指數＝FP 後一站的極限值（兩邊在 FP 連續）
    # 艦首做圓鈍的三件事（大和照 1/10 模型調的，別的船沒寫 bow 就不做）：
    #  a) 外飄指數加成 dp（艏柱水線點以前全量、往後到 zf1 平滑歸零）：中段截面收細、近甲板才外飄；艏柱水線點前後的截面斜率也因此接得上，正面不會有兩道稜。
    #  b) 水平圓角：截面半寬 r 依高度 y 用 g_ρ(r)（r≪ρ 時 ≈√(2ρr)、r≫ρ 時 ≈r）放圓，ρ 由 ry0 的 0 漸增到艏柱頂 ry 的 rt。每個高度用同一個 ρ 正規化，所以甲板緣不動。
    #  c) 沿 z 的高斯平滑（寬度在艏柱處為 0、往後 sl 公尺漸增到 sg）：抹掉站位資料的折點，艏柱位置不動。
    # 只動水線以上、z＜to 的那一段。
    def _pz(z):
        f = min(1.0, max(0.0, (BF["zf1"] - z) / (BF["zf1"] - BF["zWL"]))); return BF["dp"] * f * f * (3 - 2 * f)
    def _rho(y):
        s = min(1.0, max(0.0, (y - BF["ry0"]) / (BF["ry"] - BF["ry0"]))); return BF["rt"] * (s * s * (3 - 2 * s)) ** BF["re"]
    def _gr(v, rho):
        if rho < 1e-3 or v <= 0: return max(v, 0.0)
        u = v / (2 * rho); return 2 * rho * math.sqrt(u * u + u * math.exp(-u))
    def _round(r, D, y, z):
        """水平圓角（同一高度 y 的 ρ 正規化：甲板緣 r＝D 不變）；z＞zf1 後 12 m 內淡出。"""
        f = min(1.0, max(0.0, (BF["zf1"] + 6 - z) / 12.0)); f = f * f * (3 - 2 * f); rr = _rho(y)
        if f <= 0 or rr < 1e-3: return r
        return r + f * (_gr(r, rr) * D / _gr(D, rr) - r)
    def hb_stem(D, Yd, K, y, z):
        """FP 前（艏柱在水線上，K＞0）的截面：同一條外飄曲線 r＝W'+(D−W')·(y/Yd)^p，W'＜0 取到 r(K)＝0（「虛擬負水線寬」，K→0 時 W'→0、與 FP 後連續）；
        p＝FP 後極限值＋外飄加成 _pz；再做水平圓角 _round。"""
        p = STEM_P + _pz(z)
        q = (min(K, 0.995 * Yd) / Yd) ** p; Wv = -D * q / (1.0 - q)
        r = max(0.0, Wv + (D - Wv) * min(1.0, y / max(Yd, 0.1)) ** p)
        return _round(r, D, y, z)
    def _zfp():
        lo, hi = ZS[0], BF["stemTo"]
        for _ in range(40):
            mid = (lo + hi) / 2
            if FK(mid) > 0: lo = mid
            else: hi = mid
        return (lo + hi) / 2
    Z_FP = _zfp(); W_FP = FW(Z_FP)   # 艏柱水線點（FK＝0）與該處水線寬的內插值（pchip 在 FP 不是 0，約 2 cm）
    # ---- 球鼻----
    def _rb(d):
        return Bb["r"] * (math.sin(min(1.0, d / Bb["nose"]) * math.pi / 2) ** 0.55) * (1 - 0.92 * max(0.0, (d - Bb["nose"]) / (Lb_ - Bb["nose"])) ** 1.4)
    def _ytop(z): return Bb["y"] + Bb["up"] * _rb(z - Bb["z0"])
    if Bb: ZA_N, ZB_N, ZC_N, YB_N = Bb["neck"]; _sa = (_ytop(ZA_N + 0.05) - _ytop(ZA_N - 0.05)) / 0.1
    def _neck_top(z):
        if z <= ZA_N or z >= ZC_N: return None
        if z <= ZB_N:   # Hermite：球鼻上緣（同斜率）→ 艏柱水線下（斜率 6，近垂直）
            h_ = ZB_N - ZA_N; t = (z - ZA_N) / h_; y0, y1 = _ytop(ZA_N), YB_N
            return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * h_ * _sa + (-2 * t ** 3 + 3 * t * t) * y1 + (t ** 3 - t * t) * h_ * 6.0
        f_ = (z - ZB_N) / (ZC_N - ZB_N); f_ = 1 - f_ * f_ * (3 - 2 * f_)
        return _ytop(z) + (YB_N - _ytop(z)) * f_
    def _sb(z): return 1.0 + Bb["down"] * (0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, (z - Bb["z0"] - 0.5) / 8.0))))
    def bulb_bot(z): return Bb["y"] - _rb(z - Bb["z0"]) * _sb(z)
    def bulb_hw(z, y):
        """球鼻在 (z, y) 的半寬（和 bulb() 的網格同一個參數化）。"""
        if not (Bb["z0"] < z < Bb["z1"]): return 0.0
        rb = _rb(z - Bb["z0"]); yc = Bb["y"]
        if rb < 1e-4: return 0.0
        if y <= yc:
            s_ = (yc - y) / (rb * _sb(z))
            return Bb["wide"] * rb * math.sqrt(1 - s_ * s_) if s_ < 1 else 0.0
        T_ = _neck_top(z); L_ = max(0.0, (T_ - _ytop(z)) if T_ is not None else 0.0)
        def yx(s_):
            w_ = s_ * s_ * (3 - 2 * s_); return yc + Bb["up"] * rb * s_ + L_ * w_ ** 1.5, Bb["wide"] * rb * math.sqrt(max(0.0, 1 - s_ * s_)) * (1 - 0.55 * w_ * L_ / (L_ + rb))
        if y >= yx(1.0)[0]: return 0.0
        lo, hi = 0.0, 1.0
        for _ in range(26):
            mid = (lo + hi) / 2
            if yx(mid)[0] < y: lo = mid
            else: hi = mid
        return yx((lo + hi) / 2)[1]
    def _smax(a, b, k):
        if k <= 1e-4: return max(a, b)
        h_ = max(k - abs(a - b), 0.0) / k; return max(a, b) + h_ * h_ * k / 4
    def hb0(z, y):
        """截面半寬（z 站、y 高），未平滑。"""
        D, W, Yd, K, F, n = FD(z), FW(z), FY(z), FK(z), FF(z), FN(z)
        if Z_FP <= z < Z_FP + 1.5: f_ = 1 - (z - Z_FP) / 1.5; W = max(0.0, W - W_FP * f_ * f_)   # 艏柱水線點的水線寬歸零（和 FP 前「虛擬負水線寬→0」的截面接上，C0）
        if y >= 0 and K > 0:
            return hb_stem(D, Yd, K, y, z) if y >= K else 0.0
        if y >= 0:
            t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06) + _pz(z)
            r = _round(W + (D - W) * t ** p, D, y, z)
        else:
            s = min(1.0, (-y) / max(-K, 0.1)) if K < 0 else 1.0
            r = F + (W - F) * max(0.0, 1 - s ** n) ** (1 / n) if y >= K else 0.0
            if Bb and ZJ_U - 1e-6 <= z < Bb["z1"]:   # 球鼻併入艦體（平滑聯集，圓角寬 0.4 m；接縫站往後 2 m 漸增、水線下 0.6 m 內淡出）
                kk = 0.4 * min(1.0, (z - ZJ_U) / 2.0); t_ = min(1.0, -y / 0.6); kk *= t_ * t_ * (3 - 2 * t_)
                r = _smax(r, bulb_hw(z, y), kk)
        if Bt and Bt["z0"] < z < Bt["z1"] and Bt["y0"] < y < Bt["y1"]:
            e = min(1.0, (z - Bt["z0"]) / 8, (Bt["z1"] - z) / 8); tt = (y - Bt["y0"]) / (Bt["y1"] - Bt["y0"])
            r -= Bt["depth"] * e * math.sin(math.pi * tt) ** 0.5
        if Bu and Bu["z0"] < z < Bu["z1"] and Bu["y0"] < y < Bu["y1"]:   # 防雷突出部：水線下舷側的微凸＋下緣折角
            e = min(1.0, (z - Bu["z0"]) / 14, (Bu["z1"] - z) / 14); tt = (y - Bu["y0"]) / (Bu["y1"] - Bu["y0"])
            r += Bu["depth"] * e * math.sin(math.pi * tt) ** 0.7
        return max(r, 0.0)
    _GH = ((-2.0201828704560856, 0.019953242059045913), (-0.9585724646138185, 0.39361932315224116), (0.0, 0.9453087204829419), (0.9585724646138185, 0.39361932315224116), (2.0201828704560856, 0.019953242059045913))
    _GHW = sum(w for _, w in _GH)
    def stem_zf(y):
        """艏柱（FK）在高度 y 的 z（二分法；高於艏端艏柱時回艏端）。"""
        if y >= FK(ZS[0]): return ZS[0]
        lo, hi = ZS[0], BF["stemTo"]
        for _ in range(36):
            mid = (lo + hi) / 2
            if FK(mid) > y: lo = mid
            else: hi = mid
        return (lo + hi) / 2
    def hb(z, y):
        """截面半寬。艦首（z＜to、水線以上）沿 z 做高斯平滑：寬度在艏柱處為 0、往後 BF["sl"] m 漸增到 BF["sg"]（5 點 Gauss–Hermite），甲板緣上下淡出。"""
        if z > BF["to"] or y < 0 or BF["sg"] <= 0: return hb0(z, y)
        zs = stem_zf(y); d = z - zs
        if d <= 0: return hb0(z, y)
        f = min(1.0, d / BF["sl"]); sg = BF["sg"] * f * f * (3 - 2 * f) * min(1.0, (BF["to"] - z) / 6.0)
        t_ = min(1.0, max(0.0, (y / max(FY(z), 0.1) - 0.72) / 0.28)); sg *= 1.0 - t_ * t_ * (3 - 2 * t_)   # 近甲板緣淡出：甲板緣半寬仍是 D（平面形狀不動）
        if sg < 1e-3: return hb0(z, y)
        acc = 0.0
        for u, w in _GH:
            zk = max(zs, z + sg * u); acc += w * hb0(zk, min(y, FY(zk)))
        return acc / _GHW
    def stem_z(y):
        """艏柱輪廓（站位龍骨高欄）在高度 y 的 z（由艦艏往後找第一個 K ≤ y 的位置）。"""
        z = ZS[0]
        while z < ZS[0] + 12 and FK(z) > y: z += 0.02
        return z
    # 站位：端部加密。間距在參數的 spacing：bow 由密到疏，比 z 小的用那一格；stern 比 z 大的用那一格；其他用 mid
    def _step(z):
        return next((s_ for lim, s_ in SP["bow"] if z < lim), None) or next((s_ for lim, s_ in SP["stern"] if z > lim), SP["mid"])
    zl = []
    for a, b in zip(ZS, ZS[1:]):
        st = _step(a); k = max(1, int(round((b - a) / st)))
        if b - a < 1.5 and st > 0.5: k = 1
        zl += [a + (b - a) * i / k for i in range(k)]
    zl.append(ZS[-1])
    NA_ = 20 if close else 10   # 水線以上每舷幾點（近景外飄曲面要平滑）
    NB_ = 20 if close else 14   # 水線以下每舷幾點（球鼻併入艦體後，截面要畫得出圓的球鼻）
    ZJ_U = min(z for z in zl if z > Bb["join"] + 1e-6) if Bb else None   # 球鼻併入艦體的第一站（前一站是艏柱水線點後第一個只有艦體 V 形的站）
    def keel_u(z):
        """水線下截面最低點：艦體龍骨與球鼻底取低者（球鼻併入的站）。"""
        K = FK(z); return min(K, bulb_bot(z)) if Bb and ZJ_U - 1e-6 <= z < Bb["z1"] else K
    def yset(K, Yd, z=None):
        # 艏柱水線點以前（K>0）的 NB_ 個「水線下」點全部收在艏柱點（合併掉），水線上 NA_ 點由 K 到甲板、底部略密（U 形圓角）。
        # 和 FP 後的站同樣是「NB_ 點水線下＋NA_ 點水線上」，K→0 時兩邊的點位連續。
        if K > 0: gm = 1.0 + 0.35 * min(1.0, K / 2.0); return [K] * NB_ + [K + (Yd - K) * (i / NA_) ** gm for i in range(1, NA_ + 1)]
        ys = [K * (0.5 + 0.5 * math.cos(math.pi * i / (NB_ - 1))) for i in range(NB_)]
        if Bb and z is not None and ZJ_U - 1e-6 <= z < BF["to"]:   # 球鼻併入的站依截面弧長取點（球鼻圓周均勻），到 to 以前 6 公尺漸回餘弦分布
            Ku = keel_u(z); M_ = 64; yy = [Ku * (1 - j / (M_ - 1)) for j in range(M_)]; xx = [hb0(z, y_) for y_ in yy]
            S_ = [0.0]
            for j in range(1, M_): S_.append(S_[-1] + math.hypot(xx[j] - xx[j - 1], yy[j] - yy[j - 1]))
            ya = []
            for i in range(NB_):
                u = i / (NB_ - 1); u = 0.75 * u + 0.25 * (0.5 - 0.5 * math.cos(math.pi * u)); st = u * S_[-1]
                j = max(1, min(M_ - 1, next((j for j in range(1, M_) if S_[j] >= st), M_ - 1))); f_ = (st - S_[j - 1]) / max(1e-9, S_[j] - S_[j - 1])
                ya.append(yy[j - 1] + (yy[j] - yy[j - 1]) * f_)
            ya[0], ya[-1] = Ku, 0.0
            b_ = min(1.0, max(0.0, (BF["to"] - z) / 6.0)); ys = [ya[i] * b_ + ys[i] * (1 - b_) for i in range(NB_)]
        return ys + [Yd * (i / NA_) for i in range(1, NA_ + 1)]

    def body(mb, foredeck=False):
        """船殼與甲板。foredeck：艏甲板的鋼板區另外切開、換成 deckS。"""
        rings = []
        for z in zl:
            K, Yd = FK(z), FY(z); cam = H["camber"]
            ys = yset(K, Yd, z)
            side = [(hb(z, y), y) for y in ys]
            D = side[-1][0]
            deck = [(D * (1 - i / 4), Yd + cam * (1 - (1 - i / 4) ** 2)) for i in range(1, 4)]
            pts = [(0.0, ys[0])] + side + deck + [(0.0, Yd + cam)]
            full = pts + [(-x, y) for x, y in pts[-2:0:-1]]
            rings.append([mb.v(x, y, z) for x, y in full])
        ns = len(side)
        for a, b in zip(rings, rings[1:]):
            n = len(a)
            for k in range(n):
                mb.f((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]), "deck" if ns <= k <= ns + 7 else "hull")
        mb.f(rings[0][::-1], "hull"); mb.f(rings[-1], "hull")
        if foredeck and SD: steel(mb)
        # 甲板段落差的垂直面改鋼材（不貼木紋）
        for f in mb.bm.faces:
            f.normal_update()
            if mb.ml[f.material_index] == "deck" and abs(Gm(f.normal)[1]) < 0.5:
                f.material_index = mb.mi("steel")
                for l in f.loops: l[mb.col] = (*[srgb(v) for v in P["colors"]["steel"]], 1)

    def steel(mb):
        """沿鋼／木甲板分界切開甲板面：舷側 side、中線 center 的 V 形（中線往前凸）。"""
        zE_, zC_, XW_ = SD["side"], SD["center"], SD["half"]
        for sg in (-1, 1):
            dfs = [f for f in mb.bm.faces if mb.ml[f.material_index] == "deck" and Gm(f.calc_center_median())[2] < SD["to"] and Gm(f.calc_center_median())[0] * sg > 0]
            es = list({e for f in dfs for e in f.edges}); vs = list({v for f in dfs for v in f.verts})
            nx_, nz_ = -(zE_ - zC_), sg * XW_; nn = math.hypot(nx_, nz_)
            bmesh.ops.bisect_plane(mb.bm, geom=dfs + es + vs, plane_co=B(0, 0, zC_), plane_no=Vector((nx_ / nn, -nz_ / nn, 0)))
        cS = (*[srgb(v) for v in P["colors"]["deckS"]], 1)
        for f in mb.bm.faces:
            if mb.ml[f.material_index] != "deck": continue
            ce = Gm(f.calc_center_median())
            if ce[2] < zC_ + (zE_ - zC_) * min(1.0, abs(ce[0]) / XW_):
                f.material_index = mb.mi("deckS")
                for l in f.loops: l[mb.col] = cS

    def bulb(mb, cap=False):
        """球鼻：旋轉體壓扁、上緣往上收進艏柱。只留併入艦體以前那一段，往後由船殼截面的平滑聯集接手。cap：切口封起來。"""
        NBP = 40 if close else 24   # 沿軸幾環
        prof = [(0, 0.0)] + [(Lb_ * (i / NBP) ** 1.6, Bb["r"] * (math.sin(min(1.0, (i / NBP) ** 1.6 * Lb_ / Bb["nose"]) * math.pi / 2) ** 0.55) * (1 - 0.92 * max(0.0, ((i / NBP) ** 1.6 * Lb_ - Bb["nose"]) / (Lb_ - Bb["nose"])) ** 1.4)) for i in range(1, NBP + 1)]
        revolve(mb, prof, (0, Bb["y"], Bb["z0"]), (0, 0, 1), "hull", 24)
        for v in mb.bm.verts:   # 截面上下略扁、往上收進艦艏
            g = Gm(v.co); dy = g[1] - Bb["y"]; v.co = B(g[0] * Bb["wide"], Bb["y"] + dy * (Bb["up"] if dy > 0 else 1.0 + Bb["down"] * (0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, (g[2] - Bb["z0"] - 0.5) / 8.0))))), g[2])   # 上緣併入艏柱（線圖：球鼻與艏柱平順相接）
        # 球鼻上緣「頸部」——上半部往上抬、靠中線收窄，接到水線處的艏柱（以大弧度內凹，不留凹角）。
        # 只動球鼻網格上半部（θ＜約 70°）、neck 寫的那一段；球鼻前緣與艏柱水線點不動。
        for v in mb.bm.verts:
            g = Gm(v.co); dy = g[1] - Bb["y"]; T_ = _neck_top(g[2])
            if dy <= 0 or T_ is None: continue
            yt = _ytop(g[2]); L_ = T_ - yt
            if L_ <= 0: continue
            rr = math.hypot(g[0] / Bb["wide"], dy / Bb["up"])
            if rr < 1e-4: continue
            c_ = max(0.0, (dy / Bb["up"]) / rr); w_ = c_ * c_ * (3 - 2 * c_)   # 越靠頂越多（θ＝0 → 1），θ 90° → 0
            v.co = B(g[0] * (1 - 0.55 * w_ * L_ / (L_ + rr)), g[1] + L_ * w_ ** 1.5, g[2])
        # 球鼻網格只留 ZJ_U 以前（往後由艦體截面的平滑聯集接手，同一個參數化 → 接縫處外形一致、沒有交線）
        bmesh.ops.bisect_plane(mb.bm, geom=list(mb.bm.verts) + list(mb.bm.edges) + list(mb.bm.faces), plane_co=B(0, 0, ZJ_U), plane_no=Vector((0, 1, 0)), clear_inner=True)
        if cap: bmesh.ops.holes_fill(mb.bm, edges=[e for e in mb.bm.edges if e.is_boundary])

    def portholes(mb, rows, close=True):
        """舷窗：外框、玻璃、上方眉板。rows＝[比舷側甲板低多少（負）, z 起, z 止, 間距]，隨舷弧走；固定亂數空掉約一成二。close＝False：只做一片玻璃。"""
        rr = random.Random(5)
        for dy_, z0, z1, stp in rows:
            z = z0
            while z < z1:
                row_y = FY(z) + dy_
                if rr.random() > 0.12:
                    for sg in (-1, 1):
                        x = hb(z, row_y)
                        if x < 0.3: continue   # 太靠近艏柱，沒有地方放
                        if not close: cyl(mb, (sg * (x - 0.1), row_y, z), (sg * (x + 0.03), row_y, z), 0.2, "glass", 6); continue
                        cyl(mb, (sg * (x - 0.04), row_y, z), (sg * (x + 0.045), row_y, z), 0.21, "steel2", 8)
                        cyl(mb, (sg * (x + 0.045), row_y, z), (sg * (x + 0.05), row_y, z), 0.16, "glass", 8)
                        box(mb, (sg * (x + 0.07), row_y + 0.3, z), (0.12, 0.04, 0.6), "steel")
                        box(mb, (sg * (x + 0.06), row_y + 0.25, z - 0.32), (0.1, 0.12, 0.04), "steel"); box(mb, (sg * (x + 0.06), row_y + 0.25, z + 0.32), (0.1, 0.12, 0.04), "steel")
                z += stp
    return SimpleNamespace(portholes=portholes, ZS=ZS, FD=FD, FW=FW, FY=FY, FK=FK, hb=hb, stem_z=stem_z, camber=H["camber"], body=body, bulb=bulb if Bb else None)
