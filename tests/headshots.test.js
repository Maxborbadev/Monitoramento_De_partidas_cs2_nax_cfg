import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadshotTracker } from '../bridge/headshots.js';

test('calculates headshot kills and rate across observed rounds without double counting updates', () => {
  const tracker = createHeadshotTracker();
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 0, playerId: 'player-1', roundHeadshots: 0, roundKills: 0 }), {
    headshotKills: 0, headshotRate: null, roundHeadshotKills: 0, trackingComplete: true, sampleStartRound: 0,
  });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 0, playerId: 'player-1', roundHeadshots: 2, roundKills: 3 }), {
    headshotKills: 2, headshotRate: 66.7, roundHeadshotKills: 2, trackingComplete: true, sampleStartRound: 0,
  });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 0, playerId: 'player-1', roundHeadshots: 2, roundKills: 3 }), {
    headshotKills: 2, headshotRate: 66.7, roundHeadshotKills: 2, trackingComplete: true, sampleStartRound: 0,
  });
  assert.deepEqual(tracker.update({ map: 'de_mirage', roundIndex: 1, playerId: 'player-1', roundHeadshots: 1, roundKills: 2 }), {
    headshotKills: 3, headshotRate: 60, roundHeadshotKills: 1, trackingComplete: true, sampleStartRound: 0,
  });
});

test('reports honest partial-map counters and rate when tracking starts mid-map', () => {
  const tracker = createHeadshotTracker();
  const state = tracker.update({ map: 'de_nuke', roundIndex: 4, playerId: 'player-1', roundHeadshots: 1, roundKills: 2 });
  assert.equal(state.headshotKills, 1);
  assert.equal(state.headshotRate, 50);
  assert.equal(state.roundHeadshotKills, 1);
  assert.equal(state.trackingComplete, false);
  assert.equal(state.sampleStartRound, 4);
});

test('restarts the partial sample after a missing round', () => {
  const tracker = createHeadshotTracker();
  tracker.update({ map: 'de_nuke', roundIndex: 3, playerId: 'player-1', roundHeadshots: 1, roundKills: 2 });
  const state = tracker.update({ map: 'de_nuke', roundIndex: 5, playerId: 'player-1', roundHeadshots: 0, roundKills: 1 });
  assert.equal(state.headshotKills, 0);
  assert.equal(state.headshotRate, 0);
  assert.equal(state.trackingComplete, false);
  assert.equal(state.sampleStartRound, 5);
});

test('resets headshot history when a new map starts', () => {
  const tracker = createHeadshotTracker();
  tracker.update({ map: 'de_mirage', roundIndex: 0, playerId: 'player-1', roundHeadshots: 1, roundKills: 2 });
  const nextMap = tracker.update({ map: 'de_ancient', roundIndex: 0, playerId: 'player-1', roundHeadshots: 0, roundKills: 0 });
  assert.equal(nextMap.headshotKills, 0);
  assert.equal(nextMap.headshotRate, null);
});

test('resets counters when the selected player changes and never mixes players', () => {
  const tracker = createHeadshotTracker();
  tracker.update({ map: 'de_mirage', roundIndex: 4, playerId: 'player-1', roundHeadshots: 2, roundKills: 3 });
  const selected = tracker.update({ map: 'de_mirage', roundIndex: 4, playerId: 'player-2', roundHeadshots: 1, roundKills: 2 });
  assert.equal(selected.headshotKills, 1);
  assert.equal(selected.headshotRate, 50);
  assert.equal(selected.roundHeadshotKills, 1);
  assert.equal(selected.trackingComplete, false);
  assert.equal(selected.sampleStartRound, 4);
});

test('does not publish headshot stats without the selected player identifier', () => {
  const tracker = createHeadshotTracker();
  const state = tracker.update({ map: 'de_mirage', roundIndex: 0, roundHeadshots: 1, roundKills: 1 });
  assert.equal(state.headshotKills, null);
  assert.equal(state.headshotRate, null);
  assert.equal(state.roundHeadshotKills, null);
});
