import test from 'node:test';
import { form, NAME } from './forms.mjs';

for (const type of ['convoy', 'stair']) test(NAME(type), () => form(type));
