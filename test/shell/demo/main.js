// 試玩頁：從首頁選好、出擊、打完、回首頁。內容是假戰役（../content.js），開火與船是替身（../arms.js）。
import { openApp } from '../../../engine/shell/app.js';
import { openCampaign } from '../../../engine/schema/index.js';
import { loadAll } from '../../padkit/page.js';
import { BEHAVIORS, SENSE, WEAPONS } from '../arms.js';
import { CAMPAIGN, FILES, LIST, reader, WORDS } from '../content.js';
import { air } from '../seat-air.js';
const BASE = new URL('../../../', import.meta.url), get = async (/** @type {string} */ f) => { const r = await fetch(new URL(f, BASE)); if (!r.ok) throw new Error(`拿不到 ${f}`); return r; }, json = (/** @type {string} */ f) => get(f).then((r) => r.json());
const [pads, fx, model, about, ...list] = await Promise.all([loadAll(String(BASE)), json('fx-table.json'), json('model.json'), json('about.json'), ...FILES.map(json)]);
Object.assign(pads.data.lang, WORDS);
const campaign = openCampaign(reader(Object.fromEntries(FILES.map((f, i) => [f, list[i]]))), CAMPAIGN), content = about.content;
const app = await openApp({
  root: /** @type {HTMLElement} */ (document.getElementById('r')), canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('c')), engine: about.engine, preview: true, pads,
  list: /** @type {any} */ (LIST), open: async () => ({ campaign, content }),
  fx: { ...fx, sheet: (f) => get(`packs/common/fx/tex/${f}`).then((r) => r.arrayBuffer()) }, models: { row: (id) => model.rows[id], asset: (f) => new URL(model.assets + f, BASE).href },
  behaviors: /** @type {any} */ (BEHAVIORS), weapons: /** @type {any} */ (WEAPONS), sense: SENSE, seats: { air },
});
Object.assign(window, { app, shell: app.shell }); app.shell.run();
