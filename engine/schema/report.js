// 收集檢查結果。同一格同一句只記一次；在很多種展開裡重複出現時，註明第一次在哪一種。
//   bad　一定擋　　full　完整檢查才擋，--draft 只提醒　　warn　提醒　　info　只列出
export function makeReport() {
  const list = [];
  const seen = new Set();
  const report = {
    list,
    /** 目前在驗哪一種展開；空字串＝還沒展開的原文 */
    at: '',
    add(level, path, say, more) {
      const key = `${path}\n${say}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ level, path, say, ...(report.at ? { at: report.at } : {}), ...more });
    },
    bad: (path, say) => report.add('bad', path, say),
    /** 點名的東西不在（一樣會擋）。miss＝那個名字；spot＝名字寫在哪一格，和 path 不同才給 */
    miss: (path, say, miss, spot = path) => report.add('bad', path, say, { miss, spot }),
    full: (path, say, cap) => report.add('full', path, say, cap ? { cap } : undefined),
    /** 場景沒有這個接點、潮位：和 full 一樣嚴，但開場也組不起來（還沒做的條件、還沒有的字不算這種） */
    lack: (path, say) => report.add('full', path, say, { lack: true }),
    warn: (path, say) => report.add('warn', path, say),
    info: (path, say) => report.add('info', path, say),
    /** 試一次，不留下痕跡：回傳那一段新增的 */
    attempt(run) {
      const n = list.length;
      run();
      const got = list.splice(n);
      for (const x of got) seen.delete(`${x.path}\n${x.say}`);
      return got;
    },
    put(items) { for (const { level, path, say, ...more } of items) report.add(level, path, say, more); },
    count: (level) => list.filter((x) => x.level === level).length,
  };
  return report;
}
const MARK = { bad: '✗', full: '✗', warn: '△', info: '・' };
/** 印成一行一個。draft＝還在寫，full 的只提醒 */
export function lines(list, file, { draft = false } = {}) {
  return list.map((x) => `${draft && x.level === 'full' ? '△' : MARK[x.level]} ${file} ▸ ${x.path || '（整份）'}\n  ${x.say}${x.at ? `（${x.at}）` : ''}`);
}
export const blocks = (list, { draft = false } = {}) => list.filter((x) => x.level === 'bad' || (x.level === 'full' && !draft));
