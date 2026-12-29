// 戰鬥前後的畫面：載入、暫停、問一題、等結果、結算。都只畫與回報；要做什麼由外殼決定，輸贏、星星、分數都是別人算好的。
import { leaving } from '../leave.js';
/** @typedef {import('./kit.js').Kit} Kit */
/** @typedef {import('./kit.js').Line} Line */
/** 這次的打法 @typedef {{ arms: import('../../public.d.ts').Arms, rampage: import('../../public.d.ts').RampageLevel, level: 'easy' | 'normal' | 'hard', fictional?: boolean }} Play */

/** 「穿越無雙 ×3・普通」 @param {Kit} kit @param {Play} p */
export function playText(kit, { arms, rampage, level, fictional }) {
  const play = kit.say(`play.${arms}${rampage ? '.rampage' : ''}${fictional && arms === 'historic' ? '@fictional' : ''}`, { n: rampage });
  return kit.say('play.line', { play, level: kit.say(`play.level.${level}`) });
}
/** @param {Kit} kit @param {Line | undefined} tag */
const tagEl = (kit, tag) => (tag ? [kit.el('span', 'pp-tag', [kit.word(tag)])] : []);

/** 載入頁。`progress` 0–1；`fail` 有值＝載不下來，出「重試」「回時間線」
 * @param {Kit} kit @param {{ title: Line, tag?: Line, brief?: readonly Line[], what?: Line, progress?: number, fail?: Line, retry: () => void, back: () => void }} o */
export function openLoading(kit, o) {
  let now = o;
  const bar = kit.el('u'), what = kit.el('p', 'pp-dim'), foot = kit.el('div', 'pp-pick');
  const s = kit.open({ title: o.title, mid: [...tagEl(kit, o.tag), ...(o.brief ?? []).map((l) => kit.el('p', 'pp-say', [kit.word(l)])), kit.el('div', 'pp-bar', [bar]), what, foot] });
  let was = '';
  const draw = () => {
    bar.style.transform = `scaleX(${Math.min(1, Math.max(0, now.progress ?? 0))})`;
    what.textContent = now.fail ? kit.word(now.fail) : now.what ? kit.word(now.what) : ''; what.className = now.fail ? 'pp-bad' : 'pp-dim';
    const sig = String(!!now.fail);
    if (sig !== was) { was = sig; foot.replaceChildren(...(now.fail ? [kit.btn({ text: 'load.retry', best: true, tap: now.retry }), kit.btn({ text: 'ui.home', tap: now.back })] : [])); }
  };
  draw();
  return { set(/** @type {Partial<typeof o>} */ next) { now = { ...now, ...next }; draw(); }, close: s.close };
}

/** 暫停頁。沒給的那一顆就不出現 @param {Kit} kit @param {{ play: Play, goal?: Line, tag?: Line, notes?: readonly Line[], map?: (width: number) => HTMLElement, seat?: readonly { name: Line, options: readonly import('./kit.js').Option[], value: string, pick: (id: string) => void }[],
 *   resume: () => void, restart?: () => void, redo?: () => void, skip?: () => void, settings?: () => void, home?: () => void, end?: () => void, endWarn?: Line, report?: () => void }} o
 *  restart＝整場重來；redo＝重來這一段；skip＝連續失敗後給的「跳過這一段」；end＝結束這一場；endWarn＝按了以後會怎樣，先講清楚 */
