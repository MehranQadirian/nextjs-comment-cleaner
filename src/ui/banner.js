'use strict';

const { C } = require('./theme');

/**
 * Original block-style ASCII wordmark for this tool.
 * (Designed from scratch for this project — not copied from any
 * third-party repository or artwork.)
 */
const LOGO = `
   ▄████▄   ██▓    ▓█████ ▄▄▄       ███▄    █
  ▒██▀ ▀█  ▓██▒    ▓█   ▀▒████▄     ██ ▀█   █
  ▒▓█    ▄ ▒██░    ▒███  ▒██  ▀█▄  ▓██  ▀█ ██▒
  ▒▓▓▄ ▄██▒▒██░    ▒▓█  ▄░██▄▄▄▄██ ▓██▒  ▐▌██▒
  ▒ ▓███▀ ░░██████▒░▒████▒▓█   ▓██▒▒██░   ▓██░
  ░ ░▒ ▒  ░░ ▒░▓  ░░░ ▒░ ░▒▒   ▓▒█░░ ▒░   ▒ ▒
    ░  ▒   ░ ░ ▒  ░ ░ ░  ░ ▒   ▒▒ ░░ ░░   ░ ▒░
  ░          ░ ░      ░    ░   ▒      ░   ░ ░
  ░ ░          ░  ░   ░  ░     ░  ░         ░
  ░
        C O M M E N T   C L E A N E R
        for Next.js / React / TypeScript
`;

function printBanner() {
  console.log(`${C.brightCyan}${C.bold}${LOGO}${C.reset}`);
  console.log(
    `${C.dim}  AST-safe · Backup-first · Reversible · Zero surprises${C.reset}\n`
  );
}

function printBox(lines, color = 'brightBlue') {
  const width = Math.max(...lines.map((l) => stripAnsiLen(l))) + 4;
  const top = `${C[color]}╔${'═'.repeat(width)}╗${C.reset}`;
  const bottom = `${C[color]}╚${'═'.repeat(width)}╝${C.reset}`;
  console.log(top);
  for (const line of lines) {
    const pad = width - 2 - stripAnsiLen(line);
    console.log(
      `${C[color]}║${C.reset} ${line}${' '.repeat(Math.max(pad, 0))} ${C[color]}║${C.reset}`
    );
  }
  console.log(bottom);
}

function stripAnsiLen(str) {
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1b\[[0-9;]*m/g, '').length;
}

module.exports = { printBanner, printBox, stripAnsiLen };
