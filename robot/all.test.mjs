import test from 'node:test';
import {TESTS} from '../web/tests.js';

for (const [name, run] of Object.entries(TESTS)) test(name, run);
