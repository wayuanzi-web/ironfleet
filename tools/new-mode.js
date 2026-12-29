// 新的玩法零件：mode.json、只記數字的 rules.js、說明與測試，放進去檢查就是綠的。
// 用法：node tools/new-mode.js --id strike --seats air --needs sea --conditions sink,hit [--after 90]
//   --id　只有七種：strike air sub gunnery landing bombing armor　--needs　sea、land、sky，用逗號隔開　--after　贏了以後還能打幾秒
'use strict';
const { options, write, main } = require('./new-lib.js');
const X = require('../engine/schema/index.js');
const IDS = X.OBJECTS.玩法零件.id[0].v;
const SEATS = X.OBJECTS.角色.seat[0].v;

function make({ id, seats, needs = [], conditions, after = 0 }) {
  const only = (what, l, ok) => { for (const x of l) if (!ok.includes(x)) throw new Error(`${what} 沒有 ${x}；有的是 ${ok.join('、')}`); };
  only('--id', [id], IDS);
  only('--seats', seats, SEATS);
  only('--needs', needs, ['sea', 'land', 'sky']);
  only('--conditions', conditions, Object.keys(X.CONDITIONS));
  if (!seats.length || !conditions.length) throw new Error('--seats 與 --conditions 至少各寫一個');
  const mode = {
    id, schema: 1, seats, ...(needs.length && { needs }), conditions, afterWinSec: Number(after),
    highlight: { id: 'best', when: { hit: { by: 'player', atLeast: 1 } } }, second: { id: 'last', when: { 'player-lost': true }, min: 0 }, nextContact: ['attack'], onPlayerLost: { do: 'end' },
  };
  const rules = `// 只記結算圖要的數字，不判條件、不判輸贏。狀態是一包純資料，跟著存檔走。
/** @typedef {{ hits: number }} Tally */
/** @type {import('../../engine/public.d.ts').ModeRules<Tally>} */
export const rules = {
  id: '${id}',
  start: () => ({ hits: 0 }),
  onEvent(ctx, state, ev) {
    if (ev.kind === 'hit' && ev.by === ctx.player) state.hits += 1;
  },
  end: (_ctx, state) => state,
};
`;
  const readme = `# 玩法零件：${id}

這一種玩法的宣告與結算要的數字；怎麼判輸贏在引擎，不在這裡。

- \`mode.json\`：可以坐哪幾種座位、要不要海或地、准用哪些條件、兩個招牌瞬間。
- \`rules.js\`：匯出 \`rules\`（\`ModeRules\`）。結算頁拿到的是 \`end()\` 回傳的那一包。

加一種要記的數字：在 \`Tally\` 加一格，\`start()\` 給開頭的值，在 \`onEvent\` 或 \`tick\` 改它，測試加一條。
`;
  const test = `import test from '${'node:'}test';
import assert from 'node:assert/strict';
import { rules } from './rules.js';

test('只算玩家打中的', () => {
  const ctx = /** @type {any} */ ({ player: 1 });
  const state = rules.start(ctx);
  for (const by of [1, 2, 1]) rules.onEvent?.(ctx, state, /** @type {any} */ ({ kind: 'hit', by }));
  assert.deepEqual(rules.end(ctx, state), { hits: 2 });
});
`;
  return { [`modes/${id}/mode.json`]: mode, [`modes/${id}/rules.js`]: rules, [`modes/${id}/README.md`]: readme, [`modes/${id}/rules.test.js`]: test };
}
module.exports = { make };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { id: '', seats: '', needs: '', conditions: '', after: '' });
    const list = (s) => (s || '').split(',').filter(Boolean);
    const files = write(process.cwd(), make({ id: o.id, seats: list(o.seats), needs: list(o.needs), conditions: list(o.conditions), after: o.after || 0 }));
    console.log(`寫好了：\n${files.join('\n')}\n\n接著改 mode.json 的兩個招牌瞬間與 nextContact，再跑 npm run check。`);
  });
}
