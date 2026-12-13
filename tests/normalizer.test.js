import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeGsiPayload, normalizeGsiState } from '../bridge/normalizer.js';

test('normalizes documented match, player, score, and active weapon fields', () => {
  const raw = {
    provider: { name: 'Counter-Strike: Global Offensive', appid: 730, steamid: 'private-id', timestamp: 1700000000 },
    map: {
      name: 'de_mirage', phase: 'live', round: 5,
      team_ct: { score: 3 }, team_t: { score: 2 },
      round_wins: { '1': 'ct_win_elimination', '2': 'invalid-entry' },
    },
    round: { phase: 'live', bomb: 'planted' },
    player: {
      name: 'NAX', team: 'CT', activity: 'playing',
      state: { health: 87, armor: 64, money: 2500, round_totaldmg: 126 },
      match_stats: { kills: 8, deaths: 4, assists: 2, mvps: 1, score: 12 },
      weapons: {
        weapon_0: { name: 'weapon_knife', type: 'Knife', state: 'holstered' },
        weapon_1: { name: 'weapon_m4a1', type: 'Rifle', paintkit: 'cu_m4a1_hyper_beast', state: 'active', ammo_clip: 25, ammo_reserve: 75 },
      },
    },
  };

  const normalized = normalizeGsiState(raw, '2026-12-13T12:00:00.000Z');
  assert.equal(normalized.provider.appid, 730);
  assert.equal(Object.hasOwn(normalized.provider, 'steamid'), false);
  assert.equal(normalized.match.map, 'de_mirage');
  assert.equal(normalized.match.roundIndex, 5);
  assert.equal(normalized.match.roundNumber, 6);
  assert.deepEqual(normalized.match.score, { ct: 3, t: 2 });
  assert.equal(normalized.match.roundPhase, 'live');
  assert.equal(normalized.match.bombState, 'planted');
  assert.deepEqual(normalized.match.roundWins, { '1': 'ct_win_elimination' });
  assert.equal(normalized.player.alive, true);
  assert.equal(normalized.player.health, 87);
  assert.equal(normalized.player.roundDamage, 126);
  assert.equal(normalized.player.hasDefuseKit, false);
  assert.equal(normalized.player.stats.kills, 8);
  assert.deepEqual(normalized.player.weapon, {
    name: 'weapon_m4a1', type: 'Rifle', skinId: 'cu_m4a1_hyper_beast', state: 'active', ammoClip: 25, ammoReserve: 75,
  });
});

test('merges partial GSI payloads and replaces the sparse weapon collection', () => {
  const first = {
    auth: { token: 'must-not-be-kept' },
    provider: { appid: 730 },
    map: { name: 'de_nuke', phase: 'live', round: 4, team_ct: { score: 2 }, team_t: { score: 1 } },
    player: {
      state: { health: 100, armor: 100 },
      match_stats: { kills: 3, deaths: 2 },
      weapons: { weapon_0: { name: 'weapon_knife', state: 'active' }, weapon_1: { name: 'weapon_ak47', state: 'holstered' } },
    },
  };
  const second = {
    previously: { player: { state: { health: 100 } } },
    map: { team_ct: { score: 3 } },
    player: {
      state: { health: 55 },
      weapons: { weapon_1: { name: 'weapon_ak47', type: 'Rifle', state: 'active', ammo_clip: 20 } },
    },
  };

  const merged = mergeGsiPayload(mergeGsiPayload(Object.create(null), first), second);
  const normalized = normalizeGsiState(merged);
  assert.equal(Object.hasOwn(merged, 'auth'), false);
  assert.equal(Object.hasOwn(merged, 'previously'), false);
  assert.equal(normalized.match.map, 'de_nuke');
  assert.equal(normalized.match.score.ct, 3);
  assert.equal(normalized.match.score.t, 1);
  assert.equal(normalized.player.health, 55);
  assert.equal(normalized.player.armor, 100);
  assert.equal(normalized.player.stats.kills, 3);
  assert.equal(normalized.player.weapon.name, 'weapon_ak47');
  assert.equal(normalized.player.weapon.ammoClip, 20);
});

test('resets accumulated state on a map change and leaves unavailable fields null', () => {
  const previous = {
    provider: { appid: 730 },
    map: { name: 'de_nuke', phase: 'live', round: 9, team_ct: { score: 5 } },
    player: { name: 'NAX', state: { health: 100 } },
  };
  const next = mergeGsiPayload(previous, { map: { name: 'de_inferno', phase: 'warmup', round: 0 } });
  const normalized = normalizeGsiState(next);

  assert.equal(normalized.match.map, 'de_inferno');
  assert.equal(normalized.match.score.ct, null);
  assert.equal(normalized.player.name, null);
  assert.equal(normalized.player.health, null);
  assert.equal(normalized.player.alive, null);
  assert.equal(normalized.player.weapon, null);
});

