// 按鍵格、動作清單、座位檔、版面檔、鍵名彼此對得上，而且排得下、印得下。合併前的測試與文件的核對都叫這一份；遊戲裡不叫。
import { binds, choose, expandSeat, keysFor, splitRef } from './seat.js';
import { HUD, SCREENS, TOUCH, bindsAt, mapName, place, touchBox } from './layout.js';
import { fill, fit, keyText, keyTextId, roomIn, sizeOf, widthOf } from './text.js';

/** 全部資料：engine/schema/pad/、seats/、版面檔、字級表、語言檔。seats 的名字是「座位/預設」
 * @typedef {{actions: any[], cells: Record<string, any>, deckMaySwap: string[], labels: any[], subs: any[], vocab: Record<string, any[]>, seats: Record<string, any>, layouts: Record<string, any>, type: any, lang: Record<string, string>}} Pad */

const SEAT_KEYS = ['schema', 'seat', 'preset', 'extends', 'reserve', 'mover', 'aimModel', 'layouts', 'defaultLayout', 'keys', 'phases', 'auto', 'views', 'sight', 'startView', 'reticle', 'assists', 'stat', 'bar', 'ruler', 'targetOrder', 'timeScale', 'coach'];
const MUST = ['schema', 'seat', 'preset', 'mover', 'aimModel', 'layouts', 'defaultLayout', 'keys', 'phases', 'auto', 'views', 'sight', 'reticle', 'assists', 'stat', 'bar', 'ruler', 'timeScale', 'coach'];
const VIEW_KEYS = ['id', 'camera', 'aimModel', 'reticle', 'keys', 'filter', 'needs'];
const MOVE = { stick: ['STICK'], helm: ['HELM'], helm2: ['HELM.1', 'HELM.2'] };
const HOW = ['tap', 'hold', 'weapon-cam', 'again', 'release'];
const SCALES = ['s', 'l', 'xl'];
const cellOf = (c) => c.replace(/\.\d$/, ''); // HELM.1 → HELM
const len = (s) => [...s].length;

