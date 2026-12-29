// 瑞鶴：檢查寫在 shokaku-checks.mjs，和翔鶴共用
import test from 'node:test';
import { checkShip, hull, near } from './shokaku-checks.mjs';

checkShip(test, 'zuikaku-1944-10', 36);
test('瑞鶴沿用翔鶴的砲位：兩艘都有的代號，位置相同', () => {
  const [a, b] = ['shokaku-1944-06', 'zuikaku-1944-10'].map((id) => Object.fromEntries(hull(id).mounts.map((m) => [m.id, m.at]))); for (const k of Object.keys(a)) near(b[k], a[k], k);
});