export function openPause(kit, o) {
  /** 會丟掉進度的要按兩次：第一次先說後果 */
  let sure = '';
  const say = kit.el('p', 'pp-say'), acts = kit.el('div', 'pp-pick');
  const s = kit.open({ title: 'pause.title', sub: { text: 'ui.as-is', args: { s: playText(kit, o.play) } }, mid: [], back: () => go(o.resume), foot: [{ text: 'pause.resume', best: true, tap: () => go(o.resume) }] });
  const go = (/** @type {() => void} */ f) => { s.close(); f(); };
  /** @param {string} id @param {(() => void) | undefined} f @param {Line} [warn] */
  const key = (id, f, warn) => (f ? [kit.btn({ text: sure === id ? `pause.${id}.sure` : `pause.${id}`, best: sure === id, key: id, tap: () => { if (warn && sure !== id) { sure = id; say.textContent = kit.word(warn); draw(); /** @type {HTMLElement | null} */ (acts.querySelector(`[data-key="${id}"]`))?.focus({ preventScroll: true }); return; } go(f); } })] : []);
  const draw = () => acts.replaceChildren(...key('redo', o.redo, 'pause.redo.warn'), ...key('skip', o.skip), ...key('restart', o.restart, 'pause.restart.warn'), ...key('end', o.end, o.endWarn ?? 'pause.end.warn'), ...(o.settings ? [kit.btn({ text: 'pause.settings', tap: o.settings })] : []), ...key('home', o.home), ...(o.report ? [kit.btn({ text: 'pause.report', tap: o.report })] : []));
  draw();
  s.mid.append(
    ...tagEl(kit, o.tag), ...(o.goal ? [kit.el('p', 'pp-say', [kit.word(o.goal)])] : []), ...(o.notes ?? []).map((n) => kit.el('p', 'pp-dim', [kit.word(n)])), say, acts,
    ...(o.seat ?? []).map((x) => { let v = x.value; const line = kit.el('div'); const put = () => line.replaceChildren(kit.row(x.name, kit.choiceRow({ options: x.options, value: v, pick: (id) => { v = id; x.pick(id); put(); } }))); put(); return line; }),
  );
  if (o.map) s.mid.append(o.map(Math.min(560, s.mid.clientWidth - 28)));
  return s;
}

/** 倒數 3、2、1 再開始。回傳收掉它的函式 @param {Kit} kit @param {() => void} done @param {number} [from] */
export function countdown(kit, done, from = 3) {
  const e = kit.el('div', 'pp-count', [String(from)]);
  e.setAttribute('aria-live', 'assertive');
  kit.root.append(e);
  const win = kit.doc.defaultView ?? window;
  let n = from;
  const id = win.setInterval(() => { n--; if (n > 0) { e.textContent = String(n); return; } stop(); done(); }, 1000);
  const stop = () => { win.clearInterval(id); e.remove(); };
  return stop;
}

/** 問一題：段與段之間、已經贏不了、要不要接著打。`best` 是建議的（也是倒數完的預設）；`sec` 沒給就不倒數
 * @param {Kit} kit @param {{ title: Line, text?: Line, options: readonly { id: string, text: Line, note?: Line, best?: boolean }[], sec?: number, side?: HTMLElement, pick: (id: string, late: boolean) => void }} o */
export function ask(kit, o) {
  const win = kit.doc.defaultView ?? window, best = o.options.find((x) => x.best) ?? o.options[0], left = kit.el('p', 'pp-dim');
  let n = o.sec ?? 0, id = 0;
  const done = (/** @type {string} */ v, late = false) => { win.clearInterval(id); s.close(); o.pick(v, late); };
  const s = kit.open({ title: o.title, small: !o.side, mid: [...(o.text ? [kit.el('p', 'pp-say', [kit.word(o.text)])] : []), ...(o.side ? [o.side] : []), left], foot: o.options.map((x) => ({ text: x.text, ...(x.note && { note: x.note }), best: x === best, key: x.id, tap: () => done(x.id) })) });
  const tick = () => { left.textContent = kit.say('ask.left', { t: n, pick: kit.word(best.text) }); };
  if (n) { tick(); id = win.setInterval(() => { n--; if (n <= 0) done(best.id, true); else tick(); }, 1000); }
  return { close() { win.clearInterval(id); s.close(); } };
}
/** 「照現在的結果，已經不可能贏」：建議重來這一段 @param {Kit} kit @param {{ redo: () => void, go: () => void }} o */
export const askLost = (kit, o) => ask(kit, { title: 'lost.title', text: 'lost.text', options: [{ id: 'redo', text: 'lost.redo', best: true }, { id: 'go', text: 'lost.go' }], pick: (id) => (id === 'redo' ? o.redo() : o.go()) });

