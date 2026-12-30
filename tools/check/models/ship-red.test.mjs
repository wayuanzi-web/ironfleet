// 自己做的日艦船底紅漆：七艘驅逐艦與一艘航母都有填，上緣在水線上一點點、不會蓋到甲板；別的船沒寫就不塗
import assert from 'node:assert/strict';
import test from 'node:test';
import { CARRIERS, DESTROYERS, files } from '../../models/patches/ship/make.mjs';

const params = async (id) => JSON.parse((await files(id))[`packs/pacific/models/sea/${id}/params.json`]);
test('驅逐艦樣板的每一艘都塗紅船底，上緣在水線到吃水的一成之間', async () => {
  for (const id of Object.keys(DESTROYERS)) { const { dims } = await params(id); assert.equal(dims.bottom.color, 'jp-hull-red', id); assert.ok(dims.bottom.to > 0 && dims.bottom.to < dims.draft * 0.1, `${id} 上緣 ${dims.bottom.to}`); }
});
test('航母樣板：寫了 redTo 才塗', async () => {
  const red = {}; for (const id of Object.keys(CARRIERS)) red[id] = (await params(id)).dims.bottom?.to; assert.equal(red['hiyo-1944'], 0.45);
  const { carrier } = await import('../../models/patches/ship/carrier.mjs'); const { default: plan } = await import('../../models/patches/ship/plans/hiyo-1944.mjs'); assert.equal(carrier({ ...plan, redTo: undefined }).params.dims.bottom, undefined);
});