/** @param {Pad} pad @returns {{bad: string[], stats: Record<string, number>}} */
export function checkPad(pad) {
  const { actions, cells, deckMaySwap, labels, subs, vocab, layouts, type, lang } = pad;
  /** @type {string[]} */
  const bad = [];
  const need = (ok, msg) => { if (!ok) bad.push(msg); return Boolean(ok); };
  const act = new Map(actions.map((a) => [a.id, a]));

  // 1 動作：代號不重複，類別和格子綁死
  need(act.size === actions.length, '動作代號重複');
  for (const a of actions) {
    need(a.cells.length, `動作 ${a.id} 沒有寫准放哪一格`);
    for (const c of a.cells) {
      if (!need(cells[c], `動作 ${a.id}：沒有 ${c} 這一格`)) continue;
      if (a.only === 'phase') need(deckMaySwap.includes(c), `動作 ${a.id}：起降類不准放 ${c}`);
      else need(cells[c].cats.includes(a.cat), `動作 ${a.id}（${a.cat}）和 ${c} 的類別不同`);
    }
    if (a.text) {
      need(['at', 'pick'].includes(a.text), `動作 ${a.id}：text 寫錯`);
      need(!labels.some((l) => l.act === a.id && !l.at), `動作 ${a.id} 有自己的鍵名，不用寫 text`);
    }
    if (a.hold) need(act.get(a.hold)?.input === 'long', `動作 ${a.id} 的長按 ${a.hold} 沒登記成 long`);
  }
  const known = (ref, who) => {
    const { id, param } = splitRef(ref);
    const a = act.get(id);
    if (!need(a, `${who}：${ref} 不在動作清單`)) return null;
    if (param !== undefined) need(a.values?.includes(param), `${who}：${id} 沒有參數 ${param}`);
    return a;
  };

  // 2 鍵上的字：動作與參數在表上、格子對、有字、字數沒超過；語言檔裡沒登記的也擋
  const ids = new Set();
  for (const l of labels) {
    const id = keyTextId(l.act, l.at);
    need(!ids.has(id), `鍵名 ${id} 登記兩次，或兩個動作撞名`);
    ids.add(id);
    const a = known(l.act, `鍵名 ${id}`);
    const text = lang[id];
    if (!need(text, `鍵名 ${id} 在語言檔沒有字`) || !a) continue;
    for (const c of l.cells) {
      if (!need(cells[c] && a.cells.includes(c), `鍵名 ${id} 放在 ${c}，但 ${a.id} 不准放那一格`)) continue;
      need(len(text) <= (l.at === 'wide' ? 3 : cells[c].maxChars), `鍵名 ${id}「${text}」超過 ${c} 的字數`);
    }
  }
  for (const s of subs) {
    ids.add(s.id).add(`${s.id}@s`);
    const text = lang[s.id];
    if (!need(text, `第二行 ${s.id} 在語言檔沒有字`)) continue;
    for (const m of text.matchAll(/\{(\w+)\}/g)) need(s.max?.[m[1]] !== undefined, `第二行 ${s.id} 帶入 {${m[1]}}，表上沒寫最大到多少`);
    for (const c of s.cells) need(cells[c], `第二行 ${s.id}：沒有 ${c} 這一格`);
  }
  for (const k of Object.keys(lang)) if (/^(key|sub)\./.test(k)) need(ids.has(k), `語言檔的 ${k} 沒有登記在 labels.json`);

  // 3 座位檔
  /** @type {[string, any][]} */
  const seats = [];
  for (const [name, raw] of Object.entries(pad.seats)) {
    need(raw.schema === 1, `座位檔 ${name}：schema 要是 1`);
    need(name === `${raw.seat}/${raw.preset}`, `座位檔 ${name}：檔名和 seat、preset 不同`);
    for (const k of Object.keys(raw)) need(SEAT_KEYS.includes(k), `座位檔 ${name}：不認得 ${k} 這一欄`);
    try { seats.push([name, expandSeat(pad.seats, name)]); } catch (e) { bad.push(`座位檔：${/** @type {Error} */ (e).message}`); }
  }
  const usedLabels = new Set();
  const usedActs = new Set();
  const labelsFor = (ref, cell) => {
    const { id, param } = splitRef(ref);
    return labels.filter((l) => { const x = splitRef(l.act); return l.cells.includes(cell) && x.id === id && (param === undefined || x.param === undefined || x.param === param); });
  };
  // 照 KeyState 的說明填，這一格印不印得出字；回傳印不出來的那一個
  const noText = (ref, a, cell) => {
    const has = (act_, at) => labels.some((l) => l.act === act_ && l.at === at && l.cells.includes(cell));
    if (splitRef(ref).param !== undefined) return has(ref, undefined) || has(a.id, undefined) ? '' : ref;
    if (a.text === 'pick') return (a.values || [a.id]).map((v) => `${a.id}:${v}`).find((r) => !has(r, undefined)) || '';
    if (a.text === 'at') return labels.some((l) => l.act === a.id && l.at && l.at !== 'unlock' && l.at !== 'wide' && l.cells.includes(cell)) ? '' : ref;
    return has(a.id, undefined) ? '' : ref;
  };
  for (const [name, s] of seats) {
    const who = `座位檔 ${name}`;
    const miss = MUST.filter((k) => s[k] === undefined);
    if (!need(!miss.length, `${who}：少了 ${miss.join('、')}`)) continue;
    for (const f of ['mover', 'aimModel', 'ruler', 'bar']) need(vocab[f].includes(s[f]), `${who}：${f} 不在表上`);
    if (s.targetOrder !== undefined) need(vocab.targetOrder.includes(s.targetOrder), `${who}：targetOrder 不在表上`);
    for (const f of ['reticle', 'stat', 'assists', 'auto']) for (const v of s[f]) need(vocab[f].includes(v), `${who}：${f} 的 ${v} 不在表上`);
    need(s.stat.length === 4, `${who}：stat 要剛好 4 個`);
    need(s.timeScale.length === 2 && s.timeScale[0] > 0 && s.timeScale[0] <= 1 && s.timeScale[1] >= 1 && s.timeScale[1] <= 8, `${who}：timeScale 要是 [最慢, 最快]，0 到 8 之間，1 在中間`);
    for (const c of MOVE[s.mover] || []) need(s.keys[c], `${who}：移動方式是 ${s.mover}，少了 ${c}`);
    need(s.layouts.includes(s.defaultLayout), `${who}：預設版面不在 layouts 裡`);
    const views = s.views.map((v) => v.id);
    for (const v of s.views) {
      for (const k of Object.keys(v)) need(VIEW_KEYS.includes(k), `${who}：畫面 ${v.id} 不認得 ${k} 這一欄`);
      need(vocab.view.includes(v.id) && vocab.camera.includes(v.camera), `${who}：畫面 ${v.id} 不在表上`);
      for (const f of ['aimModel', 'reticle', 'filter', 'needs']) if (v[f] !== undefined) need(vocab[f].includes(v[f]), `${who}：${v.id} 的 ${f} 不在表上`);
    }
    for (const v of ['main', ...s.sight, s.startView ?? 'main']) need(views.includes(v), `${who}：沒有 ${v} 這個畫面`);
    for (const c of ['W5', 'V2', 'S1', 'S2']) need(s.keys[c], `${who}：少了 ${c}`);
    for (const p of Object.keys(s.phases)) need(vocab.phase.includes(p), `${who}：鍵組 ${p} 不在表上`);
    const sets = [['main', s.keys], ...s.views.filter((v) => v.keys).map((v) => [`畫面 ${v.id}`, v.keys]), ...Object.entries(s.phases)];
    for (const [set, keys] of sets) for (const [c, bind] of Object.entries(keys)) {
      const cell = cellOf(c);
      if (!need(cells[cell] && !cells[cell].hud, `${who}：沒有 ${c} 這一格`)) continue;
      const list = bind ? binds(bind) : [];
      need(list.length && list.every((k) => typeof k.do === 'string'), `${who}：${c} 沒有寫動作代號`);
      for (const k of unreachable(bind)) bad.push(`${who}：${c} 的 ${k} 永遠輪不到`);
      for (const k of list.filter((x) => typeof x.do === 'string')) {
        const a = known(k.do, `${who} 的 ${c}`);
        if (!a) continue;
        usedActs.add(a.id);
        need(a.cells.includes(cell), `${who}：${a.id} 不准放 ${c}`);
        need(a.only !== 'hint', `${who}：${a.id} 只准在提示條`);
        need(a.input !== 'long', `${who}：${a.id} 是長按，不另外佔一格`);
        if (a.only !== 'hint') need((a.only === 'phase') === (set in s.phases), `${who}：起降類只准在階段鍵組，${c} 放錯`);
        if (k.goto) need(views.includes(k.goto), `${who}：goto ${k.goto} 沒有這個畫面`);
        if (a.id === 'steer') continue;
        const hit = labelsFor(k.do, cell);
        const miss = noText(k.do, a, cell);
        need(!miss, `${who}：${c} 的 ${miss} 沒有鍵名`);
        hit.forEach((l) => usedLabels.add(l));
      }
    }
  }
  for (const l of labels) if (!l.cells.includes('HINT')) need(usedLabels.has(l), `鍵名 ${keyTextId(l.act, l.at)} 沒有座位用到`);
  for (const a of actions) {
    if (a.only === 'hint') need(labels.some((l) => splitRef(l.act).id === a.id), `臨時鍵 ${a.id} 沒有鍵名`);
    else if (a.cat !== 'gesture' && a.input !== 'long') need(usedActs.has(a.id), `動作 ${a.id} 沒有座位用到`);
  }

  // 4 版面檔自己
  for (const [id, lay] of Object.entries(layouts)) {
    need(id === lay.id, `版面 ${id}：檔名和 id 不同`);
    need(lay.schema === 1, `版面 ${id}：schema 要是 1`);
    const spotOk = (n) => need(lay.spots[n], `版面 ${id}：沒有 ${n} 這個位置`);
    for (const [preset, m] of Object.entries(lay.maps)) {
      if (typeof m === 'string') { need(lay.maps[m], `版面 ${id}：${preset} 指到沒有的 ${m}`); continue; }
      for (const [phase, map] of Object.entries(m)) {
        for (const v of lay.slider && map[lay.slider.spot] ? [[].concat(map[lay.slider.spot])] : []) need(v[0] === lay.slider.down && v[1] === lay.slider.up && (v.length === 2 || (v.length === 3 && v[2] === lay.slider.detent)), `版面 ${id}/${preset}：油門直條要是 ${lay.slider.down}、${lay.slider.up}，加不加 ${lay.slider.detent}`);
        need(phase === 'main' || vocab.phase.includes(phase), `版面 ${id}/${preset}：鍵組 ${phase} 不在表上`);
        for (const [n, v] of Object.entries(/** @type {Record<string, any>} */ (map))) {
          spotOk(n);
          for (const ref of v === null ? [] : [].concat(v)) need(cells[cellOf(splitRef(ref).id)], `版面 ${id}/${preset}：沒有 ${ref} 這一格`);
        }
      }
    }
    for (const x of lay.instead || []) {
      need(HOW.includes(x.how) && cells[x.cell], `版面 ${id}：${x.cell} 改用 ${x.how} 不在表上`);
      need(x.spot === 'FREE' || lay.spots[x.spot], `版面 ${id}：沒有 ${x.spot} 這個位置`);
      for (const f of x.for || []) need(typeof lay.maps[f] === 'object', `版面 ${id}：${x.cell} 的 for 寫了沒有的 ${f}`);
    }
    if (lay.slider) { spotOk(lay.slider.spot); need(lay.slider.detents.every((d) => d > 0 && d < 1), `版面 ${id}：吸附刻度要在 0 到 1 之間`); }
    for (const [k, v] of Object.entries(lay.drag || {})) need(typeof lay.maps[k] === 'object' && ['direct', 'stick'].includes(v), `版面 ${id}：drag 的 ${k} 寫錯`);
  }

  // 5 每個座位在每一種版面、每一組鍵、每個畫面，用到的格都按得到；印得到的字都放得下
  const stats = { actions: actions.length, labels: labels.length, subs: subs.length, seats: seats.length, widths: 0, layouts: 0, minGap: 1e9, minKey: 1e9, overAim: 0 };
  const boxes = Object.fromEntries(Object.entries(layouts).map(([id, lay]) => [id, narrowest(lay, need)]));
  for (const [name, s] of seats) for (const id of s.layouts || []) {
    const lay = layouts[id];
    if (!need(lay?.for.includes(s.seat), `座位檔 ${name}：${id} 版面不給 ${s.seat}`)) continue;
    if (lay.slider || Object.keys(lay.maps).length) need(lay.maps[s.preset], `座位檔 ${name}：${id} 版面沒有 ${s.preset} 的對照表`);
    if (lay.drag) need(lay.drag[mapName(lay, s.preset)], `版面 ${id}：drag 少了 ${s.preset}`);
    for (const phase of ['main', ...Object.keys(s.phases || {})]) for (const view of (s.views || []).filter((v) => v.id === 'main' || v.keys).map((v) => v.id)) {
      const at = `座位檔 ${name} 在 ${id} 版面的 ${phase}`;
      const got = bindsAt(lay, s, { phase, view });
      for (const c of Object.keys(keysFor(s, phase, view))) need(got.some((g) => g.cell === c), `${at}：按不到 ${c}`);
      for (const g of got) for (const k of binds(g.bind)) known(k.do, `${at} 的 ${g.spot}`); // 版面檔拆出來的參數（W7:bow）也要在表上
      const same = got.filter((g) => g.how === 'press').map((g) => `${g.cell} ${JSON.stringify(g.bind)}`);
      need(new Set(same).size === same.length, `${at}：兩個位置放了一模一樣的鍵`);
      if (lay.slider) for (const [f, a] of [['down', 'power.down'], ['up', 'power.up']]) need(!got.some((g) => g.how === 'slider') || keysFor(s, phase, view)[lay.slider[f]] === a, `${at}：油門直條的 ${f} 要是 ${a}`);
      const twice = got.filter((g) => g.how === 'press').map((g) => g.spot);
      need(new Set(twice).size === twice.length, `${at}：同一個位置放了兩格`);
      if (lay.slider) for (const g of got) if (g.cell === lay.slider.detent && g.spot === lay.slider.spot) need(binds(g.bind).length <= lay.slider.detents.length, `${at}：直條的吸附刻度不夠`);
      for (const g of got) {
        const box = boxes[id][g.spot];
        const cell = cellOf(g.cell);
        if (!box || g.how === 'slider' || ['tap', 'again', 'release', 'hold'].includes(g.how) || cell === 'STICK') continue;
        for (const k of binds(g.bind)) for (const l of labelsFor(k.do, cell)) {
          const wide = lay.spots[g.spot].label;
          if (l.at === 'wide' && wide !== 'wide') continue;
          const text = keyText(lang, splitRef(k.do).param === undefined ? l.act : k.do, { at: l.at }, wide) ?? '';
          for (const scale of SCALES) {
            stats.widths++;
            const [w, room] = [widthOf(type, text, sizeOf(type, 'key', scale)), roomIn(type, box, 'key', scale)];
            need(w <= room + 0.01, `${at}：${g.spot} 的「${text}」字級 ${scale} 寬 ${w.toFixed(1)}，只放得下 ${room.toFixed(1)}`);
          }
        }
        for (const x of subs) if (x.cells.includes(cell)) subFits(x, box, `${at}：${g.spot}`);
      }
    }
  }
  function subFits(x, box, at) {
    const list = [x.id, `${x.id}@s`].map((k) => lang[k]).filter(Boolean).map((t) => fill(t, x.max));
    for (const scale of SCALES) {
      stats.widths++;
      const room = roomIn(type, box, 'sub', scale);
      need(fit(type, list, sizeOf(type, 'sub', scale), room).fits, `${at} 第二行 ${x.id}「${list[list.length - 1]}」字級 ${scale} 放不下 ${room.toFixed(1)}`);
    }
  }
  // 臨時鍵：提示條右端，寬 72
  for (const l of labels) if (l.cells.includes('HINT')) for (const scale of SCALES) {
    stats.widths++;
    need(widthOf(type, lang[keyTextId(l.act, l.at)] ?? '', sizeOf(type, 'key', scale)) <= roomIn(type, { w: 72 }, 'key', scale), `臨時鍵 ${keyTextId(l.act, l.at)} 字級 ${scale} 放不下 72`);
  }

  // 6 排得下：17 種畫面 × 移動方式 × 左右對調
  for (const lay of Object.values(layouts)) geometry(lay, cells, need, stats);
  return { bad: [...new Set(bad)], stats };
}

