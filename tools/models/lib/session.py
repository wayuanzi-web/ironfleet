"""這一次要建什麼：模型資料夾、輸出檔、哪一份。一個行程只建一艘，所以直接放在模組裡，其他模組明確匯入。
座標：參數用遊戲座標（x 右舷、y 上、0＝水線、z 往艦艉，艦艏在 -z）；Blender 裡是 (x, -z, y)，輸出 glTF 時 Y 朝上，回到遊戲座標。
"""
import json, os, random, sys
import bpy
from mathutils import Vector

KINDS = ("game", "close", "wreck", "audit", "audit-close")   # 平常版、近景、殘骸、零件稽核（平常版、近景；不輸出模型）
if len(sys.argv) != 4 or sys.argv[3] not in KINDS: sys.exit("用法：python ship.py <模型資料夾> <輸出.glb> <%s>" % "|".join(KINDS))
SRC, OUT, KIND = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), sys.argv[3]
CINE = KIND in ("close", "wreck", "audit-close")   # 近景的細節全開：輸出 CINE 根節點（同 LOD0 結構）＋高細機砲原型，不出 LOD1、LOD2。殘骸用近景的網格切
AUDIT = KIND.startswith("audit")
TEXD = os.path.dirname(OUT)                        # 貼圖放在輸出檔旁邊
def load(name): return json.load(open(os.path.join(SRC, name), encoding="utf8"))
P = load("ship.json")
L, BEAM = P["dims"]["length"], P["dims"]["beam"]
Z0 = -L / 2
B = lambda x, y, z: Vector((x, -z, y))
Gm = lambda v: (v.x, v.z, -v.y)
srgb = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
os.makedirs(TEXD, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(11)
