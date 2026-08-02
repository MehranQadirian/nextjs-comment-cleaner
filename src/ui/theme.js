'use strict';

/**
 * Central color + flag theme.
 * One place to change the whole visual identity of the CLI.
 */

const supportsColor = process.stdout.isTTY && process.env.NO_COLOR === undefined;

const RAW = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',

  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',

  brightRed: '\x1b[91m',
  brightGreen: '\x1b[92m',
  brightYellow: '\x1b[93m',
  brightBlue: '\x1b[94m',
  brightMagenta: '\x1b[95m',
  brightCyan: '\x1b[96m',

  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
};

// When output isn't a TTY (piped/CI), degrade gracefully to no color codes.
const C = supportsColor
  ? RAW
  : new Proxy({}, { get: () => '' });

function paint(color, text) {
  return `${C[color]}${text}${C.reset}`;
}

/**
 * Status flags — every operation the tool performs reports through one
 * of these so the user always knows *what phase* is happening and can
 * scan the log visually by color, not just by reading text.
 */
const FLAGS = {
  BOOT: paint('brightMagenta', '[BOOT]'),
  SCANNING: paint('brightYellow', '[SCANNING]'),
  FOUND: paint('brightCyan', '[FOUND]'),
  ANALYZING: paint('brightBlue', '[ANALYZING]'),
  CLASSIFIED: paint('cyan', '[CLASSIFIED]'),
  PROTECTED: paint('brightGreen', '[PROTECTED]'),
  PREVIEW: paint('magenta', '[PREVIEW]'),
  CONFIRM: `${C.bold}${C.brightRed}[CONFIRM]${C.reset}`,
  BACKUP: paint('blue', '[BACKUP]'),
  WRITING: paint('yellow', '[WRITING]'),
  VERIFY: paint('cyan', '[VERIFY]'),
  SKIPPED: paint('gray', '[SKIPPED]'),
  REMOVED: paint('brightRed', '[REMOVED]'),
  KEPT: paint('brightGreen', '[KEPT]'),
  REVERTED: paint('brightBlue', '[REVERTED]'),
  ABORTED: `${C.bold}${C.bgYellow}${C.black}[ABORTED]${C.reset}`,
  DONE: `${C.bold}${C.bgGreen}${C.black}[DONE]${C.reset}`,
  ERROR: `${C.bold}${C.bgRed}${C.white}[ERROR]${C.reset}`,
  WARNING: paint('brightYellow', '[WARNING]'),
  INFO: paint('brightCyan', '[INFO]'),
  GIT: paint('magenta', '[GIT]'),
};

module.exports = { C, RAW, paint, FLAGS, supportsColor };
