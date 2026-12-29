"""環境遮蔽：每個頂點往上半球打光線，縫裡與底下變暗，乘進頂點色；甲板另烘一張給貼圖用。煙囪頂的煤煙、砲口的燻黑也在這裡。"""
import math, time
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from lib.geom import nodes, statics
from lib.session import B, CINE, Gm, L, P, Z0


def hemi(n):   # 餘弦加權半球方向（Fibonacci）
    out = []
    for i in range(n):
        u = (i + 0.5) / n; r = math.sqrt(u); a = i * 2.39996323
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))
    return out
DIRS = hemi(12 if CINE else 10)
def ao_at(bvh, p, n, dist):
    t = n.orthogonal().normalized(); bb = n.cross(t); o_ = p + n * 0.05; occ = 0.0
    for dx, dy, dz in DIRS:
        h = bvh.ray_cast(o_, t * dx + bb * dy + n * dz, dist)
        if h[0] is not None: occ += 1.0 - h[3] / dist
    return occ / len(DIRS)
def bake_ao(o, bvh, dist=6.0 if CINE else 4.5, k=0.75 if CINE else 0.62, post=None):
    me = o.data; M = o.matrix_world; R = M.to_3x3(); col = me.color_attributes.get("Color")
    if col is None: return
    aos = []
    for v in me.vertices:
        p = M @ v.co; n = (R @ v.normal).normalized()
        a = max(0.42, 1.0 - k * (0.45 if n.z > 0.7 else 1.0) * ao_at(bvh, p, n, dist))   # 朝上的大面（頂點只在角落）減弱，避免整片變黑
        if post: a *= post(Gm(p), v.co)
        aos.append(a)
    cd = col.data
    for l in me.loops:
        c = cd[l.index].color; a = aos[l.vertex_index]; cd[l.index].color = (c[0] * a, c[1] * a, c[2] * a, c[3])


def soot(g, lc):
    """煙囪頂部煤煙：頂罩以上 3 m 內往上漸黑。"""
    F_ = P["super"]["funnels"][0]; y, z = g[1], g[2]
    if y > F_["y1"] - 3.2 and abs(g[0]) < F_["w1"] / 2 + 1.5 and F_["z"] - 2 < z < F_["z"] + (y - F_["y0"]) * F_["rake"] + F_["l1"] / 2 + 3:
        return 1.0 - 0.62 * min(1.0, (y - (F_["y1"] - 3.2)) / 3.4)
    return 1.0
def muzzle(Sh):
    """砲口 2.5 m 燻黑（砲耳前移的砲塔，砲口跟著前移）。"""
    BL = Sh["barrel"] - (Sh.get("trunZ0", Sh["trunZ"]) - Sh["trunZ"])
    return lambda g, lc: 1.0 - 0.6 * max(0.0, min(1.0, (lc.y - (BL - 1.5)) / 2.4))


def deck_ao(s, bvh, W=1024, Hh=256, dist=10.0):
    """甲板的遮蔽：俯視格點往上半球打光線（1024×256，之後放大乘進甲板木紋）。"""
    A = np.ones((Hh, W), np.float32); cam = P["hull"]["camber"]
    for j in range(Hh):
        x = (1 - (j + 0.5) / Hh) * 40 - 20
        for i in range(W):
            z = Z0 + (i + 0.5) / W * L; hd = s.halfDeck(z)
            if abs(x) > hd - 0.05: continue
            y = s.deckY(z) + cam * (1 - (x / hd) ** 2) + 0.08
            A[j, i] = max(0.3, 1.0 - 0.9 * ao_at(bvh, B(x, y, z), Vector((0, 0, 1)), dist))
    return A


def bake(s):
    """整艘船烘一遍，甲板的結果放在 s.deck_ao。
    s 要有：deckY、halfDeck、M_S、S_S（砲塔外形）、mounts（小砲位置）、aa（機砲原型，依種類）、ha（高角砲原型）、protos（全部原型）。"""
    t0 = time.time(); bpy.context.view_layer.update(); V, F = [], []
    def add(o, M=None):
        M = o.matrix_world if M is None else M; b = len(V)
        V.extend(M @ v.co for v in o.data.vertices); F.extend(tuple(i + b for i in p.vertices) for p in o.data.polygons)
    own = {o.name for o in s.protos}; moving = [o for n, o in nodes.items() if n not in own and n not in ("fine", "flags") and o.type == 'MESH']
    for o in statics + moving: add(o)
    for x, y, z, r, zn, ty in s.mounts["aa"]: add(s.aa[ty], Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'))
    for x, y, z, r, *_ in s.mounts["ha"]: add(s.ha, Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'))
    bvh = BVHTree.FromPolygons(V, F)
    for o in statics: bake_ao(o, bvh, post=soot if o.name == "super" else None)
    for o in moving:
        if "g" in o.name[1:]: bake_ao(o, bvh, k=0.5, post=muzzle(s.M_S if o.name[0] == "T" else s.S_S))   # 砲管
        else: bake_ao(o, bvh)
    for o in s.protos:   # 小砲原型：只算自身遮蔽＋地面
        vv = [v.co.copy() for v in o.data.vertices]; ff = [tuple(p.vertices) for p in o.data.polygons]; b = len(vv)
        vv += [Vector((-9, -9, -0.03)), Vector((9, -9, -0.03)), Vector((9, 9, -0.03)), Vector((-9, 9, -0.03))]; ff.append((b, b + 1, b + 2, b + 3))
        bake_ao(o, BVHTree.FromPolygons(vv, ff), dist=3.0, k=0.7)
    s.deck_ao = deck_ao(s, bvh); print("AO baked %.1fs" % (time.time() - t0))
