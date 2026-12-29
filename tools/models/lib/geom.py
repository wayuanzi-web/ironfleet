"""幾何工具：網格累積器 MB、方塊、圓柱、旋轉體、放樣、平板…，以及把累積好的網格變成物件的 finish。"""
import bpy, bmesh, math, os, sys
from mathutils import Vector
from lib.materials import TILE, mat
from lib.session import AUDIT, B, CINE, Gm, L, P, Z0, srgb

SEGK = 1.75 if CINE else 1.0            # 近景：圓柱／旋轉體分段加密
TEXM = ["hull", "deck", "gold", "glass"] + (["deckS", "canvasB", "glassW", "glassLamp"] if CINE else [])   # 有貼圖或特殊金屬感的獨立材質；其餘顏色全部走頂點色（同一個材質＝一次繪製）。canvasB 是近景砲衣（帆布不能和砲管共用粗糙度），glassW 艦橋窗玻璃（半透明），glassLamp 室內燈。殘骸會再加三種
class AnyColor(list):
    """給管線用的入口（warship.py、part.py）把 TEXM 換成這個：什麼顏色都算獨立材質。"""
    def __contains__(s, name): return True
_PRIM = {"f", "tint", "loft", "box", "prism", "blk", "cyl", "revolve", "slab", "horn", "pleat", "vladder", "mattress", "wdoor", "obox", "sweep", "ring", "poly_", "plate", "inner", "stamp"}
FILES = []   # 稽核用：面上記的來源＝檔案編號 × 100000 ＋行號
def _src():
    """這個面是哪一行程式做的：最內層不是幾何工具的那一行、最外層的那一行。"""
    fr = sys._getframe(2); a1 = a0 = 0
    while fr is not None:
        f = fr.f_code.co_filename
        if os.sep + "lib" + os.sep in f and fr.f_code.co_name not in _PRIM:
            if f not in FILES: FILES.append(f)
            at = FILES.index(f) * 100000 + fr.f_lineno; a1 = a1 or at; a0 = at
        fr = fr.f_back
    return a1, a0
class MB:
    """一個網格的累積器：faces 帶材質名，最後一次建成 bmesh。非 TEXM 的顏色寫進頂點色層 col。"""
    def __init__(s):
        s.bm = bmesh.new(); s.ml = []; s.col = s.bm.loops.layers.float_color.new("Color")
        if AUDIT: s.s1 = s.bm.faces.layers.int.new("src1"); s.s0 = s.bm.faces.layers.int.new("src0")
    def mi(s, name):
        name = name if name in TEXM else "vc"
        if name not in s.ml: s.ml.append(name)
        return s.ml.index(name)
    def v(s, x, y, z): return s.bm.verts.new(B(x, y, z))
    def f(s, vs, m):
        try: fc = s.bm.faces.new(vs)
        except ValueError: return None
        fc.material_index = s.mi(m)
        if AUDIT: a1, a0 = _src(); fc[s.s1] = a1; fc[s.s0] = a0
        c = tuple(srgb(v) for v in P["colors"][m]) if (m not in TEXM or m in ("deckS", "canvasB")) else (1, 1, 1)
        for l in fc.loops: l[s.col] = (*c, 1)
        return fc
    def tint(s, fc, k):
        """艦首：把面上的頂點色乘上 k（單值或 RGB）——金箔紋章的凹處暗、鏽污。"""
        if fc is None: return
        k = (k, k, k) if isinstance(k, (int, float)) else k
        for l in fc.loops: c = l[s.col]; l[s.col] = (c[0] * k[0], c[1] * k[1], c[2] * k[2], 1)
def triangles(bm, names, out):
    """網格 → out[材質名]：[x, y, z, …每三點一個三角形]，座標同參數檔。"""
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for f in bm.faces:
        if f.calc_area() > 1e-9: out.setdefault(names[f.material_index], []).extend(round(c, 4) + 0.0 for v in f.verts for c in Gm(v.co))
    return out
def loft(mb, rings, m, cap0=True, cap1=True, closed=True):
    for a, b in zip(rings, rings[1:]):
        n = len(a)
        for k in range(n if closed else n - 1):
            mb.f((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]), m)
    if cap0: mb.f(rings[0][::-1], m)
    if cap1: mb.f(rings[-1], m)
def xf(p, c, rot):
    """局部 (x,y,z) 繞 y 轉 rot 後平移到 c。"""
    x, y, z = p; co, si = math.cos(rot), math.sin(rot)
    return (c[0] + x * co + z * si, c[1] + y, c[2] - x * si + z * co)