/** 離開以後等結果：畫面留在戰場，下緣一條。每一格叫 `set`，有變才重畫 @param {Kit} kit @param {(what: import('../leave.js').LeaveKey['do']) => void} tap */
export function leaveBar(kit, tap) {
  const e = kit.el('div', 'pp-low');
  let was = '';
  return {
    /** @param {Parameters<typeof leaving>[0]} now */
    set(now) {
      const v = leaving(now), sig = JSON.stringify(v);
      if (sig === was) return;
      was = sig;
      if (!v) { e.remove(); return; }
      e.replaceChildren(kit.el('span', '', [kit.word(v.text)]), ...v.keys.map((k) => kit.btn({ text: k.text, key: k.do, tap: () => tap(k.do) })));
      if (!e.isConnected) kit.root.append(e);
    },
    close() { e.remove(); was = ''; },
  };
}

/** 結算頁的內容，都是算好的
 * @typedef {{ play: Play, title?: Line, tag?: Line, outcome: 'win' | 'lose' | 'partial', because: Line, total: 0 | 1 | 2 | 3, stars: readonly { ok: boolean, text: Line, have?: number, need?: number }[],
 *   cells?: Omit<import('../../public.d.ts').ScoreCellsParams, 'room' | 'shape'>, picture?: HTMLElement, sec: number, score: number, best?: { score: number, isNew: boolean }, ammo?: Line, combo?: number, waves?: readonly [number, number], boost?: Line, finds?: readonly Line[], assists?: readonly string[], rewrote?: boolean, diff?: readonly Line[], saved?: boolean, notes?: readonly Line[] }} Result */
