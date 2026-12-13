import test from 'node:test';
import assert from 'node:assert/strict';
import { createBombTimer } from '../bridge/bomb-timer.js';

test('starts a visible 40-second estimate on the first planted state and never restarts it on heartbeats', () => {
  let time = 1_000;
  const timer = createBombTimer({ now: () => time });
  const match = { map: 'de_mirage', roundIndex: 2, bombState: 'planted' };
  assert.deepEqual(timer.update(match), { bombCountdownSeconds: 40, bombCountdownType: 'bomb', bombTimerSource: 'estimated' });
  time += 6_000;
  assert.equal(timer.update(match).bombCountdownSeconds, 34);
  assert.equal(timer.snapshot().bombCountdownSeconds, 34);
});

test('uses the game countdown when present and preserves the bomb clock while defusing', () => {
  let time = 5_000;
  const timer = createBombTimer({ now: () => time });
  timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'planted' });
  const exact = timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'planted', bombCountdownType: 'bomb', bombCountdownSeconds: 28.4 });
  assert.equal(exact.bombCountdownSeconds, 28.4);
  assert.equal(exact.bombTimerSource, 'gsi');
  time += 1_000;
  const defusing = timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'defusing' });
  assert.equal(defusing.bombCountdownSeconds, 27.4);
  assert.equal(defusing.bombTimerSource, 'gsi');
});

test('clears the countdown after the bomb is defused, explodes, or the round changes', () => {
  const timer = createBombTimer({ now: () => 10_000 });
  timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'planted' });
  assert.equal(timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'defused' }).bombCountdownSeconds, null);
  timer.update({ map: 'de_mirage', roundIndex: 2, bombState: 'planted' });
  assert.equal(timer.update({ map: 'de_mirage', roundIndex: 3, bombState: null }).bombCountdownSeconds, null);
});
