"""輸出：場景 → .glb（沒壓縮）。壓縮由管線做（tools/models/lib/process.mjs）：貼圖先轉 webp，網格壓縮永遠最後。"""
import json, os
import bpy
from lib.session import CINE, OUT, P

def save():
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_extras=True, export_image_format='JPEG', export_vertex_color='ACTIVE', export_all_vertex_colors=False)
def measure(objects, hull):
    """量做出來的船：全長、寬、吃水、高、水線寬（水線上下 0.4 公尺內的船殼頂點）。"""
    pts = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
    xs = [p.x for p in pts]; ys = [p.y for p in pts]; zs = [p.z for p in pts]
    dims = {"length": max(ys) - min(ys), "beam": max(xs) - min(xs), "draft": -min(zs), "height": max(zs)}
    wl = [abs(p.x) for p in (hull.matrix_world @ v.co for v in hull.data.vertices) if abs(p.z) < 0.4]; dims["wlBeam"] = 2 * max(wl) if wl else 0
    return dims
def report(stats, dims):
    """印一份報告：檔案大小、各部分三角形、主尺寸和參數檔差幾 %（2% 以上會點名）。三角形只列出，不擋。"""
    ref = P["dims"]
    rep = {"bytes": os.path.getsize(OUT), "triangles": stats, "dims": {k: round(v, 3) for k, v in dims.items()},
           "dimsErrorPct": {k: round(100 * (dims[k] - ref[k]) / ref[k], 2) for k in ("length", "beam", "wlBeam", "draft")}}
    print("REPORT " + json.dumps(rep, ensure_ascii=False))
    bad = [k for k, v in rep["dimsErrorPct"].items() if abs(v) >= 2]
    print("CHECK dims " + ("ok" if not bad else "OFF " + ",".join(bad)))
