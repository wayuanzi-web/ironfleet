import test from 'node:test';
import { form, NAME } from './forms.mjs';

for (const type of ['column', 'line', 'ring']) test(NAME(type), () => form(type));
