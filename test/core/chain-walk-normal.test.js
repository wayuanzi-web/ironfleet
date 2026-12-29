// 每一條路線走到出星星為止（normal）。怎麼走在 route-walk.mjs；下面是 0-5e 設計檢查那時候的數目，少走了就紅
import test from 'node:test';
import { walkAll } from './route-walk.mjs';
for (const [name, go] of walkAll('normal', { routes: 117532, states: 11020, fights: 1453, carried: 24845, ai: 24, swaps: 6251, gone: 5812, hopeless: 120 })) test(name, go);
