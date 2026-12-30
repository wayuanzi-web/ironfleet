// 從 repo 讀出按鍵那一整套資料，給測試與 docs/plans/09-samples/check.mjs 用
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url);
export const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));
export function loadPad() {
  const seats = {};
  for (const d of fs.readdirSync(new URL('seats/', ROOT))) for (const f of fs.readdirSync(new URL(`seats/${d}/`, ROOT))) if (f.endsWith('.json') && f !== 'package.json') seats[`${d}/${f.slice(0, -5)}`] = read(`seats/${d}/${f}`);
  const layouts = Object.fromEntries(fs.readdirSync(new URL('engine/padkit/layouts/', ROOT)).map((f) => [f.slice(0, -5), read(`engine/padkit/layouts/${f}`)]));
  const { actions } = read('engine/schema/pad/actions.json');
  const { cells, deckMaySwap } = read('engine/schema/pad/cells.json');
  const { labels, subs } = read('engine/schema/pad/labels.json');
  return { actions, cells, deckMaySwap, labels, subs, vocab: read('engine/schema/pad/vocab.json').vocab, seats, layouts, type: read('engine/padkit/type.json'), lang: read('packs/common/lang/zh-TW/seats.json') };
}
