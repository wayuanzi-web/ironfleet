"""遠距層：全部合成一片 → 把靠近的頂點焊起來 → 丟掉小零件 → 減面 → 重算硬邊。"""
import math
import bpy, bmesh
from mathutils import Matrix
from lib.session import B

def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; obs[0].data.name = name; return obs[0]
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
def flat_copy(o):
    """複製一份、把位置烘進去、拿掉附加資料。"""
    d = o.copy(); d.data = o.data.copy(); d.parent = None; d.matrix_world = o.matrix_world.copy()
    for k in list(d.keys()): del d[k]
    bpy.context.collection.objects.link(d); return d
def place_copies(proto, lst):
    """照擺放表 [x, y, z, 朝向, …] 複製小砲。"""
    out = []
    for x, y, z, r, *_ in lst:
        d = proto.copy(); d.data = proto.data.copy(); d.parent = None
        d.matrix_world = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'); bpy.context.collection.objects.link(d); out.append(d)
    return out
def drop_small(bm, size):
    """丟掉對角線小於 size 公尺的獨立塊（欄杆、線纜、小箱子）。不先丟，減面會把船殼吃出大洞。"""
    bm.verts.ensure_lookup_table(); seen = set(); kill = []
    for v0 in bm.verts:
        if v0.index in seen: continue
        isl = [v0]; seen.add(v0.index); k = 0
        while k < len(isl):
            for e in isl[k].link_edges:
                w = e.other_vert(isl[k])
                if w.index not in seen: seen.add(w.index); isl.append(w)
            k += 1
        xs_ = [v.co.x for v in isl]; ys_ = [v.co.y for v in isl]; zs_ = [v.co.z for v in isl]
        if math.dist((min(xs_), min(ys_), min(zs_)), (max(xs_), max(ys_), max(zs_))) < size: kill += isl
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
def make(copies, name, target, drop=0.0):
    """copies：已經複製好的物件（會被併掉）。target：目標三角形數。drop：丟掉小於幾公尺的零件，0＝不丟。回傳做好的物件。"""
    j = join(copies, name)
    bpy.context.view_layer.objects.active = j; bpy.ops.object.select_all(action='DESELECT'); j.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(j.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02)
    if drop: drop_small(bm, drop)
    bm.to_mesh(j.data); bm.free()
    if drop:
        m = j.modifiers.new("pl", "DECIMATE"); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(4); bpy.ops.object.modifier_apply(modifier="pl")
        m = j.modifiers.new("tr", "TRIANGULATE"); bpy.ops.object.modifier_apply(modifier="tr")
    m = j.modifiers.new("dec", "DECIMATE"); m.ratio = min(1.0, target / max(1, tri(j)))
    bpy.ops.object.modifier_apply(modifier="dec")
    # 減面後重算法線並依角度切硬邊（不然整片平滑，砲塔、甲板室變成圓鼓鼓的，換層時明暗會跳）
    bm = bmesh.new(); bm.from_mesh(j.data); bm.normal_update()
    se = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
    bmesh.ops.split_edges(bm, edges=se)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(j.data); bm.free(); return j
