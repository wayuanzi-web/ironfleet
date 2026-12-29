"""會飄的旗：獨立節點 flags，每面一個格子網格，貼一張圖集（0 軍艦旗、1 中將旗、2 Z 旗）。飄動由遊戲的著色器做。
UV0＝圖集；UV1＝(沿旗長 0–1, 旗長公尺)，著色器用它還原旗桿側的點再依風向轉。"""
import bpy, bmesh, json, math
from PIL import Image, ImageDraw, ImageFilter
from lib.geom import nodes
from lib.session import B, CINE, Gm, KIND


def flag_tex(path):
    W, H = 768, 512; out = Image.new("RGB", (1536, 512), (255, 255, 255))
    def sun(cx, cy_, r, rays, ray_r):
        im = Image.new("RGB", (W, H), (250, 250, 246)); d = ImageDraw.Draw(im)
        for k in range(rays):
            a0 = 2 * math.pi * (k - 0.25) / rays; a1 = 2 * math.pi * (k + 0.25) / rays
            d.polygon([(cx, cy_), (cx + ray_r * math.cos(a0), cy_ + ray_r * math.sin(a0)), (cx + ray_r * math.cos(a1), cy_ + ray_r * math.sin(a1))], fill=(190, 0, 28))
        d.ellipse([cx - r, cy_ - r, cx + r, cy_ + r], fill=(190, 0, 28)); return im, d
    im, d = sun(W / 3, H / 2, H / 4, 16, 2000)                 # 軍艦旗：日章直徑＝旗高 1/2、中心偏旗竿側 旗長 1/6、16 條光芒
    out.paste(im.resize((512, 512), Image.LANCZOS), (0, 0))
    im, d = sun(W / 2, H / 2 + H / 16, H / 4.4, 8, 2000)      # 中將旗：八條旭日置中、上緣紅帶（旗高 1/8）
    d.rectangle([0, 0, W, H / 8], fill=(190, 0, 28)); out.paste(im.resize((512, 512), Image.LANCZOS), (512, 0))
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im); c_ = (W / 2, H / 2)   # Z 旗：上黃、旗竿側黑、下紅、外側藍
    d.polygon([(0, 0), (W, 0), c_], fill=(245, 200, 0)); d.polygon([(0, 0), (0, H), c_], fill=(18, 18, 20)); d.polygon([(0, H), (W, H), c_], fill=(200, 16, 30)); d.polygon([(W, 0), (W, H), c_], fill=(20, 50, 160))
    out.paste(im.resize((512, 512), Image.LANCZOS), (1024, 0))
    out = out.filter(ImageFilter.GaussianBlur(0.6)); out.save(path); return path


def build(FLAGS, path, parent):
    """FLAGS＝[名稱, 旗桿側頂點 (x, y, z), 旗長, 旗高, 圖集第幾格]。做出獨立節點 flags，掛在 parent 下。"""
    flag_tex(path)
    m = bpy.data.materials.new("flag"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.92; b.inputs["Metallic"].default_value = 0.0; m.use_backface_culling = False
    bm = bmesh.new(); uv0 = bm.loops.layers.uv.new("UVMap"); uv1 = bm.loops.layers.uv.new("UVFlag")
    NU, NV = (12, 7) if KIND == "wreck" else (18, 10) if CINE else (10, 6)   # 殘骸（沉沒過場）較粗
    for name, (hx, hy, hz), Lf, Hf, slot in FLAGS:
        g = [[bm.verts.new(B(hx, hy - Hf * j / NV, hz + Lf * i / NU)) for j in range(NV + 1)] for i in range(NU + 1)]
        for i in range(NU):
            for j in range(NV):
                f = bm.faces.new((g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]))
                for l in f.loops:
                    co = Gm(l.vert.co); u = (co[2] - hz) / Lf; v = (hy - co[1]) / Hf
                    l[uv0].uv = ((slot + u) / 3.0, 1.0 - v); l[uv1].uv = (u, Lf)
    me = bpy.data.meshes.new("flags"); bm.to_mesh(me); bm.free()
    for p_ in me.polygons: p_.use_smooth = True
    me.materials.append(m); ob = bpy.data.objects.new("flags", me); bpy.context.collection.objects.link(ob); ob.parent = parent
    ob["flags"] = json.dumps([[n, [round(c, 3) for c in h], L_, H_] for n, h, L_, H_, _ in FLAGS], ensure_ascii=False)
    nodes["flags"] = ob; return ob
