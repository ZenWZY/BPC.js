'use strict';

// Encodes many instants with bpc.js, decodes them with the independent
// decoder and reports every mismatch. Runs in whatever time zone the
// process has (TZ), so the time zone test can start it once per zone.

const { loadBPC } = require('./load');
const { decodeFrame, expectedBeijingTime, beijing } = require('./decoder');

// small deterministic PRNG so failures are reproducible
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleInstants() {
  const instants = [];
  const STEP = 20 * 1000;

  // every 10 minutes for three whole years: crosses every DST transition
  // of those years in any zone
  for (let t = beijing(2026, 1, 1); t < beijing(2029, 1, 1); t += 10 * 60 * 1000) {
    instants.push(t);
  }

  // random 20 s blocks over the whole two-digit year range
  const rand = mulberry32(0xB9C);
  const start = beijing(2000, 1, 1);
  const blocks = (beijing(2100, 1, 1) - start) / STEP;
  for (let i = 0; i < 20000; i += 1) {
    instants.push(start + Math.floor(rand() * blocks) * STEP);
  }

  // the first and last block of every year, and noon/midnight
  for (let y = 2000; y < 2100; y += 1) {
    instants.push(beijing(y, 1, 1, 0, 0, 0));
    instants.push(beijing(y, 12, 31, 23, 59, 40));
    instants.push(beijing(y, 6, 30, 12, 0, 0));
    instants.push(beijing(y, 6, 30, 11, 59, 40));
  }
  return instants;
}

function runRoundTrip() {
  const { _internals: bpc } = loadBPC();
  const failures = [];
  const instants = sampleInstants();
  for (const time of instants) {
    const expected = expectedBeijingTime(time);
    let actual;
    try {
      actual = decodeFrame(bpc.dateInfoTo4String(bpc.generateDateInfo(time)));
    } catch (error) {
      actual = { error: error.message };
    }
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push({ time: new Date(time).toISOString(), expected, actual });
    }
  }
  return { total: instants.length, failures };
}

if (require.main === module) {
  const { total, failures } = runRoundTrip();
  const tz = process.env.TZ || 'system';
  if (failures.length > 0) {
    console.error(`${failures.length} of ${total} frames wrong in TZ=${tz}; first ones:`);
    console.error(JSON.stringify(failures.slice(0, 3), null, 2));
    process.exit(1);
  }
  console.log(`${total} frames correct in TZ=${tz}`);
}

module.exports = { runRoundTrip };
