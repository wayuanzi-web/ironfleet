"""這一次要建什麼：模型資料夾、輸出檔、哪一份。一個行程只建一艘，所以直接放在模組裡，其他模組明確匯入。
座標：參數用遊戲座標（x 右舷、y 上、0＝水線、z 往艦艉，艦艏在 -z）；Blender 裡是 (x, -z, y)，輸出 glTF 時 Y 朝上，回到遊戲座標。
"""
import collections, json, os, random, sys
import bpy
from mathutils import Vector

KINDS = ("game", "close", "wreck", "audit", "audit-close", "body", "body-close", "part", "part-close")   # 平常版、近景、殘骸、零件稽核（平常版、近景；不輸出模型）；body、part 是管線要的船身與零件（warship.py、part.py）
PIPE = ("body", "part")
if len(sys.argv) != 4 or sys.argv[3] not in KINDS: sys.exit("用法：python ship.py <模型資料夾> <輸出.glb> <%s>" % "|".join(KINDS))
SRC, OUT, KIND = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), sys.argv[3]
CINE = KIND in ("close", "wreck", "audit-close", "body-close", "part-close")   # 近景的細節全開：輸出 CINE 根節點（同 LOD0 結構）＋高細機砲原型，不出 LOD1、LOD2。殘骸用近景的網格切
AUDIT = KIND.startswith("audit")
TEXD = os.path.dirname(OUT)                        # 貼圖放在輸出檔旁邊
def load(name): return json.load(open(os.path.join(SRC, name), encoding="utf8"))
P = load("params.json") if KIND.startswith(PIPE) else {**load("ship.json"), **load("params.json")}   # params.json 是標準格式；ship.json 是還沒拆進標準格式的大和資料
if KIND.startswith(PIPE): P["colors"] = collections.defaultdict(lambda: (0.5, 0.5, 0.5))   # 顏色由管線上，這裡用不到
def part(id):
    """零件庫裡一個零件的資料。先找自己的包，再找共用的。"""
    packs = os.path.join(SRC, "../../../..")   # packs/<包>/models/<類>/<代號>
    f = next(f for f in (os.path.join(SRC, "../../parts", id, "params.json"), os.path.join(packs, "common/models/parts", id, "params.json")) if os.path.exists(f))
    return json.load(open(f, encoding="utf8"))
L = P.get("dims", {}).get("length", 1.0)   # 零件沒有 dims
Z0 = -L / 2
B = lambda x, y, z: Vector((x, -z, y))
Gm = lambda v: (v.x, v.z, -v.y)
srgb = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
os.makedirs(TEXD, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(11)