def box(mb, c, s, m, rot=0.0, rx=0.0):
    sx, sy, sz = s; vs = []
    for dz in (-1, 1):
        for dy in (-1, 1):
            for dx in (-1, 1):
                x, y, z = dx * sx / 2, dy * sy / 2, dz * sz / 2
                if rx: y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
                vs.append(mb.v(*xf((x, y, z), c, rot)))
    for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)):
        mb.f([vs[i] for i in q], m)
def oct_ring(w, d, ch):
    a, b = w / 2, d / 2; C = max(0.0, min(ch, a * 0.48, b * 0.48))
    return [(a - C, -b), (a, -b + C), (a, b - C), (a - C, b), (-a + C, b), (-a, b - C), (-a, -b + C), (-a + C, -b)]
def prism(mb, c, rings, m, rot=0.0, cap0=True, cap1=True):
    """rings = [(y, [(x,z)...]), ...]（局部座標，同點數），往上堆疊的稜柱。"""
    rr = [[mb.v(*xf((x, y, z), c, rot)) for x, z in pts] for y, pts in rings]
    loft(mb, rr, m, cap0, cap1)
def blk(mb, c, w, h, d, m, ch=0.0, tp=0.0, rot=0.0, cap0=True):
    r0 = oct_ring(w, d, ch); r1 = oct_ring(w - 2 * tp, d - 2 * tp, max(0, ch - tp))
    prism(mb, c, [(0, r0), (h, r1)], m, rot, cap0)
def cyl(mb, p0, p1, r, m, seg=10, cap=True, r1=None):
    seg = max(seg, int(round(seg * SEGK))) if seg >= 6 else seg
    p0, p1 = Vector(p0), Vector(p1); ax = (p1 - p0).normalized()
    u = ax.orthogonal().normalized(); v = ax.cross(u); r1 = r if r1 is None else r1
    rs = [[mb.v(*(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * rr)) for k in range(seg)] for p, rr in ((p0, r), (p1, r1))]
    loft(mb, rs, m, cap, cap)
def revolve(mb, prof, p0, d, m, seg=12, cap=True):
    """沿方向 d 的旋轉體。prof=[(沿軸距離, 半徑)]。"""
    seg = max(seg, int(round(seg * SEGK))) if seg >= 6 else seg
    p0, d = Vector(p0), Vector(d).normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
    rs = [[mb.v(*(p0 + d * t + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * max(r, 0.003))) for k in range(seg)] for t, r in prof]
    loft(mb, rs, m, cap, cap)
# ---- 階段 3：近景零件用的小工具 ----
def slab(mb, pts, t, m):
    """四點平板（遊戲座標）沿面法線加厚 t：遮陽簷、遮板、蓋板。"""
    P_ = [Vector(p) for p in pts]; n = (P_[1] - P_[0]).cross(P_[3] - P_[0]).normalized() * t
    a = [mb.v(*p) for p in P_]; b = [mb.v(*(p + n)) for p in P_]
    mb.f(a[::-1], m); mb.f(b, m)
    for i in range(4): j = (i + 1) % 4; mb.f((a[i], a[j], b[j], b[i]), m)
