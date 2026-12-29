// 新兵器或新武器的表：必填的格子都先放一組說得過去的數字，全部列在 assumed（沒查證）；查到一格就搬到 sources。
// 用法：node tools/new-unit.js --pack pacific --id example-1944 --kind destroyer [--model 模型代號] [--like pacific.另一個]
//   --kind　兵器：battleship cruiser destroyer carrier cargo｜submarine｜fighter bomber jet｜tank landing-craft｜gun-post flak｜rifle
//   　　　　武器：gun shell flak-shell bomb rocket missile torpedo depth store
//   --like　從這一個抄數字（同一類才行），一樣全部當成沒查證
// 船體 hull.json、沉沒檔 sink.json 由模型管線產生，這裡不寫。
'use strict';
const fs = require('fs');
const path = require('path');
const { options, needId, write, main } = require('./new-lib.js');

const eye = (rangeM) => [{ kind: 'eye', rangeM }];
const one = (zone) => [{ id: 'e1', power: 1, ...(zone && { zone }) }];
const ship = (maxSpeed, turnRate, tons, draft, more) => ({ class: 'ship', move: [{ kind: 'surface', params: { maxSpeed, accel: 0.1, turnRate } }], engines: one('engine'), draft, tons, sensors: eye(18000), sound: 'engine-ship', ...more });
const plane = (params, prop, more) => ({ class: 'air', move: [{ kind: 'fixed-wing', params }], ...(prop && { prop }), engines: one('nose'), sensors: eye(9000), sound: 'engine-a', ...more });
const land = (cls, move, more) => ({ class: cls, move: [move], sensors: eye(3000), sound: 'engine-t', ...more });
const UNITS = {
  battleship: ship(13, 1.2, 40000, 10), cruiser: ship(17, 2, 12000, 6), destroyer: ship(18, 4, 2200, 4), carrier: ship(16, 1.5, 25000, 8), cargo: ship(6, 1.5, 9000, 7),
  submarine: { class: 'sub', move: [{ kind: 'sub', params: { maxSpeed: 10, accel: 0.1, turnRate: 2, submergedSpeed: 4.5, maxDepthM: 100 } }], engines: one('engine'), draft: 5, tons: 2000, sensors: eye(12000), sound: 'engine-ship' },
  fighter: plane({ massKg: 3000, areaM2: 22, thrustMilN: 11000, thrustMaxN: 12000, maxG: 7, rollRate: 90, cruise: 110 }, { stall: 32, ceilingM: 10000 }),
  bomber: plane({ massKg: 7000, areaM2: 45, thrustMilN: 18000, thrustMaxN: 20000, maxG: 5, rollRate: 60, cruise: 90 }, { stall: 35, ceilingM: 7000 }),
  jet: plane({ massKg: 16000, areaM2: 46, thrustMilN: 120000, thrustMaxN: 190000, maxG: 8, rollRate: 220, cruise: 240 }),
  tank: land('vehicle', { kind: 'tracked', params: { maxSpeed: 11, accel: 1, turnRate: 30 } }, { engines: one(), traction: { type: 'tracked', climbM: 0.6, gradeDeg: 30 }, fordM: 1 }),
  'landing-craft': land('vehicle', { kind: 'surface', params: { maxSpeed: 5, accel: 0.5, turnRate: 12, beachable: true } }, { engines: one(), fordM: 1 }),
  'gun-post': land('fixed', { kind: 'static', params: {} }), flak: land('fixed', { kind: 'static', params: {} }),
  rifle: land('squad', { kind: 'walk', params: { speed: 1.6 } }, { squad: { members: 8, spacingM: 4, pinnedAt: 0.5 } }),
};
const blast = (power, radiusM) => ({ kind: 'blast', power, ...(radiusM && { radiusM }) });
const WEAPONS = {
  gun: { class: 'gun', chargeKg: 0.01, calMm: 20, speed: 800, rpm: 500, damage: { kind: 'pierce', power: 2 } },
  shell: { class: 'shell', chargeKg: 3, massKg: 25, calMm: 127, speed: 790, reloadSec: 4, damage: blast(60, 8) },
  'flak-shell': { class: 'flak', chargeKg: 1, massKg: 12, calMm: 88, speed: 800, reloadSec: 3, damage: blast(20, 15) },
  bomb: { class: 'bomb', chargeKg: 120, massKg: 250, damage: blast(300, 12), release: { minM: 200 } },
  rocket: { class: 'rocket', chargeKg: 3, massKg: 60, speed: 400, reloadSec: 1, damage: blast(60, 6) },
  missile: { class: 'missile', chargeKg: 200, massKg: 550, speed: 280, reloadSec: 3, damage: blast(900), lock: { kinds: ['ship'], minM: 1200, maxM: 30000, coneDeg: 30, timeSec: 1 }, guidance: { type: 'antiship' }, flight: { thrust: 40 } },
  torpedo: { class: 'torpedo', chargeKg: 270, massKg: 900, speed: 17, reloadSec: 40, damage: { kind: 'underwater', power: 0, holeM2: 10 }, release: { maxM: 60, maxSpeed: 80, onFail: 'dud' }, depth: [1, 3, 6], armM: 180 },
  depth: { class: 'depth', chargeKg: 130, massKg: 190, speed: 4, reloadSec: 6, damage: blast(300, 10), depth: [30, 60, 100] },
  store: { class: 'store', chargeKg: 0, massKg: 200 },
};
const FIXED = ['id', 'schema', 'class', 'kind', 'model', 'sound', 'sources', 'assumed'];

