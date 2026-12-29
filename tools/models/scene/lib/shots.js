// 固定角度的圖：俯視、任務高度、開場、每個灘頭、機位、接點與地面種類。
'use strict';
const fs = require('fs');
const path = require('path');
const { open } = require('./gallery.js');

async function shots(dir, scenes, out) {
  const v = await open(dir, { width: 844, height: 390 }, 2);
  try {
    for (const s of scenes) {
      const to = path.join(out, s.id); fs.mkdirSync(to, { recursive: true });
      const a = JSON.parse(fs.readFileSync(path.join(dir, 'data', s.id, 'anchors.json'), 'utf8')).anchors; const R = JSON.parse(fs.readFileSync(path.join(dir, 'data', s.id, 'terrain.json'), 'utf8')).radiusM; const C = JSON.parse(fs.readFileSync(path.join(dir, 'data', s.id, 'terrain.json'), 'utf8')).height.find((b) => b.id !== 'rest');
      const top = { eye: [0, 0, R * 2.3], hdg: 0, pitch: -89.9, fov: 50 };
      const cams = { 俯視: [top, 'pass'], '俯視-地面種類': [top, 'pass', { kind: true }], '俯視-接點': [{ eye: [0, 0, R * 2.3], hdg: 0, pitch: -89.9, fov: 50 }, 'pass', { anchors: true }], 飛越: [{ eye: [R, -R, R * 0.55], hdg: 315, pitch: -21, fov: 50 }, 'pass'] };
      if (R > 5000 && C) { const w = Math.max((C.nx - 1) * C.stepM, ((C.ny - 1) * C.stepM) * 2); const near = { eye: [C.at[0] + ((C.nx - 1) * C.stepM) / 2, C.at[1] + ((C.ny - 1) * C.stepM) / 2, w * 0.62], hdg: 0, pitch: -89.9, fov: 50 }; cams['俯視-交戰區'] = [near, 'pass']; cams['俯視-交戰區-接點'] = [near, 'pass', { anchors: true }]; }
      for (const [n, x] of Object.entries(a)) if (x.at && /^(cam|beach|spawn)_/.test(n)) { const r = (x.hdg * Math.PI) / 180; const back = n.startsWith('beach') ? 90 : 0; cams[n] = [{ eye: [x.at[0] - Math.sin(r) * back, x.at[1] - Math.cos(r) * back, 0], hdg: x.hdg || 0, pitch: n.startsWith('cam_') ? -8 : 0, fov: x.fov || 50, up: x.up || 3 }, (x.up || 0) > 100 ? 'pass' : 'ground']; }
      for (const [name, [cam, look, extra]] of Object.entries(cams)) {
        await v.page.evaluate(async ([id, c, l, e]) => { const w = window.scenes; await w.set({ id, look: l, quality: 'auto', shot: true, kind: false, anchors: false, ...e }); if (c.up) c.eye[2] = Math.max(0, w.height(c.eye[0], c.eye[1])) + c.up; await w.set({ cam: c }, false); }, [s.id, cam, look, extra || {}]);
        await v.page.screenshot({ path: path.join(to, `${name}.jpg`), type: 'jpeg', quality: 82 });
      }
      console.log(`${s.id}：${Object.keys(cams).length} 張圖`);
    }
    if (v.errors.length) throw new Error(v.errors.join('；'));
  } finally { await v.close(); }
}
module.exports = { shots };
