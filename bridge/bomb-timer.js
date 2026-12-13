const DEFAULT_C4_SECONDS = 40;

export function createBombTimer({ durationSeconds = DEFAULT_C4_SECONDS, now = Date.now } = {}) {
  let mapName = null;
  let roundIndex = null;
  let bombEndAt = null;
  let source = null;

  function snapshot() {
    const time = now();
    return {
      bombCountdownSeconds: bombEndAt === null ? null : Math.max(0, (bombEndAt - time) / 1000),
      bombCountdownType: bombEndAt === null ? null : 'bomb',
      bombTimerSource: source,
    };
  }

  return {
    snapshot,
    update(match) {
      const currentMap = match?.map ?? null;
      const currentRound = Number.isInteger(match?.roundIndex) ? match.roundIndex : null;
      const state = match?.bombState ?? null;
      const time = now();

      if (mapName !== currentMap || (roundIndex !== null && currentRound !== null && currentRound !== roundIndex)) {
        bombEndAt = null;
        source = null;
      }
      mapName = currentMap;
      roundIndex = currentRound;

      if (state === 'defused' || state === 'exploded' || state === 'carried' || state === 'dropped' || state === 'planting') {
        bombEndAt = null;
        source = null;
      } else if (match?.bombCountdownType === 'bomb' && typeof match.bombCountdownSeconds === 'number') {
        bombEndAt = time + Math.max(0, match.bombCountdownSeconds) * 1000;
        source = 'gsi';
      } else if (state === 'planted' && bombEndAt === null) {
        bombEndAt = time + durationSeconds * 1000;
        source = 'estimated';
      } else if (state !== 'defusing' && state !== 'planted') {
        bombEndAt = null;
        source = null;
      }

      return snapshot();
    },
  };
}
