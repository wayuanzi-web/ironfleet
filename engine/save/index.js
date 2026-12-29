// 存檔：設定、戰績、進度（小、開頁就要讀，放 localStorage）；交戰存檔與整場紀錄（大、常寫，放瀏覽器資料庫）。存不進去一律不丟例外，照玩。
import { better, crc, from64, merge, pack, plain, to64, unpack } from './text.js';
import { complete, lift } from './settings.js';
import { makeTwice } from './twice.js';
import { makeVault, memoryVault } from './db.js';
/** @typedef {import('../public.d.ts').SaveStore} SaveStore */
/** @typedef {import('../public.d.ts').SaveState} SaveState */
/** @typedef {import('../public.d.ts').RecordEntry} RecordEntry */
/** @typedef {import('../public.d.ts').BattleSlot} BattleSlot */
/** 沒打完的放幾天 */
export const KEEP_DAYS = 7;
const SLOTS = /** @type {const} */ (['auto-a', 'auto-b', 'seg-start']), CODE = 'IF1.';
/** 戰績：每個鍵最好的一筆與打過幾次 @typedef {{ v: number, list: Record<string, { best: RecordEntry, times: number }> }} Book */
/** @type {Record<number, (old: any) => any>} */
const UP_BOOK = {}, UP_PROG = /** @type {Record<number, (old: any) => any>} */ ({});
/** 兩份進度合起來：學過的都算、次數取多的、清單聯集 @param {any} a @param {any} b @returns {any} */
function join(a, b) {
  if (plain(a) && plain(b)) { const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = k in a ? join(a[k], b[k]) : b[k]; return o; }
  if (Array.isArray(a) && Array.isArray(b)) { const have = new Set(a.map(x => JSON.stringify(x))); return [...a, ...b.filter(x => !have.has(JSON.stringify(x)))]; }
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  return a ?? b;
}
const shelfOf = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const factoryOf = () => { try { return globalThis.indexedDB; } catch { return undefined; } };

/**
 * @param {{ preview: boolean, engine: string, schema: number, content?: (s: SaveState) => string | null, shelf?: import('./twice.js').Shelf | null, vault?: import('./db.js').Vault, now?: () => number, onFail?: (what: 'settings' | 'records' | 'progress' | 'battle' | 'run') => void }} o
 *   `preview`＝試玩頁，名字的開頭不同，和正式的互不影響；`content`＝這一場現在的內容雜湊，問不到（內容還沒載入）回傳 null 就先不比；`onFail`＝這支手機沒有存下來，外殼提示用
 */
