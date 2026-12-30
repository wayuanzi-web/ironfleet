// 拍彈頭爆炸、命中與碎片這一組的連續圖，打的是真的船。用法（在 repo 根目錄，要先有 out/assets）：
// node test/fx/hits.mjs 輸出資料夾 [場面的正規式] [day|night] [鏡頭拉遠幾倍，逗號隔開] [other＝別人打的]
// 每一下都從事件送進去，和遊戲裡走同一條路；一個場面一張長條圖，每一格是一個時刻。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { open } from '../sink/shoot.mjs';

const SHIP = 'yamato-1945', LB1000 = { weapon: 'bomb', chargeKg: 240, massKg: 460, vel: [25, -230, 60], mat: 'steel', medium: 'skin', normal: [0, 1, 0] };
const FAST = [0.04, 0.2, 0.7, 2, 5, 10], WATER = [0.1, 0.5, 1.5, 3.5, 6, 12], QUICK = [0.03, 0.12, 0.4, 1.2];
const DECK = { at: [2, 6.9, -78], look: [0, 16, -78], far: 120, yaw: 0.85, pitch: -0.14 }, SIDE = { look: [20, 18, 0], far: 190, yaw: 1.05, pitch: -0.09 }, PLATE = { look: [18.6, 3.5, 10], far: 26, yaw: 1.25, pitch: -0.08 };
/** 場面：`hits` 打在船自己的哪裡（`free` 是世界座標）、`cam` 鏡頭看哪裡 */
export const SCENES = {
  deck: { secs: FAST, cam: DECK, hits: [{ ...LB1000, at: DECK.at, result: 'burst' }] },
  inside: { secs: [0.03, 0.12, 0.3, 0.8, 2.5, 8], cam: DECK, hits: [{ ...LB1000, at: DECK.at, result: 'pen' }] },
  torpedo: { secs: WATER, cam: SIDE, hits: [{ weapon: 'torpedo', chargeKg: 270, massKg: 1000, vel: [-18, 0, 0], mat: 'steel', medium: 'under', depthM: 4, normal: [1, 0, 0], at: [19, -4, 0], result: 'pen' }] },
  after: { secs: [4, 8, 15, 30], cam: { look: [22, 2, 0], far: 130, yaw: 1.05, pitch: -0.42 }, hits: [{ weapon: 'torpedo', chargeKg: 270, massKg: 1000, vel: [-18, 0, 0], mat: 'steel', medium: 'under', depthM: 4, normal: [1, 0, 0], at: [19, -4, 0], result: 'pen' }] },
  keel: { secs: WATER, cam: SIDE, hits: [{ weapon: 'torpedo', chargeKg: 490, massKg: 1600, vel: [-25, 0, 0], mat: 'steel', medium: 'under', depthM: 12, normal: [0, -1, 0], at: [0, -12, 0], result: 'burst' }] },
  near: { secs: WATER, cam: SIDE, hits: [{ ...LB1000, mat: 'water', medium: 'surface', at: [34, 0, 6], free: true }] },
  missile: { secs: FAST, cam: SIDE, hits: [{ weapon: 'missile', chargeKg: 220, massKg: 520, fuelKg: 40, vel: [-280, 0, 0], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [18.9, 5, 4], result: 'pen' }] },
  small: { secs: QUICK, cam: { look: [6, 8, -78], far: 34, yaw: 0.85, pitch: -0.14 }, hits: [0, 1, 2].map(i => ({ weapon: 'gun', chargeKg: 0.011 * (i === 2 ? 20 : 1), massKg: 0.1, vel: [-300, -500, 200], mat: 'steel', medium: 'skin', normal: [0, 1, 0], at: [i * 5, 6.9, -78 + i * 2], result: 'burst' })) },
  spark: { secs: QUICK, cam: PLATE, hits: [0, 1, 2, 3].map(i => ({ weapon: 'gun', chargeKg: 0, massKg: 0.05, vel: [-600, -300, 100], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [19.2, 2 + i, 6 + i * 2.4], result: 'burst' })) },
  dud: { secs: QUICK, cam: PLATE, hits: [{ weapon: 'bomb', chargeKg: 0, massKg: 460, vel: [-160, -120, 0], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [19.3, 3.5, 10], result: 'dud' }] },
  ricochet: { secs: QUICK, cam: PLATE, hits: [{ weapon: 'shell', chargeKg: 30, massKg: 100, vel: [-190, -60, -420], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [19.3, 3.5, 10], result: 'ricochet' }] },
  nopen: { secs: QUICK, cam: PLATE, hits: [{ weapon: 'shell', chargeKg: 30, massKg: 100, vel: [-480, -60, 0], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [19.3, 3.5, 10], result: 'no-pen' }] },
  through: { secs: QUICK, cam: { look: [0, 5, -100], far: 40, yaw: 3.0, pitch: -0.5 }, hits: [{ weapon: 'shell', chargeKg: 30, massKg: 100, vel: [-480, -60, 0], mat: 'steel', medium: 'skin', normal: [1, 0, 0], at: [9.7, 5.5, -100], result: 'through' }] },
  // 同一顆彈、同一個落點、同一個鏡頭，只換結果：遠看也要一眼分得出（照這樣跑：'same-.*' day 9）
  ...Object.fromEntries(['burst', 'pen', 'dud', 'ricochet', 'no-pen'].map(result => [`same-${result}`, { secs: [0.06, 0.3, 1, 5], cam: DECK, hits: [{ ...LB1000, vel: result === 'ricochet' ? [150, -90, 60] : LB1000.vel, ...(result === 'dud' ? { chargeKg: 0 } : {}), at: DECK.at, result }] }])),
  float: { secs: [3, 12, 25, 60], cam: { look: [0, 0, 0], far: 70, yaw: 0.85, pitch: -0.32 }, bare: true, hits: [], play: ['debris.float', [0, 0, 0], { dose: { sizeM: 120, medium: 'surface' } }] },
  bullets: { secs: QUICK, cam: { look: [40, 1, 0], far: 22, yaw: 0.6, pitch: -0.2 }, hits: [0, 1, 2, 3, 4, 5].map(i => ({ weapon: 'gun', chargeKg: 0, massKg: i > 3 ? 0.1 : 0.05, vel: [-100, -500, -500], mat: 'water', medium: 'surface', normal: [0, 1, 0], at: [40, 0, 6 - i * 2.4], free: true, result: 'burst' })) },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/fx-hits', only = '.', hour = 'day', pulls = '1', whose = 'hand'] = process.argv.slice(2), size = [720, 405], w = await open({ size, night: hour === 'night' }); mkdirSync(dir, { recursive: true });
  try {
    await w.page.evaluate(async ship => { await window.S.load(ship); }, SHIP);
    for (const pull of pulls.split(',').map(Number)) for (const [name, s] of Object.entries(SCENES)) if (new RegExp(`^(${only})$`).test(name) || only === '.') {
      await w.page.evaluate(({ s, ship, pull, n, hand }) => {
        const S = window.S; S.drop(); S.put(1, ship, [0, 0, s.bare ? -4000 : 0], 0); Object.assign(S.eye, { at: s.cam.look, yaw: s.cam.yaw, pitch: pull > 4 ? -0.03 : s.cam.pitch, far: s.cam.far * pull, fov: pull > 4 ? 24 : 55 }); for (let i = 0; i < 3; i++) S.step(1 / 60); S.t0 = S.snap.t;
        if (s.play) S.fx.play(...s.play); S.fx.onEvents(s.hits.map((h, i) => ({ id: n * 10 + i + 1, step: S.snap.step, tau: 1, kind: h.free ? 'miss' : 'hit', who: 9, by: 9, shot: n * 10 + i + 1, hand, ...(h.free ? {} : { target: 1 }), data: {}, impact: { depthM: 0, radiusM: 0, result: 'burst', ...h } })), S.snap);
      }, { s, ship: SHIP, pull, hand: whose !== 'other', n: Object.keys(SCENES).indexOf(name) + 1 });
      const shots = [];
      for (const sec of s.secs) {
        const r = await w.page.evaluate(sec => { const S = window.S; while (S.snap.t < S.t0 + sec - 1e-6) { const left = S.t0 + sec - S.snap.t, d = Math.min(1 / 30, left); S.step(d, left - d > 0.12); } return { ...S.fx.cost, live: S.fx.stat.live, notes: S.notes.slice(-2) }; }, sec);
        shots.push(await sharp(await w.page.screenshot()).composite([{ input: Buffer.from(`<svg width="90" height="30"><rect width="90" height="30" fill="#000a"/><text x="8" y="21" font-size="18" fill="#fff" font-family="sans-serif">${sec} s</text></svg>`), left: 0, top: 0 }]).png().toBuffer()); console.log(name, pull, sec, JSON.stringify(r));
      }
      const cols = Math.min(3, Math.ceil(shots.length / 2)), rows = Math.ceil(shots.length / cols); await sharp({ create: { width: size[0] * cols, height: size[1] * rows, channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: size[0] * (i % cols), top: size[1] * Math.floor(i / cols) }))).jpeg({ quality: 88 }).toFile(join(dir, `${name}-${hour}${pull === 1 ? '' : `-x${pull}`}.jpg`));
      if (w.bad.length) { console.log(w.bad.slice(0, 3).join('\n')); w.bad.length = 0; }
    }
  } finally { await w.close(); }
}
