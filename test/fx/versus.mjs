// 團塊版與貼圖序列版並排。用法：node test/fx/versus.mjs 輸出.jpg [編號,逗號隔開；編號後面加 +powder 就換成那一種火球] [秒數,逗號隔開] [sea|land|ship|air] [day|dusk|night] [鏡頭離幾公尺，0 照效果大小]
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DATA } from './rig.mjs';
import { DUSK, open } from './shoot.mjs';
const [out = 'out/versus.jpg', ids = 'blast.he', secs = '0.1,0.3,0.6,1,1.6', place = 'land', hour = 'day', near = '0'] = process.argv.slice(2), w = await open({ size: [640, 360] }), shots = /** @type {Record<string, string>} */ ({});
try {
  for (const puffs of [true, false]) {
    await w.page.evaluate(o => window.open_(o), { puffs, land: place === 'land', night: hour === 'night', env: hour === 'dusk' ? DUSK : {} });
    for (const id of ids.split(',')) {
      const [base, kind] = id.split('+'), spec = DATA.table[base], far = +near || Math.max(40, Math.min(900, (spec.lenM ?? (spec.lenS ?? 18) * Math.cbrt(spec.drive?.def ?? 100)) * 1.1));
      await w.page.evaluate(({ id, base, kind, place, far }) => { const S = window.S; if (kind) S.D.table[id] = { ...S.D.table[base], id, looks: {}, parts: S.D.table[base].parts.map(p => (p.p === 'ball' ? { ...p, kind } : p)) }; S.fx.clear(); for (const u of [...S.units.keys()]) S.drop(u); const x = place === 'land' ? 150 : 0, z = place === 'land' ? -120 : 0, y = (place === 'land' ? S.ground(x, z) : 0) + { land: 0, sea: 0, ship: 9, air: 60 }[place]; if (place === 'ship') S.put(1, 'ship', [0, 0, 0]); Object.assign(S.eye, { at: [x, y + far * 0.14, z], far, yaw: 0.5 }); S.fx.play(id, [x, y, z + (place === 'ship' ? 12 : 0)], { seed: 7, dose: { medium: { land: 'ground', sea: 'surface', ship: 'skin', air: 'air' }[place], mat: { land: 'soil', sea: 'water', ship: 'steel', air: 'none' }[place] } }); S.t0 = S.snap.t; }, { id, base, kind, place, far });
      for (const s of secs.split(',')) { await w.page.evaluate(s => { const S = window.S; while (S.snap.t < S.t0 + s - 1e-6) { const left = S.t0 + s - S.snap.t, d = Math.min(1 / 30, left); S.step(d, [], d, left - d > 0.12); } }, +s); shots[`${id}|${s}|${puffs}`] = (await w.page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64'); }
    }
  }
  if (w.bad.length) console.log(w.bad.slice(0, 3).join('\n'));
  const rows = ids.split(',').flatMap(id => secs.split(',').map(s => `<tr><td colspan=2>${{ he: '高爆火球', fuel: '燃料火球', powder: '殉爆火球' }[id.split('+')[1]] ?? id}，${s} 秒</td></tr><tr>${[true, false].map(p => `<td><img src="data:image/jpeg;base64,${shots[`${id}|${s}|${p}`]}"></td>`).join('')}</tr>`));
  await w.page.setContent(`<style>body{margin:0;background:#14171b;color:#fff;font:18px sans-serif;text-align:center;width:1290px}td{padding:2px}img{display:block;width:640px}</style><table cellspacing=0><tr><th>團塊版（1-f2）</th><th>貼圖序列版（1-f9）</th></tr>${rows.join('')}</table>`); mkdirSync(dirname(out), { recursive: true });
  await w.page.setViewportSize({ width: 1290, height: 800 }); await w.page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 88 }); console.log(out);
} finally { await w.close(); }
