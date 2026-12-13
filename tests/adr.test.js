import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdrTracker } from '../bridge/adr.js';

test('calculates ADR from observed damage across rounds starting at map round zero', () => {
  const tracker = createAdrTracker();
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 0, incomingRoundDamage: 0 }), { roundDamage: 0, adr: 0 });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 0, incomingRoundDamage: 74 }), { roundDamage: 74, adr: 74 });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 1, incomingRoundDamage: 20 }), { roundDamage: 20, adr: 47 });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 2, incomingRoundDamage: 0 }), { roundDamage: 0, adr: 31.3 });
});

test('does not present a partial-match sample as match ADR', () => {
  const tracker = createAdrTracker();
  assert.deepEqual(tracker.update({ map: 'de_inferno', roundIndex: 5, incomingRoundDamage: 100 }), { roundDamage: 100, adr: null });
  assert.deepEqual(tracker.update({ map: 'de_inferno', roundIndex: 6, incomingRoundDamage: 50 }), { roundDamage: 50, adr: null });
});

test('resets its damage history when the map changes', () => {
  const tracker = createAdrTracker();
  tracker.update({ map: 'de_mirage', roundIndex: 0, incomingRoundDamage: 90 });
  assert.deepEqual(tracker.update({ map: 'de_nuke', roundIndex: 0, incomingRoundDamage: 10 }), { roundDamage: 10, adr: 10 });
});