/** 一格裡永遠輪不到的選項：把每個選項「沒有／有」、「開著」的組合全部試一次，沒有一種會送出的 @param {any} bind @returns {string[]} */
export function unreachable(bind) {
  const list = binds(bind).map((k) => k.do);
  const got = new Set();
  for (let mask = 1; mask < 2 ** Math.min(list.length, 8); mask++) for (let on = -1; on < list.length; on++) {
    /** @type {Record<string, any>} */
    const keys = {};
    list.forEach((r, i) => { keys[r] = { why: mask & (1 << i) ? '' : 'none', on: i === on }; });
    const k = choose(bind, keys);
    if (k) got.add(k.do);
  }
  return list.filter((r, i) => !got.has(r) || list.indexOf(r) !== i);
}

// 每個位置在 17 種畫面裡最窄的那一個
function narrowest(lay, need) {
  const out = {};
  for (const mover of movers(lay)) for (const screen of SCREENS) {
    let all;
    try { all = place(lay, screen, { mover }); } catch (e) { need(false, /** @type {Error} */ (e).message); return out; }
    for (const [n, b] of Object.entries(all)) if (!out[n] || b.w < out[n].w) out[n] = b;
  }
  return out;
}
const movers = (lay) => { const m = [...new Set(Object.values(lay.spots).map((s) => s.mover).filter(Boolean))]; return m.length ? m : [undefined]; };

