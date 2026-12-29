export default {
 "說明": "上限檔。view＝畫面的預設預算與自動調整（可以超過，只列出）；slots＝模擬的預設名額（可以放寬，只列出）；guard＝硬保護與核心自己的時限（會擋，只准變嚴）。全部是預設值，1-9b 照手機實測改。讀的人：core、base、world、檢查工具",
 "schema": 1,
 "view": {
  "tiers": {
   "low": {"draws": 140, "tris": 250000, "closeModels": 0, "closeSegs": 0, "tex": "half", "texMB": [110, 110], "res": 0.75, "shadow": "none", "lights": 1, "fx": {"detail": 0.6, "particles": 400, "tris": 3000, "draws": 9, "voices": 8}, "pipHz": 10},
   "standard": {"draws": 200, "tris": 400000, "closeModels": 1, "closeSegs": 1, "tex": "full", "texMB": [220, 260], "res": 1, "shadow": "own+nearest", "lights": 2, "fx": {"detail": 1, "particles": 900, "tris": 24000, "draws": 18, "voices": 16}, "pipHz": 20},
   "fine": {"draws": 300, "tris": 600000, "closeModels": 1, "closeSegs": 2, "tex": "full", "texMB": [260, 340], "res": 1, "shadow": "full", "lights": 4, "fx": {"detail": 1.5, "particles": 1600, "tris": 42000, "draws": 22, "voices": 24}, "pipHz": 30},
   "unlimited": {"draws": null, "tris": null, "closeModels": null, "closeSegs": null, "tex": "full", "texMB": null, "res": 1, "shadow": "full", "lights": 4, "fx": {"detail": 4, "particles": 4000, "tris": 155000, "draws": 26, "voices": 32}, "pipHz": 30}
  },
  "auto": {
   "lookEverySec": 2,
   "quality": {"start": "unlimited", "floorFps": 30},
   "smooth": {"start": "standard", "floorFps": 45},
   "cineFloorFps": 30,
   "toleranceFps": 2,
   "back": {"overFloor": 1.2, "holdSec": 3, "cooldownSec": 20, "maxTries": 2},
   "noGain": {"steps": 2, "lessThanFps": 1, "then": "busy", "busyDownMs": 28, "busyBackMs": 22},
   "trial": {"sec": 3, "windowSec": 0.5, "dropPerWindow": 2}
  },
  "steps": [{"step": 1, "what": "遠處的效果、煙與水花；陰影、海與天跟著；小窗更新頻率", "knobs": ["fx", "shadow", "ocean", "pip"]}, {"step": 2, "what": "兵器近景：從最遠的模型開始收", "knobs": ["close-ups"]}, {"step": 3, "what": "第二艘船退到 LOD1", "knobs": ["second-ship"]}, {"step": 4, "what": "遠處的飛機、車輛、火點退一層；遠處貼圖退成一半", "knobs": ["far-units", "far-tex"]}, {"step": 5, "what": "場景：近圈縮回、收小東西、植被減半", "knobs": ["scene-near", "props", "plants"]}, {"step": 6, "what": "場景近圈退成中圈", "knobs": ["scene-mid"]}, {"step": 7, "what": "最近一艘退到平常的遠近層", "knobs": ["nearest-ship"]}, {"step": 8, "what": "算繪解析度", "knobs": ["resolution"]}],
  "budget": {
   "tris": {"at": "tiers.*.tris", "knobs": []},
   "draws": {"at": "tiers.*.draws", "knobs": []},
   "close": {"at": "tiers.*.closeModels", "knobs": ["close-ups", "second-ship", "nearest-ship"]},
   "closeSegs": {"at": "tiers.*.closeSegs", "knobs": ["close-ups"]},
   "scene": {"at": "sceneRings.outM", "owner": "0-5b", "knobs": ["scene-near", "props", "plants", "scene-mid"]},
   "particles": {"at": "tiers.*.fx.particles", "knobs": ["fx"]},
   "textures": {"at": "tiers.*.texMB.1", "knobs": ["far-tex"]},
   "downloadStart": {"at": "download.beforeMB", "knobs": []},
   "downloadHold": {"at": "download.holdMB", "knobs": []},
   "downloadTotal": {"at": "download.totalMB", "knobs": []}
  },
  "download": {
   "beforeMB": 8,
   "holdMB": 16,
   "totalMB": 32,
   "retrySec": [1, 2, 4],
   "uploadMsPerFrame": 2
  },
  "sceneRings": {
   "looks": {"ground": {"belowM": 100, "stepM": 2, "tris": [50000, 100000, 150000], "draws": [15, 25, 35]}, "pass": {"belowM": 3000, "stepM": 8, "tris": [40000, 80000, 120000], "draws": [14, 20, 30]}, "high": {"belowM": null, "stepM": 32, "tris": [20000, 30000, 50000], "draws": [8, 12, 16]}},
   "outM": {"near": [200, 300, 450], "mid": 1000, "far": 4000},
   "back": 1.15,
   "autoStart": 2,
   "nearLoad": {"tileM": 600, "aheadSec": 20, "releaseM": 1500}
  }
 },
 "slots": {
  "factor": 1,
  "ship": 12,
  "air": 24,
  "vehicle": 12,
  "fixed": 24,
  "squad": 12,
  "autoOpenMax": 2,
  "attackers": {
   "air": 6,
   "ship": 4,
   "fixed": 8,
   "vehicle": 4
  },
  "inflight": {
   "missile": 16,
   "bomb": 24,
   "torpedo": 8
  },
  "pools": {
   "bullet": 2048,
   "shell": 384,
   "missile": 96,
   "bomb": 96,
   "torpedo": 48,
   "depth": 64
  },
  "world": {
   "marks": 64,
   "fires": 64,
   "slicks": 24,
   "wrecks": 32,
   "areas": 48,
   "gridCells": 20000,
   "decor": 600
  }
 },
 "guard": {
  "stepMs": 4,
  "frameSimMs": 12,
  "showEventsPerStep": 256,
  "aheadPerStep": 20,
  "settleSec": 300,
  "quietSec": 30,
  "segMaxSec": 1800,
  "askSec": 90,
  "memoryMB": 800,
  "memory": {
   "startAt": 0.8,
   "stopAt": 0.72,
   "codeMB": 120,
   "order": ["hidden-close-wreck", "far-close-lod0", "left-scene-near", "far-tex-half+fx-tex", "stop-new-close"],
   "tagSec": 6
  },
  "rate": {
   "pause": [0, 0],
   "seat": [0, 8],
   "mode": [0.3, 1],
   "coach": [0, 1],
   "choice": [0.3, 1],
   "kill-cam": [0.35, 1],
   "cine": [0, 1],
   "contact": [0, 1]
  }
 }
};
