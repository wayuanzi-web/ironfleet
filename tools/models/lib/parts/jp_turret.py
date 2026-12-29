"""日軍砲塔：大和的 46 公分主砲、15.5 公分副砲與阿賀野型的 15 公分連裝砲是同一種做法，只差外形數字。"""
import math, random
from mathutils import Vector
from lib.geom import MB, attach, blk, box, cyl, empty, finish, prism, revolve, slab
from lib.parts.jp_guns import mount25
from lib.session import B, CINE, Gm, P, srgb

# 砲衣仰角：砲耳在正面後約 1.5 公尺，框（圓角長方形＋扣件）掛在砲塔殼上，跟著轉、不跟砲管俯仰；
# 袋身是砲管網格的子網格 <砲>g<k>b，帶 4 個變形目標 el15／el30／el45／el60：根部固定在砲塔，前段漸變到跟砲管走，
# 每個目標再推出砲管外、推到砲塔正面之前。遊戲依砲管的仰角設定權重；沒設時權重 0＝0 度的樣子。
BAG_EL = (15, 30, 45, 60)
def bag_dims(Sh, r0):
    k2 = r0 / 0.578; bf = Sh.get("bagFrame")
    fw, ft, fb = (bf[0], bf[1], bf[2]) if bf else (0.86 * k2, 0.95 * k2, 1.45 * k2)
    return k2, fw, ft, fb, 1.25 * k2
def bag_frame_pt(fw, ft, fb, ph, sc=1.0):   # 圓角長方形（超橢圓 n＝4），上下不對稱
    c, s_ = math.cos(ph), math.sin(ph); e = 0.5
    return (fw * sc * math.copysign(abs(c) ** e, c), (ft if s_ > 0 else fb) * sc * math.copysign(abs(s_) ** e, s_))
