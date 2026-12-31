// 存檔：整包狀態抄成位元組，前面加雜湊。引擎、格式、內容任一不同就不讀（回傳原因，不丟例外）；壞掉的也看得出來。
import { encode, decode, hash, hashBytes } from './codec.js';
/** @typedef {import('../public.d.ts').SaveState} SaveState */
/** @typedef {import('./battle.js').Sim} Sim */
/** 交戰存檔的格式版本。`S` 多一格、少一格、意思變了，就加 1。跳過的號碼是別筆先用掉的 */
export const SCHEMA = 6;

/** 只有模擬那一半；倍率、張數、還沒取走的事件不在裡面 @param {Sim} sim */
export function pack(sim) {
  const { S, act } = sim;
  return { ...S, units: S.units.map((u, i) => act[i].save ? { ...u, mind: /** @type {any} */ (act[i].save)(u.mind) } : u) };
}
/** 這一步的雜湊；重播比對用 @param {Sim} sim */
export const fingerprint = sim => hash(pack(sim));

/** @param {Sim} sim @param {any} host 時鐘與輸入紀錄 @param {{ engine: string, content: string }} v @returns {SaveState} */
export function toSave(sim, host, v) {
  const body = encode({ S: pack(sim), host }), head = new TextEncoder().encode(hashBytes(body)), bytes = new Uint8Array(head.length + body.length); bytes.set(head); bytes.set(body, head.length);
  return { engine: v.engine, schema: SCHEMA, content: v.content, step: sim.S.step, setup: structuredClone(sim.ctx.setup), bytes };
}
/** 讀回來；不能用就是原因代號 @param {SaveState} save @param {{ engine: string, content: string }} v @returns {{ S: any, host: any } | string} */
export function fromSave(save, v) {
  if (save?.engine !== v.engine) return 'save-engine'; if (save.schema !== SCHEMA) return 'save-schema'; if (save.content !== v.content) return 'save-content';
  try { const b = save.bytes, body = b.subarray(16); if (new TextDecoder().decode(b.subarray(0, 16)) !== hashBytes(body)) return 'save-broken'; const x = decode(body); return x.S.step === save.step ? x : 'save-broken'; } catch { return 'save-broken'; }
}
