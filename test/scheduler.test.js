'use strict';

// Drives BPCStart end to end with fake timers and a fake Web Audio API, and
// checks the carrier it keys: no gap in second 0 of each 20 s block, and in
// seconds 1-19 a gap at the start of the second as wide as the symbol.

const test = require('node:test');
const assert = require('node:assert/strict');

const { loadBPC } = require('./helpers/load');
const { decodeFrame, beijing, SYMBOL_WIDTH_SECONDS } = require('./helpers/decoder');

// Records, in fake wall-clock ms, when each oscillator starts and stops.
function installFakeAudio() {
  const events = [];
  let created = 0;
  class FakeOscillator {
    constructor() {
      this.id = created;
      created += 1;
      this.type = null;
      this.frequency = { value: null, setValueAtTime: (v) => { this.frequency.value = v; } };
    }
    connect() {}
    start() { events.push({ type: 'start', id: this.id, at: Date.now(), frequency: this.frequency.value, wave: this.type }); }
    stop() { events.push({ type: 'stop', id: this.id, at: Date.now() }); }
  }
  class FakeAudioContext {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createOscillator() { return new FakeOscillator(); }
  }
  const previous = global.window;
  global.window = { AudioContext: FakeAudioContext };
  return {
    events,
    restore() {
      if (previous === undefined) delete global.window;
      else global.window = previous;
    },
  };
}

// Whether the carrier is on at instant t (ms), from start/stop events.
function carrierOn(events, t) {
  const on = new Set();
  for (const e of events) {
    if (e.at > t) break;
    if (e.type === 'start') on.add(e.id);
    else on.delete(e.id);
  }
  return on.size > 0;
}

// Width in ms of the carrier gap that begins at instant t (0 if none).
function gapAt(events, t) {
  if (carrierOn(events, t)) return 0;
  const next = events.find((e) => e.type === 'start' && e.at > t);
  return next ? next.at - t : Infinity;
}

// MockTimers.tick() runs every callback that falls due with Date.now()
// already at the end of the tick, which would collapse bpc.js's
// once-a-second loop. Advance in small steps so each callback sees the
// right time. 50 ms divides every symbol width.
function advance(t, ms) {
  for (let done = 0; done < ms; done += 50) t.mock.timers.tick(50);
}

function setup(t, startTime) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startTime });
  const audio = installFakeAudio();
  t.after(() => audio.restore());
  return { BPCStart: loadBPC(), audio };
}

test('keys a complete, decodable frame into the carrier', (t) => {
  const start = beijing(2027, 6, 1, 20, 15, 5); // 5 s into a 20 s block
  const { BPCStart, audio } = setup(t, start);
  const updates = [];
  const stop = BPCStart((info) => updates.push(info));

  advance(t, 60 * 1000);
  stop();
  advance(t, 2000);

  const frameStart = beijing(2027, 6, 1, 20, 15, 20);
  // second 0 of the block: carrier on the whole second
  assert.equal(gapAt(audio.events, frameStart), 0, 'no gap in second 0');

  // seconds 1-19: one symbol each
  let symbols = '';
  for (let s = 1; s <= 19; s += 1) {
    const width = gapAt(audio.events, frameStart + s * 1000);
    const symbol = SYMBOL_WIDTH_SECONDS.findIndex((w) => Math.round(w * 1000) === width);
    assert.notEqual(symbol, -1, `second ${s}: unexpected gap of ${width} ms`);
    symbols += symbol;
  }
  assert.deepEqual(decodeFrame(symbols), {
    second: 20, hour: 20, minute: 15, dayOfWeek: 2, day: 1, month: 6, year: 2027,
  });

  // the next frame follows straight on
  assert.equal(gapAt(audio.events, frameStart + 20 * 1000), 0, 'no gap in the next second 0');
  assert.equal(audio.events.find((e) => e.type === 'start').frequency, 68500 / 4);
  assert.equal(audio.events.find((e) => e.type === 'start').wave, 'square');

  // callback: countdown to the first frame, then the frame being sent
  assert.deepEqual(updates.slice(0, 3).map((u) => u.countdown), [15, 14, 13]);
  const firstFrame = updates.find((u) => u.frames);
  assert.equal(firstFrame.countdown, 0);
  assert.equal(decodeFrame(BPCStart._internals.dateInfoTo4String(firstFrame.frames)).minute, 15);
  assert.ok(updates.some((u) => u.soundSecond === 0.1 || u.soundSecond === 0.2
    || u.soundSecond === 0.3 || u.soundSecond === 0.4));
});

test('a utctime argument shifts the encoded time', (t) => {
  const start = beijing(2027, 6, 1, 20, 15, 0);
  const { BPCStart, audio } = setup(t, start);
  const updates = [];
  // pretend it is 2070-01-01 09:00:00 in Beijing
  const stop = BPCStart(beijing(2070, 1, 1, 9, 0, 0), (info) => updates.push(info));
  advance(t, 25 * 1000);
  stop();
  advance(t, 2000);
  assert.ok(audio.events.length > 0);
  assert.deepEqual(decodeFrame(BPCStart._internals.dateInfoTo4String(updates[0].frames)), {
    second: 0, hour: 9, minute: 0, dayOfWeek: 3, day: 1, month: 1, year: 2070,
  });
});

test('only one instance runs at a time, and stop ends it', (t) => {
  const { BPCStart, audio } = setup(t, beijing(2027, 6, 1, 8, 0, 0));
  const stop = BPCStart();
  assert.equal(BPCStart(), stop, 'a second call returns the running stop function');

  advance(t, 5000);
  stop();
  advance(t, 2000);
  const count = audio.events.length;
  advance(t, 30 * 1000);
  assert.equal(audio.events.length, count, 'no audio activity after stop');

  assert.notEqual(BPCStart(), stop, 'can start again after stopping');
});
