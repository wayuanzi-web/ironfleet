// 誰得功勞、紀錄了什麼：一張總表。每一列是一種經過，逐格對四樣：事件寫誰、算誰的、原因；玩家的星（擊沉）數不數得到；「400 公尺內」的星數不數得到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { of } from './lab.js';
import { play, A, B, C, ALLY, OWN, ME, ORDERS } from './stage.js';

const Y = true, N = false, hit = (t, who, to = A) => [t, 'hit', [who, to]], lit = (t, who, z) => [t, 'hit', [who, A, z, 1]], fish = (t, who, to = A, sec, from) => [t, 'fish', [who, to, sec, from]], into = (t, x, y, hard, hole) => [t, 'into', [x, y, hard, hole]], blast = (t, who, to, hard) => [t, 'blast', [who, to, hard]], ram = (t, x = A, y = B, hole = 0) => [t, 'ram', [x, y, hole]], die = (t, how, who = A) => [t, 'die', [who, how]];

/** ［經過, 計畫, 看哪一艘, by, credit, cause, 玩家的星, 400 公尺內的星, 算親手］ */
const SHIPS = [
  // 直接打沉
  ['玩家打沉', [hit(5, ME), die(5.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  ['玩家打傷，30 秒後進水沉', [hit(5, ME), die(35, 'flood')], A, ME, ME, 'gun', Y, Y, Y],
  ['友軍打沉', [hit(5, ALLY), die(5.2, '')], A, ALLY, ALLY, 'gun', N, N, N],
  // 補刀
  ['玩家打到沒救，友軍補一下才沉', [hit(5, ME), [5.2, 'doom', A], hit(9, ALLY), die(20, 'flood')], A, ME, ME, 'gun', Y, Y, Y],
  ['玩家打傷，友軍補一下就沉', [hit(5, ME), hit(9, ALLY), die(9.2, '')], A, ALLY, ALLY, 'gun', N, N, N],
  ['友軍打傷，玩家補一下就沉', [hit(5, ALLY), hit(9, ME), die(9.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  // 打傷後自己沒了
  ['玩家打傷，馬上擱淺', [hit(5, ME), die(8, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷，30 秒後擱淺', [hit(5, ME), die(35, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['沒有人碰過，自己擱淺', [die(20, 'aground')], A, A, 0, 'aground', N, N, N],
  // 躲避時出事
  ['躲玩家的魚雷擱淺', [fish(5, ME), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['友軍擦傷過，躲玩家的魚雷擱淺', [hit(5, ALLY), fish(6, ME), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['玩家打傷過，躲玩家的魚雷擱淺', [hit(5, ME), fish(6, ME), die(30, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷過，友軍再擦一下，躲玩家的魚雷擱淺', [hit(5, ME), hit(6, ALLY), fish(7, ME), die(30, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷過，躲友軍的魚雷擱淺', [hit(5, ME), fish(6, ALLY), die(30, 'aground')], A, A, ALLY, 'aground', N, N, N],
  ['躲玩家的魚雷，友軍一砲打中彈藥庫', [fish(5, ME), hit(20, ALLY), die(20.2, 'magazine')], A, ALLY, ALLY, 'gun', N, N, N],
  // 撞自己人：撞上那一刻就定，幾分鐘後才沉也認
  ...['flood', 'capsize', 'ram', ''].map(how => [`躲玩家的魚雷撞到隊友，40 秒後沉（${how || '沒寫原因'}）`, [fish(5, ME), ram(20), die(60 + 45, how)], A, B, ME, 'ram', Y, N, Y]),
  ['躲玩家的魚雷撞到隊友，85 秒後沉（寫 collision）', [fish(5, ME), ram(20), die(105, 'collision')], A, A, ME, 'collision', Y, N, Y],
  ['躲玩家的魚雷撞到隊友，沉的是隊友', [fish(5, ME), ram(20), die(105, 'flood', B)], B, A, ME, 'ram', Y, N, Y],
  ['玩家打傷過，躲玩家的魚雷撞到隊友', [hit(4, ME), fish(5, ME), ram(20), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  ['躲玩家的魚雷撞到隊友，之後友軍擦一下，撞沉', [fish(5, ME), ram(20), hit(100, ALLY), die(105, 'ram')], A, B, ME, 'ram', Y, N, Y],
  ['躲玩家的魚雷撞到隊友，很久以後兩艘又擦撞一次', [fish(5, ME), ram(20), ram(95), die(105, 'flood')], A, B, ME, 'ram', Y, N, Y],
  ['躲友軍的魚雷撞到隊友', [fish(5, ALLY), ram(20), die(105, 'flood')], A, B, ALLY, 'ram', N, N, N],
  ['沒有人逼、沒有人打過，撞到隊友', [ram(20), die(105, 'flood')], A, B, B, 'ram', N, N, N],
  ['沒有人逼、沒有人打過，撞到隊友，沉的是隊友', [ram(20), die(105, 'flood', B)], B, A, A, 'ram', N, N, N],
  ['玩家打傷過，沒有人逼了才撞到隊友', [hit(5, ME), ram(40), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  // 沒有人在逼的互撞：算最後打傷被撞那一艘的敵人；兩邊各算各的，甲乙對調也一樣
  ...['flood', 'collision'].flatMap(how => [[A, B], [B, A]].map(([x, y]) => [`玩家打傷${x === A ? '甲' : '乙'}、友軍打傷另一艘，很久以後互撞，沉的是玩家打傷的（${how}）`, [hit(5, ME, x), hit(8, ALLY, y), ram(30), die(105, how, x)], x, how === 'flood' ? y : x, ME, how === 'flood' ? 'ram' : how, Y, Y, Y])),
  ...[[A, B], [B, A]].flatMap(([x, y]) => [
    [`玩家打傷${x === A ? '甲' : '乙'}、友軍打傷另一艘，很久以後互撞，沉的是友軍打傷的`, [hit(5, ME, x), hit(8, ALLY, y), ram(30), die(105, 'flood', y)], y, x, ALLY, 'ram', N, N, N],
    [`只有玩家打傷${x === A ? '甲' : '乙'}，互撞，沉的是沒被打過的那一艘`, [hit(5, ME, x), ram(30), die(105, 'flood', y)], y, x, x, 'ram', N, N, N],
    [`玩家打傷${x === A ? '甲' : '乙'}，又被自己人擦到，很久以後互撞`, [hit(5, ME, x), hit(8, OWN, x), ram(40), die(105, 'flood', x)], x, y, ME, 'ram', Y, Y, Y],
    [`兩艘各被不同人的魚雷逼著互撞，沉的是玩家逼的（${x === A ? '甲' : '乙'}）`, [fish(5, ME, x), fish(6, ALLY, y), ram(20), die(105, 'flood', x)], x, y, ME, 'ram', Y, N, Y],
    [`兩艘各被不同人的魚雷逼著互撞，沉的是友軍逼的（${y === A ? '甲' : '乙'}）`, [fish(5, ME, x), fish(6, ALLY, y), ram(20), die(105, 'flood', y)], y, x, ALLY, 'ram', N, N, N],
    [`玩家打傷${x === A ? '甲' : '乙'}，友軍正逼著另一艘，互撞`, [hit(5, ME, x), fish(6, ALLY, y), ram(20), die(105, 'flood', x)], x, y, ALLY, 'ram', N, N, N],
  ]),
  ['只有自己人擦傷過，互撞', [hit(5, OWN), ram(30), die(105, 'flood')], A, B, B, 'ram', N, N, N],
  ['擦撞過一次、後來玩家才打傷，再撞一次', [ram(10), hit(30, ME), ram(60), die(105, 'collision')], A, A, ME, 'collision', Y, Y, Y],
  ['躲玩家的魚雷撞到隊友，之後友軍一直打，寫 collision', [fish(5, ME), ram(20), hit(100, ALLY), die(105, 'collision')], A, A, ME, 'collision', Y, N, Y],
  ['兩邊差一步才各報一筆', [hit(5, ME), hit(8, ALLY, B), into(30, B, A, 1), into(30.02, A, B, 1), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  ['兩邊差一步才各報一筆，倒過來', [hit(5, ME), hit(8, ALLY, B), into(30, A, B, 1), into(30.02, B, A, 1), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  ['同一步被隊友輕輕碰、被玩家這邊的船重重撞', [into(20, B, A, 1), into(20, C, A, 9), die(60, 'flood')], A, C, C, 'ram', N, N, N],
  ['同一步被隊友重重撞、被玩家這邊的船輕輕碰', [into(20, B, A, 9), into(20, C, A, 1), die(60, 'flood')], A, B, B, 'ram', N, N, N],
  ['同一刻被友軍和自己人打中，照射的人在哪裡，不看編號', [hit(5, OWN), hit(5, ALLY), die(5.2, '')], A, ALLY, ALLY, 'gun', N, N, N],
  ['同一步被兩艘一樣重地撞：照位置，不看編號', [into(20, B, A, 5), into(20, C, A, 5), die(60, 'flood')], A, B, B, 'ram', N, N, N],
  ['破口也算重：輕輕碰但撞出大洞的那一艘算', [into(20, B, A, 2), into(20, C, A, 1, 3), die(60, 'flood')], A, C, C, 'ram', N, N, N],
  ['被玩家這邊的船撞過，5 秒後又撞沉隊友：還算在逼它', [into(20, C, A, 1), ram(25), die(60, 'flood', B)], B, A, C, 'ram', N, N, N],
  ['玩家和友軍的魚雷同一刻到，照位置，不看編號', [fish(5, ME, A, 50, 1), fish(5, ALLY, A, 50, -1), die(30, 'aground')], A, A, ALLY, 'aground', N, N, N],
  ['玩家和友軍的魚雷同一刻到，照位置，兩邊對調', [fish(5, ME, A, 50, -1), fish(5, ALLY, A, 50, 1), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['玩家的魚雷還在 3,000 公尺以外：不算逼', [fish(5, ME, A, 170), die(12, 'aground')], A, A, 0, 'aground', N, N, N],
  ['玩家的魚雷進了 3,000 公尺：開始算', [fish(5, ME, A, 170), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  // 沒有人功勞的爆炸：不算在逼它，也不蓋掉打傷它的敵人
  ...[25, 60].map(t => [`對面的船自己爆炸波及它，第 ${t} 秒和隊友互撞`, [blast(20, C, A), ram(t), die(105, 'flood')], A, B, B, 'ram', N, N, N]),
  ['玩家打傷過，對面的船自己爆炸波及它，很久以後互撞', [hit(5, ME), blast(20, C, A), ram(60), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  ['玩家打傷過，對面的船自己爆炸波及它，馬上互撞', [hit(5, ME), blast(20, C, A), ram(22), die(105, 'collision')], A, A, ME, 'collision', Y, Y, Y],
  ['玩家打傷過，對面的船自己爆炸波及它，很久以後擱淺', [hit(5, ME), blast(20, C, A), die(60, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['躲玩家的魚雷，對面的船自己爆炸波及它，擱淺', [fish(5, ME), blast(20, C, A), die(25, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['對面的船自己爆炸波及它，馬上擱淺', [blast(20, C, A), die(22, 'aground')], A, A, 0, 'aground', N, N, N],
  // 同一步又撞、又爆、又沉：照事發以前的樣子算，誰先比對都一樣
  ...['flood', ''].flatMap(how => [[A, B], [B, A]].map(([x, y]) => [`玩家打傷${x === A ? '甲' : '乙'}、友軍打傷另一艘，互撞那一步玩家打傷的那艘爆炸，另一艘當場沉（${how || '沒寫原因'}）`, [hit(5, ME, x), hit(8, ALLY, y), ram(30), blast(30, x, y), die(30, how, y)], y, ME, ME, 'cook-off', Y, Y, Y])),
  ['同一步互相爆炸波及、兩艘一起沉', [hit(5, ME), hit(8, ALLY, B), blast(30, A, B), blast(30, B, A), die(30, '', B), die(30, '')], A, ALLY, ALLY, 'cook-off', N, N, N],
  ['同一步兩艘爆炸波及同一艘，算重的', [hit(5, ME, B), hit(8, OWN, C), blast(30, B, A, 9), blast(30, C, A, 1), die(30, '')], A, ME, ME, 'cook-off', Y, Y, Y],
  ['同一步兩艘爆炸波及同一艘，算重的，倒過來', [hit(5, ME, B), hit(8, OWN, C), blast(30, B, A, 1), blast(30, C, A, 9), die(30, '')], A, OWN, OWN, 'cook-off', N, N, N],
  // 逼多久、誰在逼
  ['躲玩家的魚雷，魚雷過去 12 秒後才擱淺：不算逼', [fish(5, ME), die(68, 'aground')], A, A, 0, 'aground', N, N, N],
  ['躲玩家的魚雷，魚雷過去 5 秒後擱淺：還算', [fish(5, ME), die(60, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['躲過玩家的魚雷，魚雷跑到底很久以後擱淺：不算', [fish(5, ME), die(95, 'aground')], A, A, 0, 'aground', N, N, N],
  ['玩家和友軍的魚雷一起來，算先到的', [fish(5, ME), fish(9, ALLY), die(40, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['友軍和玩家的魚雷一起來，算先到的', [fish(5, ALLY), fish(9, ME), die(40, 'aground')], A, A, ALLY, 'aground', N, N, N],
  ['先到的過去了，算還在來的', [fish(5, ALLY), fish(20, ME), die(60, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['玩家打傷，又被自己人擦到，很久以後擱淺', [hit(5, ME), hit(8, OWN), die(40, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷、友軍再打傷，很久以後擱淺：算後打的', [hit(5, ME), hit(8, ALLY), die(40, 'aground')], A, A, ALLY, 'aground', N, N, N],
  ['友軍打傷、玩家再打傷，很久以後擱淺：算後打的', [hit(5, ALLY), hit(8, ME), die(40, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['只有自己人打傷過，擱淺', [hit(5, OWN), die(40, 'aground')], A, A, OWN, 'aground', N, N, N],
  ['被玩家的魚雷逼著、沒有人打過，沒寫原因就沒了', [fish(5, ME), die(30, '')], A, A, ME, 'pressed', Y, N, Y],
  ['玩家開著去撞敵艦', [into(20, ME, A, 5), die(60, 'flood')], A, ME, ME, 'ram', Y, N, Y],
  // 其他死因
  ...['burn', 'fire', 'cook-off'].map(how => [`玩家先點著、友軍後點著別處，燒沉（${how}）`, [lit(5, ME, 60), lit(8, ALLY, -60), die(20, how)], A, ME, ME, how, Y, Y, Y]),
  ...['burn', 'fire', 'cook-off'].map(how => [`友軍先點著、玩家後點著別處，燒沉（${how}）`, [lit(5, ALLY, -60), lit(8, ME, 60), die(20, how)], A, ALLY, ALLY, how, N, N, N]),
  ...['magazine', 'track', 'break', 'capsize'].map(how => [`友軍正逼著，玩家打傷，${how}`, [hit(5, ME), fish(6, ALLY), die(30, how)], A, ME, ME, 'gun', Y, Y, Y]),
  // 撞敵人：算撞的那一個
  ['躲玩家的魚雷撞到玩家這邊的船', [fish(5, ME), ram(20, A, C), die(105, 'flood')], A, C, C, 'ram', N, N, N],
  ['躲玩家的魚雷撞到玩家這邊的船，沉的是那一艘', [fish(5, ME), ram(20, A, C), die(105, 'flood', C)], C, A, A, 'ram', N, N, N],
  ...[[A, C], [C, A]].map(([x, y]) => [`和對面的船相撞，${x === A ? '敵艦' : '玩家這邊的船'}當場沉`, [ram(20, A, C), die(20, 'ram', x)], x, y, y, 'ram', N, N, N]),
  // 誤傷
  ['被自己人打歪的砲打沉', [hit(5, OWN), die(5.2, '')], A, OWN, OWN, 'gun', N, N, N],
  ['玩家打傷自己這邊的船，它再擱淺', [hit(5, ME, C), die(8, 'aground', C)], C, C, ME, 'aground', Y, Y, Y],
  ['躲玩家的魚雷，被自己人擦到，再擱淺', [fish(5, ME), hit(10, OWN), die(20, 'aground')], A, A, ME, 'aground', Y, N, Y],
];
const PLANES = [
  ['玩家打下來', [hit(5, ME), die(5.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  ...['crash', 'stall'].map(how => [`玩家打傷，3 秒後自己掉下去（${how}）`, [hit(5, ME), die(8, how)], A, A, ME, how, Y, Y, Y]),
  ['玩家打傷，30 秒後才掉下去', [hit(5, ME), die(35, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['玩家打傷，友軍補一下，馬上掉下去', [hit(5, ME), hit(6, ALLY), die(8, 'crash')], A, A, ALLY, 'crash', N, N, N],
  ['友軍打傷，玩家補一下，馬上掉下去', [hit(5, ALLY), hit(6, ME), die(8, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['被自己人的高射砲擦到，還是算正在追它的玩家', [hit(5, ME), hit(6, OWN), die(8, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['沒有人碰過，自己掉下去', [die(8, 'stall')], A, A, 0, 'stall', N, N, N],
  ['追著打，和隊友相撞當場沒了', [hit(5, ME), ram(8), die(8, 'collision')], A, A, ME, 'collision', Y, Y, Y],
  ['追著打，和隊友相撞當場沒了，看隊友', [hit(5, ME), ram(8), die(8, 'collision', B)], B, B, ME, 'collision', Y, N, Y],
  ['玩家打傷過，和隊友相撞', [hit(5, ME), ram(8), die(8.1, 'collision')], A, A, ME, 'collision', Y, Y, Y],
];
// 每一列都用三種編號順序各演一次：誰先誰後不可以影響功勞與輸贏
for (const [air, rows] of [[false, SHIPS], [true, PLANES]]) for (const [name, plan, who, ...want] of rows) test(`功勞總表（${air ? '飛機' : '船'}）：${name}`, () => { for (const order of ORDERS) assert.deepEqual(play(plan, who, air, { order }).row, want, '編號 ' + order.join()); });

for (const hole of [8, 60]) test(`兩艘敵艦互撞，破口 ${hole} 平方公尺，自己進水沉：功勞照樣是射魚雷的玩家；事件寫得出撞的是誰`, () => {
  const { row, ev } = play([fish(5, ME), ram(20, A, B, hole)]), l = of(ev, 'life'), h = of(ev, 'hit').filter(e => e.cause === 'ram');
  assert.deepEqual(row, [B, ME, 'ram', Y, N, Y]); if (hole === 8) assert.ok(l[0].step > (20 + 30) * 60, String(l[0].step)); assert.deepEqual(h.map(e => [e.target, e.by, e.credit]).sort(), [[A, B, ME], [B, A, ME]]);
});
test('撞上以後存檔、還原再接著跑：功勞、距離與角度都還在', () => {
  const plan = [hit(4, ME), fish(5, ME), ram(20), die(105, 'ram')]; assert.deepEqual(play(plan, A, false, { cut: 60 }).row, [B, ME, 'ram', Y, Y, Y]); assert.deepEqual(play([hit(4, ME), die(60, 'aground')], A, false, { cut: 30 }).row, [A, ME, 'aground', Y, Y, Y]);
});
test('只是逼它、沒打中的，不會抄到別人打中的距離；自己打中兩下，留最後那一下', () => {
  assert.deepEqual(play([hit(5, ALLY), fish(6, ME), die(30, 'aground')], A, false, { withinM: 2000, star: { aboveM: undefined, angleDeg: undefined } }).row, [A, ME, 'aground', Y, N, Y], '友軍打中的那一下 900 公尺，不是玩家的');
  const two = [hit(2, ME), hit(22, ME), die(40, 'aground')], fly = me => play(two, A, false, { me: { speed: 40, ...me } }).row;
  assert.deepEqual(fly({ at: [1100, 120, 0] }), [A, ME, 'aground', Y, Y, Y], '先遠後近'); assert.deepEqual(fly({ at: [250, 120, 0], hdg: Math.PI / 2 }), [A, ME, 'aground', Y, N, Y], '先近後遠');
});
test('玩家交給自動砲手打的：星算他的，不算親手', () => {
  const auto = (...rest) => play([[5, 'auto', [ME, A]], ...rest], A, false, { role: { order: { to: 'pilot', do: 'attack', target: 'a' }, more: { ammo: { gun: 1 } } } }).row;
  assert.deepEqual(auto(die(20, 'aground')), [A, ME, 'aground', Y, Y, N]); assert.deepEqual(auto(ram(30), die(60, 'flood')), [B, ME, 'ram', Y, Y, N]); assert.deepEqual(auto(ram(30), die(60, 'collision')), [A, ME, 'collision', Y, Y, N]);
});
test('交給電腦開船去撞的：星算玩家的，不算親手', () => {
  assert.deepEqual(play([[2, 'helm', [ME, A]], into(20, ME, A, 5), die(60, 'flood')]).row, [ME, ME, 'ram', Y, N, N]);
});
test('時間表改它的那一步沒了：算時間表的，不算以前逼它、打它、撞它的；那一步剛好有人打中的算打中的', () => {
  const at = (plan, order) => play(plan, A, false, { order, more: { events: [{ id: 'x', when: { t: 40 }, do: { zone: 'a', set: { bridge: 'destroyed' } } }] } }).row;
  for (const order of ORDERS) { for (const how of ['ram', 'collision', 'aground', 'flood', '']) assert.deepEqual(at([fish(4, ME), hit(5, ME), ram(20), die(40, how)], order), [A, 0, 'timeline', N, N, N], how); assert.deepEqual(at([hit(5, ALLY), hit(39.97, ME), die(40, '')], order), [ME, ME, 'gun', Y, Y, Y]); }
});
test('沉的原因照抄最後那一下的傷法或武器：都算被打沉，不是自己出事', () => {
  for (const how of ['holed', 'gun']) assert.deepEqual(play([hit(5, ME), fish(6, ALLY), die(30, how)], A, false, { wounds: 'holed' }).row, [ME, ME, 'holed', Y, Y, Y], how);
});
test('撞擊不算玩家「打中」，也不算玩家誤傷；敵艦互撞不說成玩家打到自己人', () => {
  const goal = { win: { t: 119 }, stars: [{ win: true }, { hit: { group: 'a', by: 'player', atLeast: 1 } }, { 'no-friendly-fire': {} }], hold: false }, { ev, r } = play([fish(5, ME), ram(20), die(105, 'flood')], A, false, { more: { goal } });
  assert.deepEqual([r.stars[1].ok, r.stars[2].ok], [false, true]); assert.deepEqual(of(ev, 'friendly-hit').map(e => [e.by, e.credit, e.hand]).sort(), [[A, A, undefined], [B, B, undefined]]);
});
test('「同一次齊射」「同一趟」：只是逼到出事、沒有打中的，不知道是哪一次，不算在一起', () => {
  for (const [key, want] of [['sameSalvo', N], ['samePass', N], ['', Y]]) { const plan = [fish(5, ME), die(30, 'aground'), fish(45, ME, B), die(70, 'aground', B)]; assert.equal(play(plan, A, false, { star: { group: ['a', 'b'], atLeast: 2, withinM: undefined, aboveM: undefined, angleDeg: undefined, ...(key ? { [key]: true } : {}) } }).row[4], want, key); }
});
test('時間表弄壞對面的船，它再爆炸波及過來：一樣沒有人的功勞，之後互撞不會停掉', () => {
  for (const order of ORDERS) assert.deepEqual(play([blast(20, C, A), ram(25), die(105, 'flood')], A, false, { order, more: { events: [{ id: 'x', when: { t: 15 }, do: { zone: 'c', set: { bridge: 'destroyed' } } }] } }).row, [B, B, 'ram', N, N, N]);
});
test('撞的時候對方已經不在場：這一撞不算', () => {
  const at = sec => of(play([die(3, '', B), into(sec, A, B, 5), die(110, 'aground')]).ev, 'hit').length; assert.equal(at(4), 1, '還在沉的時候撞得到'); assert.equal(at(100), 0);
});
test('挨撞的那一下才爆的：下一步報出來，功勞算撞它的；波及的也算', () => {
  const { ev, row } = play([into(20, C, A, 5), die(60, 'flood', B)], B, false, { wounds: '', pop: { who: A, to: B } }), l = of(ev, 'blast'); assert.deepEqual(l.map(e => [e.who, e.credit]), [[A, C]]); assert.deepEqual(row.slice(0, 3), [C, C, 'cook-off']);
});
