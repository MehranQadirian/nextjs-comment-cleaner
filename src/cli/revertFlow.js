'use strict';

const { C, FLAGS } = require('../ui/theme');
const { printBanner, printBox } = require('../ui/banner');
const { quote } = require('../ui/quotes');
const { confirm, select } = require('./prompts');
const { BackupManager } = require('../core/backupManager');

async function listSessionsFlow(projectRoot) {
  const bm = new BackupManager(projectRoot);
  const sessions = bm.listSessions();
  if (sessions.length === 0) {
    console.log(`${FLAGS.INFO} No backup sessions found.`);
    return;
  }
  console.log(`\n${C.bold}Available backup sessions:${C.reset}`);
  sessions.forEach((s, i) => {
    console.log(
      `  ${C.cyan}${i + 1}${C.reset}. ${s.sessionId}  ${C.dim}[${s.status}]${C.reset}  files: ${s.files.length}  time: ${s.startedAt}`
    );
  });
}

async function revertFlow(projectRoot) {
  printBanner();
  console.log(`${FLAGS.REVERTED} ${quote('revert')}\n`);

  const bm = new BackupManager(projectRoot);
  const sessions = bm.listSessions();
  if (sessions.length === 0) {
    console.log(`${FLAGS.INFO} No backup sessions found to revert.`);
    return;
  }

  const labels = sessions.map(
    (s) => `${s.sessionId}  [${s.status}]  ${s.files.filter((f) => f.status === 'written').length} file(s) changed`
  );
  labels.push('Cancel');
  const choice = await select('Which session should be reverted?', labels);
  if (choice === labels.length - 1) {
    console.log(`${FLAGS.ABORTED} Cancelled.`);
    return;
  }

  const session = sessions[choice];
  const ok = await confirm(
    `This operation will restore ${session.files.filter((f) => f.status === 'written').length} file(s) to their state before cleaning. Continue?`,
    { defaultYes: false }
  );
  if (!ok) {
    console.log(`${FLAGS.ABORTED} Cancelled.`);
    return;
  }

  const result = bm.revertSession(session.sessionId);

  printBox(
    [
      `${C.bold}${C.blue}Revert result${C.reset}`,
      `Restored: ${result.restored.length}`,
      `Skipped (modified manually afterward): ${result.skippedModifiedAfter.length}`,
      `Missing backup: ${result.missing.length}`,
    ],
    'blue'
  );

  if (result.skippedModifiedAfter.length) {
    console.log(`\n${FLAGS.WARNING} These files were manually modified after cleaning and were not reverted, to avoid losing your newer work:`);
    result.skippedModifiedAfter.forEach((f) => console.log(`  - ${f}`));
    console.log(`${C.dim}If you are sure and want to force-revert them, use the --force flag.${C.reset}`);
  }
}

module.exports = { revertFlow, listSessionsFlow };
