const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value, { min = 0, integer = true } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) return null;
  if (integer && !Number.isInteger(value)) return null;
  return value;
}

function text(value) {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function decimal(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  return finiteNumber(Number(value), { integer: false });
}

function mergeRecord(current, incoming, path = []) {
  const merged = Object.assign(Object.create(null), isRecord(current) ? current : {});

  for (const [key, value] of Object.entries(incoming)) {
    if (FORBIDDEN_KEYS.has(key) || (path.length === 0 && ['auth', 'previously', 'added'].includes(key))) continue;
    if (value === null) {
      delete merged[key];
    } else if (isRecord(value)) {
      const nextPath = [...path, key];
      if (nextPath.join('.') === 'player.weapons' || nextPath.join('.') === 'allplayers') {
        merged[key] = mergeRecord(Object.create(null), value, nextPath);
      } else {
        merged[key] = mergeRecord(merged[key], value, nextPath);
      }
    } else {
      merged[key] = value;
    }
  }

  return merged;
}

function startsNewMatch(current, incoming) {
  const oldMapName = current?.map?.name;
  const newMapName = incoming?.map?.name;
  if (typeof oldMapName === 'string' && typeof newMapName === 'string' && oldMapName !== newMapName) return true;

  const oldSteamId = current?.provider?.steamid;
  const newSteamId = incoming?.provider?.steamid;
  if (typeof oldSteamId === 'string' && typeof newSteamId === 'string' && oldSteamId !== newSteamId) return true;

  const oldRound = current?.map?.round;
  const newRound = incoming?.map?.round;
  return Number.isInteger(oldRound) && Number.isInteger(newRound) && newRound < oldRound;
}

export function mergeGsiPayload(current, incoming) {
  if (!isRecord(incoming)) return current;
  const previousPlayerState = incoming.previously?.player?.state;
  const nextPlayerState = incoming.player?.state;
  const defuseKitRemoved = isRecord(previousPlayerState)
    && Object.hasOwn(previousPlayerState, 'defusekit')
    && (!isRecord(nextPlayerState) || !Object.hasOwn(nextPlayerState, 'defusekit'));
  let base = startsNewMatch(current, incoming) ? Object.create(null) : current;
  const oldRound = current?.map?.round;
  const newRound = incoming?.map?.round;
  if (base === current && Number.isInteger(oldRound) && Number.isInteger(newRound) && newRound > oldRound) {
    base = Object.assign(Object.create(null), current);
    delete base.round;
    delete base.bomb;
    delete base.phase_countdowns;
    if (isRecord(base.player)) {
      base.player = Object.assign(Object.create(null), base.player);
      if (isRecord(base.player.state)) {
        base.player.state = Object.assign(Object.create(null), base.player.state);
        delete base.player.state.round_totaldmg;
        delete base.player.state.round_kills;
        delete base.player.state.round_killhs;
      }
    }
  }
  const merged = mergeRecord(base, incoming);
  if (defuseKitRemoved && isRecord(merged.player?.state)) merged.player.state.defusekit = false;
  return merged;
}

function normalizeRoundWins(value) {
  if (!isRecord(value)) return null;
  const result = {};
  for (const [round, winner] of Object.entries(value)) {
    if (/^\d+$/.test(round) && typeof winner === 'string' && /^(?:ct|t)_win_[a-z0-9_]+$/.test(winner)) {
      result[round] = winner;
    }
  }
  return result;
}

function getActiveWeapon(weapons) {
  if (!isRecord(weapons)) return null;

  const ordered = Object.entries(weapons)
    .filter(([key, value]) => /^weapon_\d+$/.test(key) && isRecord(value))
    .sort(([left], [right]) => Number(left.slice(7)) - Number(right.slice(7)));
  const [, weapon] = ordered.find(([, value]) => value.state === 'active')
    || ordered.find(([, value]) => value.state === 'reloading')
    || [];
  if (!weapon) return null;

  return {
    name: text(weapon.name),
    type: text(weapon.type),
    skinId: text(weapon.paintkit),
    state: text(weapon.state),
    ammoClip: finiteNumber(weapon.ammo_clip),
    ammoReserve: finiteNumber(weapon.ammo_reserve),
  };
}

function normalizeAliveCounts(allPlayers) {
  const counts = {
    ct: { alive: 0, observed: 0, withHealth: 0 },
    t: { alive: 0, observed: 0, withHealth: 0 },
  };
  if (!allPlayers) return { ct: null, t: null };

  for (const player of Object.values(allPlayers)) {
    if (!isRecord(player)) continue;
    const team = player.team === 'CT' ? counts.ct : player.team === 'T' ? counts.t : null;
    if (!team) continue;
    team.observed += 1;
    const state = isRecord(player.state) ? player.state : {};
    const health = finiteNumber(state.health, { min: 0 });
    if (health === null) continue;
    team.withHealth += 1;
    if (health > 0) team.alive += 1;
  }

  return Object.fromEntries(Object.entries(counts).map(([side, count]) => [side, count.observed === 0 ? null : {
    alive: count.withHealth === count.observed ? count.alive : null,
    observed: count.observed,
    withHealth: count.withHealth,
  }]));
}

export function normalizeGsiState(rawState, updatedAt = null) {
  const provider = isRecord(rawState?.provider) ? rawState.provider : {};
  const map = isRecord(rawState?.map) ? rawState.map : {};
  const ct = isRecord(map.team_ct) ? map.team_ct : {};
  const t = isRecord(map.team_t) ? map.team_t : {};
  const round = isRecord(rawState?.round) ? rawState.round : {};
  const bomb = isRecord(rawState?.bomb) ? rawState.bomb : {};
  const phaseCountdowns = isRecord(rawState?.phase_countdowns) ? rawState.phase_countdowns : {};
  const player = isRecord(rawState?.player) ? rawState.player : {};
  const allPlayers = isRecord(rawState?.allplayers) ? rawState.allplayers : null;
  const playerState = isRecord(player.state) ? player.state : {};
  const stats = isRecord(player.match_stats) ? player.match_stats : {};
  const health = finiteNumber(playerState.health, { min: 0 });
  const roundIndex = finiteNumber(map.round);
  const bombState = text(bomb.state) || text(round.bomb);
  const bombCountdown = decimal(bomb.countdown);
  const phaseCountdown = decimal(phaseCountdowns.phase_ends_in);
  const countdownPhase = text(phaseCountdowns.phase);
  const countdownType = countdownPhase === 'bomb' || (bombState === 'planted' && bombCountdown !== null)
    ? 'bomb'
    : countdownPhase === 'defuse' ? 'defuse' : null;
  const playerTeam = text(player.team);
  const playerName = text(player.name);
  const localSteamId = text(player.steamid);
  const alivePlayers = normalizeAliveCounts(allPlayers);
  const teammates = playerTeam && allPlayers
    ? Object.entries(allPlayers)
      .filter(([id, ally]) => isRecord(ally) && text(ally.team) === playerTeam
        && id !== localSteamId && text(ally.steamid) !== localSteamId
        && !(playerName && text(ally.name) === playerName))
      .map(([id, ally]) => {
        const allyState = isRecord(ally.state) ? ally.state : {};
        const allyStats = isRecord(ally.match_stats) ? ally.match_stats : {};
        const allyHealth = finiteNumber(allyState.health, { min: 0 });
        return {
          name: text(ally.name),
          alive: allyHealth === null ? null : allyHealth > 0,
          health: allyHealth,
          money: finiteNumber(allyState.money),
          stats: {
            kills: finiteNumber(allyStats.kills),
            deaths: finiteNumber(allyStats.deaths),
          },
          observerSlot: finiteNumber(ally.observer_slot),
          _id: id,
        };
      })
      .sort((left, right) => (left.observerSlot ?? 99) - (right.observerSlot ?? 99))
      .map(({ observerSlot, _id, ...ally }) => ally)
    : null;

  return {
    schemaVersion: 1,
    updatedAt,
    provider: {
      name: text(provider.name),
      appid: finiteNumber(provider.appid),
      timestamp: finiteNumber(provider.timestamp),
    },
    match: {
      map: text(map.name),
      phase: text(map.phase),
      roundIndex,
      roundNumber: text(map.name) && map.phase !== 'warmup' && roundIndex !== null ? roundIndex + 1 : null,
      score: {
        ct: finiteNumber(ct.score),
        t: finiteNumber(t.score),
      },
      roundPhase: text(round.phase),
      bombState,
      bombCountdownSeconds: countdownType === 'bomb' ? (bombCountdown ?? phaseCountdown) : null,
      defuseCountdownSeconds: countdownType === 'defuse' ? phaseCountdown : null,
      bombCountdownType: countdownType,
      roundWinner: text(round.win_team),
      roundWins: normalizeRoundWins(map.round_wins),
      alivePlayers,
    },
    player: {
      name: playerName,
      team: playerTeam,
      hasDefuseKit: playerTeam === 'CT' && health !== null
        ? playerState.defusekit === true
        : null,
      teammates,
      activity: text(player.activity),
      alive: health === null ? null : health > 0,
      health,
      armor: finiteNumber(playerState.armor),
      money: finiteNumber(playerState.money),
      roundDamage: finiteNumber(playerState.round_totaldmg),
      roundKills: finiteNumber(playerState.round_kills),
      roundHeadshotKills: finiteNumber(playerState.round_killhs),
      stats: {
        kills: finiteNumber(stats.kills),
        deaths: finiteNumber(stats.deaths),
        assists: finiteNumber(stats.assists),
        mvps: finiteNumber(stats.mvps),
        score: finiteNumber(stats.score),
      },
      weapon: getActiveWeapon(player.weapons),
    },
  };
}