function geometry(lay, cells, need, stats) {
  for (const s of SCREENS) for (const mover of movers(lay)) for (const flip of [false, true]) {
    const at = `版面 ${lay.id} ${s.w}×${s.h} 內縮 ${s.l}/${s.r}${flip ? ' 對調' : ''}${mover ? ` ${mover}` : ''}`;
    let all;
    try { all = Object.entries(place(lay, s, { mover, flip })); } catch { return; } // 上面已經報過
    stats.layouts++;
    const isKey = (n) => !HUD.includes(n);
    for (const [n, p] of all) {
      if (n === 'AIM') continue;
      need(p.w > 0 && p.h > 0 && p.x >= s.l - 0.01 && p.x + p.w <= s.w - s.r + 0.01 && p.y >= 0 && p.y + p.h <= s.h - s.b + 0.01, `${at}：${n} 出界`);
      if (isKey(n)) {
        const t = touchBox(p); // 直條畫得細，按得到的帶子補到 44；spotAt 用的是同一個算法
        const side = n === lay.slider?.spot ? Math.min(t.w, t.h) : Math.min(p.w, p.h);
        need(t.x >= s.l - 0.01 && t.x + t.w <= s.w - s.r + 0.01, `${at}：${n} 按得到的範圍出界`);
        for (const [m, q] of all) if (m !== n && isKey(m)) { const u = touchBox(q); need(Math.max(u.x - (t.x + t.w), t.x - (u.x + u.w), u.y - (t.y + t.h), t.y - (u.y + u.h)) >= -0.01, `${at}：${n} 和 ${m} 按得到的範圍重疊`); }
        stats.minKey = Math.min(stats.minKey, side);
        need(side >= TOUCH, `${at}：${n} 小於 44`);
        if (lay.id !== 'classic' && cells[cellOf(n)]?.common) need(side >= 60, `${at}：常用格 ${n} 小於 60`);
      }
      for (const [m, q] of all) {
        if (m !== 'AIM' && m <= n) continue;
        const gx = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w));
        const gy = Math.max(q.y - (p.y + p.h), p.y - (q.y + q.h));
        const gap = Math.max(gx, gy);
        if (m === 'AIM' && gap < -0.01 && lay.spots[n].over === 'aim') {
          stats.overAim = Math.max(stats.overAim, -gy);
          need(-gy <= 24.01, `${at}：${n} 伸進準星區 ${(-gy).toFixed(1)}`);
        } else if (m === 'AIM') need(gap >= -0.01, `${at}：${n} 蓋到準星區`);
        else {
          need(gap >= -0.01, `${at}：${n} 和 ${m} 重疊`);
          if (isKey(n) && isKey(m)) { stats.minGap = Math.min(stats.minGap, gap); need(gap >= 7.99, `${at}：${n} 和 ${m} 只隔 ${gap.toFixed(1)}`); }
        }
      }
    }
  }
}
