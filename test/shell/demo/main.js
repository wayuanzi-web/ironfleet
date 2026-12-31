// 試玩頁：外殼把一場從頭帶到尾。內容是假戰役（../content.js），開火與船是替身（../arms.js）。
import { openShell, SAVE_SCHEMA } from '../../../engine/shell/index.js';
import { openCampaign } from '../../../engine/schema/index.js';
import { openSave } from '../../../engine/save/index.js';
import { loadAll } from '../../padkit/page.js';
import { BEHAVIORS, SENSE, WEAPONS } from '../arms.js';
import { CAMPAIGN, FILES, PICK, reader, WORDS } from '../content.js';
import { air } from '../seat-air.js';
const BASE = new URL('../../../', import.meta.url), get = async (/** @type {string} */ f) => { const r = await fetch(new URL(f, BASE)); if (!r.ok) throw new Error(`拿不到 ${f}`); return r; }, json = (/** @type {string} */ f) => get(f).then((r) => r.json());
const [pads, fx, model, about, ...list] = await Promise.all([loadAll(String(BASE)), json('fx-table.json'), json('model.json'), json('about.json'), ...FILES.map(json)]);
Object.assign(pads.data.lang, WORDS);
const campaign = openCampaign(reader(Object.fromEntries(FILES.map((f, i) => [f, list[i]]))), CAMPAIGN), content = about.content;
/** @type {import('../../../engine/shell/index.js').Shell | undefined} */ let shell;
const save = openSave({ preview: true, engine: about.engine, schema: SAVE_SCHEMA, content: () => content, onFail: () => shell?.unsaved() });
shell = openShell({
  root: /** @type {HTMLElement} */ (document.getElementById('r')), canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('c')), campaign, engine: about.engine, content, save, pads,
  fx: { ...fx, sheet: (f) => get(`packs/common/fx/tex/${f}`).then((r) => r.arrayBuffer()) }, models: { row: (id) => model.rows[id], asset: (f) => new URL(model.assets + f, BASE).href },
  behaviors: /** @type {any} */ (BEHAVIORS), weapons: /** @type {any} */ (WEAPONS), sense: SENSE, seats: { air }, title: () => ({ title: 'trial.title', brief: ['trial.brief'] }), home: () => { void shell.start(PICK); },
});
Object.assign(window, { shell }); shell.run();
await shell.start(PICK);
