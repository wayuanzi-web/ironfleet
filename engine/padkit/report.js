// 回報鍵：把「哪一版、哪個座位、什麼設定、按了什麼」收成一段可以複製的文字。不收姓名、位置、網址、機型。
/** @typedef {import('../public.d.ts').Settings} Settings */
/** @typedef {{ version: string, seat: string, layout: string, screen: readonly [number, number], settings: Settings, defaults?: Settings, play?: string, step?: number, log?: unknown, errors?: readonly string[] }} ReportIn */
const HEAD = 'IF-REPORT 1';
/** 和預設不同的那幾格 @param {any} a @param {any} b @param {string} [at] @returns {string[]} */
export const changed = (a, b, at = '') => (a && typeof a === 'object' ? Object.keys(a).flatMap((k) => changed(a[k], b?.[k], at ? `${at}.${k}` : k)) : a === b ? [] : [`${at}=${a}`]);

/** @param {string} s */
async function pack(s) {
  if (typeof CompressionStream === 'undefined') return `raw:${s}`;
  const bytes = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `z:${btoa(out)}`;
}
/** @param {string} s */
async function unpack(s) {
  if (s.startsWith('raw:')) return s.slice(4);
  const bytes = Uint8Array.from(atob(s.slice(2)), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
/** 錯誤訊息裡的網址與路徑拿掉，只留檔名與行號 @param {string} s */
export const clean = (s) => s.replace(/\b[a-z][\w+.-]*:\/\/[^\s)]*\/([^\s/)?]*)(\?[^\s:)]*)?/gi, '$1').replace(/(?:\/[\w.-]+){2,}\/([\w.-]+)/g, '$1');

/** @param {ReportIn} o @returns {Promise<string>} */
export async function report(o) {
  const lines = [HEAD, `version ${o.version}`, `seat ${o.seat} ${o.layout} ${o.screen.map(Math.round).join('x')}`];
  if (o.play) lines.push(`play ${o.play}`);
  if (o.step !== undefined) lines.push(`step ${o.step}`);
  lines.push(`set ${(o.defaults ? changed(o.settings, o.defaults) : changed(o.settings, {})).join(' ') || '-'}`);
  for (const e of [...new Set(o.errors ?? [])].slice(0, 20)) lines.push(`error ${clean(e).replace(/\s*\n\s*/g, ' | ').slice(0, 300)}`);
  if (o.log !== undefined) lines.push(`log ${await pack(JSON.stringify(o.log))}`);
  return lines.join('\n');
}
/** 從回報文字拿回輸入紀錄，重播用；沒有是 null @param {string} text @returns {Promise<unknown>} */
export async function reportLog(text) {
  const line = text.split('\n').find((l) => l.startsWith('log '));
  return line ? JSON.parse(await unpack(line.slice(4))) : null;
}