def horn(mb, p0, d, wh0, wh1, Ln, m="steel2", mouth="dark"):
    """角錐形喇叭天線（22 號電探）：喉部 p0、軸向 d、喉部／口部 (寬, 高)、長 Ln；口部內凹深色。"""
    p0 = Vector(p0); d = Vector(d).normalized(); r_ = d.cross(Vector((0, 1, 0))).normalized(); u_ = r_.cross(d).normalized()
    def ring(c, w_, h_): return [mb.v(*(c + r_ * (sx * w_ / 2) + u_ * (sy * h_ / 2))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    r0 = ring(p0, *wh0); r1 = ring(p0 + d * Ln, *wh1); r2 = ring(p0 + d * (Ln - 0.08), wh1[0] - 0.1, wh1[1] - 0.1)
    loft(mb, [r0, r1], m, True, False)
    for i in range(4): j = (i + 1) % 4; mb.f((r1[i], r1[j], r2[j], r2[i]), m)
    mb.f(r2, mouth)
def pleat(mb, prof, p0, d, m, seg=28, nf=9, amp=0.06):
    """有摺痕的帆布（砲衣）：旋轉體，半徑隨角度起伏（nf 道摺），起伏量隨 prof 的第三欄（0–1）。"""
    p0, d = Vector(p0), Vector(d).normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
    rs = []
    for t, r, a_ in prof:
        rs.append([mb.v(*(p0 + d * t + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r * (1 + amp * a_ * (math.sin(nf * 2 * math.pi * k / seg + 1.7 * t) * 0.8 + 0.2 * math.sin(23 * k / seg))))) for k in range(seg)])
    loft(mb, rs, m, True, True)
def vladder(mb, p0, p1, out, wdt=0.45, step=0.3, m="dark", off=0.18):
    """直梯（貼牆）：p0→p1、out＝離牆方向；兩支扶手、踏棍、上中下三組固定腳。"""
    p0, p1, out = Vector(p0), Vector(p1), Vector(out).normalized(); d = p1 - p0; sd = d.cross(out).normalized() * wdt / 2
    for s in (-1, 1): cyl(mb, tuple(p0 + sd * s + out * off), tuple(p1 + sd * s + out * off), 0.025, m, 4)
    n = max(2, int(d.length / step))
    for i in range(1, n): q = p0 + d * (i / n) + out * off; cyl(mb, tuple(q - sd), tuple(q + sd), 0.017, m, 3, False)
    for t in (0.08, 0.5, 0.92):
        q = p0 + d * t
        for s in (-1, 1): cyl(mb, tuple(q + sd * s), tuple(q + sd * s + out * off), 0.02, m, 3, False)
def mattress(mb, pts, y, r=0.2, rows=2, m="sand"):
    """防彈マントレット（捲起的吊床／帆布捆，繫在欄杆內側）：沿折線放一節節橫躺的圓捆，疊 rows 層。"""
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        Lr = math.hypot(x1 - x0, z1 - z0); n = max(1, int(Lr / 1.15))
        for i in range(n):
            a_ = (x0 + (x1 - x0) * (i + 0.04) / n, z0 + (z1 - z0) * (i + 0.04) / n); b_ = (x0 + (x1 - x0) * (i + 0.96) / n, z0 + (z1 - z0) * (i + 0.96) / n)
            for k in range(rows): cyl(mb, (a_[0], y + r + k * r * 1.75, a_[1]), (b_[0], y + r + k * r * 1.75, b_[1]), r * (1 - 0.06 * k), m, 6)
def wdoor(mb, c, nrm, h=1.8, wd=0.8, m="steel2"):
    """水密門（牆面）：門板、門框、把手、扣件；c＝門底中心（牆面上），nrm＝牆外法線（xz）。"""
    n = Vector((nrm[0], 0, nrm[1])).normalized(); t = Vector((n.z, 0, -n.x)); c = Vector(c); ang = math.atan2(t.x, t.z)
    box(mb, tuple(c + n * 0.04 + Vector((0, h / 2, 0))), (0.08, h, wd), m, ang)
    for s in (-1, 1): box(mb, tuple(c + n * 0.07 + t * (s * (wd / 2 + 0.04)) + Vector((0, h / 2, 0))), (0.06, h + 0.1, 0.08), "steel", ang)
    box(mb, tuple(c + n * 0.07 + Vector((0, h + 0.06, 0))), (0.06, 0.08, wd + 0.16), "steel", ang)
    for dy in (0.35, 0.9, 1.45): box(mb, tuple(c + n * 0.1 + t * (wd * 0.42) + Vector((0, dy, 0))), (0.07, 0.06, 0.12), "dark", ang)
    cyl(mb, tuple(c + n * 0.1 + t * (-wd * 0.25) + Vector((0, 1.0, 0))), tuple(c + n * 0.1 + t * (wd * 0.05) + Vector((0, 1.0, 0))), 0.022, "dark", 4)

def crew(mb, c, rot, pose=0):
    """3：近景人員（低多邊形，約 110 面）：1945 第三種軍裝（褐綠）、鐵帽。rot＝面向（0＝朝 −z）；pose 0 站、1 蹲（機砲射手）、2 舉雙眼望遠鏡。"""
    k = 0.62 if pose == 1 else 1.0; P_ = lambda p: xf(p, c, rot)
    for sx in (-0.1, 0.1): box(mb, P_((sx, 0.42 * k, 0.0)), (0.13, 0.84 * k, 0.16), "crew", rot)                       # 腿
    box(mb, P_((0, 0.84 * k + 0.3, 0.0)), (0.38, 0.6, 0.24), "crew", rot)                                              # 軀幹
    for sx in (-0.24, 0.24):
        if pose == 2: cyl(mb, P_((sx * 0.9, 0.84 * k + 0.55, 0.0)), P_((sx * 0.35, 0.84 * k + 0.75, -0.3)), 0.055, "crew", 4)   # 手臂（舉起）
        else: box(mb, P_((sx, 0.84 * k + 0.26, -0.04 if pose == 1 else 0.0)), (0.1, 0.55, 0.12), "crew", rot)
    box(mb, P_((0, 0.84 * k + 0.72, 0.0)), (0.18, 0.22, 0.2), "skin", rot)                                            # 頭
    revolve(mb, [(0, 0.15), (0.06, 0.15), (0.16, 0.1), (0.2, 0.02)], P_((0, 0.84 * k + 0.78, 0.0)), (0, 1, 0), "crewH", 6)   # 鐵帽
    if pose == 2: box(mb, P_((0, 0.84 * k + 0.74, -0.16)), (0.2, 0.08, 0.14), "dark", rot)                            # 雙眼望遠鏡
def binoc(mb, c, yaw, big=True, cine=False):
    """稽核／瞭望：大型雙眼望遠鏡（big＝20 cm、否則 12 cm）＋台座。c＝台座底（甲板上）、yaw＝視線方向（0＝朝 −z）。
    台座柱＋底板 → 叉架頭 → 兩支鏡筒（前端物鏡框＋鏡面）→ 後端兩個 45° 上斜接眼筒＋眼罩、兩側握把、上方遮雨簷。眼高約甲板上 1.45 m。
    依據：ja.wikipedia〈大和型戦艦〉防空指揮所「周囲に 20 cm 双眼望遠鏡 8 基」；接眼部上斜、台座固定是日本海軍大型雙眼鏡通例（中）。"""
    k = 1.0 if big else 0.72; yT = 1.3; L1, L0 = 0.95 * k, 0.5 * k; R = 0.13 * k; dx = 0.21 * k
    P_ = lambda p: xf(p, c, yaw)
    blk(mb, c, 0.5, 0.04, 0.5, "steel2", 0.15)
    cyl(mb, P_((0, 0.04, 0)), P_((0, yT - 0.16, 0)), 0.09, "steel2", 5)
    box(mb, P_((0, yT - 0.1, 0.05)), (2 * dx + 0.1, 0.14, 0.32), "steel2", yaw)                            # 叉架頭
    for sx in (-dx, dx):
        cyl(mb, P_((sx, yT, L0)), P_((sx, yT, -L1)), R, "dark", 5)                           # 鏡筒
        cyl(mb, P_((sx, yT, -L1)), P_((sx, yT, -L1 - 0.12 * k)), R * 1.18, "dark", 5)          # 物鏡框（遮光筒）
        cyl(mb, P_((sx, yT, -L1 - 0.1 * k)), P_((sx, yT, -L1 - 0.11 * k)), R * 0.95, "lensB" if cine else "lens", 4, True)   # 物鏡
        cyl(mb, P_((sx * 0.8, yT + 0.02, L0 - 0.02)), P_((sx * 0.8, yT + 0.17 * k, L0 + 0.15 * k)), 0.04 * k + 0.01, "dark", 4)   # 接眼筒（45° 上斜）
    box(mb, P_((0, yT, (L0 - L1) / 2)), (2 * dx, 0.06, 0.4 * k), "dark", yaw)                                # 兩筒間連結板
    for sx in (-1, 1): cyl(mb, P_((sx * (dx + R), yT - 0.02, L0 - 0.08)), P_((sx * (dx + R + 0.22), yT - 0.05, L0 - 0.08)), 0.025, "dark", 3)   # 握把
    if cine: slab(mb, [P_((-dx - R - 0.05, yT + R + 0.025, L0 - 0.1)), P_((dx + R + 0.05, yT + R + 0.025, L0 - 0.1)), P_((dx + R + 0.05, yT + R + 0.005, -L1 - 0.1)), P_((-dx - R - 0.05, yT + R + 0.005, -L1 - 0.1))], 0.02, "steel2")   # 遮雨簷
def compass(mb, c, cine=False):
    """稽核／瞭望：羅針儀（方位盤）＝台座柱＋黃銅碗＋方位環＋照準器（兩支立耳）。依據：ja.wikipedia〈大和型戦艦〉防空指揮所「中央に羅針儀」。"""
    x, y, z = c
    cyl(mb, (x, y, z), (x, y + 1.0, z), 0.22, "steel2", 10 if cine else 6, True, 0.16)
    revolve(mb, [(0, 0.16), (0.12, 0.3), (0.22, 0.3), (0.26, 0.0)], (x, y + 1.0, z), (0, 1, 0), "brassW", 14 if cine else 8)
    cyl(mb, (x, y + 1.2, z), (x, y + 1.24, z), 0.36, "brassW", 16 if cine else 8, True)                           # 方位環
    for sz in (-1, 1): box(mb, (x, y + 1.36, z + sz * 0.3), (0.04, 0.24, 0.04), "dark")                         # 照準器立耳
def lifebuoy(mb, c, nrm, r=0.36):
    """3：救生圈（白底四道紅帶），掛在牆或欄杆外側；nrm＝朝外的水平方向。"""
    n = Vector((nrm[0], 0, nrm[1])).normalized(); t = Vector((n.z, 0, -n.x)); up = Vector((0, 1, 0)); c = Vector(c) + n * 0.08
    pts_ = [c + (t * math.cos(2 * math.pi * k / 12) + up * math.sin(2 * math.pi * k / 12)) * r for k in range(12)]
    for k in range(12): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 12]), 0.07, "red" if k % 3 == 0 else "white", 5, False)
