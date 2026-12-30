// 給 parts.js 用：每條最外層的測試跑完寫一行，好算每個檔花幾秒、有沒有真的跑到
export default async function* report(events) {
  for await (const { type, data } of events) if (['test:pass', 'test:fail'].includes(type) && !data.nesting) yield `${JSON.stringify({ file: data.file, name: data.name, ms: data.details?.duration_ms || 0, skip: data.skip ?? false })}\n`;
}
