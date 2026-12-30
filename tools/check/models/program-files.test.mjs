// 修補程式借用的程式：同資料夾、子資料夾、隔壁資料夾的都要算進鑰匙，改了哪一支都要重建；patches/ 外面的不算（lib/ 看版號）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { programFiles } from '../../models/lib/key.mjs';
import { ROOT } from './helper.mjs';
test('借隔壁資料夾的也追得到，繞一圈不會卡住，lib/ 不追', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-')); t.after(() => fs.rmSync(dir, { recursive: true })); const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  put('patches/plane.mjs', "import { plan } from './small/plan.mjs'; import '../lib/doc.mjs';"); put('patches/small/plan.mjs', "export { form } from '../kit/form.mjs'; const x = () => import('../kit/late.mjs');"); put('patches/kit/form.mjs', "import '../small/plan.mjs'; import '../../lib/doc.mjs';"); put('patches/kit/late.mjs', ''); put('patches/other.mjs', ''); put('lib/doc.mjs', '');
  const got = [...programFiles(path.join(dir, 'patches/plane.mjs'))].map((f) => path.relative(dir, f)).sort(); assert.deepEqual(got, ['patches/kit/form.mjs', 'patches/kit/late.mjs', 'patches/plane.mjs', 'patches/small/plan.mjs']); assert.equal(programFiles(path.join(dir, 'patches/none.mjs')).size, 0);
});
test('現有的飛機：零戰五二型與零式水偵用到的共用零件都在裡面', () => {
  const of = (id) => [...programFiles(path.join(ROOT, 'tools/models/patches', `${id}.mjs`))].map((f) => path.relative(path.join(ROOT, 'tools/models/patches'), f)); for (const id of ['a6m5', 'e13a']) assert.ok(of(id).includes('plane/kit.mjs') && of(id).includes('plane/form.mjs'), `${id}：${of(id).join('、')}`);
});