export function openSave(o) {
  const head = o.preview ? 'ironfleet_pv_' : 'ironfleet_', shelf = o.shelf === undefined ? shelfOf() : o.shelf, now = o.now || Date.now, fail = o.onFail || (() => {});
  const vault = o.vault || (factoryOf() ? makeVault(`${head}battle`, factoryOf()) : memoryVault()), lasting = !!o.vault || !!factoryOf();
  const setKey = `${head}set_main`;
  const readSet = () => { try { return JSON.parse(shelf?.getItem(setKey) || 'null'); } catch { return null; } };
  let settings = complete(readSet());
  const recBox = makeTwice(shelf, `${head}rec_main`), progBox = makeTwice(shelf, `${head}prog_main`);
  /** @type {Book} */ let book = lift(recBox.first, 1, UP_BOOK) || { v: 1, list: {} };
  if (!plain(book.list)) book = { v: 1, list: {} };
  let prog = lift(progBox.first, 1, UP_PROG) || { v: 1 }, epoch = 0, serial = 0;

  function saveSet() { try { if (!shelf) throw Error(); const s = JSON.stringify(settings); shelf.setItem(setKey, s); if (shelf.getItem(setKey) !== s) throw Error(); return true; } catch { fail('settings'); return false; } }
  /** @param {Book} b @param {RecordEntry} r @param {number} times @returns {Book} */
  const add = (b, r, times) => { const was = Object.hasOwn(b.list, r.key) ? b.list[r.key] : null; return { ...b, list: { ...b.list, [r.key]: { best: was && !better(r, was.best) ? was.best : r, times: was ? was.times + times : times } } }; };

  /** @param {any} row @param {(row: any) => Promise<any>} open */
  async function take(row, open) {
    if (!row) return { it: null, why: 'none' };
    if (!(now() - row.at < KEEP_DAYS * 864e5)) return { it: null, why: 'expired' };
    try { return { it: await open(row), why: '' }; } catch { return { it: null, why: 'broken' }; }
  }
  const zip = async (/** @type {Uint8Array} */ b) => new Uint8Array(await new Response(new Blob([/** @type {any} */ (b)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const unzip = async (/** @type {Uint8Array} */ b) => new Uint8Array(await new Response(new Blob([/** @type {any} */ (b)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  /** 檔頭另外有檢查碼；內容用 gzip 自己的 @param {any} row @returns {Promise<SaveState>} */
  const openBattle = async row => { if (crc(row.head) !== row.sum) throw Error('broken'); return { ...JSON.parse(row.head), bytes: await unzip(row.zip) }; };
  /** 引擎、格式、內容三個都要一樣 @param {SaveState} s */
  const fits = s => { if (s.engine !== o.engine) return 'engine'; if (s.schema !== o.schema) return 'schema'; const c = o.content?.(s); return c && c !== s.content ? 'content' : ''; };
  /** @param {any} row */
  async function check(row) { const { it, why } = await take(row, openBattle); if (!it) return { save: null, why }; const bad = fits(it); return bad ? { save: null, why: bad } : { save: /** @type {SaveState} */ (it), why: '' }; }
  const openRun = async (/** @type {any} */ row) => { if (crc(row.text) !== row.sum) throw Error('broken'); return JSON.parse(row.text); };

  /** @type {SaveStore & { times(key: string): number, latest(): Promise<{ save: SaveState | null, from: BattleSlot | null, run: any, why: string }>, persist(): Promise<boolean>, readonly lasting: boolean }} */
  const self = {
    settings: () => settings,
    setSettings(patch) { settings = complete(merge(settings, patch)); saveSet(); return settings; },
    records: () => Object.values(book.list).map(r => r.best),
    addRecord(r) { book = add(book, r, 1); if (!recBox.put(book)) fail('records'); },
    /** 這個鍵打完過幾次 */
    times: key => (Object.hasOwn(book.list, key) ? book.list[key].times : 0),
    progress: () => prog,
    setProgress(patch) { prog = { ...merge(prog, patch), v: 1 }; if (!progBox.put(prog)) fail('progress'); },
    async putBattle(slot, s) {
      const my = epoch;
      try {
        const { bytes, ...rest } = s, text = JSON.stringify(rest), row = { at: now(), n: now() * 1000 + (serial++ % 1000), head: text, sum: crc(text), zip: await zip(bytes) };
        // 壓縮的時候整場紀錄往前走了一步：這一份是上一步的，不可以寫進去
        if (my !== epoch) return false;
        await vault.write({ [slot]: row }, []); return true;
      } catch { fail('battle'); return false; }
    },
    async getBattle(slot) { try { return await check((await vault.getAll([slot]))[0]); } catch { return { save: null, why: 'broken' }; } },
    async putRun(run) {
      epoch++;
      try { const text = JSON.stringify(run); await vault.write({ run: { at: now(), text, sum: crc(text) } }, SLOTS); return true; } catch { fail('run'); return false; }
    },
    async getRun() { try { const { it, why } = await take((await vault.getAll(['run']))[0], openRun); return { run: it, why }; } catch { return { run: null, why: 'broken' }; } },
    /** 「接著打」一次問完：兩格自動存檔裡比較新而且沒壞的 → 另一格 → 這一段的開頭；都不行就只給整場紀錄，`why` 是最新那一格為什麼不能用 */
    async latest() {
      const { run, why: runWhy } = await self.getRun();
      try {
        const [a, b, c] = await vault.getAll(SLOTS);
        const list = [{ row: a, from: SLOTS[0] }, { row: b, from: SLOTS[1] }].sort((x, y) => (y.row?.n || 0) - (x.row?.n || 0)).concat(/** @type {any} */ ({ row: c, from: SLOTS[2] }));
        let first = ''; for (const { row, from } of list) { if (!row) continue; const r = await check(row); if (r.save) return { save: r.save, from, run, why: '' }; first ||= r.why; }
        return { save: null, from: null, run, why: first || runWhy || 'none' };
      } catch { return { save: null, from: null, run, why: 'broken' }; }
    },
    async clearBattle() { epoch++; try { await vault.write({}, [...SLOTS, 'run']); } catch { fail('battle'); } },
    async exportCode() { const text = JSON.stringify({ set: settings, rec: book, prog }); const body = to64(await pack(text)); return `${CODE}${body}.${crc(body)}`; },
    async importCode(code) {
      const s = code.replace(/\s+/g, ''); if (!s.startsWith('IF')) return 'not-code'; if (!s.startsWith(CODE)) return /^IF\d+\./.test(s) ? 'newer' : 'not-code';
      const [, body = '', sum = ''] = s.split('.'); if (!body || crc(body) !== sum) return 'broken';
      let v; try { v = JSON.parse(await unpack(from64(body))); } catch { return 'broken'; }
      if (!plain(v)) return 'broken';
      if ([v.set, v.rec, v.prog].some(x => plain(x) && x.v > 1)) return 'newer';
      const rec = lift(v.rec, 1, UP_BOOK), pr = lift(v.prog, 1, UP_PROG); if (!rec || !plain(rec.list) || !pr || !lift(v.set, 1, {})) return 'broken';
      // 都看得懂了才動手：戰績逐筆取好的，進度合起來，設定照備份的
      let next = book;
      for (const k of Object.keys(rec.list)) { const r = rec.list[k]; if (!plain(r?.best) || r.best.key !== k) return 'broken'; const t = Math.max(self.times(k), r.times | 0); next = add(next, r.best, 0); next.list[k].times = t; }
      book = next; prog = join(prog, pr); settings = complete(v.set);
      if (!recBox.put(book)) fail('records'); if (!progBox.put(prog)) fail('progress'); saveSet(); return '';
    },
    /** 向瀏覽器要求長期保存；不給也不擋 */
    async persist() { try { return !!await navigator.storage?.persist?.(); } catch { return false; } },
    /** 這支手機到底有沒有地方存（無痕模式可能沒有） */
    lasting,
  };
  return self;
}
