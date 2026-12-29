"""日軍的艦載艇：內火艇、カッター。"""
import math
from lib.geom import blk, box, cyl, loft, revolve, xf
from lib.session import CINE


def bay_boat(mb, c, Lb, Bb, col="canvas", cab=True):
    """艇庫開口裡只看得到一小段的艇：簡單的圓身加艙罩。大和用。"""
    x, y, z = c
    prof = [(0, 0.05), (Lb * 0.07, Bb * 0.33), (Lb * 0.22, Bb * 0.48), (Lb * 0.7, Bb * 0.5), (Lb * 0.92, Bb * 0.42), (Lb, Bb * 0.25)]
    revolve(mb, prof, (x, y, z - Lb / 2), (0, 0, 1), "steel", 12)
    box(mb, (x, y + Bb * 0.42, z), (Bb * 0.92, 0.12, Lb * 0.72), "deckwood")
    if cab: blk(mb, (x, y + Bb * 0.42, z - Lb * 0.08), Bb * 0.6, Bb * 0.42, Lb * 0.28, col, 0.3, 0.05)
