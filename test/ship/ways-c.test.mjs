// 十種指定打法的沉法（第 3 批，拆開並排跑）
import test from 'node:test';
import { check } from './ways.mjs';
for (const name of ['capsize-explode', 'magazine-1', 'magazine-2', 'magazine-3']) test(`沉法 ${name}：判得對、換武器一樣、和真的沉下去一樣`, () => check(name));
