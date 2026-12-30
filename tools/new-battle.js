// 新戰役：一場、一段、史實與穿越、無雙 2 與 3 倍都寫好的骨架，草稿檢查直接過。之後照設計書改數字、加段。
// 用法：node tools/new-battle.js --pack pacific --id example-1944 --scene 3甲 --date 1944-10-25 --play strike
//         --main pacific.big-ship --mains 1 --guards pacific.small-ship --historic pacific.old-plane --breakthrough common.jet [--terrain 場景代號]
//   --main　主要目標　--mains　幾個（沒寫是 1）　--guards　護衛，無雙時變多的是它；沒寫就用主要目標那一種
//   --historic　玩家當年的兵器；假想的場不寫　--breakthrough　玩家的現代兵器
//   --terrain　landing、bombing、armor 一定要：場景要先有 anchors.json（node tools/new-scene.js）；其他沒寫就是純海面
'use strict';
const fs = require('fs');
const path = require('path');
const { options, needId, write, main } = require('./new-lib.js');
const hidden = require('./check/hidden.js');
const { quiet } = require('./check/format/settings.json');
const TODO = '（待填）';

// 每一種玩法怎麼坐、從哪裡開始。數字只是起點
const PLAYS = {
  strike: { seat: 'air', preset: ['torpedo', 'modern'], from: 'air', role: 'pilot', alt: 2000, speed: 110, km: 25, openKm: 40 },
  air: { seat: 'air', preset: ['fighter', 'modern'], from: 'air', role: 'pilot', alt: 3000, speed: 110, km: 25 },
  sub: { seat: 'sub', preset: ['submerged', 'submerged'], from: 'sea', role: 'captain', km: 15 },
  gunnery: { seat: 'ship', preset: ['captain', 'captain'], from: 'sea', role: 'captain', km: 25 },
  landing: { seat: 'infantry', preset: ['rifle', 'rifle'], from: 'ground', role: 'rifleman', km: 5, land: true },
  bombing: { seat: 'bomber', preset: ['high', 'high'], from: 'air', role: 'bombardier', alt: 4000, speed: 90, km: 25, land: true },
  armor: { seat: 'tank', preset: ['medium', 'medium'], from: 'ground', role: 'commander', km: 5, land: true },
};
const RISE = 1500; // 敵人是飛機時的高度

