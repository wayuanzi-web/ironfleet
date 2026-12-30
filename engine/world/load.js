// 場景的四個檔 → 一份世界。接在底座的 `kinds.terrain`：`scope.take('terrain', 代號)`；換場景先放掉舊的，兩份不會同時在。
import { makeWorld } from './index.js';

/**
 * @param {{ get: (file: string, signal: AbortSignal) => Promise<ArrayBuffer>, url: (id: string, file: string) => string, ledger?: import('../public.d.ts').MemoryLedger }} o `url`＝場景代號與檔名 → 要抓的檔
 * @returns {(id: string, signal: AbortSignal) => { value: Promise<import('./index.js').Kit>, free: () => void, solo: true }}
 */
export const terrainKind = ({ get, url, ledger }) => (id, signal) => {
  let off = () => {}, gone = false; const got = (/** @type {string} */ f) => get(url(id, f), signal);
  const value = Promise.all([got('terrain.json'), got('height.bin'), got('ground.png')]).then(([info, height, png]) => {
    const kit = makeWorld({ terrain: { info: JSON.parse(new TextDecoder().decode(info)), height, png } }); if (!gone && ledger) off = ledger.add('sim', kit.bytes(), `場景 ${id}`); return kit;
  });
  return { value, solo: true, free() { gone = true; off(); off = () => {}; } };
};
