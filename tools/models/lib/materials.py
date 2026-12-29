"""材質：名稱 → Blender 材質。貼圖路徑由 textures.py 填進 CT，第一次用到那個材質時才接上。"""
import bpy
from lib.session import CINE, P, srgb

TILE = {"hull": 9.6, "deck": 5.76, "vc": 6.0, "deckS": (6.4, 2.4), "canvasB": 1.2}   # 近景平鋪貼圖對應的公尺數（deckS：沿 z 6.4 m × 沿 x 2.4 m＝一塊甲板鋼板）
mats = {}
CT = {}   # 近景貼圖路徑（tex_* 產生後填入）：hull/deck 的 col、各材質的 nrm（法線）、orm（G＝粗糙度、B＝金屬度）、vc 的 grime
def _img(nt, path, uvname=None, noncolor=False):
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    if noncolor: t.image.colorspace_settings.name = "Non-Color"
    if uvname:
        u = nt.nodes.new("ShaderNodeUVMap"); u.uv_map = uvname; nt.links.new(u.outputs["UV"], t.inputs["Vector"])
    return t
def cine_maps(nt, b, key):
    """近景材質：法線（UV1 平鋪）、粗糙度／金屬度（UV1 平鋪）。"""
    if key + "_nrm" in CT:
        t = _img(nt, CT[key + "_nrm"], "UV1", True); nm = nt.nodes.new("ShaderNodeNormalMap"); nm.uv_map = "UV1"; nm.inputs["Strength"].default_value = 1.0
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    if key + "_orm" in CT:
        t = _img(nt, CT[key + "_orm"], "UV1", True); sp = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t.outputs["Color"], sp.inputs["Color"]); nt.links.new(sp.outputs["Green"], b.inputs["Roughness"]); nt.links.new(sp.outputs["Blue"], b.inputs["Metallic"])
def mat(name):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    if name == "vc":
        if CINE and "vc_grime" in CT:   # 頂點色 × 平鋪髒污貼圖（three.js：map × vertexColors）
            t = _img(nt, CT["vc_grime"], "UV1"); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        else:
            a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.72; b.inputs["Metallic"].default_value = 0.15
        if CINE: cine_maps(nt, b, "vc")
    elif name == "deckS":   # 艦首：近景艦艏鋼甲板（防滑紋鋼板）＝頂點色（鋼灰×AO）× 平鋪色貼圖（UV1）＋防滑紋法線＋粗糙度
        t = _img(nt, CT["deckS_col"], "UV1"); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.62; b.inputs["Metallic"].default_value = 0.0
        cine_maps(nt, b, "deckS")
    elif name == "canvasB":   # 砲衣帆布（1/10 模型：米黃帆布）＝頂點色（米黃×摺痕明暗）＋帆布紋法線＋粗糙度 0.9、金屬 0
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.9; b.inputs["Metallic"].default_value = 0.0
        cine_maps(nt, b, "canvasB")
    elif name == "glassW":   # B1 艦橋窗玻璃（近景）：深色、低粗糙、金屬 0、半透明（glTF alphaMode BLEND）；index_suggest.diff 再加菲涅耳、環境反射、省電畫質退化成不透明
        c = P["colors"]["glassW"]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Roughness"].default_value = 0.05; b.inputs["Metallic"].default_value = 0.0; b.inputs["Alpha"].default_value = P.get("super", {}).get("bridge", {}).get("glassAlpha", 0.32)
        for k_, v_ in (("surface_render_method", 'BLENDED'), ("blend_method", 'BLEND')):
            try: setattr(m, k_, v_)
            except Exception: pass
    elif name == "glassLamp":   # B1 室內燈（燈罩）：暖白自發光；index_suggest.diff 依光照預設調亮度（白天暗、黃昏亮、停電熄）
        c = P["colors"]["glassLamp"]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Emission Color"].default_value = (1.0, 0.78, 0.48, 1); b.inputs["Emission Strength"].default_value = 1.0
        b.inputs["Roughness"].default_value = 0.4; b.inputs["Metallic"].default_value = 0.0
    elif name in ("hull", "deck"):
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.new(name, 8, 8)
        nt.links.new(tex.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.85 if name == "deck" else 0.7
        b.inputs["Metallic"].default_value = 0.0 if name == "deck" else 0.15
        if CINE: cine_maps(nt, b, name)
    else:
        c = P["colors"][name]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Roughness"].default_value = {"gold": 0.38, "glass": 0.06 if CINE else 0.15, "lens": 0.2, "canvas": 0.95}.get(name, 0.7)   # 艦首：gold＝紋章金箔（風化），粗糙 0.38
        b.inputs["Metallic"].default_value = {"gold": 1.0, "dark": 0.3, "steel": 0.15, "steel2": 0.15, "glass": 0.6 if CINE else 0.0}.get(name, 0.05)   # 金箔金屬 1（明暗與鏽污走頂點色）
    mats[name] = m; return m