def bag_frame(mb, Sh, h, lf, sl, x, r0):
    """砲衣框（砲塔殼上，砲塔局部座標）：扁鋼框條＋扣件（每約 0.2 m）。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zt = lambda yl: -lf + sl * ((yl + trY) / h) - 0.03                    # 砲塔正面（砲塔局部 z）
    NF = 32; fr = [bag_frame_pt(fw, ft, fb, 2 * math.pi * kk / NF) for kk in range(NF)]
    for kk in range(NF):
        a_, b_ = fr[kk], fr[(kk + 1) % NF]
        cyl(mb, (x + a_[0], trY + a_[1], zt(a_[1]) - 0.01), (x + b_[0], trY + b_[1], zt(b_[1]) - 0.01), 0.035 * k2, "steel2", 4, False)
    per = sum(math.hypot(fr[(kk + 1) % NF][0] - fr[kk][0], fr[(kk + 1) % NF][1] - fr[kk][1]) for kk in range(NF)); nb = max(12, int(per / 0.2))
    for j in range(nb):
        fx, fy = bag_frame_pt(fw, ft, fb, 2 * math.pi * j / nb); box(mb, (x + fx, trY + fy, zt(fy) - 0.045), (0.06 * k2, 0.06 * k2, 0.04), "dark")
def blast_bag(mb, Sh, h, lf, sl, x, r0, gi):
    """砲衣袋身（近景）：砲管樞紐局部座標（原點＝耳軸、砲管朝 −z）。根部＝框（bag_frame，在砲塔殼上）；
    袋身往前 Lg 收束到砲身（兩道綁索＋0.3 m 布套），鬆垂（下半往下墜）、外鼓，斜向不規則摺痕（摺谷頂點色暗）。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zf = lambda yl: -lf + sl * ((yl + trY) / h) - trZ - 0.03        # 砲塔正面（局部 z）
    rnd = random.Random(31 + gi * 7 + int(abs(x) * 10) + int(k2 * 100))
    K, NR = 40, 11; rb_ = r0 * 0.9 + 0.035; zg = zf(0) - Lg
    UPK = min(1.0, max(0.0, (ft - rb_ - 0.3) / 0.5))                    # 框頂離砲管上緣 0.3 m 以下＝0（v0.42 式上段外鼓）、0.8 m 以上＝1（v0.44 式上段順正面下垂）
    ph0 = [rnd.uniform(0, 6.28) for _ in range(4)]; tw = rnd.uniform(0.35, 0.7) * rnd.choice((-1, 1))
    rings = []; cols = []
    for i in range(NR + 1):
        t = i / NR; row = []; crow = []
        for kk in range(K):
            ph = 2 * math.pi * kk / K; fx, fy = bag_frame_pt(fw, ft, fb, ph); gx, gy = rb_ * math.cos(ph), rb_ * math.sin(ph)
            up_ = max(0.0, math.sin(ph)) * UPK                              # 上半（框頂加高後）：帆布先順著砲塔正面往下垂到砲身，再往前收束——0° 時上段貼著正面，不往前鼓（側面剪影的 1／2 番砲塔前緣不變）；第 5 輪框頂降回砲管上緣上 0.4 m，UPK 隨框頂高度遞減
            e_ = t ** (1.5 - 0.75 * up_)                                    # 靠框處寬、近砲身才收（上半收得早）
            px, py = fx + (gx - fx) * e_, fy + (gy - fy) * e_
            z0 = zf(fy) + (zf(py) - zf(fy)) * up_; z1 = zg; wz = 1 - (1 - t) ** 1.3; wz += (t ** 2.2 - wz) * up_
            pz = z0 + (z1 - z0) * wz
            bul = math.sin(math.pi * t) ** 0.8 * (1 - 0.65 * up_)
            rr = math.hypot(px, py) + 1e-6; nx_, ny_ = px / rr, py / rr
            f_ = (math.sin(7 * (ph + tw * t) + ph0[0]) * 0.55 + math.sin(11 * (ph - 0.6 * tw * t) + ph0[1]) * 0.35 + math.sin(3 * ph + ph0[2]) * 0.3
                  + math.sin(17 * ph + 4.0 * t + ph0[3]) * 0.18 + math.sin(5 * ph - 7.0 * t + ph0[0] * 1.7) * 0.22)
            fold = math.copysign(abs(f_) ** 0.75, f_) * (1.0 if f_ > 0 else 1.25)                  # 摺谷比摺峰尖
            amp = 0.12 * k2 * bul * (0.65 + 0.35 * math.sin(2 * ph + ph0[3]))
            out = 0.07 * k2 * bul + amp * fold
            sag = 0.3 * k2 * bul * (0.3 + 0.7 * max(0.0, -math.sin(ph)))   # 下半往下墜
            row.append(mb.v(px + nx_ * out, py + ny_ * out - sag, pz)); crow.append(0.8 + 0.3 * max(-1.0, min(1.0, fold)) * bul - 0.12 * (1 - bul) * (1 if i else 0))
        rings.append(row); cols.append(crow)
    cB = [srgb(v) for v in P["colors"]["canvasB"]]
    for i in range(NR):
        for kk in range(K):
            k1 = (kk + 1) % K; fc = mb.f((rings[i][kk], rings[i + 1][kk], rings[i + 1][k1], rings[i][k1]), "canvasB")
            if fc is not None:
                for l, cc in zip(fc.loops, (cols[i][kk], cols[i + 1][kk], cols[i + 1][k1], cols[i][k1])):
                    l[mb.col] = (cB[0] * cc, cB[1] * cc, cB[2] * cc * 0.98, 1)
    # 布套（收束處往前 0.3 m 包在砲身上）
    revolve(mb, [(-zg - 0.02, rb_ + 0.02), (-zg + 0.12, rb_), (-zg + 0.32, r0 * 0.88 + 0.02), (-zg + 0.36, r0 * 0.88)], (0, 0, 0), (0, 0, -1), "canvasB", 20, False)
    return zg
