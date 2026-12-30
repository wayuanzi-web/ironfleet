// 首頁與戰役頁：選一場、選好打法、按出擊。只畫與記住選了什麼；開打交給外殼。面板（設定、戰績、掛載）用 padkit 那一套。
import { cellsOf, change, settle, sortie, view } from './pick.js';
import { frontCss } from './style.js';
import { bestCell } from '../../padkit/score.js';
/** @typedef {import('../../padkit/panels/kit.js').Line} Line */
/** @typedef {import('./pick.js').Sel} Sel */
/** 公開清單的一場（內容格式第 30 題）。`wip`＝列出來但還不能玩；`making`＝還在做的那幾種兵器 @typedef {{ campaign: string, scene: string, text: string, card?: string, date?: string, fictional?: boolean, arms: readonly import('../../public.d.ts').Arms[], roles?: readonly string[], bytes?: number, wip?: boolean, making?: readonly import('../../public.d.ts').Arms[] }} Item */
/** @typedef {{ chapters: readonly { id: string, text?: string, scenes: readonly Item[] }[] }} List */
/** @typedef {ReturnType<typeof sortie>} Order */
/**
 * @typedef {{
 *   root: HTMLElement, panels: import('../../padkit/panels/index.js').Panels, save: import('../../public.d.ts').SaveStore, list: List, open: (campaign: string) => Promise<any>,
 *   go: (order: Order) => void, resume?: { title: Line, note?: Line, item?: Item, go: () => void } | null, picture?: (item: Item) => HTMLElement | null, task?: (at: { campaign: any, sel: Sel }) => { text: Line, note?: Line, open: () => void } | null, credits?: () => readonly (Line | HTMLElement)[], settings: (at?: { campaign: any, sel: Sel }) => void, note?: (where: string, e: unknown) => void
 * }} FrontOptions
 *   `open`＝把那一場的戰役包讀進來（`openCampaign()`）；`go`＝按了出擊；`resume`＝有沒打完的；`settings`＝開設定頁，在戰役頁按的多給選了什麼；`picture`＝那一場的圖，沒有就不放；`task`＝「任務設定」那一顆（劇本、天氣、時間）：給 null 就不出，選完叫 `redraw()`
 */

/** 一場在首頁的四格：每一格取各角色、各難度裡最高的 @param {Item} item @param {readonly import('../../public.d.ts').RecordEntry[]} records */
export function homeCells(item, records) {
  const mine = records.filter((r) => r.key.startsWith(`${item.campaign}/${item.scene}/`)), side = (/** @type {import('../../public.d.ts').Arms} */ a) => (item.arms.includes(a) ? { off: bestCell(mine, a, false), on: bestCell(mine, a, true), ...((item.wip || item.making?.includes(a)) && { wip: /** @type {const} */ (true) }) } : null);
  return { historic: side('historic'), breakthrough: side('breakthrough'), ...(item.fictional && { fictional: /** @type {const} */ (true) }) };
}

