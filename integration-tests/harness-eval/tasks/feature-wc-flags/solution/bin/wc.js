// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { readFileSync } from 'node:fs';
import { count } from '../src/count.js';

const flags = {
  '--lines': 'lines',
  '-l': 'lines',
  '--words': 'words',
  '-w': 'words',
  '--chars': 'chars',
  '-c': 'chars',
};
const picked = new Set();
let file;
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('-')) {
    if (!flags[arg]) {
      process.stderr.write(`unknown option: ${arg}\n`);
      process.exit(2);
    }
    picked.add(flags[arg]);
  } else file = arg;
}
let text;
try {
  text = readFileSync(file, 'utf8');
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
const counts = count(text);
const order = ['lines', 'words', 'chars'].filter(
  (k) => picked.size === 0 || picked.has(k),
);
process.stdout.write(`${order.map((k) => counts[k]).join(' ')} ${file}\n`);