test('normalizes bomb state and exact countdowns only when supplied by GSI', () => {
  const planted = normalizeGsiState({
    round: { bomb: 'planted' },
    bomb: { state: 'planted', countdown: '34.6' },
    phase_countdowns: { phase: 'bomb', phase_ends_in: '34.5' },
  });
  assert.equal(planted.match.bombState, 'planted');
  assert.equal(planted.match.bombCountdownSeconds, 34.6);
  assert.equal(planted.match.bombCountdownType, 'bomb');

  const defuse = normalizeGsiState({ phase_countdowns: { phase: 'defuse', phase_ends_in: '4.2' } });
  assert.equal(defuse.match.bombCountdownSeconds, null);
  assert.equal(defuse.match.defuseCountdownSeconds, 4.2);
  assert.equal(defuse.match.bombCountdownType, 'defuse');

  const unavailable = normalizeGsiState({ round: { bomb: 'planted' } });
  assert.equal(unavailable.match.bombState, 'planted');
  assert.equal(unavailable.match.bombCountdownSeconds, null);

  const nullCountdown = normalizeGsiState({ bomb: { state: 'planted', countdown: null } });
  assert.equal(nullCountdown.match.bombCountdownSeconds, null);
});

test('clears previous-round bomb and damage fields when the round index advances', () => {
  const previous = {
    map: { name: 'de_mirage', round: 3, team_ct: { score: 2 }, team_t: { score: 1 } },
    round: { phase: 'live', bomb: 'planted' },
    bomb: { state: 'planted', countdown: '12.0' },
    phase_countdowns: { phase: 'bomb', phase_ends_in: '12.0' },
    player: { state: { health: 40, round_totaldmg: 87, round_kills: 2, round_killhs: 1 } },
  };
  const next = mergeGsiPayload(previous, { map: { round: 4 } });
  const normalized = normalizeGsiState(next);
  assert.equal(normalized.match.score.ct, 2);
  assert.equal(normalized.match.bombState, null);
  assert.equal(normalized.match.bombCountdownSeconds, null);
  assert.equal(normalized.player.health, 40);
  assert.equal(normalized.player.roundDamage, null);
  assert.equal(normalized.player.roundKills, null);
  assert.equal(normalized.player.roundHeadshotKills, null);
});

test('normalizes only same-team players and omits the roster when GSI does not send it', () => {
  const state = normalizeGsiState({
    player: { steamid: 'local-id', name: 'NAX', team: 'CT', state: { health: 100 } },
    allplayers: {
      'local-id': { name: 'NAX', team: 'CT', state: { health: 100 }, match_stats: { kills: 5, deaths: 2 } },
      'ally-id': { name: 'FRIEND', team: 'CT', observer_slot: 1, state: { health: 0, money: 3100 }, match_stats: { kills: 7, deaths: 4 } },
      'enemy-id': { name: 'OPPONENT', team: 'T', observer_slot: 6, state: { health: 100, money: 900 }, match_stats: { kills: 9, deaths: 1 } },
    },
  });
  assert.deepEqual(state.player.teammates, [{
    name: 'FRIEND',
    alive: false,
    health: 0,
    money: 3100,
    stats: { kills: 7, deaths: 4 },
  }]);
  const nextPacket = mergeGsiPayload({
    player: { steamid: 'local-id', team: 'CT' },
    allplayers: {
      'local-id': { name: 'NAX', team: 'CT' },
      'ally-id': { name: 'FRIEND', team: 'CT', state: { health: 0 } },
    },
  }, {
    allplayers: { 'local-id': { name: 'NAX', team: 'CT' } },
  });
  assert.deepEqual(normalizeGsiState(nextPacket).player.teammates, []);

  const unavailable = normalizeGsiState({ player: { team: 'CT' } });
  assert.equal(unavailable.player.teammates, null);
});

test('normalizes omitted defusekit as no kit for a living CT', () => {
  const withKit = normalizeGsiState({ player: { team: 'CT', state: { health: 100, defusekit: true } } });
  const withoutKit = normalizeGsiState({ player: { team: 'CT', state: { health: 100, defusekit: false } } });
  const unavailable = normalizeGsiState({ player: { team: 'CT', state: { health: 100 } } });
  assert.equal(withKit.player.hasDefuseKit, true);
  assert.equal(withoutKit.player.hasDefuseKit, false);
  assert.equal(unavailable.player.hasDefuseKit, false);
  assert.equal(normalizeGsiState({ player: { team: 'CT' } }).player.hasDefuseKit, null);
});

test('clears a defuse kit when GSI reports the state field was removed', () => {
  const previous = { player: { team: 'CT', state: { health: 100, defusekit: true } } };
  const next = mergeGsiPayload(previous, {
    player: { state: { health: 100 } },
    previously: { player: { state: { defusekit: true } } },
  });
  assert.equal(next.player.state.defusekit, false);
  assert.equal(normalizeGsiState(next).player.hasDefuseKit, false);
});

test('counts alive players only from team entries with health supplied by GSI', () => {
  const state = normalizeGsiState({
    allplayers: {
      ct1: { team: 'CT', state: { health: 100 } },
      ct2: { team: 'CT', state: { health: 0 } },
      ct3: { team: 'CT' },
      t1: { team: 'T', state: { health: 55 } },
    },
  });
  assert.deepEqual(state.match.alivePlayers, {
    ct: { alive: null, observed: 3, withHealth: 2 },
    t: { alive: 1, observed: 1, withHealth: 1 },
  });
  assert.deepEqual(normalizeGsiState({}).match.alivePlayers, { ct: null, t: null });
});
