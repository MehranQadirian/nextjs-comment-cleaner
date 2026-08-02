'use strict';

/**
 * IMPORTANT NOTE FOR THE MAINTAINER:
 * The user originally asked for verbatim, memorable *movie dialogue*.
 * Reproducing real film scripts/lyrics is copyrighted content, so instead
 * this file contains ORIGINAL one-liners written in a cinematic, dramatic
 * tone that match the *spirit* of famous movie moments without quoting
 * any actual film. Feel free to swap these for your own favorite quotes
 * before shipping internally — just make sure you have the rights to use
 * them if this tool is ever distributed publicly.
 */

const QUOTES = {
  boot: [
    'Every great cleanup starts with knowing exactly what you are about to touch.',
    'We do not delete blindly here. We look first, then we act.',
    'The codebase remembers everything. Let us be careful with it.',
  ],
  scanning: [
    'Patience. The files will reveal themselves one by one.',
    'Somewhere in this repository, the truth is waiting to be read.',
  ],
  protectedFound: [
    'Some lines are not comments. They are instructions. We do not touch instructions.',
    'This one stays. It is holding something together.',
  ],
  beforeWrite: [
    'Before you change a man\'s house, you make sure you can put it back the way it was.',
    'A good operator always leaves a way home.',
  ],
  success: [
    'Clean. Quiet. Exactly the way it should be.',
    'The job is done, and nothing was left behind.',
  ],
  abort: [
    'Standing down. No harm done, nothing lost.',
    'We stop the moment you say stop. That is the whole point.',
  ],
  revert: [
    'Turning back time, one file at a time.',
    'What was written can be unwritten. That is the deal we made with you.',
  ],
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function quote(category) {
  const list = QUOTES[category] || QUOTES.boot;
  return pick(list);
}

module.exports = { quote };
