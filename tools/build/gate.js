// check 的門：前置工作有失敗或取消，check 就跟著紅；沒動到所以略過的不算失敗。
// 用法 NEEDS='<toJSON(needs)>' node tools/build/gate.js
'use strict';
function gate(needs, must = ['changes']) {
  const bad = [];
  for (const [name, { result }] of Object.entries(needs)) {
    if (result === 'success' || (result === 'skipped' && !must.includes(name))) continue;
    bad.push(`${name}：${result}`);
  }
  for (const m of must) if (!needs[m]) bad.push(`${m}：不見了`);
  return bad;
}
module.exports = { gate };

if (require.main === module) {
  const bad = gate(JSON.parse(process.env.NEEDS || '{}'));
  if (bad.length) { console.error(`前置工作沒過：\n${bad.join('\n')}`); process.exit(1); }
  console.log('前置工作都過（略過的是這次沒動到）');
}
