// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { readFileSync } from 'node:fs';
import { count } from '../src/count.js';

const file = process.argv[2];
const { lines, words, chars } = count(readFileSync(file, 'utf8'));
process.stdout.write(`${lines} ${words} ${chars} ${file}\n`);