/** 組出 { 路徑: 內容 }。like：要抄的那一份 */
function make({ pack, id, kind, model, like }) {
  const weapon = Object.hasOwn(WEAPONS, kind);
  const base = weapon ? WEAPONS[kind] : UNITS[kind];
  if (!base) throw new Error(`--kind 要是：${Object.keys(UNITS).join('、')}；或武器 ${Object.keys(WEAPONS).join('、')}`);
  if (like && like.class !== base.class) throw new Error(`--like 那一個是 ${like.class}，${kind} 是 ${base.class}，不同類`);
  const { variants, ...copy } = like ?? {};
  const body = { ...base, ...copy };
  const file = { id: `${pack}.${id}`, schema: 1, class: base.class, ...(!weapon && { kind }), ...Object.fromEntries(Object.entries(body).filter(([k]) => !FIXED.includes(k))), ...(!weapon && { model: model || id, sound: body.sound }), sources: [] };
  file.assumed = Object.keys(file).filter((k) => !FIXED.includes(k));
  return { [`packs/${pack}/units/${id}/${weapon ? 'weapon' : 'unit'}.json`]: file };
}
module.exports = { make, KINDS: [...Object.keys(UNITS), ...Object.keys(WEAPONS)] };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { pack: '', id: '', kind: '', model: '', like: '' });
    const root = process.cwd();
    const file = (u, n) => { const [p, x] = u.split('.'); return path.join(root, `packs/${p}/units/${x}/${n}.json`); };
    const src = o.like && ['unit', 'weapon'].map((n) => file(o.like, n)).find((f) => fs.existsSync(f));
    if (o.like && !src) throw new Error(`找不到 ${o.like}`);
    const files = make({ pack: needId(o.pack), id: needId(o.id), kind: o.kind, model: o.model, like: src ? JSON.parse(fs.readFileSync(src, 'utf8')) : null });
    const [[name, body]] = Object.entries(files);
    // 模型線先放的那一份只有代號與模型，可以填；已經有內容的不蓋
    const { isBlank } = require('../engine/schema/checks/files.js');
    const old = fs.existsSync(path.join(root, name)) ? JSON.parse(fs.readFileSync(path.join(root, name), 'utf8')) : null;
    if (old && body.kind && isBlank(old)) {
      if (old.class !== body.class) throw new Error(`${name} 已經登記成 ${old.class}，${o.kind} 是 ${body.class}`);
      fs.writeFileSync(path.join(root, name), `${JSON.stringify({ ...body, ...old }, null, 1)}\n`);
      console.log(`填好了（代號與模型照原來的）：${name}`);
    } else console.log(`寫好了：${write(root, files).join('、')}`);
    const { OBJECTS, MOVES } = require('../engine/schema/index.js');
    const table = OBJECTS[body.kind ? '兵器表' : '武器'];
    console.log('\n下面每一格都還沒查證，查到一格就從 assumed 搬到 sources：');
    for (const k of body.assumed) console.log(`・${k}　${table[k][4] || table[k][0].s}`);
    for (const m of body.move ?? []) for (const [k, v] of Object.entries(m.params)) console.log(`　　${m.kind}.${k} ＝ ${v}　${MOVES[m.kind][k][0]}${MOVES[m.kind][k][5] ? `，${MOVES[m.kind][k][5]}` : ''}`);
    console.log(`\n${require('./check/draft.js').draft(root, name).text}`);
  });
}
