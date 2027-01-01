'use strict';

const path = require('node:path');

const BPC_PATH = path.resolve(__dirname, '..', '..', 'bpc.js');

// Load a fresh copy of bpc.js so module-level state (isRunning, oscillator)
// never leaks between tests.
function loadBPC() {
  delete require.cache[BPC_PATH];
  return require(BPC_PATH);
}

module.exports = { loadBPC, BPC_PATH };