/** 場景裡挑兩個點：玩家從哪裡開始、敵人在哪裡。先找出生點，不夠就用任何一個寫一點的接點 */
function spots(anchors, name) {
  const names = Object.keys(anchors.anchors).filter((n) => anchors.anchors[n].at);
  const spawn = [...names.filter((n) => n.startsWith('spawn_')), ...names.filter((n) => /^(beach|gun|obs|tgt)_/.test(n))];
  if (spawn.length < 2) throw new Error(`場景 ${name} 的出生點不到兩個，先在 anchors.json 加 spawn_…`);
  return spawn.slice(0, 2).map((n) => `@${n}`);
}
/** 組出 { 路徑: 內容 }。classOf(代號)：兵器是哪一類，還沒有 unit.json 就回傳 undefined */
function make({ pack, id, scene, date, play, main: target, mains = 1, guards, historic, breakthrough, terrain, anchors, terrainKm = Infinity, classOf = () => undefined, locked = false }) {
  if (!PLAYS[play]) throw new Error(`--play 要是 ${Object.keys(PLAYS).join('、')}`);
  const P = { ...PLAYS[play], km: Math.min((!terrain && PLAYS[play].openKm) || PLAYS[play].km, terrainKm) };
  if (P.land && !terrain) throw new Error(`${play} 要有場景：--terrain`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('--date 要寫 年-月-日，例如 1944-10-25');
  if (!/^[\u4e00-\u9fff\d]{1,2}[甲乙丙丁戊己庚辛]$/.test(scene || '')) throw new Error('--scene 要寫場次編號，例如 3甲');
  if (!target || !breakthrough) throw new Error('--main 與 --breakthrough 一定要寫：每一場都有穿越');
  const arms = historic ? ['historic', 'breakthrough'] : ['breakthrough'];
  const guard = guards || target;
  const [mine, theirs] = terrain ? spots(anchors, terrain) : [[0, -P.km * 400], [0, P.km * 300]];
  const high = (u) => (classOf(u) === 'air' ? { alt: RISE } : {});
  const start = { from: P.from, at: mine, hdg: 0, ...(P.alt && { alt: P.alt, speed: P.speed }) };
  const enemy = (gid, unit, count) => ({ id: gid, side: 'red', unit, count, at: theirs, hdg: 180, ...high(unit), ...(count > 1 && { formation: { type: 'column', spacingM: classOf(unit) === 'ship' ? 800 : 60 } }), order: { do: 'hold' } });
  const safe = [{ win: true }, { win: { within: 300 } }, { not: { 'player-lost': true } }];
  const goal = {
    common: { win: { cleared: { group: 'main', atLeast: 'all' } }, lose: { t: 900 } },
    ...(historic && { historic: { stars: safe } }),
    breakthrough: { stars: [safe[0], { win: { within: 240 } }, safe[2]] },
    rampage: { win: { all: [{ cleared: { group: 'main', atLeast: 'all' } }, { cleared: { group: 'guards', atLeastFrac: 0.8 } }, { cleared: { group: 'guards', by: 'player', atLeastFrac: 0.34 } }] }, stars: safe },
  };
  const from = terrain ? [{ at: theirs, hdg: 180, ...high(guard) }] : [{ at: [P.km * 300, P.km * 200], hdg: 240, ...high(guard) }, { at: [-P.km * 300, P.km * 200], hdg: 120, ...high(guard) }];
  const file = {
    id: `${pack}.${id}`, schema: 1, version: '0.1.0', tier: locked ? 'locked' : 'preview', date, fictional: !historic,
    status: { [scene]: Object.fromEntries(arms.map((a) => [a, 'design'])) },
    sides: [{ id: 'blue', playable: true }, { id: 'red' }], relations: [['blue', 'red', 'enemy']],
    arms: { ...(historic && { historic: { units: { [P.role]: historic } } }), breakthrough: { units: { [P.role]: breakthrough } } },
    rampage: { ammo: 'infinite', choices: [2, 3], ...(quiet.includes(scene) && { combo: false }), failAfterSec: { x2: 600, x3: 900 } },
    chains: [{ id: 'main', scene, arms, steps: [{ seg: 'fight', roles: [P.role] }] }],
    segments: [{
      id: 'fight', play, env: { time: '09:00', sea: 2, visibilityKm: 20 }, world: { terrain: terrain || 'open-sea', ...(!terrain && { latLon: [0, 0] }), radiusKm: P.km },
      groups: [enemy('main', target, Number(mains)), enemy('guards', guard, 3)],
      roles: { [P.role]: { side: 'blue', seat: P.seat, preset: historic && P.preset[0] !== P.preset[1] ? { historic: P.preset[0], breakthrough: P.preset[1] } : P.preset[1], start, onPlayerLost: { do: 'end' }, onDry: { do: 'finish' }, goal } },
      rampage: { scale: [{ group: 'guards', base: 3, batch: 2, liveMax: 6, nextAt: 1, maxWaitSec: 30, from }], attackersScale: 1.5, ...(historic && { byArms: { historic: { playerBoost: { damage: 2 }, timeScale: 1.5 } } }) },
    }],
    substitutes: [], gameAdded: [], scaleNote: [{ kind: 'none', text: `${id}.scale.none` }], text: id, card: id,
  };
  const words = {
    [`${id}.title`]: `${TODO}這一場叫什麼`, [`${id}.who`]: `${TODO}戰役頁：你是誰，一行 24 個字以內`, [`${id}.goal`]: `${TODO}戰役頁：要做什麼`, [`${id}.care`]: `${TODO}戰役頁：小心什麼`,
    [`card.${id}`]: `${TODO}真實經過，最後一行「遊戲改了：…」`, [`${id}.scale.none`]: `${TODO}遊戲改了什麼；真的沒改才留 none`,
    ...Object.fromEntries((historic ? ['historic', 'breakthrough', 'rampage'] : ['breakthrough', 'rampage']).flatMap((k) => goal[k].stars.map((_, i) => [`${id}.star.${k}.${i + 1}`, ['完成任務', `${k === 'breakthrough' ? 4 : 5} 分鐘內完成`, '沒有被打掉'][i]]))),
  };
  return { [`packs/${pack}/campaigns/${id}.json`]: file, [`packs/${pack}/lang/zh-TW/${id}.json`]: words };
}
module.exports = { make, PLAYS };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { pack: '', id: '', scene: '', date: '', play: '', main: '', mains: '', guards: '', historic: '', breakthrough: '', terrain: '' });
    const root = process.cwd();
    const [pack, id] = [needId(o.pack), needId(o.id)];
    const read = (f) => (fs.existsSync(path.join(root, f)) ? JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')) : undefined);
    const anchors = o.terrain && read(`packs/${pack}/terrain/${o.terrain}/anchors.json`);
    if (o.terrain && !anchors) throw new Error(`沒有場景 packs/${pack}/terrain/${o.terrain}/anchors.json，先跑 node tools/new-scene.js`);
    const shape = o.terrain && read(`packs/${pack}/terrain/${o.terrain}/terrain.json`);
    const terrainKm = shape ? Math.floor((shape.outer?.radiusM ?? shape.radiusM) / 1000) || shape.radiusM / 1000 : undefined;
    const classOf = (u) => { const [p, n] = u.replace(/@.*/, '').split('.'); return read(`packs/${p}/units/${n}/unit.json`)?.class; };
    const files = write(root, make({ ...o, pack, id, anchors, terrainKm, classOf, locked: `${pack}.${id}` in hidden.load().campaigns }));
    console.log(`寫好了：\n${files.join('\n')}\n`);
    const r = require('./check/draft.js').draft(root, files[0]);
    console.log(`${r.text}\n\n接著照 docs/howto/add-campaign.md 填。每改一次就跑：node tools/check/draft.js ${files[0]}`);
  });
}
