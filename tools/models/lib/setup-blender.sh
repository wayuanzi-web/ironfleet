#!/bin/sh
# 裝建模工具（Blender 的 Python 模組）。機器閒置會被回收，隨時可以重跑。用法：sh tools/models/lib/setup-blender.sh <放哪裡，repo 以外>
set -e
dir="${1:?要給一個 repo 以外的資料夾}"
py="$(command -v python3.11 || ls -d "${RUNNER_TOOL_CACHE:-/nowhere}"/Python/3.11.*/x64/bin/python3.11 2>/dev/null | tail -1)"
[ -n "$py" ] || { echo "沒有 Python 3.11" >&2; exit 1; }
if command -v flock >/dev/null; then exec 9>"$dir.lock"; flock 9; fi   # 同時有兩個在裝：後到的等
[ -x "$dir/bin/python" ] || "$py" -m venv "$dir"
"$dir/bin/pip" install -q bpy==4.2.23 numpy==2.4.6 pillow==13.0.0 scipy==1.17.1
fc-list 2>/dev/null | grep -q DejaVu || echo "缺 DejaVu 字型：先裝 fonts-dejavu-core"
echo "export MODELS_PYTHON=$dir/bin/python"
