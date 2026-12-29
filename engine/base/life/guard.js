// 活著：切到背景、回來、圖形環境中斷、恢復、倒數、救不回來就重載。只決定「現在是哪一種」，字與按鈕由外殼畫。
/**
 * `run`＝照常；`away`＝在背景；`wait`＝回來了，等玩家按「繼續」；`lost`＝正在恢復畫面；`count`＝倒數（`left` 還有幾秒）；`dead`＝救不回來、剛剛才重載過，請玩家自己重開
 * @typedef {'run' | 'away' | 'wait' | 'lost' | 'count' | 'dead'} LifeState
 */
/**
 * @typedef {{
 *   doc: { hidden: boolean, addEventListener: Function, removeEventListener: Function }, win: EventTarget, canvas: EventTarget,
 *   hold: () => (() => void), save: (why: string) => void | Promise<unknown>, rebuild: () => Promise<void>,
 *   quiet: (on: boolean) => void, lost: (on: boolean) => void, reload: () => void, stamp: { get(): number, set(v: number): void },
 *   say: (state: LifeState, left: number) => void, wait?: (sec: number) => Promise<void>, now?: () => number
 * }} LifeParts `hold`＝把時間倍率壓到 0，回傳放開的函式；`stamp`＝上一次為了這件事重載是什麼時候（毫秒），存在這個分頁裡
 */
export const COUNT_SEC = 3, GIVE_UP_SEC = 8;

/** @param {LifeParts} p */
export function makeLife(p) {
  const wait = p.wait || (sec => new Promise(r => setTimeout(r, sec * 1000))), now = p.now || Date.now;
  /** @type {LifeState} */ let state = 'run';
  let fighting = false, broken = false, away = false, turn = 0, shut = false;
  /** @type {(() => void) | null} */ let free = null;
  const go = (/** @type {LifeState} */ s, left = 0) => { state = s; p.say(s, left); };
  const freeze = () => { if (fighting && !free) free = p.hold(); };
  const thaw = () => { const f = free; free = null; f?.(); };
  const save = (/** @type {string} */ why) => { if (fighting) try { void Promise.resolve(p.save(why)).catch(() => {}); } catch { /* 存不進去照玩，外殼會提示 */ } };

  function hide() { if (away) return; away = true; freeze(); save('hidden'); p.quiet(true); turn++; if (!broken) go(fighting ? 'away' : 'run'); }
  function show() {
    if (!away) return; away = false; p.quiet(false);
    if (broken) { go('lost'); void giveUp(); return; }
    // 玩家剛回來，還沒看清楚畫面：等他自己按「繼續」，不自動開打
    go(fighting ? 'wait' : 'run');
  }
  /** 8 秒沒救回來就重載；在背景的時候不算，手機本來就會等到切回來才還給我們 */
  async function giveUp() {
    const my = ++turn; await wait(GIVE_UP_SEC);
    if (my !== turn || !broken || away || shut) return;
    // 剛重載過又壞：不要一直重載
    if (now() - p.stamp.get() < 60000) return go('dead');
    p.stamp.set(now()); p.reload();
  }
  async function lost(/** @type {Event} */ e) {
    e.preventDefault(); if (broken) return; broken = true;
    p.lost(true); freeze(); save('lost'); go('lost'); if (!away) await giveUp();
  }
  async function back() {
    if (!broken) return;
    // 那 8 秒從中斷算起、不重算：重建時檔案讀不回來，一樣會放棄
    try { p.lost(false); await p.rebuild(); } catch { return; }
    if (shut || !broken) return;
    broken = false; const t = ++turn;
    if (away) return; if (!fighting) return go('run');
    for (let s = COUNT_SEC; s > 0; s--) { go('count', s); await wait(1); if (t !== turn || shut) return; }
    go('run'); thaw();
  }
  const vis = () => (p.doc.hidden ? hide() : show()), bye = () => save('pagehide');
  p.doc.addEventListener('visibilitychange', vis); p.win.addEventListener('pagehide', bye);
  p.canvas.addEventListener('webglcontextlost', lost); p.canvas.addEventListener('webglcontextrestored', back);
  return {
    get state() { return state; },
    /** 開打、收場 @param {boolean} on */
    fight(on) { fighting = on; if (!on) { thaw(); if (!broken && !away) go('run'); } },
    /** 玩家按了「繼續」 */
    resume() { if (state !== 'wait') return; go('run'); thaw(); },
    close() { shut = true; turn++; thaw(); p.doc.removeEventListener('visibilitychange', vis); p.win.removeEventListener('pagehide', bye); p.canvas.removeEventListener('webglcontextlost', lost); p.canvas.removeEventListener('webglcontextrestored', back); },
  };
}
