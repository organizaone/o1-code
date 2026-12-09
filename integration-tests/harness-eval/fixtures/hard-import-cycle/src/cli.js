// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

const COMMANDS = {
  list: './commands/list.js',
  report: './commands/report.js',
};

const name = process.argv[2];
if (!Object.hasOwn(COMMANDS, name)) {
  process.stderr.write(
    `usage: node src/cli.js ${Object.keys(COMMANDS).join('|')}\n`,
  );
  process.exit(2);
}

const { run } = await import(COMMANDS[name]);
process.stdout.write(run());
