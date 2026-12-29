// 給 ran.js 用：一行一個真的跑過的測試名稱，含上一層。跳過、todo、整個檔案那一筆不算
'use strict';
module.exports = async function* names(source) {
  const open = new Map(); // 檔案 → 目前每一層的名稱
  for await (const { type, data } of source) {
    const at = data?.file || '';
    if (type === 'test:start') { const s = open.get(at) || []; s.length = data.nesting; s[data.nesting] = data.name; open.set(at, s); }
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.skip !== undefined || data.todo !== undefined || (data.nesting === 0 && /\.m?js$/.test(data.name) && data.file?.endsWith(data.name))) continue;
    yield `${JSON.stringify([...(open.get(at) || []).slice(0, data.nesting), data.name].join(' > '))}\n`;
  }
};
