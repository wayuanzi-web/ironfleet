// 每座庫各誘爆一次，每秒 20、30 步，每日全套跑；要自己跑：FULL=1 node --test test/ship/leak.full.test.mjs
import test from 'node:test';
import { blast, fleet } from './blast.mjs';
import { FULL } from './shots.mjs';
for (const hz of [20, 30]) for (const sink of fleet()) test(`每秒 ${hz} 步，${sink.id} 每座庫各誘爆一次`, { skip: !FULL && '每日全套才跑' }, () => { for (const m of sink.magazines) blast(sink, m.id, hz); });
