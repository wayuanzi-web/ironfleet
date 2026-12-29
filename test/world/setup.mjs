// 組開場真的給出來的資料，拿來驗世界讀得對不對。每一筆：raw＝檔案原文的時刻、經緯度、接點；setup＝組開場換好的那幾格。
// `setup.json` 是存下來的一份；重產：node test/world/setup.mjs（在 repo 根目錄，要有 engine/schema/）。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url), SCHEMA = new URL('engine/schema/index.js', root);
const json = (/** @type {string} */ f) => { const u = new URL(f, root); return existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : undefined; };
/** 真的場景，借假戰役來組：[場景, 內容包] */
export const REAL = ['pearl-harbor-1941', 'pacific'];
/** @returns {Promise<any[] | null>} 還沒有組開場的程式就是 null */
export async function build() {
  if (!existsSync(SCHEMA)) return null;
  const S = await import(SCHEMA.href), out = []; if (!S.buildSetup) return null;
  for (const [name, terrain] of [['alpha-1944'], ['mixed-sea'], ['small-island'], ['full-fields'], ['alpha-1944', REAL[0]]]) {
    const file = `packs/_fake/campaigns/${name}.json`, own = json(file); if (terrain) for (const s of own.segments) s.world = { terrain, radiusKm: 20, anchors: s.world.anchors };
    const read = (/** @type {string} */ f) => f === file ? own : json(f.replace(/^modes\//, 'packs/_fake/modes/').replace(`_fake/terrain/${REAL[0]}`, `${REAL[1]}/terrain/${REAL[0]}`)), B = S.openCampaign(read, `_fake.${name}`, ['common']);
    for (const c of B.chains) {
      const last = c.steps.at(-1); if (!last.seg || c.steps.filter((/** @type {any} */ s) => s.seg).length !== 1) continue; const raw = B.segments.find((/** @type {any} */ s) => s.id === last.seg);
      const path = [...c.steps.filter((/** @type {any} */ s) => s.choices).map((/** @type {any} */ s) => ({ kind: 'choice', step: s.id ?? s.choices, choice: s.choices, picked: B.choices.find((/** @type {any} */ x) => x.id === s.choices).default })), { kind: 'seg', step: last.id ?? last.seg, seg: last.seg, role: last.roles[0], loadout: null, assists: [], seed: 7, slots: { attackers: {} }, restarts: 0, result: null }];
      const run = { schema: 1, campaign: B.id, scene: c.scene, chain: c.id, arms: c.arms[0], rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path };
      const s = S.buildSetup(run, B, { chainState: () => ({}), howMany: (/** @type {any} */ x) => x.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (/** @type {any} */ g) => g });
      const scene = raw.world.terrain === 'open-sea' ? null : raw.world.terrain, dir = `packs/${terrain ? REAL[1] : '_fake'}/terrain/${scene}`;
      out.push({ name: `${name} ${c.id}${terrain ? ' ' + terrain : ''}`, scene, raw: { date: raw.env.date ?? B.date, time: raw.env.time, latLon: raw.world.latLon ?? json(`${dir}/terrain.json`).latLon, anchors: { ...(scene ? json(`${dir}/anchors.json`).anchors : {}), ...raw.world.anchors } }, setup: { seed: s.seed, env: s.env, world: s.world } });
    }
  }
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const l = await build(); if (!l) throw new Error('還沒有 engine/schema/'); const seen = new Set(), keep = l.filter(x => { const k = JSON.stringify(x.setup); return !seen.has(k) && seen.add(k); });
  writeFileSync(fileURLToPath(new URL('setup.json', import.meta.url)), `[\n${keep.map(x => JSON.stringify(x)).join(',\n')}\n]\n`);
}
