#!/bin/sh
# 裝建模工具（Blender 的 Python 模組）。機器閒置會被回收，隨時可以重跑。用法：sh tools/models/lib/setup-blender.sh <放哪裡，repo 以外>
set -e
dir="${1:?要給一個 repo 以外的資料夾}"
[ -x "$dir/bin/python" ] || python3.11 -m venv "$dir"
"$dir/bin/pip" install -q bpy==4.2.23 numpy==2.4.6 pillow==13.0.0 scipy==1.17.1
fc-list 2>/dev/null | grep -q DejaVu || echo "缺 DejaVu 字型：先裝 fonts-dejavu-core"
echo "export MODELS_PYTHON=$dir/bin/python"
