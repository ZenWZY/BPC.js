'use strict';

// The frame must encode Beijing time whatever the time zone of the machine
// playing it, including zones with daylight saving time. Time zones are
// fixed per process, so the round trip runs in a child process per zone.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROUNDTRIP = path.join(__dirname, 'helpers', 'roundtrip.js');

const ZONES = [
  'Asia/Shanghai',
  'UTC',
  'America/Los_Angeles', // northern hemisphere DST
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Australia/Sydney', // southern hemisphere DST
  'Asia/Kolkata', // +05:30
  'Pacific/Chatham', // +12:45 / +13:45 with DST
  'Pacific/Honolulu',
];

for (const zone of ZONES) {
  test(`frames encode Beijing time in TZ=${zone}`, () => {
    const result = spawnSync(process.execPath, [ROUNDTRIP], {
      env: { ...process.env, TZ: zone },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
}
