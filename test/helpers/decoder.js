'use strict';

// An independent BPC decoder written from the public frame table
// (https://en.wikipedia.org/wiki/BPC_(time_signal)), used to check the
// encoder without reusing any of its code.
//
// A frame is 19 quaternary symbols, sent in seconds 1-19 of a 20-second
// block (second 0 carries no pulse and marks the frame start):
//
//   sec  1      P1: which 20 s block (0, 1, 2 -> second 00, 20, 40)
//   sec  2      P2: unused, always 0
//   sec  3-4    hour 0-11
//   sec  5-7    minute 0-59
//   sec  8-9    day of week 1-7 (1 = Monday, 7 = Sunday)
//   sec 10      P3: high bit AM(0)/PM(1), low bit even parity over sec 1-9
//   sec 11-13   day of month 1-31
//   sec 14-15   month 1-12
//   sec 16-18   low 6 bits of the two-digit year
//   sec 19      P4: high bit is the year's 64 bit, low bit even parity
//               over sec 11-18

const SYMBOL_WIDTH_SECONDS = [0.1, 0.2, 0.3, 0.4];

function popcount(n) {
  let count = 0;
  for (let v = n; v > 0; v >>= 1) count += v & 1;
  return count;
}

function evenParity(symbols) {
  return symbols.reduce((sum, s) => sum + popcount(s), 0) % 2;
}

function decodeFrame(frameString) {
  if (typeof frameString !== 'string' || !/^[0-3]{19}$/.test(frameString)) {
    throw new Error(`frame must be 19 quaternary symbols, got ${JSON.stringify(frameString)}`);
  }
  const d = [...frameString].map(Number);
  // value of the symbols in seconds a..b, inclusive, 1-based
  const value = (a, b) => d.slice(a - 1, b).reduce((acc, s) => acc * 4 + s, 0);

  const p3 = d[9];
  const p4 = d[18];
  if (d[1] !== 0) throw new Error('P2 must be 0');
  if ((p3 & 1) !== evenParity(d.slice(0, 9))) throw new Error('P3 parity mismatch');
  if ((p4 & 1) !== evenParity(d.slice(10, 18))) throw new Error('P4 parity mismatch');

  const isPM = (p3 >> 1) === 1;
  return {
    second: d[0] * 20,
    hour: value(3, 4) + (isPM ? 12 : 0),
    minute: value(5, 7),
    dayOfWeek: value(8, 9),
    day: value(11, 13),
    month: value(14, 15),
    year: 2000 + value(16, 18) + ((p4 >> 1) ? 64 : 0),
  };
}

// What the frame for a given instant must decode to: China Standard Time
// (UTC+8, no daylight saving time), with the seconds floored to the 20 s block.
function expectedBeijingTime(time) {
  const bj = new Date(time + 8 * 3600 * 1000);
  return {
    second: Math.floor(bj.getUTCSeconds() / 20) * 20,
    hour: bj.getUTCHours(),
    minute: bj.getUTCMinutes(),
    dayOfWeek: bj.getUTCDay() || 7,
    day: bj.getUTCDate(),
    month: bj.getUTCMonth() + 1,
    year: bj.getUTCFullYear(),
  };
}

// The UTC instant of a wall-clock time in Beijing.
function beijing(year, month, day, hour = 0, minute = 0, second = 0) {
  return Date.UTC(year, month - 1, day, hour - 8, minute, second);
}

module.exports = {
  SYMBOL_WIDTH_SECONDS,
  popcount,
  evenParity,
  decodeFrame,
  expectedBeijingTime,
  beijing,
};
