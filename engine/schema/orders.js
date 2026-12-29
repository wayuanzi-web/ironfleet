// 選項改命令、做動作時點名的隊還在不在。無雙的補丁、變化會拿掉背景的隊，那是正當的寫法；選項寫的時候不知道這一次拿掉了誰。
import { ACTIONS, COMMANDS, COMMAND_ALL } from './tables/index.js';
import { isObj, scopeOf } from './shape.js';

const isGroup = (t) => t.k === 'grp' || t.k === 'grps' || (t.k === 'or' && t.t.some(isGroup));
/** 一張欄位表裡，寫分隊的格子點了誰的名；命令裡還有命令的一起看 */
const named = (table, v) => Object.entries(table).flatMap(([k, t]) => (v[k] === undefined || v[k] === null ? [] : isGroup(t) ? [v[k]].flat() : t.k === 'order' ? namesIn(v[k]) : []));
function namesIn(order) {
  return isObj(order) ? named({ ...COMMAND_ALL, ...COMMANDS[order.do]?.args }, order) : [];
}
/** 選項的一筆 effect 在這一段（套好補丁的）少了誰。都在是 null；{ id, own } 的 own＝少的就是要改命令的那一隊 */
export function gapOf(S, e) {
  if (e.group && !S.groups.some((g) => g.id === e.group)) return { id: e.group, own: true };
  const { names } = scopeOf(S);
  const act = Object.keys(ACTIONS).find((k) => k in e);
  const asked = e.group ? namesIn(e.order) : act ? named({ [act]: ACTIONS[act].value, ...ACTIONS[act].beside }, e) : [];
  const id = asked.find((n) => typeof n === 'string' && n[0] !== '@' && !names.has(n));
  return id ? { id, own: false } : null;
}
