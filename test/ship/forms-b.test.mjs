import test from 'node:test';
import { form, NAME } from './forms.mjs';

for (const type of ['echelon', 'vee']) test(NAME(type), () => form(type));
