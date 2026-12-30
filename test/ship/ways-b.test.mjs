// 十種指定打法的沉法（第 2 批，拆開並排跑）
import test from 'node:test';
import { check } from './ways.mjs';
for (const name of ['stern', 'stern2', 'bow']) test(`沉法 ${name}：判得對、換武器一樣、和真的沉下去一樣`, () => check(name));
