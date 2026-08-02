'use strict';

const readline = require('readline');
const { C, FLAGS } = require('../ui/theme');

// A single, long-lived readline interface reused for every prompt in the
// process. Creating a fresh readline.createInterface per question is a
// classic footgun: any input already buffered from the stream but not yet
// turned into a "line" event gets silently dropped when the previous
// interface is closed -- which breaks fast/piped/scripted input. One shared
// interface avoids that entirely.
let sharedRl = null;
function getRl() {
  if (!sharedRl) {
    sharedRl = readline.createInterface({ input: process.stdin, output: process.stdout });
  }
  return sharedRl;
}

function closePrompts() {
  if (sharedRl) {
    sharedRl.close();
    sharedRl = null;
  }
}

function ask(question) {
  const rl = getRl();
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer));
  });
}

async function confirm(promptText, { defaultYes = false } = {}) {
  const hint = defaultYes ? 'Y/n' : 'y/N';
  const answer = (await ask(`${FLAGS.CONFIRM} ${promptText} ${C.dim}(${hint})${C.reset} `)).trim().toLowerCase();
  if (answer === '') return defaultYes;
  return answer === 'y' || answer === 'yes';
}

async function select(promptText, options) {
  console.log(`\n${C.bold}${promptText}${C.reset}`);
  options.forEach((opt, i) => {
    console.log(`  ${C.cyan}${i + 1}${C.reset}. ${opt}`);
  });
  while (true) {
    const answer = (await ask(`${C.cyan}> ${C.reset}`)).trim();
    const n = Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= options.length) return n - 1;
    console.log(`${FLAGS.WARNING} Please enter a number between 1 and ${options.length}.`);
  }
}

async function selectWithAbort(promptText, options, abortKeyword = 'abort') {
  console.log(`\n${C.bold}${promptText}${C.reset}`);
  options.forEach((opt, i) => {
    console.log(`  ${C.cyan}${i + 1}${C.reset}. ${opt}`);
  });
  console.log(`  ${C.dim}(type "${abortKeyword}" at any time to stop safely)${C.reset}`);
  while (true) {
    const answer = (await ask(`${C.cyan}> ${C.reset}`)).trim();
    if (answer.toLowerCase() === abortKeyword) return 'ABORT';
    const n = Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= options.length) return n - 1;
    console.log(`${FLAGS.WARNING} Please enter a number between 1 and ${options.length}, or "${abortKeyword}".`);
  }
}

module.exports = { ask, confirm, select, selectWithAbort, closePrompts };
