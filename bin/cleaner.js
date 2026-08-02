#!/usr/bin/env node
'use strict';

const path = require('path');
const fs = require('fs');
const { C, FLAGS } = require('../src/ui/theme');
const { printBanner } = require('../src/ui/banner');
const { mainCleanFlow } = require('../src/cli/interactiveMenu');
const { revertFlow, listSessionsFlow } = require('../src/cli/revertFlow');
const { closePrompts } = require('../src/cli/prompts');

function loadConfig(projectRoot) {
  const defaultConfig = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'config', 'default.config.json'), 'utf8')
  );
  const userConfigPath = path.join(projectRoot, 'comment-cleaner.config.json');
  if (fs.existsSync(userConfigPath)) {
    try {
      const userConfig = JSON.parse(fs.readFileSync(userConfigPath, 'utf8'));
      return { ...defaultConfig, ...userConfig };
    } catch (err) {
      console.log(`${FLAGS.WARNING} comment-cleaner.config.json is invalid, falling back to default config. (${err.message})`);
    }
  }
  return defaultConfig;
}

function parseArgs(argv) {
  const args = { command: 'clean', dir: process.cwd(), flags: {} };
  const rest = argv.slice(2);
  if (rest[0] && !rest[0].startsWith('--')) {
    args.command = rest[0];
    rest.shift();
  }
  for (const token of rest) {
    if (token.startsWith('--dir=')) args.dir = path.resolve(token.slice('--dir='.length));
    else if (token.startsWith('--')) args.flags[token.slice(2)] = true;
  }
  return args;
}

function printHelp() {
  printBanner();
  console.log(`${C.bold}Usage:${C.reset}`);
  console.log(`  node bin/cleaner.js clean [--dir=./path]     ${C.dim}# start interactive cleaning (default)${C.reset}`);
  console.log(`  node bin/cleaner.js revert [--dir=./path]    ${C.dim}# revert a backup session${C.reset}`);
  console.log(`  node bin/cleaner.js list [--dir=./path]      ${C.dim}# list available backup sessions${C.reset}`);
  console.log(`  node bin/cleaner.js help                     ${C.dim}# this help${C.reset}`);
  console.log(`\n${C.dim}Custom config: place a comment-cleaner.config.json file in the project root.${C.reset}`);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.flags.help || args.flags.h) {
    printHelp();
    return;
  }
  const projectRoot = args.dir;

  if (!fs.existsSync(projectRoot)) {
    console.error(`${FLAGS.ERROR} Project path not found: ${projectRoot}`);
    process.exit(1);
  }

  try {
    switch (args.command) {
      case 'clean': {
        const config = loadConfig(projectRoot);
        await mainCleanFlow(projectRoot, config, args.flags);
        break;
      }
      case 'revert':
        await revertFlow(projectRoot);
        break;
      case 'list':
        await listSessionsFlow(projectRoot);
        break;
      case 'help':
      case '-h':
      case '--help':
        printHelp();
        break;
      default:
        console.log(`${FLAGS.ERROR} Unknown command: ${args.command}`);
        printHelp();
        process.exit(1);
    }
  } catch (err) {
    console.error(`\n${FLAGS.ERROR} Unexpected error: ${err.message}`);
    console.error(`${C.dim}${err.stack}${C.reset}`);
    closePrompts();
    process.exit(1);
  }
  closePrompts();
}

main();
