// 舞台與測試用的定案：手冊4 3.7 沉法共用表的簡化版（和 test/ship/shots.mjs 同一份規則）。正式的由船的行為模組寫進快照。
/** @param {any} sink @param {any[]} hits @param {{ heelDeg: number, trimDeg: number, maxHeelDeg: number, news: any[], facts: any }} r */
export function verdictOf(sink, hits, r) {
  const f = r.facts, half = sink.stations.at(-1).z, w = hits.filter(h => h[1] === 'torpedo').map(h => h[2]), L = w.filter(h => h[0] < 0).length, R = w.length - L, far = half * 0.4, boom = r.news.find(n => n.kind === 'cookoff');
  if (boom) return `magazine-${sink.magazines.findIndex(m => m.id === boom.magazine) + 1}`; if (r.news.some(n => n.kind === 'break' || n.kind === 'crack')) return 'break';
  if (L >= 5 && L >= 2 * R && w[0][2] < -far && f.capsizeIn >= 0 && f.side === 'port' && f.magazineIn > f.capsizeIn) return 'capsize-explode'; if (w.filter(h => h[2] > far).length > w.length / 2) return 'stern';
  if (r.trimDeg <= -2 && Math.abs(r.heelDeg) < 5) return 'bow'; if (Math.abs(L - R) <= 1 && Math.abs(r.heelDeg) < 5 && Math.abs(r.trimDeg) < 2 && r.maxHeelDeg < 10) return 'even';
  const h = Math.abs(r.heelDeg) >= 5 ? r.heelDeg : f.side === 'port' ? -9 : f.side ? 9 : 0; return h < 0 ? 'cap-left' : h > 0 ? 'cap-right' : 'stern';
}