# ---------------- 物件 ----------------
statics, nodes, CHECK = [], {}, []
def uv_of(mname, n, p):
    x, y, z = p
    if mname == "deck": return ((z - Z0) / L, (x + 20) / 40)
    if mname == "hull": return ((z - Z0) / L, (y + 11) / 23 * 0.5 + (0.5 if n[0] < 0 else 0.0)) if CINE else ((z - Z0) / L, (y + 11) / 23)   # 3：近景貼圖上下兩半＝左右舷
    return (0.5, 0.5)
def finish(mb, name, origin=(0, 0, 0), parent=None, static=True, extras=None, sharp=40):
    bm = mb.bm
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new("UVMap"); uv1 = bm.loops.layers.uv.new("UV1") if CINE else None
    for f in bm.faces:
        f.normal_update(); mn = mb.ml[f.material_index]; n = Gm(f.normal)
        for l in f.loops: l[uv].uv = uv_of(mn, n, Gm(l.vert.co))
        if CINE:   # 平鋪細節（法線／粗糙度／髒污）用的第二組 UV：依面法線主軸投影，單位＝公尺／平鋪尺寸
            ax = max(range(3), key=lambda i: abs(n[i])); ts = TILE.get(mn, 4.0)
            for l in f.loops:
                g = Gm(l.vert.co)
                if mn == "hull": q = (g[2], g[1])
                elif mn == "deck": q = (g[2], g[0])
                elif mn == "deckS": q = (g[2] * TILE["deckS"][1] / TILE["deckS"][0], g[0])   # 非正方平鋪：u＝z/6.4、v＝x/2.4
                else: q = ((g[2], g[1]) if ax == 0 else (g[0], g[2]) if ax == 1 else (g[0], g[1]))
                k1 = 6.0 if (mn == "vc" and ax == 1) else 1.0
                if mn == "deckS": ts = TILE["deckS"][1]   # 3：朝上／朝下的面放大髒污貼圖（流痕變成大塊斑駁）
                l[uv1].uv = (q[0] / ts / k1, q[1] / ts / k1)
            if mn == "vc":   # 海軍灰色差：以 3 m 格為單位的面板明暗（只動鋼材色，不動深色件）
                c0 = f.loops[0][mb.col]
                if c0[0] > 0.05 and abs(c0[0] - c0[2]) < 0.06:
                    ce = Gm(f.calc_center_median()); h = math.sin(math.floor(ce[0] / 3) * 12.9898 + math.floor(ce[1] / 3) * 78.233 + math.floor(ce[2] / 3) * 37.719) * 43758.5453
                    k = 1 + 0.07 * ((h - math.floor(h)) - 0.5)
                    for l in f.loops: c = l[mb.col]; l[mb.col] = (c[0] * k, c[1] * k, c[2] * k * 1.004, 1)
    o = B(*origin)
    for v in bm.verts: v.co -= o
    if sharp:
        se = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp)]
        bmesh.ops.split_edges(bm, edges=se)
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if "Color" in me.color_attributes: me.color_attributes.active_color = me.color_attributes["Color"]; me.color_attributes.render_color_index = me.color_attributes.find("Color")
    for m in mb.ml: me.materials.append(mat(m))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.location = o
    if extras:
        for k, val in extras.items(): ob[k] = val
    (statics.append(ob) if static else nodes.__setitem__(name, ob))
    return ob
def empty(name, pos, parent=None, extras=None):
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e)
    e.location = B(*pos)
    if parent is not None:
        e.parent = parent; e.location = B(*pos) - parent_world(parent)
    if extras:
        for k, val in extras.items(): e[k] = val
    return e
def parent_world(p):
    t = Vector((0, 0, 0)); q = p
    while q is not None: t += q.location; q = q.parent
    return t
def attach(ob, parent):
    """把世界位置 ob 掛到 parent 下（只有平移，沒有旋轉）。"""
    w = ob.location.copy(); ob.parent = parent; ob.location = w - parent_world(parent)
