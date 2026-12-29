// 工作項的相依檢查：真的清單要過，每一種寫錯都要抓得到
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tree, hit, clean } = require('./_tree.js');
const items = require('../items.js');
const hidden = require('../hidden.js');
const root = path.join(__dirname, '../../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const real = JSON.parse(read('docs/plans/items.json'));
const caps = JSON.parse(read('docs/caps.json')).caps;

// 改壞一份，回傳抓到的話
function broken(edit) {
  const d = structuredClone(real);
  const c = structuredClone(caps);
  edit(d, (id) => d.items.find((i) => i.id === id), c);
  return items.judge(d, c).bad;
}
const drop = (i, id) => { const a = i.needs.split('、'); assert.ok(a.includes(id), `${i.id} 本來就沒等 ${id}`); i.needs = a.filter((x) => x !== id).join('、') || '0-1'; };

test('現在的清單與工作表都過', () => {
  clean(items.check(root));
});
const WRONG = {
  '編號重複': [(d) => d.items.push({ ...d.items[5] }), /編號重複/],
  '條件引用不存在的工作': [(d, at) => { at('1-10').needs += '、1-99'; }, /1-10 的條件 1-99 不存在/],
  '關口引用不存在的工作': [(d) => { d.gates[0].needs = ['1-99']; }, /關口 \d+ 的 1-99 不存在/],
  '條件繞回自己': [(d, at) => { at('1-1').needs += '、5-6'; }, /條件繞回自己：.*1-1/],
  '自己等自己': [(d, at) => { at('1-1').needs += '、1-1'; }, /條件繞回自己：1-1 → 1-1/],
  '條件有看不懂的字': [(d, at) => { at('1-10').needs += '、大和做好'; }, /1-10 的條件有看不懂的字/],
  '凍結用在不是模型的工作': [(d, at) => { at('1-10').needs += '、1-1（凍結）'; }, /1-1（凍結），但它不是做模型的工作/],
  '審欄亂寫': [(d, at) => { at('1-10').review = '看情況'; }, /1-10 的「審」只能寫/],
  '工作階段由大到小': [(d, at) => { at('1-10').time = '3／2／1'; }, /1-10 的工作階段/],
  '欄位空白': [(d, at) => { at('1-10').accept = ''; }, /1-10 有欄位空白/],
  '能力沒有人做': [(d, at) => { at('8-2').gives = 'CAP-62'; }, /CAP-63 由 沒有人 完成/],
  '能力兩件都說完成': [(d, at) => { at('1-10').gives = 'CAP-63'; }, /CAP-63 由 1-10、8-2 完成/],
  '能力表改了主人': [(d, at, c) => { c['CAP-63'].by = '1-10'; }, /CAP-63 由 8-2 完成，docs\/caps\.json 寫 1-10/],
  '寫了不存在的能力': [(d, at) => { at('1-10').gives = '先做一部分：CAP-999'; }, /CAP-999 不在 docs\/caps\.json/],
  '必做的能力排到鎖住之後': [(d, at, c) => { c['CAP-63'].when = '必做'; }, /CAP-63 是必做，8-2 沒有排在鎖住地基/],
  '留欄位的格式沒人驗': [(d, at) => { at('5-1f').gives = at('5-1f').gives.replace('「留欄位」', ''); }, /「留欄位」的格子與格式驗收/],
  '模型沒有工作做': [(d) => { d.models['海999'] = ['x', '4']; }, /模型 海999 要剛好一件工作上線，現在是 沒有/],
  '模型兩件都做': [(d, at) => { at('1-10').gives = '批 1：海01 大和'; }, /模型 海01 要剛好一件工作上線/],
  '要升級的模型沒有升級件': [(d, at) => { at('2-v2').gives = '—'; }, /模型 海18 等級 .*升級件是 沒有/],
  '場景沒有替身': [(d, at) => { at('2-g1').gives = at('2-g1').gives.replace('景03、', ''); }, /場景 景03 要剛好一件替身，現在是 沒有/],
  '灰模沒等場景替身': [(d) => { d.battles['1甲'].gates[0].scenes = ['景01', '景03']; }, /灰模 3-4 等不到 景03 的替身 2-g1/],
  '完成版沒等場景上線': [(d, at) => { drop(at('3-5'), '3-g1'); }, /完成版 3-5 等不到 景01 上線 3-g1/],
  '用到的模型沒在總驗收以前升完': [(d, at) => { drop(at('11-4'), '5-v2'); }, /2甲 用的 設05，5-v2 沒有排在 11-4 之前/],
  '灰模用到還沒做的能力': [(d) => { d.battles['10甲'].caps.push('CAP-72'); }, /10甲（穿） 的灰模 1-10 用到 CAP-72/],
  '例外已經用不到': [(d) => { d.battles['10甲'].gates[0].later['CAP-01'] = '7-10'; }, /10甲（穿） 的 later 寫了 CAP-01，現在用不到/],
  '例外說的那一件也補不上': [(d) => { d.battles['10甲'].gates[0].later['CAP-17'] = '1-10'; }, /10甲（穿） 的 CAP-17 說由 1-10 補上/],
  '灰模不在完成版之前': [(d, at) => { drop(at('2-4'), '2-1'); }, /灰模 2-1 沒有排在完成版 2-4 之前/],
  '完成版不在總驗收之前': [(d, at) => { drop(at('11-4'), '10-8c'); }, /完成版 10-8c 沒有排在 11-4 之前/],
  '第一場改成免審': [(d, at) => { at('8-6').review = '免審'; }, /8-6 是那一類的第一場，要審（3）/],
  '其他場標成要審': [(d, at) => { at('2-1').review = '要審（3）'; }, /2-1 不是第一場，要免審/],
  '其他場也做扮演審核': [(d, at) => { at('2-1').accept += '；扮演審核一次'; }, /2-1 的扮演審核/],
  '第一個 5 級改成免審': [(d, at) => { at(d.firsts['戰艦']).review = '免審'; }, /要審（3）要剛好是/],
  '鎖住地基以外也標第 2 種': [(d, at) => { at('1-1').review = '要審（2）'; }, /要審（2）只有鎖住地基/],
  '不該等的等了': [(d, at) => { at('5-6').needs += '、2-v2'; }, /鎖住地基不等升級.*5-6 不可以等 2-v2/],
  '灰模直接等場景細做': [(d, at) => { at('3-4').needs += '、3-g1'; }, /3-4 不可以直接等 3-g1/],
  '該等的沒等': [(d, at) => { drop(at('9-9'), '9-m24（凍結）'); }, /9-9 等不到 9-m24/],
  '規則寫了不存在的名字': [(d) => { d.rules[0].after = ['9-zz']; }, /9-zz 不是工作，也不是一類/],
  '規則沒寫完整': [(d) => { d.rules[0].after = []; }, /有一條規則沒寫完整/],
};
for (const [name, [edit, want]] of Object.entries(WRONG)) {
  test(`抓得到：${name}`, () => {
    const bad = broken(edit);
    assert.ok(bad.some((b) => want.test(b)), `沒抓到。抓到的是：\n${bad.join('\n') || '沒有'}`);
  });
}
test('工作表和清單對不起來會紅', () => {
  const same = items.table(real);
  const run = (table) => tree({ 'docs/caps.json': read('docs/caps.json'), 'docs/plans/items.json': real, 'docs/plans/ITEMS.md': table }, (dir) => items.check(dir));
  hit(run(same.replace('免審', '要審')), '對不起來');
  hit(run(''), '對不起來');
  clean(run(same));
});
test('清單與工作表沒有鎖住場次的標題與代號', () => {
  const list = hidden.load();
  for (const f of ['docs/plans/items.json', 'docs/plans/ITEMS.md']) {
    assert.equal([...hidden.findTitles(read(f), list)].length, 0, `${f} 有鎖住場次的標題`);
    assert.equal([...hidden.findCodes(read(f), list)].length, 0, `${f} 有鎖住場次的代號`);
  }
});
test('最長的一條：每一件都等前一件，加起來是可能值', () => {
  const { sum, path: way } = items.chain(real, '1-10');
  assert.equal(way.at(-1), '1-10');
  const cost = new Map(real.items.map((i) => [i.id, Number(i.time.split('／')[1])]));
  assert.equal(sum, way.reduce((n, x) => n + (cost.get(x) || 0), 0));
});
