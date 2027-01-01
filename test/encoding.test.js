'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { loadBPC } = require('./helpers/load');
const { decodeFrame, evenParity, beijing, SYMBOL_WIDTH_SECONDS } = require('./helpers/decoder');
const { runRoundTrip } = require('./helpers/roundtrip');

const bpc = loadBPC()._internals;

function encode(time) {
  return bpc.dateInfoTo4String(bpc.generateDateInfo(time));
}

test('the module exports BPCStart with its encoder internals', () => {
  const BPCStart = loadBPC();
  assert.equal(typeof BPCStart, 'function');
  for (const name of ['generateDateInfo', 'dateInfoTo4String', 'dateInfoStringToSoundCode', 'toBinary', 'toQuaternary']) {
    assert.equal(typeof BPCStart._internals[name], 'function', name);
  }
});

test('toBinary and toQuaternary left-pad to the requested width', () => {
  assert.equal(bpc.toBinary(5, 6), '000101');
  assert.equal(bpc.toBinary(63, 6), '111111');
  assert.equal(bpc.toBinary(0, 4), '0000');
  assert.equal(bpc.toQuaternary(0, 3), '000');
  assert.equal(bpc.toQuaternary(7, 2), '13');
  assert.equal(bpc.toQuaternary(63, 3), '333');
});

test('symbols map to carrier gaps of 100, 200, 300 and 400 ms', () => {
  assert.deepEqual(bpc.dateInfoStringToSoundCode('0123'), SYMBOL_WIDTH_SECONDS);
});

test('first half of a frame matches the published example (07:34:00, Sunday)', () => {
  // Wikipedia: "00 00 01 11 10 00 10 01 11 00 ... decodes to 07:34:00 on a Sunday"
  // 2027-01-03 is a Sunday.
  const frame = encode(beijing(2027, 1, 3, 7, 34, 0));
  assert.equal(frame.slice(0, 10), '0013202130');
});

test('a known instant encodes to the exact expected frame', () => {
  // 2022-03-20 14:08:00 Sunday, PM
  // P1 0 | P2 0 | hour 2 -> 02 | min 8 -> 020 | dow 7 -> 13 | P3 PM+parity 3
  // day 20 -> 110 | month 3 -> 03 | year 22 -> 112 | P4 parity 1
  assert.equal(encode(beijing(2022, 3, 20, 14, 8, 0)), '0002020133110031121');
});

test('every frame is exactly 19 symbols', () => {
  for (const year of [2000, 2026, 2063, 2064, 2099]) {
    assert.equal(encode(beijing(year, 12, 31, 23, 59, 40)).length, 19, String(year));
  }
});

test('P1 is the index of the 20 second block', () => {
  assert.equal(encode(beijing(2027, 5, 1, 10, 0, 0))[0], '0');
  assert.equal(encode(beijing(2027, 5, 1, 10, 0, 19))[0], '0');
  assert.equal(encode(beijing(2027, 5, 1, 10, 0, 20))[0], '1');
  assert.equal(encode(beijing(2027, 5, 1, 10, 0, 40))[0], '2');
  assert.equal(encode(beijing(2027, 5, 1, 10, 0, 59))[0], '2');
});

test('hours use a 12 hour clock with the AM/PM flag in P3', () => {
  const cases = [
    [0, 0, false], // midnight
    [11, 11, false],
    [12, 0, true], // noon
    [13, 1, true],
    [23, 11, true],
  ];
  for (const [h24, h12, pm] of cases) {
    const frames = bpc.generateDateInfo(beijing(2027, 5, 1, h24, 30, 0));
    assert.equal(parseInt(frames.hour, 2), h12, `hour ${h24}`);
    assert.equal(frames.P3[0], pm ? '1' : '0', `AM/PM at ${h24}`);
    assert.equal(decodeFrame(bpc.dateInfoTo4String(frames)).hour, h24);
  }
});

test('day of week runs 1 (Monday) to 7 (Sunday)', () => {
  // 2027-01-04 is a Monday
  for (let i = 0; i < 7; i += 1) {
    const frames = bpc.generateDateInfo(beijing(2027, 1, 4 + i, 9, 0, 0));
    assert.equal(parseInt(frames.dayOfWeek, 2), i + 1);
  }
});

test('P3 parity is even over P1, P2, hour, minute and day of week', () => {
  for (let minute = 0; minute < 60; minute += 1) {
    const d = [...encode(beijing(2027, 8, 8, 17, minute, 40))].map(Number);
    assert.equal(d[9] & 1, evenParity(d.slice(0, 9)), `minute ${minute}`);
  }
});

test('P4 parity is even over day, month and the low 6 year bits', () => {
  for (let day = 1; day <= 31; day += 1) {
    const d = [...encode(beijing(2027, 1, day, 12, 0, 0))].map(Number);
    assert.equal(d[18] & 1, evenParity(d.slice(10, 18)), `day ${day}`);
  }
});

test('the year high bit goes into P4 from 2064 on (issue #7)', () => {
  const cases = [
    [2063, 0, 63],
    [2064, 1, 0],
    [2065, 1, 1],
    [2099, 1, 35],
  ];
  for (const [year, high, low] of cases) {
    const frames = bpc.generateDateInfo(beijing(year, 6, 15, 9, 30, 20));
    assert.equal(frames.year.length, 6, `${year} year field width`);
    assert.equal(parseInt(frames.year, 2), low, `${year} low bits`);
    assert.equal(frames.P4[0], String(high), `${year} P4 high bit`);
    assert.equal(decodeFrame(bpc.dateInfoTo4String(frames)).year, year);
  }
});

test('leap day and month ends encode correctly', () => {
  for (const [y, m, d] of [[2028, 2, 29], [2027, 2, 28], [2027, 4, 30], [2027, 12, 31]]) {
    const decoded = decodeFrame(encode(beijing(y, m, d, 8, 0, 0)));
    assert.deepEqual([decoded.year, decoded.month, decoded.day], [y, m, d]);
  }
});

test('with no argument, generateDateInfo encodes the current time', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: beijing(2027, 3, 14, 15, 9, 26) });
  assert.deepEqual(
    decodeFrame(bpc.dateInfoTo4String(bpc.generateDateInfo())),
    { second: 20, hour: 15, minute: 9, dayOfWeek: 7, day: 14, month: 3, year: 2027 },
  );
});

test('every sampled instant from 2000 to 2099 decodes back to Beijing time', () => {
  const { total, failures } = runRoundTrip();
  assert.ok(total > 100000);
  assert.deepEqual(failures.slice(0, 3), []);
});
