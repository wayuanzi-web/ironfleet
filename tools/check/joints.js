// 接點命名（手冊4 第 3.15、3.16 節，加上 AMENDMENTS A22 的 smoke_）：模型的量測點與場景的接點，開頭只准用清單上的。
'use strict';
const MODEL = 'zone muzzle station mount fire smoke blast leak chunk eye mark cut kit'.split(' ');
const SCENE = 'spawn beach pier moor rwy pad gun cave tgt obs wall line lane area depth dig burn blast cam smoke'.split(' ');
// 不是接點、但會出現的節點：分層、分段、船殼、會轉的部位、整體
const PARTS = /^(LOD\d|CLOSE|SEG_[A-Z]|hull|root|body|intact|T\d+|TT\d+|prop\d+|rud\d+|radar\d+|flags?)$/;
function modelJoints(names, { proxy = false } = {}) {
  const bad = [];
  const ok = new RegExp(`^(${MODEL.join('|')})_[A-Za-z0-9]+(_[A-Za-z0-9]+)*$`);
  for (const n of names) if (!ok.test(n) && !PARTS.test(n)) bad.push(`接點命名：「${n}」的開頭不在清單上（${MODEL.map((m) => `${m}_`).join(' ')}）`);
  for (const n of new Set(names.filter((x, i) => names.indexOf(x) !== i))) bad.push(`接點命名：「${n}」重複`);
  const zones = names.filter((n) => n.startsWith('zone_')).length;
  if (proxy && (zones < 3 || zones > 6)) bad.push(`接點命名：替身要先切 3 到 6 塊分區，現在 ${zones} 塊`);
  return bad;
}
function sceneJoints(names) {
  const ok = new RegExp(`^(${SCENE.join('|')})_[a-z0-9]+(_[a-z0-9]+)*$`);
  return names.map((n) => n.replace(/^@/, '')).filter((n) => !ok.test(n)).map((n) => `接點命名：場景接點「${n}」的開頭不在清單上，或不是全小寫`);
}
module.exports = { modelJoints, sceneJoints };