/** @param {FrontOptions} o */
export function openFront(o) {
  const { panels, save } = o, kit = panels.kit, { el, btn } = kit, has = (/** @type {string} */ id) => id in kit.data.lang, items = o.list.chapters.flatMap((c) => c.scenes);
  const page = el('div', 'pf'), sheet = kit.doc.createElement('style'); let toast = 0, shut = false, turn = 0, resume = o.resume ?? null, screen = () => home();
  const restyle = () => { kit.restyle(); const { view: v, access } = save.settings(); sheet.textContent = frontCss(kit.data.type, { blind: access.colorBlind, scale: kit.data.type.scales[v.font] }); };
  o.root.append(sheet, page);
  /** 按了不能按的：說原因，兩秒半後收 @param {Line} l */
  function tell(l) { page.querySelector('.pf-say')?.remove(); const e = el('p', 'pf-say', [kit.word(l)]); e.setAttribute('role', 'status'); page.append(e); clearTimeout(toast); toast = window.setTimeout(() => e.remove(), 2500); }
  /** @param {(Node | string)[]} kids */
  const show = (...kids) => { restyle(); page.replaceChildren(...kids); };
  const tag = (/** @type {Line | undefined} */ t) => (t ? [el('span', 'pp-tag', [kit.word(t)])] : []);

  // —— 首頁 ——
  function home() {
    turn++; screen = home; const records = save.records(), ready = items.find((x) => !x.wip), name = (/** @type {Item} */ x) => kit.say(`${x.text}.title`);
    const top = el('div', 'pf-bar', [el('h1', '', [kit.say('ui.front.title')]), btn({ text: 'pause.settings', key: 'settings', tap: () => o.settings() }), btn({ text: 'ui.front.records', key: 'records', tap: openRecords }), ...(o.credits ? [btn({ text: 'ui.front.credits', key: 'credits', tap: openCredits })] : [])]);
    /** @param {string} key @param {Line} over @param {string} title @param {Line | undefined} small @param {Item | null} item @param {() => void} tap */
    const big = (key, over, title, small, item, tap) => {
      const pic = item ? o.picture?.(item) ?? el('div', 'pf-sea') : null, e = /** @type {HTMLButtonElement} */ (el('button', `pf-big${pic ? ' pic' : ''}`, [...(pic ? [el('span', 'pf-back', [pic])] : []), el('div', '', [el('i', '', [kit.word(over)]), el('b', '', [title]), ...(small ? [el('small', '', [kit.word(small)])] : [])]), ...(item ? [kit.cells({ ...homeCells(item, records), shape: 'grid', room: 220 })] : [])]));
      e.type = 'button'; e.dataset.key = key; e.addEventListener('click', tap); return e;
    };
    const lead = resume ? big('resume', 'ui.front.resume', kit.word(resume.title), resume.note, resume.item ?? null, resume.go)
      : ready ? big('now', 'ui.front.now', name(ready), cardOf(ready), ready, () => void campaign(ready)) : el('div', 'pf-big', [el('div', '', [el('b', '', [kit.say('ui.front.soon')])])]);
    const line = el('div', 'pf-line', items.map((x) => {
      const e = /** @type {HTMLButtonElement} */ (el('button', `pf-card${x.wip ? ' off' : ''}`, [el('div', '', [el('i', '', [x.date ?? '']), ...(x.fictional ? [' ', ...tag('ui.tag.fictional')] : []), el('b', '', [name(x)])]), x.wip ? el('small', '', [kit.say('ui.front.wip')]) : kit.cells({ ...homeCells(x, records), shape: 'grid', room: 184 })]));
      e.type = 'button'; e.dataset.key = `${x.campaign}/${x.scene}`; if (x.wip) e.setAttribute('aria-disabled', 'true'); e.addEventListener('click', () => (x.wip ? tell('ui.front.wip.scene') : void campaign(x))); return e;
    }));
    show(el('div', 'pf-home', [top, lead, ...(items.length > 1 ? [line] : [])]));
  }
  /** 小卡的第一句 @param {Item} x @returns {Line | undefined} */
  const cardOf = (x) => { const [s] = story(x); return s ? { text: 'ui.as-is', args: { s } } : undefined; };
  /** 小卡拆成：第一句、其他、「遊戲改了」那一行 @param {Item} x @returns {string[]} */
  const story = (x) => { const id = `card.${x.card ?? x.text}`; if (!has(id)) return []; const [body, ...more] = kit.say(id).split('\n'), n = body.indexOf('。') + 1 || body.length; return [body.slice(0, n), body.slice(n), ...more].filter(Boolean); };
  function openRecords() {
    const records = save.records(), s = kit.open({ title: 'ui.front.records', mid: [], back: () => s.close() });
    const rows = items.filter((x) => !x.wip).map((x) => kit.row(`${x.text}.title`, kit.cells({ ...homeCells(x, records), shape: 'row', room: Math.max(220, s.mid.clientWidth - 220) }), x.date ? { text: 'ui.as-is', args: { s: x.date } } : undefined));
    s.mid.append(...(rows.length ? rows : [el('p', 'pp-dim', [kit.say('ui.front.soon')])]));
  }
  function openCredits() { const s = kit.open({ title: 'ui.front.credits', mid: (o.credits?.() ?? []).map((l) => (l instanceof Object && 'nodeType' in l ? l : el('p', 'pp-dim', [kit.word(/** @type {Line} */ (l))]))), back: () => s.close() }); }

  // —— 戰役頁 ——
  /** @param {Item} item */
  async function campaign(item) {
    const my = ++turn; show(el('div', 'pf-home', [el('div', 'pf-bar', [btn({ text: 'ui.front.back', key: 'back', tap: home }), el('h1', '', [kit.say(`${item.text}.title`)])]), el('p', 'pp-dim', [kit.say('load.wait')])]));
    let c = /** @type {any} */ (null); try { c = await o.open(item.campaign); } catch (e) { o.note?.('front.open', e); if (my === turn && !shut) { home(); tell('load.fail'); } return; }
    if (my !== turn || shut) return;
    const unit = (/** @type {string} */ id) => { const [pack, name] = id.split('@')[0].split('.'); return c.files[`packs/${pack}/units/${name}/unit.json`]; };
    const last = /** @type {any} */ (save.progress())?.picks?.[c.id] ?? {}; let s = settle(c, { ...last, scene: item.scene }, unit);

    /** 換一樣就記住；按鍵盤的人焦點留在原來那一顆 @param {Partial<Sel>} patch */
    function set(patch) {
      const at = /** @type {HTMLElement | null} */ (kit.doc.activeElement)?.dataset.key, was = view(c, s, facts()).chain; s = change(c, s, patch, unit); save.setProgress(/** @type {any} */ ({ picks: { [c.id]: s } })); draw();
      if (at) /** @type {HTMLElement | null} */ (page.querySelector(`[data-key="${at}"]`))?.focus({ preventScroll: true });
      if (view(c, s, facts()).chain !== was) page.querySelector('.pf-read')?.animate?.([{ opacity: 0.2 }, { opacity: 1 }], 400);
    }
    function facts() { return { records: save.records(), unit, has }; }
    /** @param {string} group @param {readonly { id: string, text: Line, why?: Line | undefined }[]} options @param {string} value @param {(id: string) => void} pick @param {string} cls */
    const pick = (group, options, value, pick, cls = 'pf-row') => { const e = kit.choiceRow({ options, value, pick, deny: tell }); e.className = cls; for (const b of e.children) { const k = /** @type {HTMLElement} */ (b); k.dataset.key = `${group}:${k.dataset.key}`; } e.setAttribute('aria-label', kit.say(`ui.front.${group}`)); return e; };
    function draw() {
      const v = view(c, s, facts()), pic = o.picture?.(item), task = o.task?.({ campaign: c, sel: s });
      const roles = pick('role', v.roles, s.role, (role) => set({ role }), 'pf-row pf-role');
      v.roles.forEach((r, i) => { if (v.arms.length > 1) roles.children[i].append(el('i', '', r.sides.flatMap((x, n) => [...(n ? [' '] : []), el(x.ok ? 'span' : 's', '', [kit.say(`ui.arms.${x.arms}.short`)])]))); });
      const arms = pick('arms', v.arms, s.arms, (arms) => set({ arms: /** @type {any} */ (arms) }), 'pf-row pf-arms');
      v.arms.forEach((a, i) => arms.children[i].append(el('small', '', [kit.word(a.about)]), ...(a.cells ? [kit.cells({ historic: null, breakthrough: null, [a.id]: a.cells, shape: 'arms', room: 136, ...(v.tag && { fictional: /** @type {const} */ (true) }), now: { arms: s.arms, rampage: !!s.rampage } })] : [])));
      const left = el('div', '', [
        el('div', 'pf-head', [btn({ text: 'ui.front.back', key: 'back', tap: home }), v.scenes.length ? pick('scene', v.scenes, s.scene, (scene) => set({ scene }), 'pp-pick') : el('h2', '', [kit.word(v.title)]), btn({ text: 'pause.settings', key: 'settings', tap: () => o.settings({ campaign: c, sel: s }) })]),
        ...(pic ? [el('div', 'pf-pic', [pic])] : []),
        ...(task ? [el('div', 'pf-task', [btn({ text: task.text, ...(task.note && { note: task.note }), key: 'task', tap: task.open })])] : []),
        el('div', 'pf-read', [...tag(v.tag), ...(v.scenes.length ? [el('h2', '', [kit.word(v.title)])] : []), ...(v.brief.length ? v.brief.map((l) => el('p', 'pp-say', [kit.word(l)])) : story(item).slice(0, 1).map((l) => el('p', 'pp-say', [l]))), ...v.notes.map((l) => el('p', 'pp-dim', [`${kit.word(l)}${l === v.notes.at(-1) && v.boost.length ? v.boost.slice(0, 3).map(kit.word).join('・') : ''}`])), ...(v.stars.length ? [el('ul', '', v.stars.map((l) => el('li', '', [kit.word(l)])))] : []), el('p', 'pp-dim', [kit.word(v.level)]), ...story(item).slice(v.brief.length ? 0 : 1).map((l) => el('p', 'pp-dim', [l]))]),
      ]);
      const load = v.load.options.find((x) => x.id === v.load.now?.name), loadNote = /** @type {Line} */ (v.load.wip ? 'ui.front.wip' : load ? { text: 'ui.as-is', args: { s: [loadName(load, v.load.options.indexOf(load)), v.load.endless ? '∞' : v.load.ammo ? kit.say(`ui.load.${v.load.now?.ammo}`) : ''].filter(Boolean).join('・') } } : 'ui.front.wip');
      const foot = el('div', 'pf-row pf-go', [btn({ text: 'ui.front.load', note: loadNote, key: 'load', off: v.load.one && !v.load.ammo && !v.load.cards.length, tap: () => (v.load.one && !v.load.ammo && !v.load.cards.length ? tell(v.load.wip ? 'ui.load.wip' : 'ui.load.only') : loads()) }), btn({ text: 'ui.front.go', key: 'go', best: v.ready, off: !v.ready, tap: () => { if (!v.ready) return tell(v.why ?? 'ui.front.none'); save.setProgress(/** @type {any} */ ({ picks: { [c.id]: s } })); o.go(sortie(c, s)); } })]);
      const ramp = el('div', 'pf-ramp', [btn({ text: 'ui.front.rampage', note: 'ui.rampage.sub', key: 'about', tap: () => tell(v.rampage.about) }), pick('rampage', v.rampage.options, String(s.rampage), (n) => set({ rampage: /** @type {any} */ (Number(n)) }))]);
      show(el('div', 'pf-two', [left, el('div', '', [roles, arms, ramp, pick('level', v.levels, s.level, (level) => set({ level: /** @type {any} */ (level) })), foot])]));
    }
    /** 掛載叫什麼：兵器表寫了就用，沒寫就「推薦第一組」 @param {any} x @param {number} i */
    function loadName(x, i) { return x.text && has(x.text) ? kit.say(x.text) : x.best ? kit.say('ui.load.best', { n: i + 1 }) : kit.say('ui.load.nth', { n: i + 1 }); }
    /** 帶什麼：每種武器幾枚 @param {any} x */
    const stores = (x) => { const n = /** @type {Record<string, number>} */ ({}); for (const q of x.stores ?? []) n[q.store] = (n[q.store] ?? 0) + q.count; const word = (/** @type {string} */ id) => { const t = `unit.${id.split('.').at(-1)}`; return has(t) ? kit.say(t) : id.split('.').at(-1) ?? id; }; return Object.entries(n).map(([k, v]) => kit.say('ui.load.store', { name: word(k), n: s.rampage ? '∞' : v })).join('、'); };
    function loads() {
      const sheet = kit.open({ title: 'ui.front.load', small: true, mid: [], back: () => sheet.close(), foot: [{ text: 'ui.load.done', best: true, tap: () => sheet.close() }] });
      const put = () => {
        const v = view(c, s, facts()).load, mine = s.loads[s.arms], keep = (/** @type {any} */ x) => { set({ loads: { ...s.loads, [s.arms]: { ...mine, ...x } } }); put(); };
        const list = v.options.map((x, i) => { const b = btn({ text: { text: 'ui.as-is', args: { s: loadName(x, i) } }, note: { text: 'ui.as-is', args: { s: stores(x) } }, on: x.id === mine?.name, key: `load:${x.id}`, tap: () => keep({ name: x.id }) }); return b; });
        sheet.mid.replaceChildren(el('div', 'pp-pick', list), ...(v.ammo ? [kit.row('ui.load.ammo', kit.choiceRow({ options: ['standard', 'plus'].map((id) => ({ id, text: `ui.load.${id}` })), value: mine?.ammo ?? 'plus', pick: (ammo) => keep({ ammo }) }))] : v.endless ? [el('p', 'pp-dim', [kit.say('ui.load.endless')])] : []),
          ...v.cards.map((x) => kit.row({ text: x.text }, kit.choiceRow({ options: [{ id: 'no', text: 'ui.load.off' }, { id: 'yes', text: 'ui.load.on' }], value: x.on ? 'yes' : 'no', pick: (id) => { set({ challenges: id === 'yes' ? [...s.challenges, x.id] : s.challenges.filter((y) => y !== x.id) }); put(); } }), 'ui.load.card')));
      };
      put();
    }
    screen = draw; draw();
  }
  restyle(); home();
  return {
    el: page, home,
    /** 打完回來、改了設定：照現在這一頁重畫 */ redraw: () => screen(),
    /** 直接到某一場的戰役頁：換武器再打、從網址進來；清單上沒有就停在首頁 @param {string} id @param {string} [scene] */ to(id, scene) { const x = items.find((x) => x.campaign === id && !x.wip && (!scene || x.scene === scene)); if (x) void campaign(x); else home(); return !!x; },
    /** 有沒打完的變了 @param {FrontOptions['resume']} r */ waiting(r) { resume = r ?? null; if (screen === home) home(); },
    /** 進到戰鬥時藏起來，回來再顯示 @param {boolean} on */ show(on) { page.hidden = !on; page.style.display = on ? '' : 'none'; if (on) screen(); },
    close() { shut = true; turn++; clearTimeout(toast); page.remove(); sheet.remove(); },
  };
}
export { settle, change, view, sortie, cellsOf } from './pick.js';
/** @typedef {ReturnType<typeof openFront>} Front */