/** 「時間、彈藥、分數…」那幾行。無雙開著時彈藥換成連殺、批數、倍數 @param {Result} r @returns {{ name: string, value: Line }[]} */
export function facts(r) {
  const n = (/** @type {number} */ v) => ({ text: 'result.n', args: { n: v } }), rows = [{ name: 'time', value: /** @type {Line} */ ({ text: 'result.clock', args: { m: Math.floor(r.sec / 60), s: String(Math.floor(r.sec % 60)).padStart(2, '0') } }) }];
  if (!r.play.rampage) { if (r.ammo) rows.push({ name: 'ammo', value: r.ammo }); } else {
    if (r.combo !== undefined) rows.push({ name: 'combo', value: { text: 'result.combo.n', args: { n: r.combo } } });
    if (r.waves) rows.push({ name: 'waves', value: { text: 'result.waves.n', args: { n: r.waves[0], of: r.waves[1] } } });
    rows.push({ name: 'times', value: { text: 'result.times.n', args: { n: r.play.rampage } } });
    if (r.boost && r.play.arms === 'historic') rows.push({ name: 'boost', value: r.boost });
  }
  rows.push({ name: 'score', value: n(r.score) });
  if (r.best) rows.push({ name: 'best', value: r.best.isNew ? 'result.best.new' : n(r.best.score) });
  return rows;
}
/** @param {Kit} kit @param {Result} r @param {{ again: () => void, swap: () => void, home: () => void, redo?: () => void, report?: () => void }} on redo＝重來最後打的那一段（沒贏、好幾段的才給） */
export function openResult(kit, r, on) {
  const go = (/** @type {() => void} */ f) => () => { s.close(); f(); };
  const s = kit.open({
    title: { text: `result.${r.outcome}` }, sub: { text: 'ui.as-is', args: { s: playText(kit, r.play) } }, mid: [],
    foot: [{ text: 'result.again', best: true, key: 'again', tap: () => go(on.again)() }, { text: 'result.swap', key: 'swap', tap: () => go(on.swap)() }, { text: 'result.home', key: 'home', tap: () => go(on.home)() }],
  });
  const stars = kit.el('ul', 'pp-stars');
  for (const x of r.stars) {
    const li = kit.el('li', x.ok ? '' : 'no', [kit.el('span', '', [kit.word(x.text)]), ...(x.need !== undefined && x.have !== undefined && !x.ok ? [` ${kit.say('result.have', { n: x.have, of: x.need })}`] : [])]);
    li.insertAdjacentHTML('afterbegin', kit.icon(x.ok ? 'yes' : 'no', 16));
    li.setAttribute('aria-label', `${kit.say(x.ok ? 'result.star.ok' : 'result.star.no')} ${kit.word(x.text)}`);
    stars.append(li);
  }
  const width = s.mid.clientWidth - 28, list = kit.el('dl', 'pp-facts');
  for (const f of facts(r)) list.append(kit.el('dt', '', [kit.say(`result.${f.name}`)]), kit.el('dd', '', [kit.word(f.value)]));
  const left = kit.el('div', '', [
    ...tagEl(kit, r.tag), ...(r.rewrote ? tagEl(kit, 'result.rewrote') : []), kit.el('div', 'pp-big', ['★'.repeat(r.total) + '☆'.repeat(3 - r.total)]), kit.el('p', 'pp-say', [kit.word(r.because)]), stars,
    ...(r.cells ? [kit.cells({ ...r.cells, shape: 'grid', room: Math.min(320, width) })] : []),
  ]);
  const right = kit.el('div', '', [
    ...(r.picture ? [kit.el('div', 'pp-pic', [r.picture])] : []), list,
    ...(r.finds?.length ? [kit.el('p', 'pp-dim', [kit.say('result.finds', { list: r.finds.map(kit.word).join(kit.say('ui.and')) })])] : []),
    ...(r.assists?.length ? [kit.el('p', 'pp-dim', [kit.say('result.assists', { list: r.assists.map((a) => kit.say(`set.assist.${a}`)).join(kit.say('ui.and')) })])] : []),
    ...(r.diff ?? []).map((l) => kit.el('p', 'pp-dim', [kit.word(l)])),
  ]);
  s.mid.append(...(r.saved === false ? [kit.el('p', 'pp-bad', [kit.word('result.lost')])] : []), ...(r.notes ?? []).map((l) => kit.el('p', 'pp-dim', [kit.word(l)])), kit.el('div', 'pp-two', [left, right]));
  const more = [...(on.redo ? [kit.btn({ text: 'lost.redo', key: 'redo', tap: go(on.redo) })] : []), ...(on.report ? [kit.btn({ text: 'pause.report', tap: on.report })] : [])];
  if (more.length) s.mid.append(kit.el('div', 'pp-pick', more));
  return s;
}

/** 回報：一段可以複製的文字 @param {Kit} kit @param {string} text */
export function openReport(kit, text) {
  const area = /** @type {HTMLTextAreaElement} */ (kit.el('textarea', 'pp-text'));
  area.value = text; area.readOnly = true; area.setAttribute('aria-label', kit.say('report.title'));
  const note = kit.el('p', 'pp-dim', [kit.word('report.note')]);
  const copy = async () => {
    let ok = false;
    try { await kit.doc.defaultView?.navigator.clipboard.writeText(text); ok = true; } catch { area.focus(); area.select(); ok = kit.doc.execCommand?.('copy') ?? false; } // 有的瀏覽器不給，改用選取再複製
    note.textContent = kit.say(ok ? 'report.done' : 'report.manual');
    if (!ok) { area.focus(); area.select(); }
  };
  const s = kit.open({ title: 'report.title', small: true, mid: [note, area], back: () => s.close(), foot: [{ text: 'report.copy', best: true, tap: () => { copy(); } }] });
  return s;
}
