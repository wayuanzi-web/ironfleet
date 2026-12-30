// 瀏覽器測試用：同一頁裡想開幾次外殼就開幾次，每次可以換掉其中幾樣。內容和試玩頁同一份，每一格由測試自己推
import { openShell, SAVE_SCHEMA } from '../../engine/shell/index.js';
import { openCampaign } from '../../engine/schema/index.js';
import { openSave } from '../../engine/save/index.js';
import { loadAll } from '../padkit/page.js';
import { BEHAVIORS, SENSE, WEAPONS } from './arms.js';
import { CAMPAIGN, FILES, PICK, reader, WORDS } from './content.js';
import { air } from './seat-air.js';
const BASE = new URL('../../', import.meta.url), json = async (f) => (await fetch(new URL(f, BASE))).json();
const [pads, fx, model, about, ...list] = await Promise.all([loadAll(String(BASE)), json('fx-table.json'), json('model.json'), json('about.json'), ...FILES.map(json)]);
Object.assign(pads.data.lang, WORDS);
const campaign = openCampaign(reader(Object.fromEntries(FILES.map((f, i) => [f, list[i]]))), CAMPAIGN);
export { air, BEHAVIORS, campaign, PICK, SENSE, WEAPONS };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 等到成立，最多 20 秒 */
export async function until(f, what = '') { for (let i = 0; i < 400; i++) { if (f()) return; await wait(50); } throw new Error(`等不到：${what || f}`); }
/** @type {any} */ let now = null;
/** 開一份：上一份先關。`engine`＝換一個引擎版本，存檔就接不上 */
export function make({ engine = about.engine, ...over } = {}) {
  now?.close(); const homes = [], root = document.getElementById('r');
  const save = openSave({ preview: true, engine, schema: SAVE_SCHEMA, content: () => about.content });
  const shell = openShell({
    root, canvas: document.getElementById('c'), campaign, engine, content: about.content, save, pads, fx, models: { row: (id) => model.rows[id], asset: (f) => new URL(model.assets + f, BASE).href },
    behaviors: BEHAVIORS, weapons: WEAPONS, sense: SENSE, seats: { air }, title: () => ({ title: 'trial.title', brief: ['trial.brief'] }), home: () => { homes.push(1); }, ...over,
  });
  const at = { shell, save, root, homes, text: () => root.textContent, step: () => shell.flow.battle?.snapshot().step ?? -1, keys: () => [...root.querySelectorAll('.pp-b')].map((b) => b.dataset.key),
    /** 只算不畫，推幾格 */ run(n, dt = 1 / 30) { const paint = shell.base.paint; shell.base.paint = () => {}; try { for (let i = 0; i < n; i++) shell.frame(dt); } finally { shell.base.paint = paint; } },
    /** 按面板上的一顆鍵；`row`＝設定頁的哪一行 */ tap(key, row = '') { const b = [...root.querySelectorAll(`${row && `[data-at="${row}"] `}.pp-b`)].filter((x) => x.dataset.key === key).at(-1); if (!b) throw new Error(`沒有這顆鍵：${key}（有 ${at.keys()}）`); b.click(); },
    /** 倒數完，開始走 */ async go() { await until(() => shell.flow.state === 'fight', '開打'); await until(() => { at.run(1); return at.step() > 3; }, '倒數完'); },
    /** 離開、等收場、到結算頁 */ async finish() { shell.flow.leave(); await until(() => { at.run(10); return shell.flow.state === 'result'; }, '結算'); } };
  now = { close() { shell.close(); } }; return at;
}
/** 開一份、開打、倒數完 */
export async function begin(over) { const x = make(over); await x.save.clearBattle(); await x.shell.start(PICK); await x.go(); return x; }