def bag_morph(ob, Sh, h, lf, sl, r0):
    """砲衣袋身的仰角變形目標（Blender shape keys → glTF morph targets el15…el60）。頂點位置以砲管局部座標（仰角 0）表示：
    權重 w＝離砲塔正面的距離／袋長（0＝根部固定在砲塔，1＝收束處跟砲管）。仰角 θ 時：q＝w·p＋(1−w)·Rx(−θ)p，
    再推出砲管外（半徑＋5 cm）、推到砲塔正面（與頂板前緣）之前 3 cm。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zface = lambda yl: -lf + sl * ((yl + trY) / h) - trZ                 # 砲管局部（仰角 0）＝砲塔座標減去樞紐
    yroof = h - trY; zroof = zface(yroof); rmin = r0 * 0.9 + 0.05
    ob.shape_key_add(name="Basis", from_mix=False)
    G_ = [Gm(v.co) for v in ob.data.vertices]
    W_ = []
    for g in G_:
        s_ = (zface(g[1]) - g[2]) / Lg; s_ = min(1.0, max(0.0, s_)); W_.append(s_ * s_ * (3 - 2 * s_))
    for el in BAG_EL:
        th = math.radians(el); c_, s_ = math.cos(th), math.sin(th); sk = ob.shape_key_add(name="el%d" % el, from_mix=False)
        for i, (g, w) in enumerate(zip(G_, W_)):
            x, y, z = g
            ty, tz = y * c_ + z * s_, -y * s_ + z * c_                     # Rx(−θ)：砲塔上的固定點在砲管座標的位置
            qy, qz = w * y + (1 - w) * ty, w * z + (1 - w) * tz
            rr = math.hypot(x, qy)
            if rr < rmin and qz < 0.5:                                      # 不進砲管
                if rr < 1e-6: qy = rmin
                else: x, qy = x * rmin / rr, qy * rmin / rr
            Py, Pz = qy * c_ - qz * s_, qy * s_ + qz * c_                   # Rx(θ)：回到砲塔座標
            lim = (zface(Py) if Py <= yroof else zroof) - 0.03
            if Pz > lim: Pz = lim
            qy, qz = Py * c_ + Pz * s_, -Py * s_ + Pz * c_
            sk.data[i].co = B(x, qy, qz)
def turret(t, Sh, root):
    """一座砲塔：旋轉樞紐 → 砲塔殼 <名>m；三根砲管各一個俯仰樞紐 <名>g0…g2。
    t：name、y、z、rot、barbH（砲座露出甲板多高）、roof（頂上的機砲 [x, z, 朝向（度）]）。Sh：外形，在零件的 recipe.shape；n 是幾管（不寫＝3），沒有測距儀就不寫 rf。"""
    name = t["name"]; cy = t["y"]; cz = t["z"]; rot = t["rot"]
    piv = empty(name, (0, cy, cz), root, {"turret": 1, "base": rot})
    if rot: piv.rotation_euler = (0, 0, rot)   # Blender z 軸＝遊戲 y 軸
    mb = MB(); w, lf, lr, h, sl = Sh["w"], Sh["lf"], Sh["lr"], Sh["h"], Sh["slope"]
    N = Sh.get("n", 3); hs = Sh.get("hood", 1.0); a = w / 2;   # hood：頂上的潛望鏡罩、艙口縮放
    k_ = w / 14.6; rs_ = Sh.get("rs", 1.0)
    # 砲塔殼：低而寬，前面大斜面、前角斜切、側面微內傾、後面略後傾（線圖：長 17.8、高 4.0、寬 13.6）
    bot = [(-a * 0.6, -lf), (a * 0.6, -lf), (a, -lf + 3.0 * k_), (a, lr - 1.2 * k_), (a * 0.92, lr), (-a * 0.92, lr), (-a, lr - 1.2 * k_), (-a, -lf + 3.0 * k_)]
    top = [(-a * 0.52, -lf + sl), (a * 0.52, -lf + sl), (a * 0.9, -lf + sl + 1.6 * k_), (a * 0.9, lr - rs_ - 1.0 * k_), (a * 0.84, lr - rs_), (-a * 0.84, lr - rs_), (-a * 0.9, lr - rs_ - 1.0 * k_), (-a * 0.9, -lf + sl + 1.6 * k_)]
    prism(mb, (0, 0, 0), [(0, bot), (h, top)], "steel")
    cyl(mb, (0, -t.get("barbH", 2.6), 0), (0, 0.05, 0), Sh["barbR"], "steel", 36)                  # 砲座（露出甲板的部分）
    cyl(mb, (0, -0.05, 0), (0, 0.12, 0), Sh["barbR"] + 0.12, "steel2", 36)                          # 旋轉部下緣
    # 測距儀耳（砲塔後部兩側）
    rf = Sh.get("rf"); ry = h * 0.6; rz = lr - 3.1 * k_
    if rf: cyl(mb, (-rf / 2, ry, rz), (rf / 2, ry, rz), 0.48 * (w / 14.6), "steel2", 10)
    for sg in (-1, 1) if rf else ():
        box(mb, (sg * (rf / 2 - 0.2), ry, rz), (0.9 * w / 14.6, 1.25 * w / 14.6, 1.4 * w / 14.6), "steel2")
        box(mb, (sg * (rf / 2 - 0.2 + 0.45 * w / 14.6 + 0.02), ry, rz), (0.05, 0.45, 0.45), "lens")   # 稽核：貼在鏡箱端面（副砲塔較小時原本離開 0.1 m）
    # 砲眼（正面深色開口）、頂部艙口與潛望鏡罩
    for k in range(N):
        x = (k - (N - 1) / 2) * Sh["gap"]; yp = Sh["trunY"] + 0.1; zp = -lf + sl * (yp / h) + 0.02
        box(mb, (x, yp, zp), (Sh["gap"] * 0.42, 1.15 * k_, 0.5), "dark", 0, -math.atan2(sl, h))         # 砲眼（貼在前斜面上）
    for sg in (-1, 1):
        box(mb, (sg * a * 0.45, h + 0.25 * hs, -lf + sl + 1.6 * hs), (0.9 * hs, 0.5 * hs, 1.1 * hs), "steel2")
        cyl(mb, (sg * a * 0.25, h, lr - 2.5), (sg * a * 0.25, h + 0.4 * hs, lr - 2.5), 0.45 * hs, "steel2", 8)
    # 正面裝甲接縫、側面艙門、後部出入門、頂部通風罩、側面踏梯、頂部欄杆座、測距儀罩窗
    for x in (-a * 0.3, a * 0.3): box(mb, (x, h * 0.48, -lf + sl * 0.48 - 0.01), (0.05, h * 0.92, 0.05), "steel2", 0, -math.atan2(sl, h))   # 稽核：貼齊前斜面（原本上移 0.2 m、上端離面）
    for sg in (-1, 1):
        box(mb, (sg * (a * 0.96), h * 0.42, lr - 3.6), (0.1, 1.6 * k_, 1.0 * k_), "steel2")
        for i in range(5): yq_ = 0.5 + i * 0.75 * k_; box(mb, (sg * (a * (1 - 0.1 * yq_ / h) + 0.03), yq_, lr - 1.2 * k_ - 0.45), (0.08, 0.06, 0.6 * k_), "dark")   # 稽核：踏梯橫檔貼著內傾側壁（原本下段離壁 0.1 m 懸空）
        box(mb, (sg * a * 0.45, h + 0.05, lr - 4.6 * k_), (1.6 * k_, 0.25, 1.0 * k_), "steel2")
        box(mb, (sg * a * 0.7, h + 0.1, -lf + sl + 3.0 * k_), (0.6 * k_, 0.35, 0.6 * k_), "steel2")
    box(mb, (0, h * 0.45, lr + 0.02), (1.4 * k_, 2.0 * k_, 0.12), "steel2")
    box(mb, (0, h * 0.45, lr + 0.06), (1.0 * k_, 1.6 * k_, 0.06), "dark")
    if rf: box(mb, (0, ry + 0.48 * k_ + 0.05, rz), (rf * 0.6, 0.12, 0.6 * k_), "steel2")   # 稽核：貼在測距儀筒頂（原本懸空 0.01–0.04 m）
    blk(mb, (0, h, (lr - lf + sl) / 2), w * 0.5, 0.18, (lr + lf - sl) * 0.5, "steel2", 0.6)
    for x_, z_, a_ in t.get("roof", []): mount25(mb, (x_, h, z_), math.radians(a_))   # 砲塔頂機砲（跟砲塔一起轉）
    if CINE:   # 近景：頂部扶手、通風蓋、艙口鉸鏈、鞭狀天線、測距儀鏡窗蓋、側面踏梯扶手、砲眼防水布
        tp_ = [(x_ * 0.96, z_) for x_, z_ in top]
        for (xa_, za_), (xb_, zb_) in zip(tp_, tp_[1:] + tp_[:1]):
            Le = math.hypot(xb_ - xa_, zb_ - za_)
            if Le < 1.0 or (za_ < -lf + sl + 0.5 and zb_ < -lf + sl + 0.5): continue
            nn_ = max(1, int(Le / 1.6))
            for i in range(nn_ + 1): t = i / nn_; cyl(mb, (xa_ + (xb_ - xa_) * t, h, za_ + (zb_ - za_) * t), (xa_ + (xb_ - xa_) * t, h + 0.55, za_ + (zb_ - za_) * t), 0.025, "dark", 4)
            cyl(mb, (xa_, h + 0.55, za_), (xb_, h + 0.55, zb_), 0.022, "dark", 4)
        for sg in (-1, 1):
            revolve(mb, [(0, 0.32), (0.45, 0.32), (0.5, 0.48), (0.62, 0.05)], (sg * a * 0.62, h, lr - 1.6 * k_), (0, 1, 0), "steel2", 10)
            for dz in (-0.35, 0.35): box(mb, (sg * a * 0.45 + sg * 0.47 * hs, h + 0.3 * hs, -lf + sl + 1.6 * hs + dz * hs), (0.1 * hs, 0.12 * hs, 0.2 * hs), "dark")
            if rf: box(mb, (sg * (rf / 2 - 0.2 + 0.45 * k_ + 0.075), ry, rz), (0.06, 0.55, 0.55), "steel2")   # 稽核：鏡窗遮板貼在鏡箱端面外（原本離開 0.1–0.3 m）
            for i in range(5): yq_ = 0.5 + i * 0.75 * k_; xq_ = sg * (a * (1 - 0.1 * yq_ / h) + 0.04); cyl(mb, (xq_, yq_, lr - 1.2 * k_ - 1.05), (xq_, yq_, lr - 1.2 * k_ - 0.45), 0.03, "dark", 4)   # 稽核：踏梯扶手貼內傾側壁（原本離壁 0.1–0.4 m 懸空）
        cyl(mb, (a * 0.3, h, lr - 1.2), (a * 0.3, h + 4.2, lr - 1.0), 0.03, "dark", 4)
        for k in range(N):   # u1：砲衣框下方的擋水簷（砲塔正面，跟砲塔轉、不跟砲管俯仰）；艦首細節第三輪：砲衣框也改在砲塔殼上
            x = (k - (N - 1) / 2) * Sh["gap"]; k2, fw_, ft_, fb_, Lg_ = bag_dims(Sh, 0.62 * w / 14.6); yb_ = Sh["trunY"] - fb_ - 0.12
            bag_frame(mb, Sh, h, lf, sl, x, 0.62 * w / 14.6)
            zb_ = -lf + sl * (yb_ / h)
            slab(mb, [(x - (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + (fw_ + 0.09 * k2), yb_ - 0.05, zb_ - 0.42 * k2), (x - (fw_ + 0.09 * k2), yb_ - 0.05, zb_ - 0.42 * k2)], 0.05, "steel2")
            for sx_ in (-1, 1): slab(mb, [(x + sx_ * (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + sx_ * (fw_ + 0.09 * k2), yb_, zb_ - 0.42 * k2), (x + sx_ * (fw_ + 0.09 * k2), yb_ + 0.35 * k2, zb_ - 0.12), (x + sx_ * (fw_ + 0.09 * k2), yb_ + 0.35 * k2, zb_ + 0.02)], 0.04, "steel2")
        # 3（砲塔網格不用 glass 材質：多一個材質＝每座砲塔多一次繪製；鏡窗用 lens 頂點色）
        # 3：頂板接縫（橫向每 ~2.2 m、縱向中線兩側）、照準潛望鏡罩的觀測窗與裝甲蓋、測距儀兩端前向鏡窗＋遮板、側面觀測口、頂部吊環
        zr0, zr1 = -lf + sl + 0.4, lr - rs_ - 0.4; nz_ = max(2, int((zr1 - zr0) / 2.2))
        for i in range(1, nz_):
            zq = zr0 + (zr1 - zr0) * i / nz_; f_ = min(1.0, (zq - (-lf + sl)) / (1.6 * k_)); xh = a * (0.52 + (0.9 - 0.52) * f_) - 0.2
            box(mb, (0, h + 0.015, zq), (2 * xh, 0.03, 0.07), "steel2")
        for xs_ in (-a * 0.28, a * 0.28): box(mb, (xs_, h + 0.015, (zr0 + zr1) / 2 + 0.5), (0.07, 0.03, zr1 - zr0 - 1.2), "steel2")
        for sg in (-1, 1):
            hx_ = sg * a * 0.45; hz_ = -lf + sl + 1.6 * hs
            box(mb, (hx_, h + 0.3 * hs, hz_ - 0.56 * hs), (0.62 * hs, 0.14 * hs, 0.03), "lens"); box(mb, (hx_, h + 0.42 * hs, hz_ - 0.62 * hs), (0.8 * hs, 0.05, 0.16 * hs), "steel")
            slab(mb, [(hx_ - 0.42 * hs, h + 0.5 * hs, hz_ - 0.5 * hs), (hx_ + 0.42 * hs, h + 0.5 * hs, hz_ - 0.5 * hs), (hx_ + 0.42 * hs, h + 0.56 * hs, hz_ + 0.5 * hs), (hx_ - 0.42 * hs, h + 0.56 * hs, hz_ + 0.5 * hs)], 0.05, "steel2")
            if rf:   # 測距儀前向鏡窗與遮板
                xe = sg * (rf / 2 - 0.2); dz_ = 0.7 * w / 14.6
                box(mb, (xe, ry + 0.1 * k_, rz - dz_ - 0.02), (0.5 * k_, 0.4 * k_, 0.04), "dark"); box(mb, (xe, ry + 0.1 * k_, rz - dz_ - 0.035), (0.4 * k_, 0.3 * k_, 0.02), "lens")
                slab(mb, [(xe - 0.32 * k_, ry + 0.36 * k_, rz - dz_ - 0.03), (xe + 0.32 * k_, ry + 0.36 * k_, rz - dz_ - 0.03), (xe + 0.32 * k_, ry + 0.5 * k_, rz - dz_ - 0.38 * k_), (xe - 0.32 * k_, ry + 0.5 * k_, rz - dz_ - 0.38 * k_)], 0.025, "steel2")
            for zo in (-lf + sl + 1.6 * k_ + 0.5, -lf + sl + 2.6 * k_ + 0.5):   # 側面觀測口（帶眉板；稽核：移出前角斜切區，原本在斜切面外懸空）
                xo_ = sg * (a * (1 - 0.1 * 0.72) + 0.01); box(mb, (xo_, h * 0.72, zo), (0.04, 0.14, 0.42), "dark"); box(mb, (xo_ + sg * 0.05, h * 0.72 + 0.12, zo), (0.12, 0.04, 0.55), "steel")
            for zo in (-1.5 * k_, 2.5 * k_): revolve(mb, [(0, 0.1), (0.12, 0.1), (0.2, 0.06)], (sg * a * 0.75, h, zo), (0, 1, 0), "dark", 6)   # 吊環座
            for zo in (-lf + 6.2 * k_, lr - 5.2 * k_):   # 側面裝甲板接縫（縱向凸條）
                cyl(mb, (sg * (a * (1 - 0.1 * 0.04) + 0.02), h * 0.04, zo), (sg * (a * (1 - 0.1 * 0.96) + 0.02), h * 0.96, zo), 0.03, "steel2", 4)   # 稽核：縱向補強條改成沿內傾側壁（原本直立、上端離壁 0.3 m）
        def stud(c, sgx):   # 鉚釘頭：四角錐（4 面，無底），朝 ±x
            cx, cy, cz = c; tip = mb.v(cx + sgx * 0.045, cy, cz); q = [mb.v(cx, cy + dy_, cz + dz_) for dy_, dz_ in ((-0.025, -0.03), (-0.025, 0.03), (0.035, 0.0))]   # 審核輪（殘骸 60 萬面預算）：四角錐 → 三角錐
            for i in range(3): mb.f((q[i], q[(i + 1) % 3], tip) if sgx > 0 else (q[(i + 1) % 3], q[i], tip), "steel2")
        for sg in (-1, 1):   # u1：砲塔側面板的鉚釘列（上下兩道橫列＋板縫兩側縱列，每 0.32 m）
            zs0, zs1 = -lf + 3.0 * k_ + 0.3, lr - 1.2 * k_ - 0.3; nr_ = max(2, int((zs1 - zs0) / 0.4))
            for yy_ in (h * 0.12, h * 0.86):
                f_ = yy_ / h; xw = a * (1 - f_) + a * 0.9 * f_
                for i in range(nr_ + 1): stud((sg * (xw + 0.005), yy_, zs0 + (zs1 - zs0) * i / nr_), sg)
            for zo in (-lf + 6.2 * k_ - 0.18, -lf + 6.2 * k_ + 0.18, lr - 5.2 * k_ - 0.18, lr - 5.2 * k_ + 0.18):
                nv_ = max(2, int(h * 0.8 / 0.32))
                for i in range(nv_ + 1):
                    yy_ = h * 0.12 + h * 0.74 * i / nv_; f_ = yy_ / h; xw = a * (1 - f_) + a * 0.9 * f_
                    stud((sg * (xw + 0.005), yy_, zo), sg)
        tb_ = [(x_ * 0.93, z_ + (0.25 if z_ < 0 else -0.25)) for x_, z_ in top]   # 頂板周緣螺栓列（每 0.5 m）
        for (xa_, za_), (xb_, zb_) in zip(tb_, tb_[1:] + tb_[:1]):
            Le = math.hypot(xb_ - xa_, zb_ - za_); nb_ = max(1, int(Le / 0.5))
            for i in range(nb_): t = (i + 0.5) / nb_; box(mb, (xa_ + (xb_ - xa_) * t, h + 0.02, za_ + (zb_ - za_) * t), (0.09, 0.05, 0.09), "steel2")
    hm = finish(mb, name + "m", (0, 0, 0), static=False)
    attach(hm, piv); hm.location = Vector((0, 0, 0))
    # 砲管（各自一個樞紐）：防水砲衣（布）＋砲管錐度＋砲口加厚
    BL = Sh["barrel"]; r0 = 0.62 * w / 14.6
    t0 = 1.0 - (Sh.get("trunZ0", Sh["trunZ"]) - Sh["trunZ"])   # 艦首細節第三輪：砲耳前移 → 砲管網格往後平移同樣距離（0° 時砲口與外形位置不變）
    for k in range(N):
        x = (k - (N - 1) / 2) * Sh["gap"]; tp = (x, Sh["trunY"], Sh["trunZ"])
        gp = empty(name + "g%d" % k, (x, cy + Sh["trunY"], cz + Sh["trunZ"]), None, {"gun": 1})
        gp.parent = piv; gp.location = B(x, Sh["trunY"], Sh["trunZ"])
        mb = MB()
        dp = lf - sl * (Sh["trunY"] + 0.1) / h + Sh["trunZ"]                                          # 樞紐到砲眼的距離
        kb_ = Sh.get("bag", 1.5) / 1.5
        if CINE:   # 使用者照片 u1：砲衣＝米黃帆布袋（袋身另成子網格 <砲>g<k>b，帶仰角變形目標；框在砲塔殼上）；這裡只留兩道綁索（跟砲管）
            bmb = MB(); zg_ = blast_bag(bmb, Sh, h, lf, sl, x, r0, k); rb_ = r0 * 0.9 + 0.035
            for tb in (-zg_ + 0.06, -zg_ + 0.22):
                revolve(mb, [(tb - 0.025, rb_ + 0.035), (tb + 0.025, rb_ + 0.03)], (0, 0, 0), (0, 0, -1), "rope", 16, False)
        else: revolve(mb, [(dp - 0.8, r0 * 1.5 * kb_), (dp + 0.5, r0 * 1.42 * kb_), (dp + 1.3, r0 * 1.2 * kb_), (dp + 1.9, r0 * 0.9 * kb_)], (0, 0, 0), (0, 0, -1), "canvasB" if "canvasB" in P["colors"] else "canvas", 14)   # 防水砲衣
        if CINE:   # u1：砲身錐度＋砲口圓唇（砲口外緣倒圓、砲口面略內斜到砲膛）
            rl_ = r0 * 0.62
            revolve(mb, [(t0, r0 * 0.9), (t0 + BL * 0.25, r0 * 0.78), (t0 + BL * 0.6, r0 * 0.66), (t0 + BL * 0.9, r0 * 0.565), (t0 + BL * 0.935, r0 * 0.6), (t0 + BL - 0.12, rl_), (t0 + BL - 0.05, rl_ * 0.985), (t0 + BL - 0.015, rl_ * 0.95),
                         (t0 + BL, rl_ * 0.88), (t0 + BL + 0.008, rl_ * 0.78), (t0 + BL + 0.004, r0 * 0.38), (t0 + BL - 0.02, r0 * 0.33)], (0, 0, 0), (0, 0, -1), "steel", 22)
        else: revolve(mb, [(t0, r0 * 0.9), (t0 + BL * 0.25, r0 * 0.78), (t0 + BL * 0.92, r0 * 0.56), (t0 + BL * 0.95, r0 * 0.64), (t0 + BL, r0 * 0.62), (t0 + 0.01 + BL, r0 * 0.36)], (0, 0, 0), (0, 0, -1), "steel", 16)
        cyl(mb, (0, 0, -t0 - BL), (0, 0, -t0 - 0.02 - BL), r0 * 0.38, "dark", 10)
        if CINE:
            revolve(mb, [(t0 + BL - 1.4, r0 * 0.3), (t0 + BL + 0.01, r0 * 0.3)], (0, 0, 0), (0, 0, -1), "dark", 12, False)   # 砲膛
            for t in (0.18, 0.42, 0.7): revolve(mb, [(t0 + BL * t - 0.06, r0 * (0.9 - 0.36 * t) + 0.015), (t0 + BL * t + 0.06, r0 * (0.9 - 0.36 * t) + 0.015)], (0, 0, 0), (0, 0, -1), "steel2", 14)   # 砲管箍
            # 3：砲口蓋（木製塞子＋鋼蓋，內凹 0.12 m）：蓋面、中心握把、四道放射肋
            tq = t0 + BL - 0.12; rq = r0 * 0.3 * 0.97
            cyl(mb, (0, 0, -tq), (0, 0, -tq - 0.04), rq, "steel2", 14)
            box(mb, (0, 0, -tq - 0.07), (rq * 1.1, 0.06, 0.06), "dark"); cyl(mb, (0, 0, -tq - 0.04), (0, 0, -tq - 0.1), rq * 0.22, "dark", 8)
            for k2 in range(4): a2 = math.pi / 4 + k2 * math.pi / 2; cyl(mb, (math.cos(a2) * rq * 0.25, math.sin(a2) * rq * 0.25, -tq - 0.045), (math.cos(a2) * rq * 0.9, math.sin(a2) * rq * 0.9, -tq - 0.045), 0.018, "dark", 3, False)
        gm = finish(mb, name + "g%dm" % k, (0, 0, 0), static=False)
        gm.parent = gp; gm.location = Vector((0, 0, 0))
        if CINE:
            bo = finish(bmb, name + "g%db" % k, (0, 0, 0), static=False, sharp=0); bag_morph(bo, Sh, h, lf, sl, r0)
            bo.parent = gm; bo.location = Vector((0, 0, 0))
    return piv
